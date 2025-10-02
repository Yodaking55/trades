const mongoose = require('mongoose');

const walletSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['funded', 'real', 'super_admin'],
    required: true
  },
  
  // Funded account specific fields
  fundedAccountStatus: {
    type: String,
    enum: ['pending_payment', 'pending_approval', 'approved', 'rejected', 'rejected_archived'],
    required: function() { return this.type === 'funded'; }
  },
  
  fundedAccountPayment: {
    amount: { type: Number, default: 10 }, // $10 fee
    currency: { type: String, default: 'USD' },
    paidAt: Date,
    paymentMethod: String, // 'stripe', 'crypto', etc.
    transactionId: String,
    paymentStatus: {
      type: String,
      enum: ['pending', 'completed', 'failed'],
      default: 'pending'
    }
  },
  
  fundedAccountApproval: {
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: Date,
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectedAt: Date,
    rejectionReason: String,
    notes: String
  },
  
  // Withdrawal restrictions for funded accounts
  canWithdraw: {
    type: Boolean,
    default: function() { return this.type !== 'funded'; } // Funded accounts cannot withdraw
  },
  
  // Per-panel balances system - balances are allocated to specific trading panels
  // Spot trading balances
  spotBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  // Futures trading balances
  futuresBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  // Binary trading balances
  binaryBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  // Forex trading balances
  forexBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  // Per-panel locked balances (in open orders)
  spotLockedBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  futuresLockedBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  binaryLockedBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  forexLockedBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  // Legacy balances - kept for backward compatibility, will be migrated to spot
  balances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  lockedBalances: {
    USD: { type: Number, default: 0 },
    BTC: { type: Number, default: 0 },
    ETH: { type: Number, default: 0 },
    USDT: { type: Number, default: 0 },
    USDC: { type: Number, default: 0 }
  },
  
  // Blockchain addresses (for real wallets)
  addresses: {
    ethereum: String,
    polygon: String,
    bsc: String
  },
  
  // Wallet status
  isActive: {
    type: Boolean,
    default: true
  },
  isFrozen: {
    type: Boolean,
    default: false
  },
  
  // Statistics
  totalDeposited: { type: Number, default: 0 },
  totalWithdrawn: { type: Number, default: 0 },
  totalTradingVolume: { type: Number, default: 0 },
  
  // Demo wallet specific
  lastReset: Date,
  resetCount: { type: Number, default: 0 },
  
  // Security
  withdrawalPasswordHash: String,
  lastWithdrawal: Date,
  dailyWithdrawalLimit: { type: Number, default: 10000 },
  withdrawalCount24h: { type: Number, default: 0 },
  lastWithdrawalReset: Date
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes
walletSchema.index({ userId: 1, type: 1 }, { 
  unique: true, 
  partialFilterExpression: { type: { $ne: 'super_admin' } }
});
walletSchema.index({ 'addresses.ethereum': 1 });
walletSchema.index({ 'addresses.polygon': 1 });
walletSchema.index({ 'addresses.bsc': 1 });

// Virtual for total balance across all panels in USD
walletSchema.virtual('totalBalanceUSD').get(function() {
  const spotTotal = Object.values(this.spotBalances).reduce((sum, balance) => sum + balance, 0);
  const futuresTotal = Object.values(this.futuresBalances).reduce((sum, balance) => sum + balance, 0);
  const binaryTotal = Object.values(this.binaryBalances).reduce((sum, balance) => sum + balance, 0);
  const forexTotal = Object.values(this.forexBalances || {}).reduce((sum, balance) => sum + balance, 0);
  const legacyTotal = Object.values(this.balances).reduce((sum, balance) => sum + balance, 0);
  return spotTotal + futuresTotal + binaryTotal + forexTotal + legacyTotal;
});

// Virtual for available balances per panel (balance - locked)
walletSchema.virtual('availableBalances').get(function() {
  const available = {
    spot: {},
    futures: {},
    binary: {},
    forex: {},
    legacy: {}
  };
  
  // Calculate available balances for each panel
  for (const [asset, balance] of Object.entries(this.spotBalances)) {
    available.spot[asset] = balance - (this.spotLockedBalances[asset] || 0);
  }
  
  for (const [asset, balance] of Object.entries(this.futuresBalances)) {
    available.futures[asset] = balance - (this.futuresLockedBalances[asset] || 0);
  }
  
  for (const [asset, balance] of Object.entries(this.binaryBalances)) {
    available.binary[asset] = balance - (this.binaryLockedBalances[asset] || 0);
  }
  
  for (const [asset, balance] of Object.entries(this.forexBalances || {})) {
    available.forex[asset] = balance - (this.forexLockedBalances[asset] || 0);
  }
  
  // Legacy balances for backward compatibility
  for (const [asset, balance] of Object.entries(this.balances)) {
    available.legacy[asset] = balance - (this.lockedBalances[asset] || 0);
  }
  
  return available;
});

