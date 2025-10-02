const mongoose = require('mongoose');

const whitelistSchema = new mongoose.Schema({
  subjectType: {
    type: String,
    enum: ['user', 'org'],
    required: true
  },
  subjectId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'subjectModel'
  },
  subjectModel: {
    type: String,
    required: true,
    enum: ['User', 'Organization']
  },
  
  // Whitelist flags and privileges
  flags: {
    feeWaiver: { type: Boolean, default: false },
    higherLimits: { type: Boolean, default: false },
    riskExemption: { type: Boolean, default: false },
    withdrawalFastTrack: { type: Boolean, default: false },
    tradingVip: { type: Boolean, default: false },
    kyc_bypass: { type: Boolean, default: false }
  },
  
  // Enhanced limits for whitelisted entities
  enhancedLimits: {
    maxLeverage: Number,
    maxPositionUSD: Number,
    maxDailyVolumeUSD: Number,
    maxWithdrawalDaily: Number,
    maxOpenOrders: Number
  },
  
  // Fee modifications
  feeSettings: {
    tradingFeePercent: { type: Number, min: 0, max: 10 },
    withdrawalFeePercent: { type: Number, min: 0, max: 10 },
    customFeeStructure: Object
  },
  
  // Temporal settings
  validFrom: {
    type: Date,
    default: Date.now
  },
  validUntil: {
    type: Date,
    default: null // null means indefinite
  },
  
  // Status
  isActive: {
    type: Boolean,
    default: true
  },
  
  // Audit and notes
  reason: {
    type: String,
    required: true,
    maxlength: 500
  },
  notes: {
    type: String,
    maxlength: 1000
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedAt: Date,
  
  // Usage tracking
  usageStats: {
    lastUsed: Date,
    usageCount: { type: Number, default: 0 },
    benefitAmountUSD: { type: Number, default: 0 }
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

// Compound index for efficient lookups
whitelistSchema.index({ subjectType: 1, subjectId: 1 });
whitelistSchema.index({ isActive: 1, validFrom: 1, validUntil: 1 });
whitelistSchema.index({ createdBy: 1 });
whitelistSchema.index({ 'flags.riskExemption': 1 });

// Pre-save middleware
whitelistSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  
  // Set subject model based on type
  if (this.subjectType === 'user') {
    this.subjectModel = 'User';
  } else if (this.subjectType === 'org') {
    this.subjectModel = 'Organization';
  }
  
  next();
});

// Check if whitelist entry is currently valid
whitelistSchema.methods.isValid = function() {
  if (!this.isActive) return false;
  
  const now = new Date();
  if (this.validFrom > now) return false;
  if (this.validUntil && this.validUntil < now) return false;
  
  return true;
};

// Check if a specific privilege is granted
whitelistSchema.methods.hasPrivilege = function(privilege) {
  return this.isValid() && this.flags[privilege] === true;
};

// Get enhanced limit for a specific parameter
whitelistSchema.methods.getEnhancedLimit = function(limitType) {
  return this.isValid() ? this.enhancedLimits[limitType] : undefined;
};

// Record usage of whitelist privilege
whitelistSchema.methods.recordUsage = async function(benefitAmountUSD = 0) {
  this.usageStats.lastUsed = new Date();
  this.usageStats.usageCount += 1;
  this.usageStats.benefitAmountUSD += benefitAmountUSD;
  return this.save();
};

// Static method to check if user/org has privilege
whitelistSchema.statics.hasPrivilege = async function(subjectType, subjectId, privilege) {
  const whitelist = await this.findOne({
    subjectType,
    subjectId,
    isActive: true,
    validFrom: { $lte: new Date() },
    $or: [
      { validUntil: null },
      { validUntil: { $gte: new Date() } }
    ]
  });
  
  return whitelist ? whitelist.hasPrivilege(privilege) : false;
};

// Static method to get enhanced limits
whitelistSchema.statics.getEnhancedLimits = async function(subjectType, subjectId) {
  const whitelist = await this.findOne({
    subjectType,
    subjectId,
    isActive: true,
    'flags.higherLimits': true,
    validFrom: { $lte: new Date() },
    $or: [
      { validUntil: null },
      { validUntil: { $gte: new Date() } }
    ]
  });
  
  return whitelist ? whitelist.enhancedLimits : {};
};

module.exports = mongoose.model('Whitelist', whitelistSchema);