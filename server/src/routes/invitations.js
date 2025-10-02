const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireOrgScope, logAdminAction, adminRateLimit } = require('../middleware/rbac');
const Invitation = require('../models/Invitation');
const Organization = require('../models/Organization');
const User = require('../models/User');

const router = express.Router();

// Apply authentication and rate limiting
router.use(authenticate);
router.use(adminRateLimit(30, 15 * 60 * 1000)); // 30 requests per 15 minutes

// Get invitations (super admin sees all, sub-admin sees only their org)
router.get('/',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('list_invitations', 'organization', 'invitation'),
  async (req, res) => {
    try {
      const { page = 1, limit = 20, status, orgId } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      
      // Scope by role
      if (req.user.role === 'sub_admin') {
        // Sub-admins can only see invitations from their organizations
        const userOrgs = await Organization.find({ ownerId: req.user._id });
        if (userOrgs.length === 0) {
          return res.json({
            success: true,
            invitations: [],
            pagination: { page: 1, limit: parseInt(limit), total: 0, pages: 0 }
          });
        }
        query.orgId = { $in: userOrgs.map(org => org._id) };
      } else if (orgId) {
        // Super admin can filter by specific org
        query.orgId = orgId;
      }

      if (status) query.status = status;

      const [invitations, total] = await Promise.all([
        Invitation.find(query)
          .populate('inviterId', 'email role')
          .populate('orgId', 'name inviteCode')
          .populate('acceptedBy.userId', 'email role')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        Invitation.countDocuments(query)
      ]);

      res.json({
        success: true,
        invitations,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get invitations error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch invitations' 
      });
    }
  }
);

// Create invitation
router.post('/',
  requireRole(['super_admin', 'sub_admin']),
  requireOrgScope('orgId'),
  logAdminAction('create_invitation', 'organization', 'invitation'),
  async (req, res) => {
    try {
      const { orgId, role = 'user', email, expiresInDays = 7, maxUses = 1, permissions, campaign, referralReward } = req.body;

      if (!orgId) {
        return res.status(400).json({ 
          success: false, 
          message: 'Organization ID is required' 
        });
      }

      // Check organization access
      const org = await Organization.findById(orgId);
      if (!org) {
        return res.status(404).json({ 
          success: false, 
          message: 'Organization not found' 
        });
      }

      // Sub-admins can only create invitations for their own organizations
      if (req.user.role === 'sub_admin' && org.ownerId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ 
          success: false, 
          message: 'You can only create invitations for your own organization' 
        });
      }

      // Set expiry date
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + expiresInDays);

      const invitation = new Invitation({
        inviterId: req.user._id,
        orgId,
        role,
        email: email?.toLowerCase(),
        maxUses: Math.max(1, Math.min(maxUses, 100)), // Limit between 1 and 100
        expiresAt,
        metadata: {
          permissions: permissions || [],
          notes: req.body.notes
        },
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

      // Populate for response
      await invitation.populate([
        { path: 'inviterId', select: 'email role' },
        { path: 'orgId', select: 'name inviteCode' }
      ]);

      res.status(201).json({
        success: true,
        invitation,
        message: 'Invitation created successfully'
      });
    } catch (error) {
      console.error('Create invitation error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to create invitation' 
      });
    }
  }
);

// Get invitation by code (public endpoint for redemption)
router.get('/code/:code', async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ code: req.params.code })
      .populate('orgId', 'name description isActive')
      .populate('inviterId', 'email');

    if (!invitation) {
      return res.status(404).json({ 
        success: false, 
        message: 'Invitation not found' 
      });
    }

    // Check if invitation is valid
    if (!invitation.isValid()) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invitation has expired or been exhausted',
        invitation: {
          code: invitation.code,
          status: invitation.status,
          expiresAt: invitation.expiresAt,
          usedCount: invitation.usedCount,
          maxUses: invitation.maxUses
        }
      });
    }

    // Don't send sensitive information
    const safeInvitation = {
      code: invitation.code,
      orgName: invitation.orgId.name,
      orgDescription: invitation.orgId.description,
      role: invitation.role,
      inviterEmail: invitation.inviterId.email,
      expiresAt: invitation.expiresAt,
      usedCount: invitation.usedCount,
      maxUses: invitation.maxUses,
      metadata: invitation.metadata
    };

    res.json({
      success: true,
      invitation: safeInvitation
    });
  } catch (error) {
    console.error('Get invitation by code error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch invitation' 
    });
  }
});

