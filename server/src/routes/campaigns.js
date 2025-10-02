const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole, logAdminAction, adminRateLimit } = require('../middleware/rbac');
const Invitation = require('../models/Invitation');
const User = require('../models/User');

const router = express.Router();

// Apply authentication and rate limiting
router.use(authenticate);
router.use(adminRateLimit(30, 15 * 60 * 1000)); // 30 requests per 15 minutes

// Get campaign analytics dashboard
router.get('/analytics',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('view_campaign_analytics', 'system', 'campaign'),
  async (req, res) => {
    try {
      const { dateFrom, dateTo, campaignName, source } = req.query;
      
      // Get campaign analytics
      const campaignStats = await Invitation.getCampaignAnalytics({
        dateFrom,
        dateTo,
        campaignName,
        source
      });
      
      // Get referral performance stats
      const referralStats = await User.aggregate([
        {
          $match: { invitedBy: { $exists: true, $ne: null } }
        },
        {
          $lookup: {
            from: 'users',
            localField: 'invitedBy',
            foreignField: '_id',
            as: 'inviter'
          }
        },
        {
          $group: {
            _id: '$invitedBy',
            referralsCount: { $sum: 1 },
            inviterEmail: { $first: '$inviter.email' }
          }
        },
        {
          $sort: { referralsCount: -1 }
        },
        {
          $limit: 10
        }
      ]);
      
      // Get overall campaign summary
      const overallStats = await Invitation.aggregate([
        {
          $group: {
            _id: null,
            totalInvitations: { $sum: 1 },
            totalClicks: { $sum: '$analytics.clicks' },
            totalConversions: { $sum: '$analytics.conversions' },
            totalRewardAmount: { $sum: '$referralReward.amount' },
            activeCampaigns: {
              $addToSet: '$campaign.name'
            }
          }
        }
      ]);
      
      res.json({
        success: true,
        analytics: {
          campaigns: campaignStats,
          referrals: referralStats,
          overall: overallStats[0] || {
            totalInvitations: 0,
            totalClicks: 0,
            totalConversions: 0,
            totalRewardAmount: 0,
            activeCampaigns: []
          }
        }
      });
    } catch (error) {
      console.error('Campaign analytics error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch campaign analytics' 
      });
    }
  }
);

// Get campaign performance by source
router.get('/performance/by-source',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('view_campaign_performance', 'system', 'campaign'),
  async (req, res) => {
    try {
      const performanceBySource = await Invitation.aggregate([
        {
          $group: {
            _id: '$campaign.source',
            totalInvitations: { $sum: 1 },
            totalClicks: { $sum: '$analytics.clicks' },
            totalConversions: { $sum: '$analytics.conversions' },
            avgRewardAmount: { $avg: '$referralReward.amount' }
          }
        },
        {
          $addFields: {
            conversionRate: {
              $cond: [
                { $gt: ['$totalClicks', 0] },
                { $multiply: [{ $divide: ['$totalConversions', '$totalClicks'] }, 100] },
                0
              ]
            },
            source: { $ifNull: ['$_id', 'Unknown'] }
          }
        },
        {
          $sort: { totalConversions: -1 }
        }
      ]);
      
      res.json({
        success: true,
        performance: performanceBySource
      });
    } catch (error) {
      console.error('Campaign performance error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch campaign performance' 
      });
    }
  }
);

// Get referral tree for a specific user
router.get('/referral-tree/:userId',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('view_referral_tree', 'user', 'referral'),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const { depth = 3 } = req.query;
      
      // Build referral tree recursively
      const buildReferralTree = async (parentId, currentDepth = 0, maxDepth = parseInt(depth)) => {
        if (currentDepth >= maxDepth) return null;
        
        const referrals = await User.find({ invitedBy: parentId })
          .select('email createdAt _id')
          .lean();
        
        if (!referrals.length) return null;
        
        const tree = [];
        for (const referral of referrals) {
          const subtree = await buildReferralTree(referral._id, currentDepth + 1, maxDepth);
          tree.push({
            ...referral,
            referrals: subtree || []
          });
        }
        
        return tree;
      };
      
      const parentUser = await User.findById(userId).select('email _id').lean();
      if (!parentUser) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
      
      const referralTree = await buildReferralTree(userId);
      
      res.json({
        success: true,
        user: parentUser,
        referralTree: referralTree || []
      });
    } catch (error) {
      console.error('Referral tree error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch referral tree' 
      });
    }
  }
);