// Helper function to get balance field names for any panel (including legacy)
walletSchema.methods.getPanelFields = function(panel) {
  if (panel === 'legacy') {
    return { balanceField: 'balances', lockedField: 'lockedBalances' };
  }
  return { balanceField: `${panel}Balances`, lockedField: `${panel}LockedBalances` };
};

// Methods - Updated for per-panel balance system
// Check if panel has sufficient balance with smart fallback
walletSchema.methods.hasPanelBalance = function(panel, asset, amount) {
  const { balanceField, lockedField } = this.getPanelFields(panel);
  
  const balance = this[balanceField][asset] || 0;
  const locked = this[lockedField][asset] || 0;
  const available = balance - locked;
  
  // If panel has sufficient balance, return true
  if (available >= amount) {
    return true;
  }
  
  // Smart fallback: Check if total available balance across all panels is sufficient
  // This allows automatic transfers from other panels
  const totalAvailable = this.getTotalAvailableBalance(asset);
  return totalAvailable >= amount;
};

// Get total available balance across all panels
walletSchema.methods.getTotalAvailableBalance = function(asset) {
  const spotAvailable = (this.spotBalances[asset] || 0) - (this.spotLockedBalances[asset] || 0);
  const futuresAvailable = (this.futuresBalances[asset] || 0) - (this.futuresLockedBalances[asset] || 0);
  const binaryAvailable = (this.binaryBalances[asset] || 0) - (this.binaryLockedBalances[asset] || 0);
  const forexAvailable = (this.forexBalances[asset] || 0) - (this.forexLockedBalances[asset] || 0);
  const legacyAvailable = (this.balances[asset] || 0) - (this.lockedBalances[asset] || 0);
  
  return spotAvailable + futuresAvailable + binaryAvailable + forexAvailable + legacyAvailable;
};

// Legacy method for backward compatibility
walletSchema.methods.hasBalance = function(asset, amount) {
  return this.getTotalAvailableBalance(asset) >= amount;
};

// Lock balance in specific panel with automatic transfer
walletSchema.methods.lockPanelBalance = async function(panel, asset, amount, session = null) {
  if (!this.hasPanelBalance(panel, asset, amount)) {
    throw new Error(`Insufficient ${asset} balance. Total available: $${this.getTotalAvailableBalance(asset).toFixed(2)}, Required: $${amount.toFixed(2)}`);
  }
  
  // Check if panel has direct balance, if not, auto-transfer from other panels
  const { balanceField, lockedField } = this.getPanelFields(panel);
  
  const currentBalance = this[balanceField][asset] || 0;
  const currentLocked = this[lockedField][asset] || 0;
  const currentAvailable = currentBalance - currentLocked;
  
  // If panel doesn't have enough, auto-transfer from other panels
  if (currentAvailable < amount) {
    const needed = amount - currentAvailable;
    await this.autoTransferToPanelFromOthers(panel, asset, needed, session);
  }
  
  // Now lock the balance
  this[lockedField][asset] = (this[lockedField][asset] || 0) + amount;
  return this.save(session ? { session } : {});
};

// Legacy method - locks in legacy balance system
walletSchema.methods.lockBalance = function(asset, amount) {
  if (!this.hasBalance(asset, amount)) {
    throw new Error(`Insufficient ${asset} balance`);
  }
  
  this.lockedBalances[asset] = (this.lockedBalances[asset] || 0) + amount;
  return this.save();
};

// Unlock balance from specific panel
walletSchema.methods.unlockPanelBalance = function(panel, asset, amount, session = null) {
  const { lockedField } = this.getPanelFields(panel);
  const previousLocked = this[lockedField][asset] || 0;
  this[lockedField][asset] = Math.max(0, previousLocked - amount);
  console.log(`💰 UNLOCKED ${amount} ${asset} from ${panel} panel. Locked: ${previousLocked} → ${this[lockedField][asset]}`);
  return this.save(session ? { session } : {});
};

