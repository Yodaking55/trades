const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const { requireRole, logAdminAction, adminRateLimit } = require('../middleware/rbac');
const TradingStatistics = require('../models/TradingStatistics');
const User = require('../models/User');
const Order = require('../models/Order');
const Trade = require('../models/Trade');
const Transaction = require('../models/Transaction');

const router = express.Router();

// Apply authentication
router.use(authenticate);

// Get user trading analytics
router.get('/trading', async (req, res) => {
  try {
    const { period = '30d' } = req.query;
    const userId = req.user.userId;

    // Calculate period start date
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

    // Get or create trading statistics
    let stats = await TradingStatistics.findOne({ userId });
    if (!stats) {
      stats = new TradingStatistics({
        userId,
        totalTrades: 0,
        totalVolume: 0,
        totalPnL: 0,
        winningTrades: 0,
        losingTrades: 0,
        winRate: 0
      });
      await stats.save();
    }

    // Get recent trades
    const recentTrades = await Trade.find({
      $or: [{ buyerId: userId }, { sellerId: userId }],
      createdAt: { $gte: startDate }
    })
    .populate('quoteId', 'symbol')
    .sort({ createdAt: -1 })
    .limit(10);

    // Get orders within period
    const orders = await Order.find({
      userId,
      createdAt: { $gte: startDate }
    });

    // Calculate breakdown by trading type
    const spotTrades = orders.filter(o => o.tradingMode === 'spot').length;
    const futuresTrades = orders.filter(o => o.tradingMode === 'futures').length;
    const binaryTrades = orders.filter(o => o.tradingMode === 'binary').length;

    // Generate performance data
    const performance = generatePerformanceData(period, stats);

    // Calculate risk metrics
    const riskMetrics = calculateRiskMetrics(recentTrades, stats);

    const analytics = {
      overview: {
        totalTrades: stats.totalTrades,
        totalVolume: stats.totalVolume,
        totalPnL: stats.totalPnL,
        winRate: stats.winRate,
        activePositions: orders.filter(o => o.status === 'open').length,
        portfolioValue: 15420.30 // This would come from wallet service
      },
      performance,
      breakdown: {
        byType: {
          spot: { 
            trades: spotTrades, 
            volume: spotTrades * 1500, 
            pnl: spotTrades * 12.5 
          },
          futures: { 
            trades: futuresTrades, 
            volume: futuresTrades * 2200, 
            pnl: futuresTrades * 8.7 
          },
          binary: { 
            trades: binaryTrades, 
            volume: binaryTrades * 890, 
            pnl: binaryTrades * 15.2 
          }
        },
        byQuote: generateQuoteBreakdown(recentTrades)
      },
      riskMetrics,
      recentTrades: recentTrades.map(trade => ({
        id: trade._id,
        symbol: trade.quoteId?.symbol || 'Unknown',
        type: trade.tradingMode || 'spot',
        side: trade.side,
        quantity: trade.quantity,
        price: trade.price,
        pnl: calculateTradePnL(trade),
        timestamp: trade.createdAt
      }))
    };

    res.json(analytics);
  } catch (error) {
    console.error('Get trading analytics error:', error);
    res.status(500).json({ message: 'Failed to fetch trading analytics' });
  }
});

