const express = require('express');
const { requireRole, requirePermission, logAdminAction } = require('../middleware/rbac');
const { adminRateLimit } = require('../middleware/rbac');
const { authenticate } = require('../middleware/auth');
const { TradeLimitsService } = require('../middleware/tradeLimits');
const RiskPolicy = require('../models/RiskPolicy');
const User = require('../models/User');
const router = express.Router();

// Get user's current trade limits
router.get('/user/:userId',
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

        const tradeLimits = await TradeLimitsService.getUserTradeLimits(userId);

        res.json({
          success: true,
          userId,
          tradeLimits
        });
      }, 'view', 'user', userId, `Retrieved trade limits for user ${userId}`);
    } catch (error) {
      console.error('Error fetching user trade limits:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch trade limits' });
    }
  }
);

// Get current user's trade limits (for frontend display)
router.get('/my-limits',
  authenticate,
  async (req, res) => {
    try {
      const tradeLimits = await TradeLimitsService.getUserTradeLimits(req.user.userId);

      res.json({
        success: true,
        tradeLimits
      });
    } catch (error) {
      console.error('Error fetching user trade limits:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch trade limits' });
    }
  }
);

// Test trade limit for a potential order (without placing it)
router.post('/test-order',
  authenticate,
  async (req, res) => {
    try {
      const { quantity, price, side, tradingMode = 'spot', leverage = 1 } = req.body;

      if (!quantity || !price || !side) {
        return res.status(400).json({ 
          success: false, 
          message: 'Missing required fields: quantity, price, side' 
        });
      }

      const orderParams = {
        quantity: parseFloat(quantity),
        price: parseFloat(price),
        side,
        tradingMode,
        leverage: parseFloat(leverage)
      };

      const limitCheck = await TradeLimitsService.checkTradeLimit(req.user.userId, orderParams);

      res.json({
        success: true,
        orderAllowed: limitCheck.allowed,
        reason: limitCheck.reason || null,
        limits: limitCheck.limits,
        orderParams
      });
    } catch (error) {
      console.error('Error testing trade limits:', error);
      res.status(500).json({ success: false, message: 'Failed to test trade limits' });
    }
  }
);

// Get trade limits summary for admin dashboard
router.get('/summary',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        let userQuery = {};
        
        // Sub-admins can only see users in their organization
        if (req.user.role === 'sub_admin') {
          userQuery.orgId = req.user.orgId;
        }

        const users = await User.find(userQuery).select('_id email role orgId').limit(100);
        
        const limitsData = await Promise.all(
          users.map(async (user) => {
            try {
              const limits = await TradeLimitsService.getUserTradeLimits(user._id);
              return {
                userId: user._id,
                email: user.email,
                role: user.role,
                limits: limits.limits,
                usage: limits.usage,
                policiesCount: limits.policies.length,
                whitelistActive: limits.whitelistActive
              };
            } catch (error) {
              console.error(`Error getting limits for user ${user._id}:`, error);
              return {
                userId: user._id,
                email: user.email,
                role: user.role,
                error: 'Failed to load limits'
              };
            }
          })
        );

        // Calculate summary statistics
        const summary = {
          totalUsers: limitsData.length,
          usersWithWhitelist: limitsData.filter(u => u.whitelistActive).length,
          averageDailyVolume: limitsData.reduce((sum, u) => sum + (u.usage?.dailyVolume || 0), 0) / limitsData.length,
          totalOpenOrders: limitsData.reduce((sum, u) => sum + (u.usage?.openOrders || 0), 0),
          usersNearLimits: limitsData.filter(u => {
            if (!u.limits || !u.usage) return false;
            const volumeRatio = u.usage.dailyVolume / u.limits.maxDailyVolumeUSD;
            const ordersRatio = u.usage.openOrders / u.limits.maxOpenOrders;
            return volumeRatio > 0.8 || ordersRatio > 0.8;
          }).length
        };

        res.json({
          success: true,
          summary,
          users: limitsData
        });
      }, 'view', 'system', null, 'Retrieved trade limits summary');
    } catch (error) {
      console.error('Error fetching trade limits summary:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch trade limits summary' });
    }
  }
);

