const mongoose = require('mongoose');

const aiTransactionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  investmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AIInvestment'
  },
  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AITradingPlan'
  },
  type: {
    type: String,
    enum: ['deposit', 'profit', 'withdrawal', 'reinvestment', 'penalty', 'bonus'],
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  asset: {
    type: String,
    default: 'USD'
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'cancelled'],
    default: 'completed'
  },
  walletType: {
    type: String,
    enum: ['demo', 'real'],
    default: 'real'
  },
  
  // Transaction details
  description: {
    type: String,
    required: true
  },
  reference: String, // External reference if applicable
  
  // Balance tracking
  balanceBefore: Number,
  balanceAfter: Number,
  
  // Profit-specific data
  profitDetails: {
    dailyRate: Number, // Daily percentage applied
    baseAmount: Number, // Amount on which profit was calculated
    date: Date,
    cumulativeProfit: Number
  },
  
  // Withdrawal/Deposit specific
  transferDetails: {
    fromWallet: String,
    toWallet: String,
    toAddress: String,
    transactionHash: String,
    networkFee: Number
  },
  
  // AI trading activity
  aiTradingData: {
    trades: [{
      symbol: String,
      side: {
        type: String,
        enum: ['buy', 'sell']
      },
      amount: Number,
      price: Number,
      timestamp: Date,
      profit: Number
    }],
    strategy: String,
    confidence: Number,
    marketConditions: {
      volatility: Number,
      trend: String,
      volume: Number
    }
  },
  
  // Admin actions
  adminNotes: String,
  processedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  processedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
aiTransactionSchema.index({ userId: 1, createdAt: -1 });
aiTransactionSchema.index({ investmentId: 1, type: 1 });
aiTransactionSchema.index({ type: 1, status: 1 });
aiTransactionSchema.index({ walletType: 1 });
aiTransactionSchema.index({ asset: 1 });
aiTransactionSchema.index({ processedAt: 1 });

// Static method to get user transaction history
aiTransactionSchema.statics.getUserTransactions = function(userId, options = {}) {
  const query = { userId };
  
  if (options.type) {
    query.type = options.type;
  }
  
  if (options.investmentId) {
    query.investmentId = options.investmentId;
  }
  
  if (options.startDate || options.endDate) {
    query.processedAt = {};
    if (options.startDate) query.processedAt.$gte = options.startDate;
    if (options.endDate) query.processedAt.$lte = options.endDate;
  }
  
  return this.find(query)
    .populate('investmentId planId')
    .sort({ processedAt: -1 })
    .limit(options.limit || 50);
};

// Static method to calculate total profits for user
aiTransactionSchema.statics.getUserProfitSummary = function(userId, walletType = 'real') {
  return this.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        type: 'profit',
        status: 'completed',
        walletType: walletType
      }
    },
    {
      $group: {
        _id: null,
        totalProfit: { $sum: '$amount' },
        totalTransactions: { $sum: 1 },
        averageProfit: { $avg: '$amount' },
        lastProfitDate: { $max: '$processedAt' }
      }
    }
  ]);
};

module.exports = mongoose.model('AITransaction', aiTransactionSchema);