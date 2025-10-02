const mongoose = require('mongoose');

const aiInvestmentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  planId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AITradingPlan',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  walletType: {
    type: String,
    enum: ['demo', 'real'],
    default: 'real'
  },
  status: {
    type: String,
    enum: ['active', 'completed', 'cancelled', 'paused'],
    default: 'active'
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  endDate: {
    type: Date,
    required: true
  },
  
  // Investment tracking
  totalProfit: {
    type: Number,
    default: 0
  },
  dailyProfits: [{
    date: {
      type: Date,
      required: true
    },
    profit: {
      type: Number,
      required: true
    },
    percentage: {
      type: Number,
      required: true
    },
    cumulativeProfit: {
      type: Number,
      required: true
    }
  }],
  
  // Performance metrics
  currentValue: {
    type: Number,
    default: 0
  },
  totalReturn: {
    type: Number,
    default: 0
  },
  totalReturnPercentage: {
    type: Number,
    default: 0
  },
  averageDailyReturn: {
    type: Number,
    default: 0
  },
  
  // Investment settings
  autoReinvest: {
    type: Boolean,
    default: false
  },
  reinvestPercentage: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  
  // Trading activity
  trades: [{
    date: Date,
    type: {
      type: String,
      enum: ['buy', 'sell', 'arbitrage']
    },
    asset: String,
    amount: Number,
    price: Number,
    profit: Number
  }],
  
  // AI performance data
  aiPerformance: {
    accuracy: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    totalTrades: {
      type: Number,
      default: 0
    },
    winningTrades: {
      type: Number,
      default: 0
    },
    losingTrades: {
      type: Number,
      default: 0
    }
  },
  
  lastProfitCalculation: {
    type: Date,
    default: Date.now
  },
  
  notes: String
}, {
  timestamps: true
});

// Indexes
aiInvestmentSchema.index({ userId: 1, status: 1 });
aiInvestmentSchema.index({ planId: 1, status: 1 });
aiInvestmentSchema.index({ startDate: 1, endDate: 1 });
aiInvestmentSchema.index({ walletType: 1 });
aiInvestmentSchema.index({ status: 1, endDate: 1 });

// Pre-save middleware to calculate current value
aiInvestmentSchema.pre('save', function(next) {
  this.currentValue = this.amount + this.totalProfit;
  
  if (this.amount > 0) {
    this.totalReturnPercentage = (this.totalProfit / this.amount) * 100;
  }
  
  // Calculate average daily return
  const daysElapsed = Math.max(1, Math.floor((Date.now() - this.startDate) / (1000 * 60 * 60 * 24)));
  this.averageDailyReturn = this.totalReturnPercentage / daysElapsed;
  
  next();
});

// Method to add daily profit
aiInvestmentSchema.methods.addDailyProfit = function(profit, percentage) {
  this.dailyProfits.push({
    date: new Date(),
    profit: profit,
    percentage: percentage,
    cumulativeProfit: this.totalProfit + profit
  });
  
  this.totalProfit += profit;
  this.lastProfitCalculation = new Date();
  
  return this.save();
};

// Method to check if investment is expired
aiInvestmentSchema.methods.isExpired = function() {
  return new Date() > this.endDate;
};

// Static method to get active investments
aiInvestmentSchema.statics.getActiveInvestments = function() {
  return this.find({
    status: 'active',
    endDate: { $gt: new Date() }
  }).populate('planId userId');
};

module.exports = mongoose.model('AIInvestment', aiInvestmentSchema);