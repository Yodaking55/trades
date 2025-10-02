const mongoose = require('mongoose');

const TradingStatisticsSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  
  // Trading metrics
  totalTrades: { type: Number, default: 0 },
  totalVolume: { type: Number, default: 0 },
  totalPnL: { type: Number, default: 0 },
  
  // Counts by type
  spotTrades: { type: Number, default: 0 },
  futuresTrades: { type: Number, default: 0 },
  binaryTrades: { type: Number, default: 0 },
  
  // Success metrics
  winningTrades: { type: Number, default: 0 },
  losingTrades: { type: Number, default: 0 },
  winRate: { type: Number, default: 0 }, // Percentage
  
  // Financial metrics
  largestWin: { type: Number, default: 0 },
  largestLoss: { type: Number, default: 0 },
  averageWin: { type: Number, default: 0 },
  averageLoss: { type: Number, default: 0 },
  averageTradeSize: { type: Number, default: 0 },
  
  // Risk metrics
  maxDrawdown: { type: Number, default: 0 },
  currentDrawdown: { type: Number, default: 0 },
  sharpeRatio: { type: Number, default: 0 },
  profitFactor: { type: Number, default: 0 },
  
  // Time-based metrics
  activeTradeTime: { type: Number, default: 0 }, // in minutes
  firstTradeDate: Date,
  lastTradeDate: Date,
  tradingDays: { type: Number, default: 0 },
  
  // Period performance (last 24h, 7d, 30d)
  performance24h: {
    trades: { type: Number, default: 0 },
    volume: { type: Number, default: 0 },
    pnl: { type: Number, default: 0 }
  },
  performance7d: {
    trades: { type: Number, default: 0 },
    volume: { type: Number, default: 0 },
    pnl: { type: Number, default: 0 }
  },
  performance30d: {
    trades: { type: Number, default: 0 },
    volume: { type: Number, default: 0 },
    pnl: { type: Number, default: 0 }
  },
  
  // Rankings
  volumeRank: Number,
  pnlRank: Number,
  winRateRank: Number,
  
  // Update tracking
  lastUpdated: { type: Date, default: Date.now },
  calculatedAt: { type: Date, default: Date.now }
}, {
  timestamps: true
});

// Create indexes for performance (userId already has unique: true, so no need to duplicate)
TradingStatisticsSchema.index({ totalVolume: -1 });
TradingStatisticsSchema.index({ totalPnL: -1 });
TradingStatisticsSchema.index({ winRate: -1 });
TradingStatisticsSchema.index({ volumeRank: 1 });

module.exports = mongoose.model('TradingStatistics', TradingStatisticsSchema);