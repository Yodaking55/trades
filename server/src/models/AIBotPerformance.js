const mongoose = require('mongoose');

const aiBotPerformanceSchema = new mongoose.Schema({
  botId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AIBot',
    required: true
  },
  date: {
    type: Date,
    required: true,
    default: () => new Date().toISOString().split('T')[0] // YYYY-MM-DD format
  },
  dailyProfit: {
    type: Number,
    required: true,
    default: 0
  },
  dailyReturnPercentage: {
    type: Number,
    required: true,
    default: 0
  },
  tradesExecuted: {
    type: Number,
    default: 0
  },
  successfulTrades: {
    type: Number,
    default: 0
  },
  totalVolume: {
    type: Number,
    default: 0
  },
  balanceStart: {
    type: Number,
    required: true
  },
  balanceEnd: {
    type: Number,
    required: true
  },
  
  // Additional performance metrics
  winRate: {
    type: Number,
    default: 0
  },
  averageTradeSize: {
    type: Number,
    default: 0
  },
  largestWin: {
    type: Number,
    default: 0
  },
  largestLoss: {
    type: Number,
    default: 0
  },
  
  // Risk metrics
  drawdown: {
    type: Number,
    default: 0
  },
  volatility: {
    type: Number,
    default: 0
  },
  sharpeRatio: {
    type: Number,
    default: 0
  },
  
  // Trading session info
  activeHours: {
    type: Number,
    default: 0
  },
  tradesPerHour: {
    type: Number,
    default: 0
  },
  
  // Market conditions
  marketCondition: {
    type: String,
    enum: ['bullish', 'bearish', 'sideways'],
    default: 'sideways'
  },
  volatilityIndex: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Compound indexes for efficient queries
aiBotPerformanceSchema.index({ botId: 1, date: 1 }, { unique: true });
aiBotPerformanceSchema.index({ botId: 1, date: -1 });
aiBotPerformanceSchema.index({ date: -1 });

// Virtual for profit/loss status
aiBotPerformanceSchema.virtual('isProfitable').get(function() {
  return this.dailyProfit > 0;
});

// Virtual for trade success rate
aiBotPerformanceSchema.virtual('successRate').get(function() {
  if (this.tradesExecuted === 0) return 0;
  return (this.successfulTrades / this.tradesExecuted) * 100;
});

// Method to calculate performance metrics
aiBotPerformanceSchema.methods.calculateMetrics = function() {
  if (this.tradesExecuted > 0) {
    this.winRate = (this.successfulTrades / this.tradesExecuted) * 100;
    this.averageTradeSize = this.totalVolume / this.tradesExecuted;
    this.tradesPerHour = this.activeHours > 0 ? this.tradesExecuted / this.activeHours : 0;
  }
  
  if (this.balanceStart > 0) {
    this.dailyReturnPercentage = ((this.balanceEnd - this.balanceStart) / this.balanceStart) * 100;
  }
  
  return this;
};

// Static method to get performance history for a bot
aiBotPerformanceSchema.statics.getBotHistory = function(botId, days = 30) {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  return this.find({
    botId,
    date: { $gte: startDate }
  }).sort({ date: -1 });
};

// Static method to get performance summary
aiBotPerformanceSchema.statics.getPerformanceSummary = function(botId) {
  return this.aggregate([
    { $match: { botId: mongoose.Types.ObjectId(botId) } },
    {
      $group: {
        _id: null,
        totalProfit: { $sum: '$dailyProfit' },
        totalVolume: { $sum: '$totalVolume' },
        totalTrades: { $sum: '$tradesExecuted' },
        successfulTrades: { $sum: '$successfulTrades' },
        avgDailyReturn: { $avg: '$dailyReturnPercentage' },
        maxDailyProfit: { $max: '$dailyProfit' },
        minDailyProfit: { $min: '$dailyProfit' },
        tradingDays: { $sum: 1 }
      }
    },
    {
      $addFields: {
        overallWinRate: {
          $cond: [
            { $gt: ['$totalTrades', 0] },
            { $multiply: [{ $divide: ['$successfulTrades', '$totalTrades'] }, 100] },
            0
          ]
        }
      }
    }
  ]);
};

module.exports = mongoose.model('AIBotPerformance', aiBotPerformanceSchema);