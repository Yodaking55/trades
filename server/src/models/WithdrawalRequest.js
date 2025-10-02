const mongoose = require('mongoose');

const withdrawalRequestSchema = new mongoose.Schema({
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
  
  // Withdrawal details
  asset: {
    type: String,
    required: true,
    uppercase: true
  },
  amount: {
    type: Number,
    required: true
  },
  
  // Network and address
  network: {
    type: String,
    required: true,
    enum: ['ethereum', 'bsc', 'polygon', 'tron', 'solana']
  },
  toAddress: {
    type: String,
    required: true
  },
  
  // Fee calculation
  networkFee: {
    type: Number,
    default: 0
  },
  platformFee: {
    type: Number,
    default: 0
  },
  totalFee: {
    type: Number,
    default: 0
  },
  netAmount: {
    type: Number,
    required: true
  },
  
  // Status tracking
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'processing', 'completed', 'failed'],
    default: 'pending'
  },
  
  // Admin actions
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reviewedAt: Date,
  rejectionReason: String,
  adminNotes: String,
  
  // Blockchain transaction (after processing)
  blockchain: {
    txHash: String,
    blockNumber: Number,
    confirmations: { type: Number, default: 0 },
    gasUsed: Number,
    gasPrice: Number
  },
  
  // Security checks
  ipAddress: String,
  userAgent: String,
  requiresTwoFA: {
    type: Boolean,
    default: true
  },
  twoFAVerified: {
    type: Boolean,
    default: false
  },
  
  // User notes and metadata
  userNotes: String,
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal'
  },
  
  // Balance tracking
  balanceBefore: Number,
  balanceAfter: Number,
  
  // Timestamps
  requestedAt: {
    type: Date,
    default: Date.now
  },
  approvedAt: Date,
  rejectedAt: Date,
  processedAt: Date,
  completedAt: Date,
  failedAt: Date
}, {
  timestamps: true
});

// Indexes
withdrawalRequestSchema.index({ userId: 1, status: 1 });
withdrawalRequestSchema.index({ walletId: 1 });
withdrawalRequestSchema.index({ status: 1, requestedAt: -1 });
withdrawalRequestSchema.index({ reviewedBy: 1 });
withdrawalRequestSchema.index({ asset: 1, network: 1 });
withdrawalRequestSchema.index({ 'blockchain.txHash': 1 });

// Pre-save middleware
withdrawalRequestSchema.pre('save', function(next) {
  // Calculate total fee
  this.totalFee = this.networkFee + this.platformFee;
  this.netAmount = this.amount - this.totalFee;
  
  // Set timestamps based on status changes
  if (this.isModified('status')) {
    const now = new Date();
    
    switch (this.status) {
      case 'approved':
        if (!this.approvedAt) this.approvedAt = now;
        break;
      case 'rejected':
        if (!this.rejectedAt) this.rejectedAt = now;
        break;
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
withdrawalRequestSchema.methods.approve = function(adminId, notes) {
  this.status = 'approved';
  this.reviewedBy = adminId;
  this.reviewedAt = new Date();
  this.adminNotes = notes;
  return this.save();
};

withdrawalRequestSchema.methods.reject = function(adminId, reason) {
  this.status = 'rejected';
  this.reviewedBy = adminId;
  this.reviewedAt = new Date();
  this.rejectionReason = reason;
  return this.save();
};

withdrawalRequestSchema.methods.complete = function(txHash, blockNumber) {
  this.status = 'completed';
  this.blockchain.txHash = txHash;
  this.blockchain.blockNumber = blockNumber;
  this.completedAt = new Date();
  return this.save();
};

withdrawalRequestSchema.methods.fail = function(reason) {
  this.status = 'failed';
  this.rejectionReason = reason;
  this.failedAt = new Date();
  return this.save();
};

// Virtual for request age
withdrawalRequestSchema.virtual('age').get(function() {
  return Date.now() - this.requestedAt.getTime();
});

// Virtual for is pending approval
withdrawalRequestSchema.virtual('isPendingApproval').get(function() {
  return this.status === 'pending';
});

module.exports = mongoose.model('WithdrawalRequest', withdrawalRequestSchema);