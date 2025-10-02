const mongoose = require('mongoose');

const riskPolicySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  description: {
    type: String,
    maxlength: 500
  },
  scope: {
    type: String,
    enum: ['global', 'org', 'user'],
    required: true
  },
  scopeRef: {
    type: mongoose.Schema.Types.ObjectId,
    required: function() {
      return this.scope !== 'global';
    }
  },
  enabled: {
    type: Boolean,
    default: true
  },
  
  // Trading caps and limits
  caps: {
    maxLeverage: { type: Number, min: 1, max: 100 },
    maxPositionUSD: { type: Number, min: 0 },
    maxDailyLossUSD: { type: Number, min: 0 },
    maxOpenOrders: { type: Number, min: 0 },
    maxDailyTrades: { type: Number, min: 0 },
    minOrderSizeUSD: { type: Number, min: 0 }
  },
  
  // Trading switches and controls
  switches: {
    tradingPaused: { type: Boolean, default: false },
    symbolsBlocked: [{ type: String }],
    marketOrdersBlocked: { type: Boolean, default: false },
    leverageDisabled: { type: Boolean, default: false },
    withdrawalsBlocked: { type: Boolean, default: false }
  },
  
  // Risk parameters
  riskParams: {
    slippageToleranceBps: { type: Number, min: 0, max: 10000 }, // basis points
    maxDrawdownPercent: { type: Number, min: 0, max: 100 },
    coolingOffPeriodHours: { type: Number, min: 0, max: 168 }, // max 1 week
    requireApprovalAboveUSD: { type: Number, min: 0 }
  },
  
  // Time-based restrictions
  timeRestrictions: {
    allowedHours: {
      start: { type: Number, min: 0, max: 23 },
      end: { type: Number, min: 0, max: 23 }
    },
    allowedDays: [{ type: String, enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] }],
    timezone: { type: String, default: 'UTC' }
  },
  
  // Audit fields
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  version: {
    type: Number,
    default: 1
  },
  lastTriggered: Date,
  triggerCount: {
    type: Number,
    default: 0
  },
  
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Pre-save middleware
riskPolicySchema.pre('save', function(next) {
  this.updatedAt = new Date();
  if (this.isModified() && !this.isNew) {
    this.version += 1;
  }
  next();
});

// Check if policy applies to a user
riskPolicySchema.methods.appliesTo = function(user) {
  if (!this.enabled) return false;
  
  switch (this.scope) {
    case 'global':
      return true;
    case 'org':
      return user.orgId && user.orgId.toString() === this.scopeRef.toString();
    case 'user':
      return user._id.toString() === this.scopeRef.toString();
    default:
      return false;
  }
};

// Evaluate if an action is allowed
riskPolicySchema.methods.evaluate = function(action, context = {}) {
  if (!this.enabled) return { allowed: true };
  
  const violations = [];
  
  // Check trading pause
  if (this.switches.tradingPaused && action === 'trade') {
    violations.push('Trading is currently paused');
  }
  
  // Check blocked symbols
  if (action === 'trade' && context.symbol && this.switches.symbolsBlocked.includes(context.symbol)) {
    violations.push(`Trading is blocked for ${context.symbol}`);
  }
  
  // Check leverage limits
  if (action === 'trade' && context.leverage) {
    if (this.switches.leverageDisabled && context.leverage > 1) {
      violations.push('Leverage trading is disabled');
    }
    if (this.caps.maxLeverage && context.leverage > this.caps.maxLeverage) {
      violations.push(`Maximum leverage is ${this.caps.maxLeverage}x`);
    }
  }
  
  // Check position size
  if (action === 'trade' && context.positionSizeUSD && this.caps.maxPositionUSD) {
    if (context.positionSizeUSD > this.caps.maxPositionUSD) {
      violations.push(`Maximum position size is $${this.caps.maxPositionUSD.toLocaleString()}`);
    }
  }
  
  // Check minimum order size
  if (action === 'trade' && context.orderSizeUSD && this.caps.minOrderSizeUSD) {
    if (context.orderSizeUSD < this.caps.minOrderSizeUSD) {
      violations.push(`Minimum order size is $${this.caps.minOrderSizeUSD}`);
    }
  }
  
  return {
    allowed: violations.length === 0,
    violations,
    policyId: this._id,
    policyName: this.name
  };
};

// Trigger policy (for logging)
riskPolicySchema.methods.trigger = async function() {
  this.lastTriggered = new Date();
  this.triggerCount += 1;
  return this.save();
};

// Indexes
riskPolicySchema.index({ scope: 1, scopeRef: 1 });
riskPolicySchema.index({ enabled: 1 });
riskPolicySchema.index({ createdBy: 1 });
riskPolicySchema.index({ 'switches.tradingPaused': 1 });

module.exports = mongoose.model('RiskPolicy', riskPolicySchema);