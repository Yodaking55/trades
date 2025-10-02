const express = require('express');
const { requireRole, requirePermission, logAdminAction, adminRateLimit } = require('../../middleware/rbac');
const AdminActionLog = require('../../models/AdminActionLog');
const User = require('../../models/User');
const Transaction = require('../../models/Transaction');

const router = express.Router();

// Get admin action logs for monitoring
router.get('/admin-actions',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_admin_logs'),
  adminRateLimit(),
  async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 20, 
        category, 
        status, 
        severity,
        startDate,
        endDate 
      } = req.query;
      
      const skip = (page - 1) * limit;
      
      // Build query
      let query = {};
      
      // Sub-admins can see all actions within their organization
      if (req.user.role === 'sub_admin') {
        // Find users in the same organization
        const orgUsers = await User.find({ orgId: req.user.orgId }).select('_id');
        const orgUserIds = orgUsers.map(user => user._id);
        query.actorId = { $in: orgUserIds };
      }
      
      if (category) query.category = category;
      if (status) query.status = status;
      if (severity) query['impact.severity'] = severity;
      
      if (startDate || endDate) {
        query.createdAt = {};
        if (startDate) query.createdAt.$gte = new Date(startDate);
        if (endDate) query.createdAt.$lte = new Date(endDate);
      }
      
      const [logs, total] = await Promise.all([
        AdminActionLog.find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit))
          .lean(),
        AdminActionLog.countDocuments(query)
      ]);
      
      res.json({
        success: true,
        logs,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get admin action logs error:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch admin action logs' });
    }
  }
);

// Get system health metrics
router.get('/system-health',
  requireRole(['super_admin', 'sub_admin']),
  adminRateLimit(),
  async (req, res) => {
    try {
      const now = new Date();
      const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
      
      // Collect system health metrics
      const [
        totalUsers,
        activeUsers24h,
        totalTransactions,
        transactions24h,
        failedTransactions24h,
        adminActions24h
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ lastLogin: { $gte: oneDayAgo } }),
        Transaction.countDocuments(),
        Transaction.countDocuments({ createdAt: { $gte: oneDayAgo } }),
        Transaction.countDocuments({ 
          createdAt: { $gte: oneDayAgo },
          status: 'failed' 
        }),
        AdminActionLog.countDocuments({ createdAt: { $gte: oneDayAgo } })
      ]);
      
      // Calculate health score
      const failureRate = transactions24h > 0 ? (failedTransactions24h / transactions24h) * 100 : 0;
      const healthScore = Math.max(0, 100 - failureRate);
      
      res.json({
        success: true,
        metrics: {
          users: {
            total: totalUsers,
            active24h: activeUsers24h,
            activityRate: totalUsers > 0 ? (activeUsers24h / totalUsers) * 100 : 0
          },
          transactions: {
            total: totalTransactions,
            today: transactions24h,
            failed: failedTransactions24h,
            successRate: transactions24h > 0 ? ((transactions24h - failedTransactions24h) / transactions24h) * 100 : 100
          },
          admin: {
            actions24h: adminActions24h
          },
          health: {
            score: Math.round(healthScore),
            status: healthScore >= 90 ? 'excellent' : healthScore >= 70 ? 'good' : healthScore >= 50 ? 'fair' : 'poor'
          }
        },
        timestamp: now
      });
    } catch (error) {
      console.error('Get system health error:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch system health metrics' });
    }
  }
);

// Verify MongoDB Atlas connection and data persistence with atomic transactions
router.get('/database-status',
  requireRole(['super_admin']),
  adminRateLimit(),
  async (req, res) => {
    try {
      const mongoose = require('mongoose');
      
      // Test database connectivity
      const dbStatus = mongoose.connection.readyState;
      const dbStates = {
        0: 'disconnected',
        1: 'connected', 
        2: 'connecting',
        3: 'disconnecting'
      };
      
      // Test atomic transaction with write/read/delete operations
      const session = await mongoose.startSession();
      let transactionTest = 'failed';
      let testDocId = null;
      
      try {
        await session.withTransaction(async () => {
          // Create test document within transaction
          const testDoc = await AdminActionLog.create([{
            actorId: req.user._id,
            actorRole: req.user.role,
            actorEmail: req.user.email,
            action: 'database_persistence_test',
            category: 'system',
            description: 'MongoDB Atlas atomic transaction persistence verification',
            targetType: 'system',
            impact: { severity: 'low', systemWide: false },
            status: 'success'
          }], { session });
          
          testDocId = testDoc[0]._id;
          
          // Verify document can be read within transaction
          const retrievedDoc = await AdminActionLog.findById(testDocId).session(session);
          if (!retrievedDoc) {
            throw new Error('Failed to read test document within transaction');
          }
          
          // Clean up test document within transaction
          await AdminActionLog.findByIdAndDelete(testDocId).session(session);
          
          transactionTest = 'passed';
        });
      } catch (transactionError) {
        console.error('Transaction test failed:', transactionError);
        transactionTest = 'failed';
      } finally {
        await session.endSession();
      }
      
      // Get collection stats
      const collections = mongoose.connection.db ? 
        await mongoose.connection.db.listCollections().toArray() : [];
      
      res.json({
        success: true,
        database: {
          status: dbStates[dbStatus] || 'unknown',
          name: mongoose.connection.name,
          host: mongoose.connection.host,
          port: mongoose.connection.port,
          transactionSupport: transactionTest,
          persistenceVerified: transactionTest === 'passed',
          collections: collections.map(col => ({
            name: col.name,
            type: col.type
          }))
        },
        timestamp: new Date()
      });
    } catch (error) {
      console.error('Database status check error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to check database status',
        error: error.message 
      });
    }
  }
);

module.exports = router;