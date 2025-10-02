const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth');
const User = require('../models/User');
const Profile = require('../models/Profile');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const Order = require('../models/Order');
const Trade = require('../models/Trade');
const Quote = require('../models/Quote');
const mongoose = require('mongoose');

const router = express.Router();

// All admin routes require authentication and admin privileges
router.use(authenticate, requireAdmin);

// Enhanced Dashboard statistics with comprehensive analytics
router.get('/dashboard', async (req, res) => {
  try {
    const now = new Date();
    const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const oneMonthAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

    // Basic counts and totals
    const [
      totalUsers,
      activeUsersLast24h,
      activeUsersLastWeek,
      newUsersToday,
      newUsersThisWeek,
      totalTrades,
      tradesLast24h,
      totalVolume,
      volumeLast24h,
      pendingWithdrawals,
      completedWithdrawalsToday,
      activeOrders,
      totalDeposits,
      depositsLast24h
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ lastLogin: { $gte: oneDayAgo } }),
      User.countDocuments({ lastLogin: { $gte: oneWeekAgo } }),
      User.countDocuments({ createdAt: { $gte: oneDayAgo } }),
      User.countDocuments({ createdAt: { $gte: oneWeekAgo } }),
      Trade.countDocuments(),
      Trade.countDocuments({ createdAt: { $gte: oneDayAgo } }),
      Trade.aggregate([
        { $group: { _id: null, total: { $sum: '$totalValue' } } }
      ]),
      Trade.aggregate([
        { $match: { createdAt: { $gte: oneDayAgo } } },
        { $group: { _id: null, total: { $sum: '$totalValue' } } }
      ]),
      Transaction.countDocuments({ type: 'withdrawal', status: 'pending' }),
      Transaction.countDocuments({ 
        type: 'withdrawal', 
        status: 'completed', 
        completedAt: { $gte: oneDayAgo } 
      }),
      Order.countDocuments({ status: { $in: ['pending', 'partially_filled'] } }),
      Transaction.aggregate([
        { $match: { type: 'deposit', status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]),
      Transaction.aggregate([
        { $match: { 
          type: 'deposit', 
          status: 'completed',
          completedAt: { $gte: oneDayAgo }
        }},
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ])
    ]);

    // Trading performance analytics
    const [tradingAnalytics, userEngagementStats, revenueAnalytics] = await Promise.all([
      // Trading performance
      Trade.aggregate([
        {
          $group: {
            _id: '$outcome',
            count: { $sum: 1 },
            totalValue: { $sum: '$totalValue' },
            totalPnL: { $sum: '$pnl' }
          }
        }
      ]),
      
      // User engagement by role
      User.aggregate([
        {
          $group: {
            _id: '$role',
            count: { $sum: 1 },
            verified: { 
              $sum: { $cond: [{ $eq: ['$isVerified', true] }, 1, 0] }
            },
            suspended: { 
              $sum: { $cond: [{ $eq: ['$isSuspended', true] }, 1, 0] }
            }
          }
        }
      ]),

      // Revenue from fees
      Transaction.aggregate([
        { $match: { type: 'trade', fee: { $gt: 0 } } },
        {
          $group: {
            _id: null,
            totalFees: { $sum: '$fee' },
            feeTransactions: { $sum: 1 }
          }
        }
      ])
    ]);

    // Recent activity trends (last 7 days)
    const dailyStats = await Trade.aggregate([
      {
        $match: {
          createdAt: { $gte: oneWeekAgo }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }
          },
          trades: { $sum: 1 },
          volume: { $sum: '$totalValue' },
          winners: { 
            $sum: { $cond: [{ $eq: ['$outcome', 'win'] }, 1, 0] }
          },
          losers: { 
            $sum: { $cond: [{ $eq: ['$outcome', 'loss'] }, 1, 0] }
          }
        }
      },
      { $sort: { '_id.date': 1 } }
    ]);

    // KYC Status breakdown
    const kycStats = await User.aggregate([
      {
        $lookup: {
          from: 'profiles',
          localField: '_id',
          foreignField: 'userId',
          as: 'profile'
        }
      },
      { $unwind: { path: '$profile', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$profile.kycStatus',
          count: { $sum: 1 }
        }
      }
    ]);

    const stats = {
      // User Metrics
      users: {
        total: totalUsers,
        activeLastDay: activeUsersLast24h,
        activeLastWeek: activeUsersLastWeek,
        newToday: newUsersToday,
        newThisWeek: newUsersThisWeek,
        retentionRate: totalUsers > 0 ? ((activeUsersLastWeek / totalUsers) * 100).toFixed(2) : 0,
        byRole: userEngagementStats.reduce((acc, stat) => {
          acc[stat._id] = {
            total: stat.count,
            verified: stat.verified,
            suspended: stat.suspended,
            verificationRate: stat.count > 0 ? ((stat.verified / stat.count) * 100).toFixed(2) : 0
          };
          return acc;
        }, {})
      },

      // Trading Metrics
      trading: {
        totalTrades,
        tradesLast24h,
        totalVolume: totalVolume[0]?.total || 0,
        volumeLast24h: volumeLast24h[0]?.total || 0,
        activeOrders,
        performance: tradingAnalytics.reduce((acc, stat) => {
          acc[stat._id] = {
            count: stat.count,
            totalValue: stat.totalValue,
            totalPnL: stat.totalPnL
          };
          return acc;
        }, {}),
        winRate: tradingAnalytics.reduce((total, outcome) => total + outcome.count, 0) > 0 
          ? ((tradingAnalytics.find(t => t._id === 'win')?.count || 0) / 
             tradingAnalytics.reduce((total, outcome) => total + outcome.count, 0) * 100).toFixed(2)
          : 0
      },

      // Financial Metrics
      financial: {
        totalDeposits: totalDeposits[0]?.total || 0,
        depositsLast24h: depositsLast24h[0]?.total || 0,
        pendingWithdrawals,
        completedWithdrawalsToday,
        totalFeesCollected: revenueAnalytics[0]?.totalFees || 0,
        feeTransactions: revenueAnalytics[0]?.feeTransactions || 0,
        avgFeePerTrade: revenueAnalytics[0]?.feeTransactions > 0 
          ? (revenueAnalytics[0].totalFees / revenueAnalytics[0].feeTransactions).toFixed(2)
          : 0
      },

      // Activity Trends
      trends: {
        dailyStats: dailyStats.map(day => ({
          date: day._id.date,
          trades: day.trades,
          volume: day.volume,
          winRate: day.trades > 0 ? ((day.winners / day.trades) * 100).toFixed(2) : 0
        }))
      },

      // KYC Compliance
      kyc: kycStats.reduce((acc, stat) => {
        acc[stat._id || 'none'] = stat.count;
        return acc;
      }, {})
    };

    res.json(stats);
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get all users
router.get('/users', async (req, res) => {
  try {
    const { search, status, limit = 50, page = 1 } = req.query;
    
    const filter = {};
    
    if (search) {
      filter.email = { $regex: search, $options: 'i' };
    }
    
    if (status === 'verified') {
      filter.isVerified = true;
    } else if (status === 'unverified') {
      filter.isVerified = false;
    } else if (status === 'suspended') {
      filter.isSuspended = true;
    }

    const users = await User.find(filter)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .populate('profile');

    const total = await User.countDocuments(filter);

    res.json({
      users,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Admin get users error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Update user status
router.put('/users/:userId/status', async (req, res) => {
  try {
    const { userId } = req.params;
    const { action } = req.body; // suspend, unsuspend, verify

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    switch (action) {
      case 'suspend':
        user.isSuspended = true;
        break;
      case 'unsuspend':
        user.isSuspended = false;
        break;
      case 'verify':
        user.isVerified = true;
        break;
      default:
        return res.status(400).json({ message: 'Invalid action' });
    }

    await user.save();

    res.json({ message: `User ${action}ed successfully`, user });
  } catch (error) {
    console.error('Admin update user status error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get financial overview
router.get('/financial', async (req, res) => {
  try {
    const [
      totalDeposits,
      totalWithdrawals,
      pendingWithdrawals,
      completedWithdrawals,
      tradingVolume24h
    ] = await Promise.all([
      Transaction.aggregate([
        { $match: { type: 'deposit', status: 'completed' } },
        { $group: { _id: '$asset', total: { $sum: '$amount' } } }
      ]),
      Transaction.aggregate([
        { $match: { type: 'withdrawal', status: 'completed' } },
        { $group: { _id: '$asset', total: { $sum: '$amount' } } }
      ]),
      Transaction.aggregate([
        { $match: { type: 'withdrawal', status: 'pending' } },
        { $group: { _id: '$asset', total: { $sum: '$amount' } } }
      ]),
      Transaction.countDocuments({ type: 'withdrawal', status: 'completed' }),
      Trade.aggregate([
        {
          $match: {
            executedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
          }
        },
        { $group: { _id: null, total: { $sum: '$totalValue' } } }
      ])
    ]);

    res.json({
      totalDeposits,
      totalWithdrawals,
      pendingWithdrawals,
      completedWithdrawals,
      tradingVolume24h: tradingVolume24h[0]?.total || 0
    });
  } catch (error) {
    console.error('Admin financial overview error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get all transactions
router.get('/transactions', async (req, res) => {
  try {
    const { type, status, limit = 50, page = 1 } = req.query;
    
    const filter = {};
    
    if (type) filter.type = type;
    if (status) filter.status = status;

    const transactions = await Transaction.find(filter)
      .populate('userId', 'email')
      .sort({ initiatedAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Transaction.countDocuments(filter);

    res.json({
      transactions,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Admin get transactions error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Approve/reject withdrawal
router.put('/transactions/:transactionId/status', async (req, res) => {
  try {
    const { transactionId } = req.params;
    const { action } = req.body; // approve, reject

    const transaction = await Transaction.findById(transactionId);
    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    if (transaction.type !== 'withdrawal') {
      return res.status(400).json({ message: 'Can only approve/reject withdrawals' });
    }

    switch (action) {
      case 'approve':
        transaction.status = 'processing';
        transaction.processedBy = req.user.userId;
        break;
      case 'reject':
        transaction.status = 'failed';
        transaction.processedBy = req.user.userId;
        // Unlock the balance
        const wallet = await Wallet.findById(transaction.walletId);
        if (wallet) {
          await wallet.unlockBalance(transaction.asset, transaction.amount);
        }
        break;
      default:
        return res.status(400).json({ message: 'Invalid action' });
    }

    await transaction.save();

    res.json({ message: `Withdrawal ${action}ed successfully`, transaction });
  } catch (error) {
    console.error('Admin update transaction status error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Create system notification
router.post('/notifications/system', async (req, res) => {
  try {
    const { title, message, priority = 'medium' } = req.body;

    // This would broadcast to all users
    // Implementation depends on your notification system
    
    res.json({ message: 'System notification created successfully' });
  } catch (error) {
    console.error('Admin create system notification error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get platform wallet data
router.get('/platform-wallet', async (req, res) => {
  try {
    const platformWallet = await Wallet.getSuperAdminWallet();
    
    // Calculate additional statistics
    const totalCollected = Object.values(platformWallet.balances).reduce((sum, balance) => sum + balance, 0);
    
    res.json({
      ...platformWallet.toObject(),
      totalCollected: totalCollected,
      totalWithdrawn: platformWallet.totalWithdrawn || 0
    });
  } catch (error) {
    console.error('Get platform wallet error:', error);
    res.status(500).json({ message: 'Failed to fetch platform wallet data' });
  }
});

// Platform wallet withdrawal
router.post('/platform-wallet/withdraw', async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const result = await session.withTransaction(async () => {
      const { asset, amount, toAddress } = req.body;
      
      if (!asset || !amount || !toAddress) {
        throw new Error('Asset, amount, and destination address are required');
      }
      
      if (amount <= 0) {
        throw new Error('Amount must be greater than 0');
      }
      
      // Get platform wallet
      const platformWallet = await Wallet.getSuperAdminWallet().session(session);
      
      // Check if platform wallet has sufficient balance
      const currentBalance = platformWallet.balances[asset] || 0;
      if (currentBalance < amount) {
        throw new Error(`Insufficient platform wallet balance. Available: ${currentBalance} ${asset}, Requested: ${amount} ${asset}`);
      }
      
      // Deduct from platform wallet
      platformWallet.balances[asset] -= amount;
      platformWallet.totalWithdrawn = (platformWallet.totalWithdrawn || 0) + amount;
      await platformWallet.save({ session });
      
      // Create transaction record for platform withdrawal
      const transaction = new Transaction({
        walletId: platformWallet._id,
        userId: req.user.userId, // Admin who initiated withdrawal
        type: 'platform_withdrawal',
        amount: amount,
        asset: asset,
        status: 'completed',
        description: `Platform withdrawal to ${toAddress}`,
        metadata: {
          toAddress: toAddress,
          withdrawnBy: req.user.userId,
          withdrawnAt: new Date()
        }
      });
      
      await transaction.save({ session });
      
      console.log(`Platform withdrawal: ${amount} ${asset} to ${toAddress} by admin ${req.user.userId}`);
      
      return {
        success: true,
        transaction: transaction,
        newBalance: platformWallet.balances[asset]
      };
    });
    
    res.json({
      message: 'Platform withdrawal completed successfully',
      ...result
    });
  } catch (error) {
    console.error('Platform withdrawal error:', error);
    res.status(400).json({ message: error.message || 'Platform withdrawal failed' });
  } finally {
    await session.endSession();
  }
});

module.exports = router;