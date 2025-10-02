const express = require('express');
const { requireRole, requirePermission, logAdminAction } = require('../middleware/rbac');
const { adminRateLimit } = require('../middleware/rbac');
const { authenticate } = require('../middleware/auth');
const SpecialAccessService = require('../services/specialAccessService');
const User = require('../models/User');
const router = express.Router();

// Get user's special access status
router.get('/user/:userId/status',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only view users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot access user outside organization' });
          }
        }

        const accessStatus = await SpecialAccessService.getAccessStatus(userId);

        res.json({
          success: true,
          userId,
          user: {
            email: user.email,
            role: user.role
          },
          accessStatus
        });
      }, 'view', 'user', userId, `Retrieved special access status for user ${userId}`);
    } catch (error) {
      console.error('Error fetching special access status:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch special access status' });
    }
  }
);

// Get current user's special access status (for frontend)
router.get('/my-status',
  authenticate,
  async (req, res) => {
    try {
      const accessStatus = await SpecialAccessService.getAccessStatus(req.user.userId);

      res.json({
        success: true,
        accessStatus
      });
    } catch (error) {
      console.error('Error fetching user special access status:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch special access status' });
    }
  }
);

// Test fee calculation with special access
router.post('/test-fees',
  authenticate,
  async (req, res) => {
    try {
      const { tradingMode = 'spot', amount, binaryOutcome = null } = req.body;

      if (!amount || amount <= 0) {
        return res.status(400).json({ 
          success: false, 
          message: 'Valid amount is required' 
        });
      }

      const feeInfo = await SpecialAccessService.calculateAdjustedFees(
        req.user.userId, 
        tradingMode, 
        parseFloat(amount), 
        binaryOutcome
      );

      res.json({
        success: true,
        feeInfo,
        params: { tradingMode, amount, binaryOutcome }
      });
    } catch (error) {
      console.error('Error testing fee calculation:', error);
      res.status(500).json({ success: false, message: 'Failed to calculate fees' });
    }
  }
);

// Check order special processing eligibility
router.post('/check-order-processing',
  authenticate,
  async (req, res) => {
    try {
      const { quantity, price, tradingMode = 'spot', leverage = 1 } = req.body;

      if (!quantity || !price) {
        return res.status(400).json({ 
          success: false, 
          message: 'Quantity and price are required' 
        });
      }

      const orderParams = {
        quantity: parseFloat(quantity),
        price: parseFloat(price),
        tradingMode,
        leverage: parseFloat(leverage)
      };

      const specialProcessing = await SpecialAccessService.shouldApplySpecialProcessing(
        req.user.userId, 
        orderParams
      );

      res.json({
        success: true,
        specialProcessing,
        orderParams
      });
    } catch (error) {
      console.error('Error checking order processing:', error);
      res.status(500).json({ success: false, message: 'Failed to check order processing' });
    }
  }
);

// Get users with special access (admin view)
router.get('/users',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { page = 1, limit = 20 } = req.query;

        let userQuery = {};
        
        // Sub-admins can only see users in their organization
        if (req.user.role === 'sub_admin') {
          userQuery.orgId = req.user.orgId;
        }

        const users = await User.find(userQuery)
          .select('_id email role orgId createdAt')
          .populate('orgId', 'name')
          .skip((parseInt(page) - 1) * parseInt(limit))
          .limit(parseInt(limit))
          .sort({ createdAt: -1 });

        const usersWithAccess = await Promise.all(
          users.map(async (user) => {
            try {
              const accessStatus = await SpecialAccessService.getAccessStatus(user._id);
              return {
                id: user._id,
                email: user.email,
                role: user.role,
                organization: user.orgId ? user.orgId.name : null,
                hasSpecialAccess: accessStatus.hasAccess,
                privileges: accessStatus.privileges,
                description: accessStatus.description,
                enhancedLimits: accessStatus.enhancedLimits,
                createdAt: user.createdAt
              };
            } catch (error) {
              console.error(`Error getting access for user ${user._id}:`, error);
              return {
                id: user._id,
                email: user.email,
                role: user.role,
                organization: user.orgId ? user.orgId.name : null,
                hasSpecialAccess: false,
                error: 'Failed to load access status'
              };
            }
          })
        );

        // Filter users with special access if requested
        let filteredUsers = usersWithAccess;
        if (req.query.onlySpecialAccess === 'true') {
          filteredUsers = usersWithAccess.filter(u => u.hasSpecialAccess);
        }

        // Summary statistics
        const summary = {
          totalUsers: usersWithAccess.length,
          usersWithSpecialAccess: usersWithAccess.filter(u => u.hasSpecialAccess).length,
          privilegeBreakdown: {
            feeWaiver: usersWithAccess.filter(u => u.privileges?.feeWaiver).length,
            higherLimits: usersWithAccess.filter(u => u.privileges?.higherLimits).length,
            riskExemption: usersWithAccess.filter(u => u.privileges?.riskExemption).length,
            withdrawalFastTrack: usersWithAccess.filter(u => u.privileges?.withdrawalFastTrack).length,
            tradingVip: usersWithAccess.filter(u => u.privileges?.tradingVip).length,
            kyc_bypass: usersWithAccess.filter(u => u.privileges?.kyc_bypass).length
          }
        };

        res.json({
          success: true,
          users: filteredUsers,
          summary,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: filteredUsers.length
          }
        });
      }, 'list', 'user', null, 'Retrieved users with special access');
    } catch (error) {
      console.error('Error fetching users with special access:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch users' });
    }
  }
);

// Check specific privilege for user
router.get('/user/:userId/privilege/:privilegeType',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId, privilegeType } = req.params;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only check users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot access user outside organization' });
          }
        }

        let hasPrivilege = false;
        let privilegeSource = null;

        switch (privilegeType) {
          case 'kyc_bypass':
            hasPrivilege = await SpecialAccessService.canBypassKYC(userId);
            break;
          case 'withdrawal_fast_track':
            hasPrivilege = await SpecialAccessService.canFastTrackWithdrawal(userId);
            break;
          case 'risk_exemption':
            hasPrivilege = await SpecialAccessService.isRiskExempt(userId);
            break;
          default:
            const { privileges } = await SpecialAccessService.checkUserPrivileges(userId);
            hasPrivilege = privileges[privilegeType] || false;
        }

        res.json({
          success: true,
          userId,
          privilegeType,
          hasPrivilege,
          privilegeSource
        });
      }, 'check_privilege', 'user', userId, `Checked privilege '${req.params.privilegeType}' for user ${userId}`);
    } catch (error) {
      console.error('Error checking user privilege:', error);
      res.status(500).json({ success: false, message: 'Failed to check privilege' });
    }
  }
);

// Record privilege usage (for tracking and analytics)
router.post('/record-usage',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId, privilegeType, benefitAmountUSD = 0 } = req.body;

        if (!userId || !privilegeType) {
          return res.status(400).json({ 
            success: false, 
            message: 'userId and privilegeType are required' 
          });
        }

        const recorded = await SpecialAccessService.recordPrivilegeUsage(
          userId, 
          privilegeType, 
          parseFloat(benefitAmountUSD)
        );

        res.json({
          success: true,
          recorded,
          message: recorded ? 'Privilege usage recorded' : 'No applicable whitelist found'
        });
      }, 'record_usage', 'user', userId, `Recorded privilege usage: ${req.body.privilegeType}`, req.body);
    } catch (error) {
      console.error('Error recording privilege usage:', error);
      res.status(500).json({ success: false, message: 'Failed to record usage' });
    }
  }
);

module.exports = router;