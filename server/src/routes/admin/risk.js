const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../../middleware/auth');
const { requireRole, logAdminAction, adminRateLimit } = require('../../middleware/rbac');
const RiskPolicy = require('../../models/RiskPolicy');
const Whitelist = require('../../models/Whitelist');
const User = require('../../models/User');

const router = express.Router();

// Apply authentication and admin role requirement
router.use(authenticate);
router.use(requireRole(['super_admin', 'sub_admin']));

// Get all risk policies
router.get('/risk-policies',
  adminRateLimit(30, 15 * 60 * 1000),
  logAdminAction('view_risk_policies', 'risk_policy', 'system'),
  async (req, res) => {
    try {
      const { page = 1, limit = 20, search = '', scope } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } }
        ];
      }
      if (scope) {
        query.scope = scope;
      }

      const [policies, total] = await Promise.all([
        RiskPolicy.find(query)
          .populate('scopeRef', 'email name')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        RiskPolicy.countDocuments(query)
      ]);

      res.json({
        policies,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get risk policies error:', error);
      res.status(500).json({ message: 'Failed to fetch risk policies' });
    }
  }
);

// Create risk policy
router.post('/risk-policies',
  adminRateLimit(10, 60 * 60 * 1000),
  logAdminAction('create_risk_policy', 'risk_policy', 'system'),
  async (req, res) => {
    try {
      const {
        name,
        description,
        scope,
        scopeRef,
        enabled = true,
        caps,
        switches,
        riskParams
      } = req.body;

      // Validate scope reference if provided
      if (scopeRef && (scope === 'user' || scope === 'org')) {
        const refExists = await User.findById(scopeRef);
        if (!refExists) {
          return res.status(400).json({ message: 'Invalid scope reference' });
        }
      }

      const policy = new RiskPolicy({
        name,
        description,
        scope,
        scopeRef: scopeRef || null,
        enabled,
        caps: {
          maxLeverage: caps?.maxLeverage || 10,
          maxPositionUSD: caps?.maxPositionUSD || 10000,
          maxDailyLossUSD: caps?.maxDailyLossUSD || 1000,
          maxOpenOrders: caps?.maxOpenOrders || 10,
          maxDailyTrades: caps?.maxDailyTrades || 100,
          minOrderSizeUSD: caps?.minOrderSizeUSD || 10,
          ...caps
        },
        switches: {
          tradingPaused: switches?.tradingPaused || false,
          symbolsBlocked: switches?.symbolsBlocked || [],
          marketOrdersBlocked: switches?.marketOrdersBlocked || false,
          leverageDisabled: switches?.leverageDisabled || false,
          withdrawalsBlocked: switches?.withdrawalsBlocked || false,
          ...switches
        },
        riskParams: {
          slippageToleranceBps: riskParams?.slippageToleranceBps || 50,
          maxDrawdownPercent: riskParams?.maxDrawdownPercent || 20,
          coolingOffPeriodHours: riskParams?.coolingOffPeriodHours || 24,
          requireApprovalAboveUSD: riskParams?.requireApprovalAboveUSD || 10000,
          ...riskParams
        },
        createdBy: req.user.userId
      });

      await policy.save();

      res.status(201).json({
        message: 'Risk policy created successfully',
        policy
      });
    } catch (error) {
      console.error('Create risk policy error:', error);
      res.status(500).json({ message: 'Failed to create risk policy' });
    }
  }
);

// Update risk policy
router.put('/risk-policies/:id',
  adminRateLimit(20, 60 * 60 * 1000),
  logAdminAction('update_risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const policy = await RiskPolicy.findByIdAndUpdate(
        req.params.id,
        {
          ...req.body,
          updatedBy: req.user.userId,
          updatedAt: new Date()
        },
        { new: true }
      ).populate('scopeRef', 'email name');

      if (!policy) {
        return res.status(404).json({ message: 'Risk policy not found' });
      }

      res.json({
        message: 'Risk policy updated successfully',
        policy
      });
    } catch (error) {
      console.error('Update risk policy error:', error);
      res.status(500).json({ message: 'Failed to update risk policy' });
    }
  }
);

// Toggle risk policy status
router.patch('/risk-policies/:id',
  adminRateLimit(30, 60 * 60 * 1000),
  logAdminAction('toggle_risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const { enabled } = req.body;
      
      const policy = await RiskPolicy.findByIdAndUpdate(
        req.params.id,
        {
          enabled,
          updatedBy: req.user.userId,
          updatedAt: new Date()
        },
        { new: true }
      );

      if (!policy) {
        return res.status(404).json({ message: 'Risk policy not found' });
      }

      res.json({
        message: `Risk policy ${enabled ? 'enabled' : 'disabled'} successfully`,
        policy
      });
    } catch (error) {
      console.error('Toggle risk policy error:', error);
      res.status(500).json({ message: 'Failed to toggle risk policy status' });
    }
  }
);

