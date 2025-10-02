const mongoose = require('mongoose');

const depositMonitorSchema = new mongoose.Schema({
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
  
  // Monitoring details
  network: {
    type: String,
    required: true,
    enum: ['ethereum', 'bsc', 'polygon', 'tron', 'solana']
  },
  address: {
    type: String,
    required: true
  },
  asset: {
    type: String,
    required: true,
    uppercase: true
  },
  
  // Detection details
  amount: {
    type: Number,
    required: true
  },
  
  // Blockchain data
  blockchain: {
    txHash: {
      type: String,
      required: true
    },
    blockNumber: Number,
    confirmations: { type: Number, default: 0 },
    requiredConfirmations: { type: Number, default: 12 },
    fromAddress: String,
    gasUsed: Number,
    gasPrice: Number,
    transactionIndex: Number
  },
  
  // Status tracking
  status: {
    type: String,
    enum: ['detected', 'processing', 'completed', 'failed'],
    default: 'detected'
  },
  
  // Processing details
  creditedToWallet: {
    type: Boolean,
    default: false
  },
  transactionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction'
  },
  
  // Balance tracking
  balanceBefore: Number,
  balanceAfter: Number,
  
  // Metadata
  notes: String,
  failureReason: String,
  
  // Timestamps
  detectedAt: {
    type: Date,
    default: Date.now
  },
  lastCheckedAt: Date,
  processedAt: Date,
  completedAt: Date,
  failedAt: Date
}, {
  timestamps: true
});

// Indexes
depositMonitorSchema.index({ userId: 1, status: 1 });
depositMonitorSchema.index({ walletId: 1 });
depositMonitorSchema.index({ 'blockchain.txHash': 1 }, { unique: true });
depositMonitorSchema.index({ network: 1, address: 1 });
depositMonitorSchema.index({ status: 1, detectedAt: -1 });
depositMonitorSchema.index({ 'blockchain.confirmations': 1, status: 1 });

// Pre-save middleware
depositMonitorSchema.pre('save', function(next) {
  // Set timestamps based on status changes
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
  
  // Update last checked timestamp
  this.lastCheckedAt = new Date();
  
  next();
});

// Methods
depositMonitorSchema.methods.updateConfirmations = function(confirmations, blockNumber) {
  this.blockchain.confirmations = confirmations;
  this.blockchain.blockNumber = blockNumber;
  
  // Auto-complete if confirmations reached
  if (confirmations >= this.blockchain.requiredConfirmations && this.status === 'processing') {
    this.status = 'completed';
  }
  
  return this.save();
};

depositMonitorSchema.methods.process = function() {
  this.status = 'processing';
  this.processedAt = new Date();
  return this.save();
};

depositMonitorSchema.methods.complete = function(transactionId) {
  this.status = 'completed';
  this.creditedToWallet = true;
  this.transactionId = transactionId;
  this.completedAt = new Date();
  return this.save();
};

depositMonitorSchema.methods.fail = function(reason) {
  this.status = 'failed';
  this.failureReason = reason;
  this.failedAt = new Date();
  return this.save();
};

// Virtual for is confirmed
depositMonitorSchema.virtual('isConfirmed').get(function() {
  return this.blockchain.confirmations >= this.blockchain.requiredConfirmations;
});

// Virtual for deposit age
depositMonitorSchema.virtual('age').get(function() {
  return Date.now() - this.detectedAt.getTime();
});

module.exports = mongoose.model('DepositMonitor', depositMonitorSchema);