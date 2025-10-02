const mongoose = require('mongoose');

const aiTradingPlanSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  duration: {
    type: Number, // Duration in days
    required: true,
    min: 1
  },
  minAmount: {
    type: Number,
    required: true,
    min: 0
  },
  maxAmount: {
    type: Number,
    required: true,
    min: 0
  },
  dailyIncomeMin: {
    type: Number, // Minimum daily return percentage (e.g., 0.65 for 0.65%)
    required: true,
    min: 0
  },
  dailyIncomeMax: {
    type: Number, // Maximum daily return percentage (e.g., 0.80 for 0.80%)
    required: true,
    min: 0
  },
  arbitrageCoinTypes: [{
    symbol: String,
    color: String // For UI display
  }],
  hostingAmount: {
    minimum: {
      type: Number,
      required: true,
      min: 0
    }
  },
  description: {
    type: String,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  },
  riskLevel: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  totalInvestments: {
    type: Number,
    default: 0
  },
  totalProfit: {
    type: Number,
    default: 0
  },
  activeInvestors: {
    type: Number,
    default: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
aiTradingPlanSchema.index({ duration: 1 });
aiTradingPlanSchema.index({ isActive: 1 });
aiTradingPlanSchema.index({ minAmount: 1, maxAmount: 1 });

// Validation: maxAmount should be greater than minAmount
aiTradingPlanSchema.pre('save', function(next) {
  if (this.maxAmount <= this.minAmount) {
    return next(new Error('Maximum amount must be greater than minimum amount'));
  }
  if (this.dailyIncomeMax <= this.dailyIncomeMin) {
    return next(new Error('Maximum daily income must be greater than minimum daily income'));
  }
  next();
});

module.exports = mongoose.model('AITradingPlan', aiTradingPlanSchema);