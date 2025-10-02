const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Quote reference - conditional based on trading mode  
  quoteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quote',
    required: function() { return this.tradingMode === 'spot'; }
  },
  
  // Symbol identifier for all trading modes
  symbol: {
    type: String,
    required: true,
    uppercase: true
  },
  
  // Order Details
  type: {
    type: String,
    enum: ['market', 'limit', 'stop', 'stop_limit'],
    required: true
  },
  side: {
    type: String,
    enum: ['buy', 'sell'],
    required: true
  },
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  dollarAmount: {
    type: Number,
    required: false, // Optional field for backward compatibility
    min: 0
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  stopPrice: Number, // For stop orders
  
  // Order Status
  status: {
    type: String,
    enum: ['pending', 'partially_filled', 'filled', 'cancelled', 'rejected'],
    default: 'pending'
  },
  filledQuantity: {
    type: Number,
    default: 0
  },
  remainingQuantity: {
    type: Number,
    required: true
  },
  averagePrice: Number,
  
  // Trading Mode
  tradingMode: {
    type: String,
    enum: ['spot', 'futures', 'forex'],
    default: 'spot'
  },
  
  // Wallet Type
  walletType: {
    type: String,
    enum: ['funded', 'real'],
    default: 'real'
  },
  
  // Futures specific
  leverage: {
    type: Number,
    default: 1,
    min: 1,
    max: 100
  },
  margin: Number,
  liquidationPrice: Number,
  
  // Forex options specific
  expiryTime: Date,
  prediction: {
    type: String,
    enum: ['up', 'down'] // Standardized prediction vocabulary
  },
  strikePrice: Number,
  
  // Forex specific
  forexPair: {
    type: String,
    required: function() { return this.tradingMode === 'forex'; },
    uppercase: true
  }, // e.g., 'EUR/USD', 'GBP/JPY'
  
  // Fees
  fees: {
    trading: { type: Number, default: 0 },
    funding: { type: Number, default: 0 },
    total: { type: Number, default: 0 }
  },
  
  // Timestamps
  placedAt: {
    type: Date,
    default: Date.now
  },
  filledAt: Date,
  cancelledAt: Date,
  expiresAt: Date, // For orders with expiry
  
  // Metadata
  clientOrderId: String,
  source: {
    type: String,
    enum: ['web', 'mobile', 'api', 'bot'],
    default: 'web'
  }
}, {
  timestamps: true
});

// Indexes
orderSchema.index({ userId: 1, status: 1 });
orderSchema.index({ quoteId: 1, status: 1 });
orderSchema.index({ status: 1, placedAt: 1 });
orderSchema.index({ tradingMode: 1 });
orderSchema.index({ expiryTime: 1 }); // For binary options
orderSchema.index({ clientOrderId: 1 });

// Pre-save middleware
orderSchema.pre('save', function(next) {
  // Calculate remaining quantity
  this.remainingQuantity = this.quantity - this.filledQuantity;
  
  // Calculate total fees
  this.fees.total = this.fees.trading + this.fees.funding;
  
  next();
});

// Methods
orderSchema.methods.fill = function(quantity, price) {
  const fillQuantity = Math.min(quantity, this.remainingQuantity);
  
  if (fillQuantity <= 0) return false;
  
  // Update average price
  const totalFilled = this.filledQuantity + fillQuantity;
  const totalValue = (this.averagePrice || 0) * this.filledQuantity + price * fillQuantity;
  this.averagePrice = totalValue / totalFilled;
  
  // Update quantities
  this.filledQuantity += fillQuantity;
  this.remainingQuantity -= fillQuantity;
  
  // Update status
  if (this.remainingQuantity === 0) {
    this.status = 'filled';
    this.filledAt = new Date();
  } else if (this.filledQuantity > 0) {
    this.status = 'partially_filled';
  }
  
  return fillQuantity;
};

orderSchema.methods.cancel = function() {
  if (this.status === 'pending' || this.status === 'partially_filled') {
    this.status = 'cancelled';
    this.cancelledAt = new Date();
    return true;
  }
  return false;
};

// Virtual for order value
orderSchema.virtual('totalValue').get(function() {
  return this.quantity * this.price;
});

// Virtual for filled value
orderSchema.virtual('filledValue').get(function() {
  return this.filledQuantity * (this.averagePrice || this.price);
});

module.exports = mongoose.model('Order', orderSchema);