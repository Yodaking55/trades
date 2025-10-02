const mongoose = require('mongoose');

const conversionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  walletId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Wallet',
    required: true
  },
  
  // Conversion details
  fromAsset: {
    type: String,
    required: true,
    uppercase: true
  },
  toAsset: {
    type: String,
    required: true,
    uppercase: true
  },
  fromAmount: {
    type: Number,
    required: true
  },
  toAmount: {
    type: Number,
    required: true
  },
  
  // Exchange rate at time of conversion
  exchangeRate: {
    type: Number,
    required: true
  },
  
  // Fee details
  fee: {
    type: Number,
    default: 0
  },
  feeAsset: {
    type: String,
    default: 'USDT'
  },
  
  // Status tracking
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'],
    default: 'pending'
  },
  
  // Balance tracking
  balanceBeforeFrom: Number,
  balanceAfterFrom: Number,
  balanceBeforeTo: Number,
  balanceAfterTo: Number,
  
  // Metadata
  description: String,
  notes: String,
  failureReason: String,
  
  // Timestamps
  initiatedAt: {
    type: Date,
    default: Date.now
  },
  processedAt: Date,
  completedAt: Date,
  failedAt: Date
}, {
  timestamps: true
});

// Indexes
conversionSchema.index({ userId: 1, status: 1 });
conversionSchema.index({ walletId: 1 });
conversionSchema.index({ fromAsset: 1, toAsset: 1 });
conversionSchema.index({ initiatedAt: -1 });

// Pre-save middleware
conversionSchema.pre('save', function(next) {
  // Set processed timestamp based on status changes
  if (this.isModified('status')) {
    const now = new Date();
    
    switch (this.status) {
      case 'processing':
        if (!this.processedAt) this.processedAt = now;
        break;
      case 'completed':
        if (!this.completedAt) this.completedAt = now;
        break;
      case 'failed':
        if (!this.failedAt) this.failedAt = now;
        break;
    }
  }
  
  next();
});

// Methods
conversionSchema.methods.complete = function() {
  this.status = 'completed';
  this.completedAt = new Date();
  return this.save();
};

conversionSchema.methods.fail = function(reason) {
  this.status = 'failed';
  this.failureReason = reason;
  this.failedAt = new Date();
  return this.save();
};

// Virtual for conversion age
conversionSchema.virtual('age').get(function() {
  return Date.now() - this.initiatedAt.getTime();
});

module.exports = mongoose.model('Conversion', conversionSchema);