// Legacy method
walletSchema.methods.unlockBalance = function(asset, amount) {
  this.lockedBalances[asset] = Math.max(0, (this.lockedBalances[asset] || 0) - amount);
  return this.save();
};

// Add balance to specific panel
walletSchema.methods.addPanelBalance = function(panel, asset, amount, session = null) {
  const { balanceField } = this.getPanelFields(panel);
  this[balanceField][asset] = (this[balanceField][asset] || 0) + amount;
  console.log(`💰 ADDED ${amount} ${asset} to ${panel} panel. New balance: ${this[balanceField][asset]}`);
  return this.save(session ? { session } : {});
};

// Legacy method - adds to legacy balance (should migrate to spot)
walletSchema.methods.addBalance = function(asset, amount) {
  this.balances[asset] = (this.balances[asset] || 0) + amount;
  return this.save();
};

// Subtract balance from specific panel with automatic transfer
walletSchema.methods.subtractPanelBalance = async function(panel, asset, amount, session = null) {
  if (!this.hasPanelBalance(panel, asset, amount)) {
    const totalAvailable = this.getTotalAvailableBalance(asset);
    throw new Error(`Insufficient ${asset} balance. Total available: $${totalAvailable.toFixed(2)}, Required: $${amount.toFixed(2)}`);
  }
  
  // Check if panel has enough AVAILABLE balance (considering locked funds)
  const { balanceField, lockedField } = this.getPanelFields(panel);
  const currentBalance = this[balanceField][asset] || 0;
  const currentLocked = this[lockedField][asset] || 0;
  const currentAvailable = currentBalance - currentLocked;
  
  console.log(`💰 SUBTRACT ${amount} ${asset} from ${panel}: balance=${currentBalance}, locked=${currentLocked}, available=${currentAvailable}`);
  
  // If panel doesn't have enough available balance, auto-transfer from other panels
  if (currentAvailable < amount) {
    const needed = amount - currentAvailable;
    console.log(`💸 AUTO-TRANSFER NEEDED: ${needed} ${asset} to ${panel} panel`);
    await this.autoTransferToPanelFromOthers(panel, asset, needed, session);
  }
  
  // Now subtract the balance
  this[balanceField][asset] -= amount;
  console.log(`💰 SUBTRACTED ${amount} ${asset} from ${panel}. New balance: ${this[balanceField][asset]}`);
  return this.save(session ? { session } : {});
};

// Legacy method
walletSchema.methods.subtractBalance = function(asset, amount) {
  if (!this.hasBalance(asset, amount)) {
    throw new Error(`Insufficient ${asset} balance`);
  }
  
  this.balances[asset] -= amount;
  return this.save();
};

// Auto-transfer from other panels to target panel
walletSchema.methods.autoTransferToPanelFromOthers = async function(targetPanel, asset, amount, session = null) {
  const panels = ['spot', 'futures', 'binary', 'forex', 'legacy'];
  let remainingNeeded = amount;
  
  console.log(`💰 AUTO-TRANSFER: Need ${amount} ${asset} in ${targetPanel} panel`);
  
  for (const sourcePanel of panels) {
    if (sourcePanel === targetPanel || remainingNeeded <= 0) continue;
    
    let sourceBalance, sourceLocked;
    if (sourcePanel === 'legacy') {
      sourceBalance = this.balances[asset] || 0;
      sourceLocked = this.lockedBalances[asset] || 0;
    } else {
      const balanceField = `${sourcePanel}Balances`;
      const lockedField = `${sourcePanel}LockedBalances`;
      sourceBalance = this[balanceField][asset] || 0;
      sourceLocked = this[lockedField][asset] || 0;
    }
    
    const sourceAvailable = sourceBalance - sourceLocked;
    if (sourceAvailable > 0) {
      const transferAmount = Math.min(sourceAvailable, remainingNeeded);
      
      // Transfer from source to target
      if (sourcePanel === 'legacy') {
        this.balances[asset] -= transferAmount;
      } else {
        const sourceBalanceField = `${sourcePanel}Balances`;
        this[sourceBalanceField][asset] -= transferAmount;
      }
      
      const targetBalanceField = `${targetPanel}Balances`;
      this[targetBalanceField][asset] = (this[targetBalanceField][asset] || 0) + transferAmount;
      
      remainingNeeded -= transferAmount;
      console.log(`💰 TRANSFERRED: ${transferAmount} ${asset} from ${sourcePanel} to ${targetPanel}`);
    }
  }
  
  if (remainingNeeded > 0) {
    throw new Error(`Could not auto-transfer sufficient funds. Still need ${remainingNeeded} ${asset}`);
  }
  
  await this.save(session ? { session } : {});
  return amount;
};

