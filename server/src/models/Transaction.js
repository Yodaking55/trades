const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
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
  
  type: {
    type: String,
    enum: ['deposit', 'withdrawal', 'trade', 'fee', 'transfer', 'bonus', 'adjustment'],
    required: true
  },
  subType: {
    type: String,
    enum: ['bank_transfer', 'crypto_deposit', 'crypto_withdrawal', 'trading_fee', 'funding_fee', 'referral_bonus', 'panel_transfer_out', 'panel_transfer_in']
  },
  
  // Transaction details
  asset: {
    type: String,
    required: true,
    uppercase: true
  },
  amount: {
    type: Number,
    required: true
  },
  fee: {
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
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'],
    default: 'pending'
  },
  
  // External references
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order'
  },
  tradeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trade'
  },
  
  // Blockchain data (for crypto transactions)
  blockchain: {
    network: String, // ethereum, polygon, bsc
    txHash: String,
    blockNumber: Number,
    confirmations: { type: Number, default: 0 },
    requiredConfirmations: { type: Number, default: 12 },
    fromAddress: String,
    toAddress: String,
    gasUsed: Number,
    gasPrice: Number
  },
  
  // Banking data (for fiat transactions)
  banking: {
    accountNumber: String,
    routingNumber: String,
    bankName: String,
    swiftCode: String,
    iban: String,
    reference: String
  },
  
  // Metadata
  description: String,
  notes: String,
  adminNotes: String,
  
  // Timestamps
  initiatedAt: {
    type: Date,
    default: Date.now
  },
  processedAt: Date,
  completedAt: Date,
  failedAt: Date,
  
  // Admin tracking
  processedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  
  // Balance tracking
  balanceBefore: Number,
  balanceAfter: Number
}, {
  timestamps: true
});

// Indexes
transactionSchema.index({ userId: 1, status: 1 });
transactionSchema.index({ walletId: 1 });
transactionSchema.index({ type: 1, status: 1 });
transactionSchema.index({ 'blockchain.txHash': 1 });
transactionSchema.index({ 'blockchain.network': 1, status: 1 });
transactionSchema.index({ orderId: 1 });
transactionSchema.index({ tradeId: 1 });
transactionSchema.index({ initiatedAt: -1 });

// Pre-save middleware
transactionSchema.pre('save', function(next) {
  // Calculate net amount if not set
  if (!this.netAmount) {
    this.netAmount = this.amount - this.fee;
  }
  
  // Set processed timestamp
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
transactionSchema.methods.updateBlockchainData = function(blockchainData) {
  Object.assign(this.blockchain, blockchainData);
  
  // Auto-complete if confirmations reached
  if (this.blockchain.confirmations >= this.blockchain.requiredConfirmations) {
    this.status = 'completed';
  }
  
  return this.save();
};

transactionSchema.methods.fail = function(reason) {
  this.status = 'failed';
  this.notes = reason;
  this.failedAt = new Date();
  return this.save();
};

transactionSchema.methods.complete = function() {
  this.status = 'completed';
  this.completedAt = new Date();
  return this.save();
};

// Virtual for transaction age
transactionSchema.virtual('age').get(function() {
  return Date.now() - this.initiatedAt.getTime();
});

// Virtual for is confirmed (blockchain)
transactionSchema.virtual('isConfirmed').get(function() {
  if (!this.blockchain.txHash) return true; // Non-blockchain transactions
  return this.blockchain.confirmations >= this.blockchain.requiredConfirmations;
});

module.exports = mongoose.model('Transaction', transactionSchema);