// Create campaign invitation
router.post('/invitation',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('create_campaign_invitation', 'organization', 'invitation'),
  async (req, res) => {
    try {
      const { 
        email, 
        role = 'user', 
        orgId, 
        maxUses = 1,
        expiresIn = 7, // days
        campaign,
        referralReward
      } = req.body;
      
      if (!orgId) {
        return res.status(400).json({
          success: false,
          message: 'Organization ID is required'
        });
      }
      
      const expiresAt = new Date(Date.now() + expiresIn * 24 * 60 * 60 * 1000);
      
      const invitation = new Invitation({
        inviterId: req.user._id,
        orgId,
        role,
        email,
        maxUses,
        expiresAt,
        referralReward: referralReward || {
          enabled: false,
          amount: 0,
          currency: 'USD',
          tier: 'bronze'
        }
      });
      
      // Set campaign information if provided
      if (campaign) {
        invitation.setCampaign(campaign);
      }
      
      await invitation.save();
      
      res.status(201).json({
        success: true,
        message: 'Campaign invitation created successfully',
        invitation: {
          code: invitation.code,
          expiresAt: invitation.expiresAt,
          campaign: invitation.campaign,
          referralReward: invitation.referralReward
        }
      });
    } catch (error) {
      console.error('Create campaign invitation error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to create campaign invitation' 
      });
    }
  }
);

// Track invitation click
router.post('/track-click/:invitationCode',
  async (req, res) => {
    try {
      const { invitationCode } = req.params;
      const userAgent = req.headers['user-agent'];
      const referer = req.headers.referer;
      const ip = req.ip;
      
      const invitation = await Invitation.findOne({ code: invitationCode });
      
      if (!invitation) {
        return res.status(404).json({
          success: false,
          message: 'Invitation not found'
        });
      }
      
      await invitation.trackClick(userAgent, ip, referer);
      
      res.json({
        success: true,
        message: 'Click tracked successfully',
        analytics: {
          clicks: invitation.analytics.clicks,
          conversionRate: invitation.getConversionRate()
        }
      });
    } catch (error) {
      console.error('Track click error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to track click' 
      });
    }
  }
);

// Get campaign leaderboard
router.get('/leaderboard',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('view_campaign_leaderboard', 'system', 'campaign'),
  async (req, res) => {
    try {
      const { period = 'month' } = req.query;
      
      let dateFilter = {};
      const now = new Date();
      
      switch (period) {
        case 'week':
          dateFilter = { createdAt: { $gte: new Date(now - 7 * 24 * 60 * 60 * 1000) } };
          break;
        case 'month':
          dateFilter = { createdAt: { $gte: new Date(now - 30 * 24 * 60 * 60 * 1000) } };
          break;
        case 'quarter':
          dateFilter = { createdAt: { $gte: new Date(now - 90 * 24 * 60 * 60 * 1000) } };
          break;
      }
      
      const leaderboard = await Invitation.aggregate([
        { $match: dateFilter },
        {
          $lookup: {
            from: 'users',
            localField: 'inviterId',
            foreignField: '_id',
            as: 'inviter'
          }
        },
        {
          $group: {
            _id: '$inviterId',
            inviterEmail: { $first: '$inviter.email' },
            totalInvitations: { $sum: 1 },
            totalClicks: { $sum: '$analytics.clicks' },
            totalConversions: { $sum: '$analytics.conversions' },
            totalRewards: { $sum: '$referralReward.amount' }
          }
        },
        {
          $addFields: {
            conversionRate: {
              $cond: [
                { $gt: ['$totalClicks', 0] },
                { $multiply: [{ $divide: ['$totalConversions', '$totalClicks'] }, 100] },
                0
              ]
            }
          }
        },
        {
          $sort: { totalConversions: -1 }
        },
        {
          $limit: 20
        }
      ]);
      
      res.json({
        success: true,
        leaderboard,
        period
      });
    } catch (error) {
      console.error('Campaign leaderboard error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch campaign leaderboard' 
      });
    }
  }
);

module.exports = router;