// Redeem invitation (requires authentication)
router.post('/redeem',
  authenticate,
  logAdminAction('redeem_invitation', 'organization', 'invitation'),
  async (req, res) => {
    const session = await mongoose.startSession();
    
    try {
      const result = await session.withTransaction(async () => {
        const { code } = req.body;

        if (!code) {
          throw new Error('Invitation code is required');
        }

        // Find invitation
        const invitation = await Invitation.findOne({ code }).session(session);
        if (!invitation) {
          throw new Error('Invitation not found');
        }

        // Check validity
        if (!invitation.isValid()) {
          throw new Error('Invitation has expired or been exhausted');
        }

        // Check if user already belongs to an organization
        if (req.user.orgId) {
          throw new Error('You already belong to an organization');
        }

        // Check if email matches (if specified)
        if (invitation.email && invitation.email !== req.user.email) {
          throw new Error('This invitation is for a different email address');
        }

        // Get organization
        const org = await Organization.findById(invitation.orgId).session(session);
        if (!org || !org.isActive) {
          throw new Error('Organization not found or inactive');
        }

        // Check member limit
        const currentMemberCount = await User.countDocuments({ orgId: org._id }).session(session);
        if (currentMemberCount >= org.settings.maxMembers) {
          throw new Error('Organization has reached its member limit');
        }

        // Update user
        await User.findByIdAndUpdate(req.user._id, {
          role: invitation.role,
          orgId: org._id,
          invitedBy: invitation.inviterId,
          permissions: invitation.metadata.permissions || []
        }, { session });

        // Use invitation
        await invitation.use(req.user._id);

        // Update organization member count
        await org.updateMemberCount();

        return {
          organization: org,
          role: invitation.role,
          invitedBy: invitation.inviterId
        };
      });

      res.json({
        success: true,
        message: 'Invitation redeemed successfully',
        result
      });
    } catch (error) {
      console.error('Redeem invitation error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to redeem invitation' 
      });
    } finally {
      await session.endSession();
    }
  }
);

// Revoke invitation
router.delete('/:invitationId',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('revoke_invitation', 'organization', 'invitation'),
  async (req, res) => {
    try {
      const invitation = await Invitation.findById(req.params.invitationId);
      
      if (!invitation) {
        return res.status(404).json({ 
          success: false, 
          message: 'Invitation not found' 
        });
      }

      // Sub-admins can only revoke invitations from their organizations
      if (req.user.role === 'sub_admin') {
        const org = await Organization.findOne({ 
          _id: invitation.orgId, 
          ownerId: req.user._id 
        });
        
        if (!org) {
          return res.status(403).json({ 
            success: false, 
            message: 'You can only revoke invitations from your own organization' 
          });
        }
      }

      // Store original data for logging
      req.originalData = invitation;

      // Revoke invitation
      invitation.status = 'revoked';
      await invitation.save();

      res.json({
        success: true,
        message: 'Invitation revoked successfully'
      });
    } catch (error) {
      console.error('Revoke invitation error:', error);
      res.status(400).json({ 
        success: false, 
        message: 'Failed to revoke invitation' 
      });
    }
  }
);

// Resend invitation (regenerate code)
router.post('/:invitationId/resend',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('resend_invitation', 'organization', 'invitation'),
  async (req, res) => {
    try {
      const { expiresInDays = 7 } = req.body;
      
      const invitation = await Invitation.findById(req.params.invitationId);
      
      if (!invitation) {
        return res.status(404).json({ 
          success: false, 
          message: 'Invitation not found' 
        });
      }

      // Sub-admins can only resend invitations from their organizations
      if (req.user.role === 'sub_admin') {
        const org = await Organization.findOne({ 
          _id: invitation.orgId, 
          ownerId: req.user._id 
        });
        
        if (!org) {
          return res.status(403).json({ 
            success: false, 
            message: 'You can only resend invitations from your own organization' 
          });
        }
      }

      // Store original data for logging
      req.originalData = invitation.toObject();

      // Generate new code and extend expiry
      invitation.code = await Invitation.generateCode();
      invitation.status = 'active';
      invitation.expiresAt = new Date(Date.now() + (expiresInDays * 24 * 60 * 60 * 1000));
      invitation.usedCount = 0;
      invitation.acceptedBy = [];

      await invitation.save();

      res.json({
        success: true,
        invitation: {
          code: invitation.code,
          expiresAt: invitation.expiresAt
        },
        message: 'Invitation resent successfully'
      });
    } catch (error) {
      console.error('Resend invitation error:', error);
      res.status(400).json({ 
        success: false, 
        message: 'Failed to resend invitation' 
      });
    }
  }
);

// Get invitation statistics
router.get('/stats/:orgId?',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      let query = {};
      
      // Scope by role and organization
      if (req.user.role === 'sub_admin') {
        const userOrgs = await Organization.find({ ownerId: req.user._id });
        if (userOrgs.length === 0) {
          return res.json({
            success: true,
            stats: { total: 0, active: 0, expired: 0, exhausted: 0, revoked: 0 }
          });
        }
        query.orgId = { $in: userOrgs.map(org => org._id) };
      } else if (req.params.orgId) {
        query.orgId = req.params.orgId;
      }

      const [stats] = await Invitation.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
            expired: { $sum: { $cond: [{ $eq: ['$status', 'expired'] }, 1, 0] } },
            exhausted: { $sum: { $cond: [{ $eq: ['$status', 'exhausted'] }, 1, 0] } },
            revoked: { $sum: { $cond: [{ $eq: ['$status', 'revoked'] }, 1, 0] } },
            totalUses: { $sum: '$usedCount' }
          }
        }
      ]);

      res.json({
        success: true,
        stats: stats || { total: 0, active: 0, expired: 0, exhausted: 0, revoked: 0, totalUses: 0 }
      });
    } catch (error) {
      console.error('Get invitation stats error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch invitation statistics' 
      });
    }
  }
);

module.exports = router;