// Transfer between panels with proper available balance checking and legacy panel support
walletSchema.methods.transferBetweenPanels = async function(fromPanel, toPanel, asset, amount, session = null) {
  // Helper function to get balance fields for a panel (handles legacy panel)
  const getBalanceFields = (panel) => {
    if (panel === 'legacy') {
      return { balanceField: 'balances', lockedField: 'lockedBalances' };
    }
    return { balanceField: `${panel}Balances`, lockedField: `${panel}LockedBalances` };
  };
  
  // Get balance fields for source panel
  const { balanceField: fromBalanceField, lockedField: fromLockedField } = getBalanceFields(fromPanel);
  const fromBalance = this[fromBalanceField][asset] || 0;
  const fromLocked = this[fromLockedField][asset] || 0;
  const fromAvailable = fromBalance - fromLocked;
  
  console.log(`💰 PANEL TRANSFER: ${amount} ${asset} from ${fromPanel} to ${toPanel}. Available: ${fromAvailable}`);
  
  if (fromAvailable < amount) {
    // Check if we have total availability across all panels
    const totalAvailable = this.getTotalAvailableBalance(asset);
    if (totalAvailable < amount) {
      throw new Error(`Insufficient ${asset} balance. Total available: $${totalAvailable.toFixed(2)}, Required: $${amount.toFixed(2)}`);
    }
    
    // Auto-transfer to source panel first, then proceed with transfer (only if not legacy)
    if (fromPanel !== 'legacy') {
      const needed = amount - fromAvailable;
      console.log(`🔄 AUTO-TRANSFER NEEDED: ${needed} ${asset} to ${fromPanel} for panel transfer`);
      await this.autoTransferToPanelFromOthers(fromPanel, asset, needed, session);
    } else {
      throw new Error(`Cannot auto-transfer to legacy panel. Available: ${fromAvailable}, Required: ${amount}`);
    }
  }
  
  // Get balance fields for destination panel
  const { balanceField: toBalanceField } = getBalanceFields(toPanel);
  
  // Subtract from source panel
  this[fromBalanceField][asset] = (this[fromBalanceField][asset] || 0) - amount;
  
  // Add to destination panel  
  this[toBalanceField][asset] = (this[toBalanceField][asset] || 0) + amount;
  
  console.log(`✅ PANEL TRANSFER COMPLETED: ${amount} ${asset} from ${fromPanel} to ${toPanel}`);
  await this.save(session ? { session } : {});
  
  // Return transfer result with new balances and wallet type
  return {
    fromPanel,
    toPanel,
    asset,
    amount,
    newBalances: this.getAllPanelBalances(),
    walletType: this.type
  };
};

// Panel balance transfer (for locked/unlocked within same panel) with proper available balance checking
walletSchema.methods.transferPanelBalance = function(panel, asset, amount, fromLocked = false, session = null) {
  const balanceField = `${panel}Balances`;
  const lockedField = `${panel}LockedBalances`;
  
  if (fromLocked) {
    // Transfer from locked to balance within same panel
    const currentLocked = this[lockedField][asset] || 0;
    if (currentLocked < amount) {
      throw new Error(`Cannot unlock ${amount} ${asset} from ${panel} panel - only ${currentLocked} locked`);
    }
    
    this[lockedField][asset] = currentLocked - amount;
    this[balanceField][asset] = (this[balanceField][asset] || 0) + amount;
    console.log(`🔓 UNLOCKED ${amount} ${asset} in ${panel} panel`);
  } else {
    // Lock balance within panel - check available balance first
    const currentBalance = this[balanceField][asset] || 0;
    const currentLocked = this[lockedField][asset] || 0;
    const currentAvailable = currentBalance - currentLocked;
    
    if (currentAvailable < amount) {
      throw new Error(`Cannot lock ${amount} ${asset} in ${panel} panel - only ${currentAvailable} available (${currentBalance} total, ${currentLocked} locked)`);
    }
    
    this[balanceField][asset] -= amount;
    this[lockedField][asset] = currentLocked + amount;
    console.log(`🔒 LOCKED ${amount} ${asset} in ${panel} panel`);
  }
  
  return this.save(session ? { session } : {});
};