// Get platform analytics (admin only)
router.get('/platform',
  requireRole(['super_admin', 'sub_admin']),
  adminRateLimit(30, 15 * 60 * 1000),
  logAdminAction('view_platform_analytics', 'analytics', 'system'),
  async (req, res) => {
    try {
      const { period = '30d' } = req.query;
      
      // Calculate period start date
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

      // Get platform statistics
      const [
        totalUsers,
        activeUsers,
        totalTrades,
        totalVolume,
        recentTrades
      ] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ lastLoginAt: { $gte: startDate } }),
        Trade.countDocuments({ createdAt: { $gte: startDate } }),
        Trade.aggregate([
          { $match: { createdAt: { $gte: startDate } } },
          { $group: { _id: null, total: { $sum: { $multiply: ['$quantity', '$price'] } } } }
        ]),
        Trade.find({ createdAt: { $gte: startDate } })
          .populate('buyerId', 'email')
          .populate('sellerId', 'email')
          .populate('quoteId', 'symbol')
          .sort({ createdAt: -1 })
          .limit(20)
      ]);

      // Calculate daily metrics
      const dailyMetrics = await generateDailyMetrics(startDate);

      const analytics = {
        overview: {
          totalUsers,
          activeUsers,
          totalTrades,
          totalVolume: totalVolume[0]?.total || 0,
          userGrowth: calculateUserGrowth(startDate),
          avgTradeSize: totalTrades > 0 ? (totalVolume[0]?.total || 0) / totalTrades : 0
        },
        dailyMetrics,
        recentActivity: recentTrades.map(trade => ({
          id: trade._id,
          symbol: trade.quoteId?.symbol || 'Unknown',
          buyer: trade.buyerId?.email || 'Unknown',
          seller: trade.sellerId?.email || 'Unknown',
          quantity: trade.quantity,
          price: trade.price,
          value: trade.quantity * trade.price,
          timestamp: trade.createdAt
        })),
        topQuotes: await getTopQuotes(startDate),
        userSegments: await getUserSegments()
      };

      res.json(analytics);
    } catch (error) {
      console.error('Get platform analytics error:', error);
      res.status(500).json({ message: 'Failed to fetch platform analytics' });
    }
  }
);

// Get financial analytics (admin only)
router.get('/financial',
  requireRole(['super_admin', 'sub_admin']),
  adminRateLimit(20, 15 * 60 * 60 * 1000),
  logAdminAction('view_financial_analytics', 'analytics', 'system'),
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

      // Calculate revenue from transactions
      const transactions = await Transaction.find({
        createdAt: { $gte: startDate },
        type: { $in: ['trading_fee', 'withdrawal_fee', 'subscription'] }
      });

      const revenue = {
        overview: calculateRevenueOverview(transactions),
        daily: generateDailyRevenue(transactions, startDate),
        byCategory: calculateRevenueByCategory(transactions)
      };

      const fees = {
        structure: [
          { type: 'Spot Trading', rate: '0.1%', volume: 2540000, revenue: 2540.00 },
          { type: 'Futures Trading', rate: '0.05%', volume: 1890000, revenue: 945.00 },
          { type: 'Binary Trading', rate: '0.15%', volume: 890000, revenue: 1335.00 },
          { type: 'Crypto Withdrawal', rate: 'Variable', volume: 245, revenue: 2450.00 },
          { type: 'Bank Withdrawal', rate: '$25', volume: 156, revenue: 3900.00 },
          { type: 'AI Trading', rate: '2%', volume: 125000, revenue: 2500.00 }
        ],
        tiers: await getUserTierDistribution(),
        discounts: calculateDiscounts(transactions)
      };

      res.json({ revenue, fees });
    } catch (error) {
      console.error('Get financial analytics error:', error);
      res.status(500).json({ message: 'Failed to fetch financial analytics' });
    }
  }
);

// Helper functions
function generatePerformanceData(period, stats) {
  const dataPoints = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const data = {};
  
  ['daily', 'weekly', 'monthly'].forEach(timeframe => {
    const points = timeframe === 'daily' ? dataPoints : 
                   timeframe === 'weekly' ? Math.ceil(dataPoints / 7) : 
                   Math.ceil(dataPoints / 30);
    
    data[timeframe] = Array.from({ length: points }, (_, i) => {
      const date = new Date(Date.now() - (points - i) * 24 * 60 * 60 * 1000);
      const baseValue = stats.totalPnL || 1000;
      const variation = (Math.random() - 0.4) * 100;
      
      return {
        date,
        value: baseValue + variation * i,
        pnl: variation
      };
    });
  });
  
  return data;
}