// Get risk policies that affect trade limits
router.get('/policies',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_risk_policies'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        let query = { isActive: true };
        
        // Sub-admins can only see global policies and their organization's policies
        if (req.user.role === 'sub_admin') {
          query.$or = [
            { scope: 'global' },
            { scope: 'organization', targetId: req.user.orgId }
          ];
        }

        const policies = await RiskPolicy.find(query)
          .populate('targetId', 'name email')
          .sort({ scope: 1, createdAt: -1 });

        const formattedPolicies = policies.map(policy => ({
          id: policy._id,
          name: policy.name,
          scope: policy.scope,
          target: policy.targetId ? {
            id: policy.targetId._id,
            name: policy.targetId.name || policy.targetId.email
          } : null,
          controls: policy.controls,
          isActive: policy.isActive,
          createdAt: policy.createdAt,
          updatedAt: policy.updatedAt
        }));

        res.json({
          success: true,
          policies: formattedPolicies
        });
      }, 'list', 'risk_policy', null, 'Retrieved trade limit policies');
    } catch (error) {
      console.error('Error fetching trade limit policies:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch policies' });
    }
  }
);

// Create or update trade limit policy
router.post('/policies',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_risk_policies'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { 
          name, 
          scope, 
          targetId, 
          controls,
          description = '',
          isActive = true 
        } = req.body;

        // Validate required fields
        if (!name || !scope || !controls) {
          return res.status(400).json({ 
            success: false, 
            message: 'Missing required fields: name, scope, controls' 
          });
        }

        // Sub-admins can only create organization-scoped policies for their org
        if (req.user.role === 'sub_admin') {
          if (scope !== 'organization' || targetId !== req.user.orgId.toString()) {
            return res.status(403).json({ 
              success: false, 
              message: 'Sub-admins can only create policies for their organization' 
            });
          }
        }

        const policy = new RiskPolicy({
          name,
          scope,
          targetId: targetId || null,
          controls,
          description,
          isActive,
          createdBy: req.user._id,
          updatedBy: req.user._id
        });

        await policy.save();

        res.json({
          success: true,
          message: 'Trade limit policy created successfully',
          policy: {
            id: policy._id,
            name: policy.name,
            scope: policy.scope,
            controls: policy.controls,
            isActive: policy.isActive
          }
        });
      }, 'create', 'risk_policy', null, `Created trade limit policy: ${req.body.name}`, req.body);
    } catch (error) {
      console.error('Error creating trade limit policy:', error);
      res.status(500).json({ success: false, message: 'Failed to create policy' });
    }
  }
);

// Update trade limit policy
router.put('/policies/:policyId',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_risk_policies'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { policyId } = req.params;
        const updates = req.body;

        const policy = await RiskPolicy.findById(policyId);
        if (!policy) {
          return res.status(404).json({ success: false, message: 'Policy not found' });
        }

        // Sub-admins can only update policies they own or organization policies
        if (req.user.role === 'sub_admin') {
          if (policy.scope !== 'organization' || policy.targetId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ 
              success: false, 
              message: 'Cannot update policy outside your organization' 
            });
          }
        }

        // Update policy
        Object.assign(policy, updates);
        policy.updatedBy = req.user._id;
        policy.updatedAt = new Date();
        
        await policy.save();

        res.json({
          success: true,
          message: 'Trade limit policy updated successfully',
          policy: {
            id: policy._id,
            name: policy.name,
            scope: policy.scope,
            controls: policy.controls,
            isActive: policy.isActive
          }
        });
      }, 'update', 'risk_policy', policyId, `Updated trade limit policy: ${policyId}`, req.body);
    } catch (error) {
      console.error('Error updating trade limit policy:', error);
      res.status(500).json({ success: false, message: 'Failed to update policy' });
    }
  }
);

module.exports = router;