// Legacy transfer method
walletSchema.methods.transfer = function(asset, amount, fromLocked = false) {
  if (fromLocked) {
    // Transfer from locked to balance
    this.lockedBalances[asset] = Math.max(0, (this.lockedBalances[asset] || 0) - amount);
    this.balances[asset] = (this.balances[asset] || 0) + amount;
  } else {
    // Lock balance
    if (!this.hasBalance(asset, amount)) {
      throw new Error(`Insufficient ${asset} balance`);
    }
    this.balances[asset] -= amount;
    this.lockedBalances[asset] = (this.lockedBalances[asset] || 0) + amount;
  }
  
  return this.save();
};

// Initialize funded account with 10k USDT after approval
walletSchema.methods.initializeFundedAccount = function() {
  if (this.type !== 'funded') {
    throw new Error('Can only initialize funded account wallets');
  }
  
  if (this.fundedAccountStatus !== 'approved') {
    throw new Error('Funded account must be approved before initialization');
  }
  
  // Set initial funded balances - 10k USDT distributed across panels
  this.spotBalances = {
    USD: 0,
    BTC: 0,
    ETH: 0,
    USDT: 3000, // $3,000 USDT in spot
    USDC: 0
  };
  
  this.futuresBalances = {
    USD: 0,
    BTC: 0,
    ETH: 0,
    USDT: 3000, // $3,000 USDT in futures
    USDC: 0
  };
  
  this.binaryBalances = {
    USD: 0,
    BTC: 0,
    ETH: 0,
    USDT: 2000, // $2,000 USDT in binary
    USDC: 0
  };
  
  this.forexBalances = {
    USD: 0,
    BTC: 0,
    ETH: 0,
    USDT: 2000, // $2,000 USDT in forex
    USDC: 0
  };
  
  // Clear all locked balances
  this.spotLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.futuresLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.binaryLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.forexLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  
  // Clear legacy balances
  this.balances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.lockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  
  this.canWithdraw = false; // Funded accounts cannot withdraw
  
  return this.save();
};

// Static methods
// Static method to create both real and funded wallets for new user
walletSchema.statics.createWallets = async function(userId) {
  // Create real wallet
  const realWallet = new this({
    userId,
    type: 'real',
    // Real wallet balances start empty  
    spotBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    futuresBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    binaryBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    forexBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    spotLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    futuresLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    binaryLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    forexLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    // Keep legacy structure for backward compatibility
    balances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    canWithdraw: true
  });
  
  // Create funded wallet (inactive until payment)
  const fundedWallet = new this({
    userId,
    type: 'funded',
    fundedAccountStatus: 'pending_payment',
    // Funded wallet balances start empty until activated
    spotBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    futuresBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    binaryBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    forexBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    spotLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    futuresLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    binaryLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    forexLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    balances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    canWithdraw: false
  });
  
  await realWallet.save();
  await fundedWallet.save();
  return { realWallet, fundedWallet };
};

// Static method to create funded account after payment
walletSchema.statics.createFundedAccount = async function(userId, paymentDetails = {}) {
  const fundedWallet = new this({
    userId,
    type: 'funded',
    fundedAccountStatus: 'pending_approval',
    fundedAccountPayment: {
      ...paymentDetails,
      paymentStatus: 'completed'
    },
    // Funded wallet balances start empty until approved
    spotBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    futuresBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    binaryBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    forexBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    spotLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    futuresLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    binaryLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    forexLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    balances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
    canWithdraw: false
  });
  
  await fundedWallet.save();
  return fundedWallet;
};

// Static method to get or create super admin wallet
walletSchema.statics.getSuperAdminWallet = async function() {
  let superAdminWallet = await this.findOne({ type: 'super_admin' });
  
  if (!superAdminWallet) {
    // Create super admin wallet with a default admin user ID (we'll use the first admin user)
    const User = mongoose.model('User');
    const adminUser = await User.findOne({ isAdmin: true });
    
    if (!adminUser) {
      throw new Error('No admin user found to assign super admin wallet');
    }
    
    superAdminWallet = new this({
      userId: adminUser._id,
      type: 'super_admin',
      // Super admin balances in spot panel
      spotBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
      futuresBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
      binaryBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
      spotLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
      futuresLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
      binaryLockedBalances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 },
      // Keep legacy structure
      balances: { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 }
    });
    
    await superAdminWallet.save();
    console.log('Created super admin wallet');
  }
  
  return superAdminWallet;
};

