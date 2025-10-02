const mongoose = require('mongoose');

const aiBotTradeSchema = new mongoose.Schema({
  botId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AIBot',
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tradeType: {
    type: String,
    required: true,
    enum: ['arbitrage', 'grid', 'dca', 'scalping', 'swing', 'momentum', 'market_making']
  },
  symbol: {
    type: String,
    required: true
  },
  side: {
    type: String,
    required: true,
    enum: ['buy', 'sell', 'long', 'short']
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  entryPrice: {
    type: Number,
    required: true,
    min: 0
  },
  exitPrice: {
    type: Number,
    default: null
  },
  profitLoss: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['open', 'closed', 'cancelled', 'partial'],
    default: 'open'
  },
  openedAt: {
    type: Date,
    default: Date.now
  },
  closedAt: Date,
  
  // Trading strategy details
  strategy: {
    type: String,
    enum: ['breakout', 'reversal', 'momentum', 'mean_reversion', 'arbitrage', 'grid']
  },
  timeframe: {
    type: String,
    enum: ['1m', '5m', '15m', '30m', '1h', '4h', '1d'],
    default: '1m'
  },
  
  // Risk management
  stopLoss: Number,
  takeProfit: Number,
  actualStopLoss: Number,
  actualTakeProfit: Number,
  
  // Execution details
  executionTime: {
    type: Number, // milliseconds
    default: 0
  },
  slippage: {
    type: Number,
    default: 0
  },
  commission: {
    type: Number,
    default: 0
  },
  
  // Market conditions at trade time
  marketData: {
    volume24h: Number,
    volatility: Number,
    rsi: Number,
    macd: Number,
    bollingerBand: {
      upper: Number,
      middle: Number,
      lower: Number
    },
    support: Number,
    resistance: Number
  },
  
  // AI decision factors
  aiConfidence: {
    type: Number,
    min: 0,
    max: 100,
    default: 50
  },
  aiSignals: [{
    indicator: String,
    value: Number,
    weight: Number
  }],
  
  // Trade notes and tags
  notes: String,
  tags: [String],
  
  // Performance tracking
  holdingPeriod: Number, // minutes
  returnPercentage: Number,
  isWinning: {
    type: Boolean,
    default: false
  },
  
  // Metadata
  exchangeOrderId: String,
  externalTradeId: String
}, {
  timestamps: true
});

// Indexes for efficient queries
aiBotTradeSchema.index({ botId: 1, openedAt: -1 });
aiBotTradeSchema.index({ userId: 1, openedAt: -1 });
aiBotTradeSchema.index({ status: 1 });
aiBotTradeSchema.index({ symbol: 1 });
aiBotTradeSchema.index({ botId: 1, status: 1 });
aiBotTradeSchema.index({ tradeType: 1 });

// Virtual for trade duration
aiBotTradeSchema.virtual('tradeDuration').get(function() {
  if (!this.closedAt) return null;
  return this.closedAt.getTime() - this.openedAt.getTime();
});

// Virtual for current P&L (for open trades)
aiBotTradeSchema.virtual('unrealizedPnL').get(function() {
  if (this.status !== 'open' || !this.exitPrice) return this.profitLoss;
  
  const priceDiff = this.side === 'buy' ? 
    this.exitPrice - this.entryPrice : 
    this.entryPrice - this.exitPrice;
    
  return (priceDiff / this.entryPrice) * this.amount * 100;
});

// Method to close trade
aiBotTradeSchema.methods.close = function(exitPrice, notes = '') {
  if (this.status === 'closed') {
    throw new Error('Trade is already closed');
  }
  
  this.exitPrice = exitPrice;
  this.closedAt = new Date();
  this.status = 'closed';
  this.notes = notes;
  
  // Calculate profit/loss
  const priceDiff = this.side === 'buy' ? 
    exitPrice - this.entryPrice : 
    this.entryPrice - exitPrice;
    
  this.profitLoss = (priceDiff / this.entryPrice) * this.amount;
  this.returnPercentage = (priceDiff / this.entryPrice) * 100;
  this.isWinning = this.profitLoss > 0;
  
  // Calculate holding period
  this.holdingPeriod = Math.round((this.closedAt - this.openedAt) / (1000 * 60)); // minutes
  
  return this.save();
};

// Method to update current price for open trades
aiBotTradeSchema.methods.updatePrice = function(currentPrice) {
  if (this.status !== 'open') return this;
  
  this.exitPrice = currentPrice;
  
  // Check stop loss and take profit
  if (this.stopLoss && this.shouldTriggerStopLoss(currentPrice)) {
    return this.close(currentPrice, 'Stop loss triggered');
  }
  
  if (this.takeProfit && this.shouldTriggerTakeProfit(currentPrice)) {
    return this.close(currentPrice, 'Take profit triggered');
  }
  
  return this.save();
};

// Helper methods for stop loss and take profit
aiBotTradeSchema.methods.shouldTriggerStopLoss = function(currentPrice) {
  if (!this.stopLoss) return false;
  
  if (this.side === 'buy') {
    return currentPrice <= this.stopLoss;
  } else {
    return currentPrice >= this.stopLoss;
  }
};

aiBotTradeSchema.methods.shouldTriggerTakeProfit = function(currentPrice) {
  if (!this.takeProfit) return false;
  
  if (this.side === 'buy') {
    return currentPrice >= this.takeProfit;
  } else {
    return currentPrice <= this.takeProfit;
  }
};

// Static method to get bot's trade history
aiBotTradeSchema.statics.getBotTrades = function(botId, options = {}) {
  const query = { botId };
  
  if (options.status) query.status = options.status;
  if (options.symbol) query.symbol = options.symbol;
  if (options.startDate) query.openedAt = { $gte: options.startDate };
  if (options.endDate) {
    query.openedAt = query.openedAt || {};
    query.openedAt.$lte = options.endDate;
  }
  
  return this.find(query)
    .sort({ openedAt: -1 })
    .limit(options.limit || 100);
};

// Static method to get trading statistics
aiBotTradeSchema.statics.getTradingStats = function(botId, timeframe = '24h') {
  const now = new Date();
  let startDate;
  
  switch (timeframe) {
    case '1h':
      startDate = new Date(now.getTime() - 60 * 60 * 1000);
      break;
    case '24h':
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case '7d':
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }
  
  return this.aggregate([
    {
      $match: {
        botId: mongoose.Types.ObjectId(botId),
        openedAt: { $gte: startDate }
      }
    },
    {
      $group: {
        _id: null,
        totalTrades: { $sum: 1 },
        winningTrades: {
          $sum: { $cond: [{ $gt: ['$profitLoss', 0] }, 1, 0] }
        },
        totalProfit: { $sum: '$profitLoss' },
        totalVolume: { $sum: '$amount' },
        avgHoldingPeriod: { $avg: '$holdingPeriod' },
        maxProfit: { $max: '$profitLoss' },
        maxLoss: { $min: '$profitLoss' }
      }
    },
    {
      $addFields: {
        winRate: {
          $cond: [
            { $gt: ['$totalTrades', 0] },
            { $multiply: [{ $divide: ['$winningTrades', '$totalTrades'] }, 100] },
            0
          ]
        }
      }
    }
  ]);
};

module.exports = mongoose.model('AIBotTrade', aiBotTradeSchema);