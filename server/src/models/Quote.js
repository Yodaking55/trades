const mongoose = require('mongoose');

const quoteSchema = new mongoose.Schema({
  symbol: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },
  text: {
    type: String,
    required: true,
    trim: true
  },
  author: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    required: true,
    enum: ['motivation', 'success', 'wisdom', 'love', 'life', 'business', 'leadership', 'innovation']
  },
  tags: [String],
  
  // Trading Data
  currentPrice: {
    type: Number,
    required: true,
    min: 0
  },
  previousPrice: {
    type: Number,
    default: 0
  },
  priceChange24h: {
    type: Number,
    default: 0
  },
  priceChangePercent24h: {
    type: Number,
    default: 0
  },
  volume24h: {
    type: Number,
    default: 0
  },
  marketCap: {
    type: Number,
    default: 0
  },
  
  // Market Data
  highPrice24h: Number,
  lowPrice24h: Number,
  openPrice24h: Number,
  totalSupply: {
    type: Number,
    default: 1000000 // 1M tokens per quote
  },
  circulatingSupply: {
    type: Number,
    default: 1000000
  },
  
  // Quote Metadata
  popularity: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  sentiment: {
    type: String,
    enum: ['bullish', 'bearish', 'neutral'],
    default: 'neutral'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isFeatured: {
    type: Boolean,
    default: false
  },
  
  // Creator Information
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  
  // Statistics
  totalTrades: { type: Number, default: 0 },
  totalVolume: { type: Number, default: 0 },
  uniqueTraders: { type: Number, default: 0 },
  
  lastPriceUpdate: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes (removed duplicate symbol index - unique: true already creates it)
quoteSchema.index({ category: 1 });
quoteSchema.index({ isActive: 1 });
quoteSchema.index({ isFeatured: 1 });
quoteSchema.index({ popularity: -1 });
quoteSchema.index({ volume24h: -1 });
quoteSchema.index({ marketCap: -1 });
quoteSchema.index({ tags: 1 });
quoteSchema.index({ lastPriceUpdate: 1 });

// Virtual for price change direction
quoteSchema.virtual('priceDirection').get(function() {
  if (this.priceChange24h > 0) return 'up';
  if (this.priceChange24h < 0) return 'down';
  return 'neutral';
});

// Method to update price and calculate changes
quoteSchema.methods.updatePrice = function(newPrice) {
  this.previousPrice = this.currentPrice;
  const oldPrice = this.currentPrice;
  this.currentPrice = newPrice;
  this.priceChange24h = newPrice - oldPrice;
  this.priceChangePercent24h = oldPrice > 0 ? ((newPrice - oldPrice) / oldPrice) * 100 : 0;
  this.lastPriceUpdate = new Date();
  
  // Update market cap
  this.marketCap = this.currentPrice * this.circulatingSupply;
  
  return this.save();
};

module.exports = mongoose.model('Quote', quoteSchema);