// Migration method to move legacy balances to spot panel
walletSchema.methods.migrateLegacyBalances = function(session = null) {
  let migrated = false;
  
  // Move legacy balances to spot panel
  for (const [asset, balance] of Object.entries(this.balances)) {
    if (balance > 0) {
      this.spotBalances[asset] = (this.spotBalances[asset] || 0) + balance;
      this.balances[asset] = 0;
      migrated = true;
    }
  }
  
  // Move legacy locked balances to spot locked
  for (const [asset, locked] of Object.entries(this.lockedBalances)) {
    if (locked > 0) {
      this.spotLockedBalances[asset] = (this.spotLockedBalances[asset] || 0) + locked;
      this.lockedBalances[asset] = 0;
      migrated = true;
    }
  }
  
  return migrated ? this.save(session ? { session } : {}) : Promise.resolve(this);
};

// Get panel balance for trading logic
walletSchema.methods.getPanelBalance = function(panel, asset) {
  const balanceField = `${panel}Balances`;
  const lockedField = `${panel}LockedBalances`;
  
  const balance = this[balanceField][asset] || 0;
  const locked = this[lockedField][asset] || 0;
  
  return {
    total: balance,
    locked: locked,
    available: balance - locked
  };
};

// Get all panel balances for frontend display
walletSchema.methods.getAllPanelBalances = function() {
  const panels = ['spot', 'futures', 'binary'];
  const assets = ['USD', 'BTC', 'ETH', 'USDT', 'USDC'];
  
  const result = {};
  
  for (const panel of panels) {
    result[panel] = {};
    for (const asset of assets) {
      result[panel][asset] = this.getPanelBalance(panel, asset);
    }
  }
  
  // Include legacy balances for backward compatibility
  result.legacy = {};
  for (const asset of assets) {
    const balance = this.balances[asset] || 0;
    const locked = this.lockedBalances[asset] || 0;
    result.legacy[asset] = {
      total: balance,
      locked: locked,
      available: balance - locked
    };
  }
  
  return result;
};

// Get available panel balances (similar to getAllPanelBalances but only available amounts)
walletSchema.methods.getAvailablePanelBalances = function() {
  const panels = ['spot', 'futures', 'binary'];
  const assets = ['USD', 'BTC', 'ETH', 'USDT', 'USDC'];
  
  const result = {};
  
  for (const panel of panels) {
    result[panel] = {};
    for (const asset of assets) {
      const panelBalance = this.getPanelBalance(panel, asset);
      result[panel][asset] = panelBalance.available;
    }
  }
  
  // Include legacy available balances
  result.legacy = {};
  for (const asset of assets) {
    const balance = this.balances[asset] || 0;
    const locked = this.lockedBalances[asset] || 0;
    result.legacy[asset] = Math.max(0, balance - locked);
  }
  
  return result;
};

// Reset funded wallet to initial state
walletSchema.methods.resetFunded = async function() {
  if (this.type !== 'funded') {
    throw new Error('Can only reset funded wallets');
  }
  
  // Reset all panel balances to initial funded state (10k USD)
  this.spotBalances = { USD: 10000, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.futuresBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.binaryBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.forexBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  
  // Reset all locked balances
  this.spotLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.futuresLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.binaryLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.forexLockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  
  // Reset legacy balances for compatibility
  this.balances = { USD: 10000, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  this.lockedBalances = { USD: 0, BTC: 0, ETH: 0, USDT: 0, USDC: 0 };
  
  // Update reset tracking
  this.lastReset = new Date();
  this.resetCount = (this.resetCount || 0) + 1;
  
  return this.save();
};

// Static method to collect fees
walletSchema.statics.collectFee = async function(asset, amount, session = null) {
  const superAdminWallet = await this.getSuperAdminWallet();
  
  if (session) {
    // Add fees to spot panel of super admin wallet
    superAdminWallet.spotBalances[asset] = (superAdminWallet.spotBalances[asset] || 0) + amount;
    await superAdminWallet.save({ session });
  } else {
    await superAdminWallet.addPanelBalance('spot', asset, amount);
  }
  
  console.log(`Collected ${amount} ${asset} fee to super admin wallet`);
  return superAdminWallet;
};

module.exports = mongoose.model('Wallet', walletSchema);