const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../../middleware/auth');
const { requireRole, logAdminAction, adminRateLimit } = require('../../middleware/rbac');
const Transaction = require('../../models/Transaction');
const User = require('../../models/User');

const router = express.Router();

// Apply authentication and admin role requirement
router.use(authenticate);
router.use(requireRole(['super_admin', 'sub_admin']));

// Get revenue data
router.get('/revenue',
  adminRateLimit(),
  async (req, res) => {
    try {
      const { period = '30d' } = req.query;
      
      // Calculate date range based on period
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
      
      // Aggregate revenue data from transactions
      const revenueData = await Transaction.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
            type: { $in: ['trading_fee', 'withdrawal_fee', 'subscription_fee'] },
            status: 'completed'
          }
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$feeAmount' },
            tradingFees: {
              $sum: {
                $cond: [{ $eq: ['$type', 'trading_fee'] }, '$feeAmount', 0]
              }
            },
            withdrawalFees: {
              $sum: {
                $cond: [{ $eq: ['$type', 'withdrawal_fee'] }, '$feeAmount', 0]
              }
            },
            subscriptionFees: {
              $sum: {
                $cond: [{ $eq: ['$type', 'subscription_fee'] }, '$feeAmount', 0]
              }
            }
          }
        }
      ]);
      
      // Generate daily revenue data
      const dailyRevenue = await Transaction.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
            type: { $in: ['trading_fee', 'withdrawal_fee', 'subscription_fee'] },
            status: 'completed'
          }
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' }
            },
            revenue: { $sum: '$feeAmount' },
            tradingFees: {
              $sum: {
                $cond: [{ $eq: ['$type', 'trading_fee'] }, '$feeAmount', 0]
              }
            },
            withdrawalFees: {
              $sum: {
                $cond: [{ $eq: ['$type', 'withdrawal_fee'] }, '$feeAmount', 0]
              }
            },
            subscriptionFees: {
              $sum: {
                $cond: [{ $eq: ['$type', 'subscription_fee'] }, '$feeAmount', 0]
              }
            }
          }
        },
        { $sort: { _id: 1 } }
      ]);
      
      const overview = revenueData[0] || {
        totalRevenue: 0,
        tradingFees: 0,
        withdrawalFees: 0,
        subscriptionFees: 0
      };
      
      // Calculate growth (simplified - compare with previous period)
      overview.growth = 0; // Would need historical comparison
      overview.otherRevenue = overview.totalRevenue - overview.tradingFees - overview.withdrawalFees - overview.subscriptionFees;
      
      res.json({
        overview,
        daily: dailyRevenue.map(item => ({
          date: new Date(item._id),
          revenue: item.revenue,
          tradingFees: item.tradingFees,
          withdrawalFees: item.withdrawalFees,
          subscriptionFees: item.subscriptionFees
        })),
        byCategory: [
          { 
            category: 'Trading Fees', 
            amount: overview.tradingFees, 
            percentage: overview.totalRevenue > 0 ? (overview.tradingFees / overview.totalRevenue * 100) : 0,
            change: 0 
          },
          { 
            category: 'Withdrawal Fees', 
            amount: overview.withdrawalFees, 
            percentage: overview.totalRevenue > 0 ? (overview.withdrawalFees / overview.totalRevenue * 100) : 0,
            change: 0 
          },
          { 
            category: 'Subscription Fees', 
            amount: overview.subscriptionFees, 
            percentage: overview.totalRevenue > 0 ? (overview.subscriptionFees / overview.totalRevenue * 100) : 0,
            change: 0 
          }
        ]
      });
    } catch (error) {
      console.error('Get revenue data error:', error);
      res.status(500).json({ message: 'Failed to fetch revenue data' });
    }
  }
);

// Get fee structure data
router.get('/fees',
  adminRateLimit(),
  async (req, res) => {
    try {
      const { period = '30d' } = req.query;
      
      // Calculate date range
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
      
      // Get fee data from transactions
      const feeData = await Transaction.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
            type: { $in: ['trading_fee', 'withdrawal_fee'] },
            status: 'completed'
          }
        },
        {
          $group: {
            _id: '$type',
            totalVolume: { $sum: '$amount' },
            totalRevenue: { $sum: '$feeAmount' },
            count: { $sum: 1 }
          }
        }
      ]);
      
      // Format fee structure data
      const structure = [
        {
          type: 'Spot Trading',
          rate: '0.1%',
          volume: feeData.find(f => f._id === 'trading_fee')?.totalVolume || 0,
          revenue: feeData.find(f => f._id === 'trading_fee')?.totalRevenue || 0
        },
        {
          type: 'Withdrawal',
          rate: 'Variable',
          volume: feeData.find(f => f._id === 'withdrawal_fee')?.totalVolume || 0,
          revenue: feeData.find(f => f._id === 'withdrawal_fee')?.totalRevenue || 0
        }
      ];
      
      res.json({
        structure,
        performance: {
          totalRevenue: feeData.reduce((sum, item) => sum + item.totalRevenue, 0),
          totalTransactions: feeData.reduce((sum, item) => sum + item.count, 0),
          averageFeePerTransaction: feeData.length > 0 ? 
            feeData.reduce((sum, item) => sum + item.totalRevenue, 0) / feeData.reduce((sum, item) => sum + item.count, 0) : 0
        }
      });
    } catch (error) {
      console.error('Get fee data error:', error);
      res.status(500).json({ message: 'Failed to fetch fee data' });
    }
  }
);

// Get financial reports
router.get('/reports',
  adminRateLimit(),
  logAdminAction('view_financial_reports', 'report'),
  async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 20, 
        period = '30d',
        type = 'all' 
      } = req.query;
      
      const skip = (page - 1) * limit;
      
      // For now, return empty reports array
      // In production, this would query a Reports model with generated financial reports
      const reports = [];
      const total = 0;
      
      res.json({
        reports,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        },
        summary: {
          totalReports: total,
          pendingReports: 0,
          completedReports: 0
        }
      });
    } catch (error) {
      console.error('Get financial reports error:', error);
      res.status(500).json({ message: 'Failed to fetch financial reports' });
    }
  }
);

module.exports = router;