const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole, adminRateLimit } = require('../middleware/rbac');
const AdminActionLog = require('../models/AdminActionLog');

const router = express.Router();

// Apply authentication and rate limiting
router.use(authenticate);
router.use(adminRateLimit(50, 15 * 60 * 1000)); // 50 requests per 15 minutes

// Get admin action logs
router.get('/',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 50, 
        category, 
        severity, 
        startDate, 
        endDate, 
        actorId, 
        search 
      } = req.query;

      const options = {
        limit: Math.min(parseInt(limit), 100), // Max 100 per page
        skip: (parseInt(page) - 1) * parseInt(limit),
        category,
        severity,
        startDate,
        endDate,
        actorId,
        searchText: search
      };

      // Sub-admins can only see their own actions unless they have special permission
      if (req.user.role === 'sub_admin' && !actorId) {
        options.actorId = req.user._id;
      }

      const actions = await AdminActionLog.complianceSearch(options);
      
      // Get total count for pagination
      let countQuery = { 'complianceFlags.audit': true };
      if (options.category) countQuery.category = options.category;
      if (options.severity) countQuery['impact.severity'] = options.severity;
      if (options.actorId) countQuery.actorId = options.actorId;
      if (options.startDate || options.endDate) {
        countQuery.createdAt = {};
        if (options.startDate) countQuery.createdAt.$gte = new Date(options.startDate);
        if (options.endDate) countQuery.createdAt.$lte = new Date(options.endDate);
      }

      const total = await AdminActionLog.countDocuments(countQuery);

      res.json({
        success: true,
        actions,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / parseInt(limit))
        }
      });
    } catch (error) {
      console.error('Get admin actions error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch admin actions' 
      });
    }
  }
);

// Get actions by specific actor
router.get('/actor/:actorId',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { actorId } = req.params;
      const { page = 1, limit = 50, category, severity } = req.query;

      // Sub-admins can only view their own actions or actions in their org
      if (req.user.role === 'sub_admin' && actorId !== req.user._id.toString()) {
        // Check if the actor is in the same organization
        const User = require('../models/User');
        const Organization = require('../models/Organization');
        
        const targetUser = await User.findById(actorId);
        if (!targetUser) {
          return res.status(404).json({ 
            success: false, 
            message: 'User not found' 
          });
        }

        // Check if sub-admin owns the organization that the target user belongs to
        if (targetUser.orgId) {
          const org = await Organization.findOne({ _id: targetUser.orgId, ownerId: req.user._id });
          if (!org) {
            return res.status(403).json({ 
              success: false, 
              message: 'You can only view actions from users in your organization' 
            });
          }
        } else {
          return res.status(403).json({ 
            success: false, 
            message: 'You can only view your own actions' 
          });
        }
      }

      const options = {
        limit: Math.min(parseInt(limit), 100),
        skip: (parseInt(page) - 1) * parseInt(limit),
        category,
        severity
      };

      const actions = await AdminActionLog.getActionsByActor(actorId, options);
      
      res.json({
        success: true,
        actions,
        actorId
      });
    } catch (error) {
      console.error('Get actions by actor error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch actions by actor' 
      });
    }
  }
);

// Get actions by target
router.get('/target/:targetType/:targetId',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { targetType, targetId } = req.params;
      const { page = 1, limit = 50 } = req.query;

      const options = {
        limit: Math.min(parseInt(limit), 100),
        skip: (parseInt(page) - 1) * parseInt(limit)
      };

      const actions = await AdminActionLog.getActionsByTarget(targetType, targetId, options);
      
      res.json({
        success: true,
        actions,
        targetType,
        targetId
      });
    } catch (error) {
      console.error('Get actions by target error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch actions by target' 
      });
    }
  }
);

// Get admin action statistics
router.get('/stats',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { days = 30 } = req.query;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days));

      let matchQuery = { 
        createdAt: { $gte: startDate },
        'complianceFlags.audit': true 
      };

      // Sub-admins only see their own stats
      if (req.user.role === 'sub_admin') {
        matchQuery.actorId = req.user._id;
      }

      const [stats] = await AdminActionLog.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            totalActions: { $sum: 1 },
            successfulActions: { 
              $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } 
            },
            failedActions: { 
              $sum: { $cond: [{ $eq: ['$status', 'failure'] }, 1, 0] } 
            },
            criticalActions: { 
              $sum: { $cond: [{ $eq: ['$impact.severity', 'critical'] }, 1, 0] } 
            },
            highSeverityActions: { 
              $sum: { $cond: [{ $eq: ['$impact.severity', 'high'] }, 1, 0] } 
            },
            categoryCounts: {
              $push: '$category'
            }
          }
        }
      ]);

      // Count actions by category
      let categoryStats = {};
      if (stats && stats.categoryCounts) {
        stats.categoryCounts.forEach(category => {
          categoryStats[category] = (categoryStats[category] || 0) + 1;
        });
      }

      // Get daily action counts for the chart
      const dailyStats = await AdminActionLog.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' }
            },
            count: { $sum: 1 },
            successCount: { 
              $sum: { $cond: [{ $eq: ['$status', 'success'] }, 1, 0] } 
            }
          }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
      ]);

      res.json({
        success: true,
        stats: {
          period: `${days} days`,
          summary: stats || {
            totalActions: 0,
            successfulActions: 0,
            failedActions: 0,
            criticalActions: 0,
            highSeverityActions: 0
          },
          categoryBreakdown: categoryStats,
          dailyActivity: dailyStats
        }
      });
    } catch (error) {
      console.error('Get admin action stats error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch admin action statistics' 
      });
    }
  }
);

// Export admin action logs (super admin only)
router.get('/export',
  requireRole(['super_admin']),
  async (req, res) => {
    try {
      const { format = 'json', startDate, endDate, category, severity } = req.query;
      
      let query = { 'complianceFlags.audit': true };
      
      if (startDate || endDate) {
        query.createdAt = {};
        if (startDate) query.createdAt.$gte = new Date(startDate);
        if (endDate) query.createdAt.$lte = new Date(endDate);
      }
      if (category) query.category = category;
      if (severity) query['impact.severity'] = severity;

      const actions = await AdminActionLog.find(query)
        .populate('actorId', 'email role')
        .sort({ createdAt: -1 })
        .limit(10000) // Limit to prevent memory issues
        .lean();

      if (format === 'csv') {
        // Convert to CSV format
        const csv = [
          'Date,Actor,Role,Action,Category,Target,Status,Severity,Description'
        ];
        
        actions.forEach(action => {
          csv.push([
            action.createdAt.toISOString(),
            action.actorEmail,
            action.actorRole,
            action.action,
            action.category,
            `${action.targetType}:${action.targetIdentifier || action.targetId}`,
            action.status,
            action.impact.severity,
            `"${action.description.replace(/"/g, '""')}"`
          ].join(','));
        });

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename=admin_actions_export.csv');
        res.send(csv.join('\n'));
      } else {
        // JSON format
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', 'attachment; filename=admin_actions_export.json');
        res.json({
          exportDate: new Date().toISOString(),
          totalRecords: actions.length,
          filters: { startDate, endDate, category, severity },
          actions
        });
      }
    } catch (error) {
      console.error('Export admin actions error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to export admin actions' 
      });
    }
  }
);

module.exports = router;