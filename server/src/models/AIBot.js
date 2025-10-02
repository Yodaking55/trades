const mongoose = require('mongoose');

const aiBotSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true,
    default: 'AI Trading Bot'
  },
  botType: {
    type: String,
    required: true,
    enum: ['arbitrage', 'grid', 'dca', 'scalping', 'swing', 'momentum', 'spot', 'futures', 'forex']
  },
  cycleDays: {
    type: Number,
    required: true,
    min: 1
  },
  investmentAmount: {
    type: Number,
    required: true,
    min: 0
  },
  minAmount: {
    type: Number,
    required: true,
    default: 2000
  },
  maxAmount: {
    type: Number,
    required: true,
    default: 18000
  },
  dailyIncomeMin: {
    type: Number,
    required: true,
    min: 0
  },
  dailyIncomeMax: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['active', 'paused', 'stopped', 'completed', 'error'],
    default: 'active'
  },
  totalProfit: {
    type: Number,
    default: 0
  },
  cumulativeProfit: {
    type: Number,
    default: 0
  },
  dailyProfit: {
    type: Number,
    default: 0
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  completedAt: Date,
  lastTradeAt: Date,
  arbitrageCoins: {
    type: [String],
    default: ['BTC', 'ETH', 'BNB', 'ADA', 'DOT']
  },
  riskLevel: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  autoReinvest: {
    type: Boolean,
    default: false
  },
  walletType: {
    type: String,
    enum: ['demo', 'real'],
    required: true
  },
  
  // Advanced bot configuration
  config: {
    maxDailyTrades: { type: Number, default: 10 },
    stopLossPercentage: { type: Number, default: 5 },
    takeProfitPercentage: { type: Number, default: 10 },
    tradeSize: { type: Number, default: 100 },
    tradingSessions: [{
      startTime: String, // "09:00"
      endTime: String,   // "17:00"
      timezone: { type: String, default: 'UTC' }
    }],
    excludeWeekends: { type: Boolean, default: false },
    maxDrawdown: { type: Number, default: 20 },
    minAccountBalance: { type: Number, default: 1000 }
  },
  
  // Performance metrics
  performance: {
    totalTrades: { type: Number, default: 0 },
    winningTrades: { type: Number, default: 0 },
    losingTrades: { type: Number, default: 0 },
    winRate: { type: Number, default: 0 },
    averageWin: { type: Number, default: 0 },
    averageLoss: { type: Number, default: 0 },
    profitFactor: { type: Number, default: 0 },
    sharpeRatio: { type: Number, default: 0 },
    maxDrawdown: { type: Number, default: 0 },
    currentDrawdown: { type: Number, default: 0 }
  }
}, {
  timestamps: true
});

// Indexes for efficient queries
aiBotSchema.index({ userId: 1 });
aiBotSchema.index({ status: 1 });
aiBotSchema.index({ botType: 1 });
aiBotSchema.index({ walletType: 1 });
aiBotSchema.index({ userId: 1, status: 1 });

// Virtual for ROI percentage
aiBotSchema.virtual('roiPercentage').get(function() {
  if (this.investmentAmount === 0) return 0;
  return (this.totalProfit / this.investmentAmount) * 100;
});

// Virtual for win rate calculation
aiBotSchema.virtual('winRatePercentage').get(function() {
  if (this.performance.totalTrades === 0) return 0;
  return (this.performance.winningTrades / this.performance.totalTrades) * 100;
});

// Method to calculate daily expected profit
aiBotSchema.methods.getDailyExpectedProfit = function() {
  return (this.dailyIncomeMin + this.dailyIncomeMax) / 2;
};

// Method to update performance metrics
aiBotSchema.methods.updatePerformance = function(tradeResult) {
  this.performance.totalTrades += 1;
  
  if (tradeResult.profitLoss > 0) {
    this.performance.winningTrades += 1;
    this.performance.averageWin = 
      ((this.performance.averageWin * (this.performance.winningTrades - 1)) + tradeResult.profitLoss) / 
      this.performance.winningTrades;
  } else {
    this.performance.losingTrades += 1;
    this.performance.averageLoss = 
      ((this.performance.averageLoss * (this.performance.losingTrades - 1)) + Math.abs(tradeResult.profitLoss)) / 
      this.performance.losingTrades;
  }
  
  this.performance.winRate = this.winRatePercentage;
  this.totalProfit += tradeResult.profitLoss;
  this.cumulativeProfit += tradeResult.profitLoss;
  this.lastTradeAt = new Date();
  
  return this.save();
};

// Static method to get user's active bots
aiBotSchema.statics.getActiveBots = function(userId) {
  return this.find({
    userId,
    status: { $in: ['active', 'paused'] }
  }).sort({ createdAt: -1 });
};

module.exports = mongoose.model('AIBot', aiBotSchema);