// Delete risk policy
router.delete('/risk-policies/:id',
  adminRateLimit(10, 60 * 60 * 1000),
  logAdminAction('delete_risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const policy = await RiskPolicy.findByIdAndDelete(req.params.id);

      if (!policy) {
        return res.status(404).json({ message: 'Risk policy not found' });
      }

      res.json({ message: 'Risk policy deleted successfully' });
    } catch (error) {
      console.error('Delete risk policy error:', error);
      res.status(500).json({ message: 'Failed to delete risk policy' });
    }
  }
);

// Get whitelist entries
router.get('/whitelist',
  adminRateLimit(30, 15 * 60 * 1000),
  logAdminAction('view_whitelist', 'whitelist', 'system'),
  async (req, res) => {
    try {
      const { page = 1, limit = 20, search = '', subjectType } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      if (search) {
        // Search in populated fields will need to be handled differently
        query.$or = [
          { reason: { $regex: search, $options: 'i' } }
        ];
      }
      if (subjectType) {
        query.subjectType = subjectType;
      }

      const [entries, total] = await Promise.all([
        Whitelist.find(query)
          .populate('subjectId', 'email name')
          .populate('createdBy', 'email')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        Whitelist.countDocuments(query)
      ]);

      res.json({
        entries,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get whitelist error:', error);
      res.status(500).json({ message: 'Failed to fetch whitelist entries' });
    }
  }
);

// Create whitelist entry - restricted to super_admin only for security
router.post('/whitelist',
  requireRole(['super_admin']),
  adminRateLimit(10, 60 * 60 * 1000),
  logAdminAction('create_whitelist_entry', 'whitelist', 'system'),
  async (req, res) => {
    try {
      const {
        subjectType,
        subjectId,
        reason,
        flags,
        enhancedLimits,
        validUntil
      } = req.body;

      // Validate subject exists
      if (subjectType === 'user') {
        const user = await User.findById(subjectId);
        if (!user) {
          return res.status(400).json({ message: 'User not found' });
        }
      }

      const entry = new Whitelist({
        subjectType,
        subjectId,
        reason,
        flags: {
          feeWaiver: flags?.feeWaiver || false,
          higherLimits: flags?.higherLimits || false,
          riskExemption: flags?.riskExemption || false,
          withdrawalFastTrack: flags?.withdrawalFastTrack || false,
          tradingVip: flags?.tradingVip || false,
          kyc_bypass: flags?.kyc_bypass || false,
          ...flags
        },
        enhancedLimits: {
          maxLeverage: enhancedLimits?.maxLeverage || 50,
          maxPositionUSD: enhancedLimits?.maxPositionUSD || 100000,
          maxDailyVolumeUSD: enhancedLimits?.maxDailyVolumeUSD || 500000,
          maxWithdrawalDaily: enhancedLimits?.maxWithdrawalDaily || 50000,
          maxOpenOrders: enhancedLimits?.maxOpenOrders || 50,
          ...enhancedLimits
        },
        validUntil: validUntil ? new Date(validUntil) : null,
        isActive: true,
        createdBy: req.user.userId
      });

      await entry.save();
      await entry.populate('subjectId', 'email name');

      res.status(201).json({
        message: 'Whitelist entry created successfully',
        entry
      });
    } catch (error) {
      console.error('Create whitelist entry error:', error);
      res.status(500).json({ message: 'Failed to create whitelist entry' });
    }
  }
);

// Update whitelist entry
router.put('/whitelist/:id',
  adminRateLimit(20, 60 * 60 * 1000),
  logAdminAction('update_whitelist_entry', 'whitelist'),
  async (req, res) => {
    try {
      const entry = await Whitelist.findByIdAndUpdate(
        req.params.id,
        {
          ...req.body,
          updatedBy: req.user.userId,
          updatedAt: new Date()
        },
        { new: true }
      ).populate('subjectId', 'email name');

      if (!entry) {
        return res.status(404).json({ message: 'Whitelist entry not found' });
      }

      res.json({
        message: 'Whitelist entry updated successfully',
        entry
      });
    } catch (error) {
      console.error('Update whitelist entry error:', error);
      res.status(500).json({ message: 'Failed to update whitelist entry' });
    }
  }
);

// Delete whitelist entry
router.delete('/whitelist/:id',
  adminRateLimit(10, 60 * 60 * 1000),
  logAdminAction('delete_whitelist_entry', 'whitelist'),
  async (req, res) => {
    try {
      const entry = await Whitelist.findByIdAndDelete(req.params.id);

      if (!entry) {
        return res.status(404).json({ message: 'Whitelist entry not found' });
      }

      res.json({ message: 'Whitelist entry deleted successfully' });
    } catch (error) {
      console.error('Delete whitelist entry error:', error);
      res.status(500).json({ message: 'Failed to delete whitelist entry' });
    }
  }
);

// Get risk alerts
router.get('/alerts',
  adminRateLimit(30, 15 * 60 * 1000),
  async (req, res) => {
    try {
      // This would typically come from a risk monitoring system
      // For now, we'll return mock data
      const alerts = [
        {
          id: '1',
          type: 'high_volume_trading',
          severity: 'high',
          user: 'user@example.com',
          message: 'User exceeded daily trading volume limit',
          timestamp: new Date(Date.now() - 30 * 60 * 1000),
          resolved: false
        },
        {
          id: '2',
          type: 'suspicious_withdrawal',
          severity: 'critical',
          user: 'trader@example.com',
          message: 'Large withdrawal to unverified address',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
          resolved: false
        },
        {
          id: '3',
          type: 'rapid_trading',
          severity: 'medium',
          user: 'active@example.com',
          message: 'Rapid successive trades detected',
          timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000),
          resolved: true
        }
      ];

      res.json({ alerts });
    } catch (error) {
      console.error('Get risk alerts error:', error);
      res.status(500).json({ message: 'Failed to fetch risk alerts' });
    }
  }
);

// Resolve risk alert
router.patch('/alerts/:id/resolve',
  adminRateLimit(20, 60 * 60 * 1000),
  logAdminAction('resolve_risk_alert', 'risk_alert'),
  async (req, res) => {
    try {
      // In a real implementation, this would update the alert in the database
      res.json({ message: 'Risk alert resolved successfully' });
    } catch (error) {
      console.error('Resolve risk alert error:', error);
      res.status(500).json({ message: 'Failed to resolve risk alert' });
    }
  }
);

// Get risk statistics
router.get('/statistics',
  adminRateLimit(20, 15 * 60 * 1000),
  logAdminAction('view_risk_statistics', 'risk', 'system'),
  async (req, res) => {
    try {
      const { period = '30d' } = req.query;

      const now = new Date();
      let startDate;
      switch (period) {
        case '7d':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case '30d':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case '90d':
          startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        default:
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }

      const [
        activePolicies,
        whitelistEntries,
        recentAlerts
      ] = await Promise.all([
        RiskPolicy.countDocuments({ enabled: true }),
        Whitelist.countDocuments({ isActive: true }),
        // Mock alert count - in real implementation would come from monitoring system
        Promise.resolve(3)
      ]);

      const statistics = {
        overview: {
          activePolicies,
          whitelistEntries,
          pendingAlerts: recentAlerts,
          resolvedAlertsToday: 7 // Mock data
        },
        trends: {
          alertsThisWeek: [2, 3, 1, 4, 2, 1, 3],
          policyChanges: [1, 0, 2, 1, 0, 1, 0],
          whitelistChanges: [0, 1, 0, 0, 2, 1, 1]
        },
        riskLevels: {
          low: 85,
          medium: 12,
          high: 3,
          critical: 0
        }
      };

      res.json(statistics);
    } catch (error) {
      console.error('Get risk statistics error:', error);
      res.status(500).json({ message: 'Failed to fetch risk statistics' });
    }
  }
);

// Get risk alerts
router.get('/risk-alerts',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 20, 
        severity = 'all',
        resolved = 'all' 
      } = req.query;
      
      const skip = (page - 1) * limit;
      
      // Build query for risk alerts (this would typically come from a RiskAlert model)
      let query = {};
      
      if (severity !== 'all') {
        query.severity = severity;
      }
      
      if (resolved !== 'all') {
        query.resolved = resolved === 'true';
      }
      
      // For now, return empty array since we don't have real risk alert data
      // In production, this would query a RiskAlert model
      const alerts = [];
      const total = 0;
      
      res.json({
        alerts,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get risk alerts error:', error);
      res.status(500).json({ message: 'Failed to fetch risk alerts' });
    }
  }
);

module.exports = router;