const mongoose = require('mongoose');
const feeService = require('../services/feeService');

const tradeSchema = new mongoose.Schema({
  // Parties involved
  buyOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true
  },
  sellOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true
  },
  buyerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  sellerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  quoteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quote',
    required: true
  },
  
  // Trade details
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  totalValue: {
    type: Number,
    required: true
  },
  
  // Trading mode
  tradingMode: {
    type: String,
    enum: ['spot', 'futures', 'binary'],
    default: 'spot'
  },
  
  // Wallet Type 
  walletType: {
    type: String,
    enum: ['demo', 'real'],
    default: 'demo'
  },
  
  // Futures specific
  leverage: {
    type: Number,
    default: 1
  },
  
  // Binary options specific
  prediction: {
    type: String,
    enum: ['up', 'down']
  },
  expiryTime: Date,
  strikePrice: Number,
  outcome: {
    type: String,
    enum: ['win', 'loss', 'pending']
  },
  settlementPrice: Number,
  
  // Fees
  fees: {
    buyer: {
      trading: { type: Number, default: 0 },
      funding: { type: Number, default: 0 },
      total: { type: Number, default: 0 }
    },
    seller: {
      trading: { type: Number, default: 0 },
      funding: { type: Number, default: 0 },
      total: { type: Number, default: 0 }
    }
  },
  
  // Settlement status
  isSettled: {
    type: Boolean,
    default: false
  },
  settledAt: Date,
  
  // Market data at time of trade
  marketData: {
    bidPrice: Number,
    askPrice: Number,
    spread: Number,
    volume24h: Number
  },
  
  executedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
tradeSchema.index({ buyerId: 1, executedAt: -1 });
tradeSchema.index({ sellerId: 1, executedAt: -1 });
tradeSchema.index({ quoteId: 1, executedAt: -1 });
tradeSchema.index({ tradingMode: 1 });
tradeSchema.index({ expiryTime: 1 }); // For binary options
tradeSchema.index({ isSettled: 1 });
tradeSchema.index({ executedAt: -1 });

// Pre-save middleware
tradeSchema.pre('save', function(next) {
  // Calculate total value
  this.totalValue = this.quantity * this.price;
  
  // Calculate total fees
  this.fees.buyer.total = this.fees.buyer.trading + this.fees.buyer.funding;
  this.fees.seller.total = this.fees.seller.trading + this.fees.seller.funding;
  
  next();
});

// Methods
tradeSchema.methods.settle = async function(outcome, settlementPrice) {
  if (this.tradingMode !== 'binary') {
    throw new Error('Only binary options can be settled with outcome');
  }
  
  this.outcome = outcome;
  this.settlementPrice = settlementPrice;
  this.isSettled = true;
  this.settledAt = new Date();
  
  // Collect platform fees for binary options (only for real wallet trades)
  if (this.walletType === 'real') {
    try {
      await feeService.calculateAndCollectFee(
        'binary', 
        this.totalValue, 
        'USD', 
        outcome
      );
      console.log(`Binary option ${outcome} fee collected for trade ${this._id}: ${this.totalValue} USD`);
    } catch (error) {
      console.error(`Failed to collect binary option fee for trade ${this._id}:`, error);
      // Don't fail the settlement if fee collection fails
    }
  }
  
  return this.save();
};

// Statics
tradeSchema.statics.getTradeHistory = function(userId, limit = 50, walletType = null) {
  const query = {
    $or: [
      { buyerId: userId },
      { sellerId: userId }
    ]
  };

  // Add wallet type filter if specified
  if (walletType) {
    query.walletType = walletType;
  }

  return this.find(query)
    .populate('quoteId', 'symbol text author')
    .sort({ executedAt: -1 })
    .limit(limit);
};

tradeSchema.statics.getTradingStats = function(userId, timeframe = '24h') {
  const now = new Date();
  let startTime;
  
  switch (timeframe) {
    case '1h':
      startTime = new Date(now.getTime() - 60 * 60 * 1000);
      break;
    case '24h':
      startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case '7d':
      startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      startTime = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }
  
  return this.aggregate([
    {
      $match: {
        $or: [
          { buyerId: userId },
          { sellerId: userId }
        ],
        executedAt: { $gte: startTime }
      }
    },
    {
      $group: {
        _id: null,
        totalTrades: { $sum: 1 },
        totalVolume: { $sum: '$totalValue' },
        averageTradeSize: { $avg: '$totalValue' },
        totalFees: {
          $sum: {
            $cond: [
              { $eq: ['$buyerId', userId] },
              '$fees.buyer.total',
              '$fees.seller.total'
            ]
          }
        }
      }
    }
  ]);
};

module.exports = mongoose.model('Trade', tradeSchema);