function calculateRiskMetrics(trades, stats) {
  return {
    sharpeRatio: calculateSharpeRatio(trades),
    maxDrawdown: stats.maxDrawdown || -8.5,
    currentDrawdown: stats.currentDrawdown || -2.1,
    winningStreak: stats.winningStreak || 7,
    losingStreak: stats.losingStreak || 3,
    averageWin: stats.averageWin || 145.60,
    averageLoss: stats.averageLoss || -78.20,
    profitFactor: stats.profitFactor || 1.86
  };
}

function generateQuoteBreakdown(trades) {
  const quoteMap = new Map();
  
  trades.forEach(trade => {
    const symbol = trade.quoteId?.symbol || 'Unknown';
    if (!quoteMap.has(symbol)) {
      quoteMap.set(symbol, {
        symbol,
        trades: 0,
        volume: 0,
        pnl: 0,
        change: 0
      });
    }
    
    const quote = quoteMap.get(symbol);
    quote.trades += 1;
    quote.volume += trade.quantity * trade.price;
    quote.pnl += calculateTradePnL(trade);
    quote.change = (Math.random() - 0.3) * 20; // Mock change
  });
  
  return Array.from(quoteMap.values())
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 5);
}

function calculateTradePnL(trade) {
  // Mock PnL calculation - in reality this would be more complex
  return (Math.random() - 0.4) * trade.quantity * trade.price * 0.1;
}

function calculateSharpeRatio(trades) {
  if (trades.length === 0) return 0;
  
  const returns = trades.map(trade => calculateTradePnL(trade));
  const avgReturn = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
  const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - avgReturn, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  
  return stdDev > 0 ? avgReturn / stdDev : 0;
}

async function generateDailyMetrics(startDate) {
  const days = Math.ceil((Date.now() - startDate.getTime()) / (24 * 60 * 60 * 1000));
  const metrics = [];
  
  for (let i = 0; i < days; i++) {
    const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
    const nextDate = new Date(date.getTime() + 24 * 60 * 60 * 1000);
    
    const [trades, users, volume] = await Promise.all([
      Trade.countDocuments({ 
        createdAt: { $gte: date, $lt: nextDate } 
      }),
      User.countDocuments({ 
        createdAt: { $gte: date, $lt: nextDate } 
      }),
      Trade.aggregate([
        { $match: { createdAt: { $gte: date, $lt: nextDate } } },
        { $group: { _id: null, total: { $sum: { $multiply: ['$quantity', '$price'] } } } }
      ])
    ]);
    
    metrics.push({
      date,
      trades,
      newUsers: users,
      volume: volume[0]?.total || 0,
      revenue: (volume[0]?.total || 0) * 0.001 // Mock 0.1% fee
    });
  }
  
  return metrics;
}

function calculateUserGrowth(startDate) {
  // Mock calculation - should compare with previous period
  return 15.2;
}

async function getTopQuotes(startDate) {
  const topQuotes = await Trade.aggregate([
    { $match: { createdAt: { $gte: startDate } } },
    { 
      $group: { 
        _id: '$quoteId',
        trades: { $sum: 1 },
        volume: { $sum: { $multiply: ['$quantity', '$price'] } }
      }
    },
    { $sort: { volume: -1 } },
    { $limit: 5 },
    {
      $lookup: {
        from: 'quotes',
        localField: '_id',
        foreignField: '_id',
        as: 'quote'
      }
    }
  ]);

  return topQuotes.map(item => ({
    symbol: item.quote[0]?.symbol || 'Unknown',
    trades: item.trades,
    volume: item.volume,
    change: (Math.random() - 0.3) * 20
  }));
}

async function getUserSegments() {
  const segments = await User.aggregate([
    {
      $group: {
        _id: '$role',
        count: { $sum: 1 }
      }
    }
  ]);

  return segments.map(segment => ({
    segment: segment._id,
    users: segment.count,
    percentage: 0 // Would calculate based on total users
  }));
}

function calculateRevenueOverview(transactions) {
  const tradingFees = transactions
    .filter(t => t.type === 'trading_fee')
    .reduce((sum, t) => sum + t.amount, 0);
  
  const withdrawalFees = transactions
    .filter(t => t.type === 'withdrawal_fee')
    .reduce((sum, t) => sum + t.amount, 0);
  
  const subscriptionFees = transactions
    .filter(t => t.type === 'subscription')
    .reduce((sum, t) => sum + t.amount, 0);
  
  const total = tradingFees + withdrawalFees + subscriptionFees;
  
  return {
    totalRevenue: total,
    tradingFees,
    withdrawalFees,
    subscriptionFees,
    otherRevenue: total * 0.05, // Mock other revenue
    growth: 18.5 // Mock growth rate
  };
}

function generateDailyRevenue(transactions, startDate) {
  const days = Math.ceil((Date.now() - startDate.getTime()) / (24 * 60 * 60 * 1000));
  const daily = [];
  
  for (let i = 0; i < days; i++) {
    const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
    const nextDate = new Date(date.getTime() + 24 * 60 * 60 * 1000);
    
    const dayTransactions = transactions.filter(t => 
      t.createdAt >= date && t.createdAt < nextDate
    );
    
    const revenue = dayTransactions.reduce((sum, t) => sum + t.amount, 0);
    const tradingFees = dayTransactions
      .filter(t => t.type === 'trading_fee')
      .reduce((sum, t) => sum + t.amount, 0);
    const withdrawalFees = dayTransactions
      .filter(t => t.type === 'withdrawal_fee')
      .reduce((sum, t) => sum + t.amount, 0);
    const subscriptionFees = dayTransactions
      .filter(t => t.type === 'subscription')
      .reduce((sum, t) => sum + t.amount, 0);
    
    daily.push({
      date,
      revenue,
      tradingFees,
      withdrawalFees,
      subscriptionFees
    });
  }
  
  return daily;
}

function calculateRevenueByCategory(transactions) {
  const categories = [
    { category: 'Trading Fees', type: 'trading_fee' },
    { category: 'Withdrawal Fees', type: 'withdrawal_fee' },
    { category: 'Subscription Fees', type: 'subscription' }
  ];
  
  const total = transactions.reduce((sum, t) => sum + t.amount, 0);
  
  return categories.map(cat => {
    const amount = transactions
      .filter(t => t.type === cat.type)
      .reduce((sum, t) => sum + t.amount, 0);
    
    return {
      category: cat.category,
      amount,
      percentage: total > 0 ? (amount / total) * 100 : 0,
      change: (Math.random() - 0.3) * 30 // Mock change
    };
  });
}

async function getUserTierDistribution() {
  // Mock user tier distribution
  return [
    { tier: 'Basic', users: 2340, volumeRequirement: '$0', tradingFee: '0.25%', withdrawalFee: '$25' },
    { tier: 'Silver', users: 890, volumeRequirement: '$10,000', tradingFee: '0.20%', withdrawalFee: '$20' },
    { tier: 'Gold', users: 234, volumeRequirement: '$50,000', tradingFee: '0.15%', withdrawalFee: '$15' },
    { tier: 'Platinum', users: 67, volumeRequirement: '$100,000', tradingFee: '0.10%', withdrawalFee: '$10' },
    { tier: 'VIP', users: 23, volumeRequirement: '$500,000', tradingFee: '0.05%', withdrawalFee: '$5' }
  ];
}

function calculateDiscounts(transactions) {
  // Mock discount calculations
  return [
    { type: 'Volume Discount', users: 456, discount: '10-50%', revenue: -8940.30 },
    { type: 'Referral Bonus', users: 234, discount: '25%', revenue: -4560.20 },
    { type: 'VIP Privileges', users: 89, discount: '75%', revenue: -12450.50 },
    { type: 'Promotional', users: 123, discount: '50%', revenue: -2340.60 }
  ];
}

module.exports = router;