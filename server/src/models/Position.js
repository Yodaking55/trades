const mongoose = require('mongoose');

// Sub-schema for FIFO lot tracking (spot trading)
const lotSchema = new mongoose.Schema({
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  fee: {
    type: Number,
    default: 0
  },
  filledAt: {
    type: Date,
    default: Date.now
  }
});

const positionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Position identification
  walletType: {
    type: String,
    enum: ['funded', 'real'],
    required: true
  },
  market: {
    type: String,
    enum: ['spot', 'futures', 'forex'],
    required: true
  },
  symbol: {
    type: String,
    required: true // e.g., 'BTC/USDT', 'EUR/USD', etc.
  },
  side: {
    type: String,
    enum: ['buy', 'sell', 'long', 'short'],
    required: true
  },
  
  // Position size and pricing
  size: {
    type: Number,
    required: true,
    min: 0
  },
  avgEntryPrice: {
    type: Number,
    required: true,
    min: 0
  },
  totalCost: {
    type: Number,
    required: true,
    min: 0
  },
  
  // PnL tracking
  realizedPnlUsd: {
    type: Number,
    default: 0
  },
  unrealizedPnlUsd: {
    type: Number,
    default: 0
  },
  
  // Futures specific fields
  leverage: {
    type: Number,
    default: 1,
    min: 1,
    max: 100
  },
  marginMode: {
    type: String,
    enum: ['cross', 'isolated'],
    default: 'cross'
  },
  collateralUsd: {
    type: Number,
    default: 0
  },
  liquidationPrice: {
    type: Number,
    min: 0
  },
  maintenanceTierId: {
    type: Number,
    default: 1
  },
  
  // Forex specific fields
  forexPair: {
    type: String // e.g., 'EUR/USD'
  },
  
  // FIFO lots for spot trading (for partial sells)
  lots: [lotSchema],
  
  // Fees and costs
  totalFees: {
    type: Number,
    default: 0
  },
  
  // Status
  status: {
    type: String,
    enum: ['open', 'closed'],
    default: 'open'
  },
  
  // Risk management
  stopLoss: Number,
  takeProfit: Number,
  
  // Timestamps
  openedAt: {
    type: Date,
    default: Date.now
  },
  closedAt: Date,
  lastUpdatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Side normalization utility
positionSchema.statics.normalizeSide = function(side, market) {
  // For futures: normalize to long/short
  if (market === 'futures') {
    if (['buy', 'up', 'long'].includes(side)) return 'long';
    if (['sell', 'down', 'short'].includes(side)) return 'short';
  }
  
  // For spot/forex: normalize to buy/sell
  if (['buy', 'up', 'long'].includes(side)) return 'buy';
  if (['sell', 'down', 'short'].includes(side)) return 'sell';
  
  return side; // fallback
};

// Compound unique index to prevent duplicate positions
// Original compound index for spot/forex (allows same-side consolidation)
positionSchema.index({ 
  userId: 1, 
  walletType: 1, 
  market: 1, 
  symbol: 1, 
  side: 1 
}, { 
  unique: true,
  partialFilterExpression: { status: 'open' }
});
/*
// Futures-specific index: only ONE open position per symbol (Binance-style)
positionSchema.index({
  userId: 1,
  walletType: 1, 
  market: 1,
  symbol: 1
}, {
  unique: true,
  partialFilterExpression: { status: 'open', market: 'futures' }
});
*/
// Other indexes for queries
positionSchema.index({ userId: 1, status: 1 });
positionSchema.index({ market: 1, status: 1 });
positionSchema.index({ symbol: 1, status: 1 });
positionSchema.index({ liquidationPrice: 1 }); // For futures liquidation monitoring

// Pre-save middleware
positionSchema.pre('save', function(next) {
  this.lastUpdatedAt = new Date();
  
  // Calculate total cost for consistency
  if (this.size && this.avgEntryPrice) {
    this.totalCost = this.size * this.avgEntryPrice;
  }
  
  next();
});

// Methods
positionSchema.methods.applyFill = function(quantity, price, fee = 0, side = 'same') {
  const isSameSide = side === 'same' || side === this.side;
  
  if (isSameSide) {
    // Increase position size (accumulate)
    const newTotalCost = this.totalCost + (quantity * price);
    const newSize = this.size + quantity;
    
    // Update average entry price
    this.avgEntryPrice = newTotalCost / newSize;
    this.size = newSize;
    this.totalCost = newTotalCost;
    this.totalFees += fee;
    
    // For spot trading, add to FIFO lots
    if (this.market === 'spot') {
      this.lots.push({
        quantity: quantity,
        price: price,
        fee: fee,
        filledAt: new Date()
      });
    }
  } else {
    // Opposite side - reduce position (partial or full close)
    if (quantity >= this.size) {
      // Full close
      if (this.market === 'spot') {
        // Use FIFO accounting for spot
        this.consumeFIFOLots(this.size, price);
        // Add sell fee and subtract from realized PnL
        this.totalFees += fee;
        this.realizedPnlUsd -= fee;
      } else {
        // Use average price for futures/forex
        const closingValue = this.size * price;
        const openingValue = this.size * this.avgEntryPrice;
        
        if (this.side === 'buy' || this.side === 'long') {
          this.realizedPnlUsd += closingValue - openingValue - fee;
        } else {
          this.realizedPnlUsd += openingValue - closingValue - fee;
        }
        this.totalFees += fee;
      }
      
      this.status = 'closed';
      this.closedAt = new Date();
      this.size = 0;
      this.totalCost = 0;
    } else {
      // Partial close
      const closingQuantity = quantity;
      const remainingQuantity = this.size - quantity;
      
      if (this.market === 'spot') {
        // Use FIFO accounting for spot (this also updates realizedPnlUsd)
        this.consumeFIFOLots(closingQuantity, price);
        // Add sell fee and subtract from realized PnL
        this.totalFees += fee;
        this.realizedPnlUsd -= fee;
      } else {
        // Use average price for futures/forex
        const closingValue = closingQuantity * price;
        const closingCost = closingQuantity * this.avgEntryPrice;
        
        if (this.side === 'buy' || this.side === 'long') {
          this.realizedPnlUsd += closingValue - closingCost - fee;
        } else {
          this.realizedPnlUsd += closingCost - closingValue - fee;
        }
        this.totalFees += fee;
      }
      
      this.size = remainingQuantity;
      this.totalCost = remainingQuantity * this.avgEntryPrice;
    }
  }
  
  return this;
};

// FIFO lot consumption for spot sells with proper PnL calculation
positionSchema.methods.consumeFIFOLots = function(quantityToSell, salePrice) {
  let remainingToSell = quantityToSell;
  let realizedPnL = 0;
  let totalCostConsumed = 0;
  
  while (remainingToSell > 0 && this.lots.length > 0) {
    const lot = this.lots[0];
    
    if (lot.quantity <= remainingToSell) {
      // Consume entire lot
      const soldQuantity = lot.quantity;
      const costBasis = soldQuantity * lot.price;
      const saleProceeds = soldQuantity * salePrice;
      
      realizedPnL += saleProceeds - costBasis - lot.fee;
      totalCostConsumed += costBasis;
      remainingToSell -= soldQuantity;
      this.lots.shift();
    } else {
      // Partially consume lot
      const soldQuantity = remainingToSell;
      const costBasis = soldQuantity * lot.price;
      const saleProceeds = soldQuantity * salePrice;
      const proportionalFee = (soldQuantity / lot.quantity) * lot.fee;
      
      realizedPnL += saleProceeds - costBasis - proportionalFee;
      totalCostConsumed += costBasis;
      
      // Update remaining lot
      lot.quantity -= soldQuantity;
      lot.fee -= proportionalFee;
      remainingToSell = 0;
    }
  }
  
  // Update position's realized PnL
  this.realizedPnlUsd += realizedPnL;
  
  // Recalculate average entry price and total cost from remaining lots
  if (this.lots.length > 0) {
    let totalRemainingCost = 0;
    let totalRemainingQuantity = 0;
    
    this.lots.forEach(lot => {
      totalRemainingCost += lot.quantity * lot.price;
      totalRemainingQuantity += lot.quantity;
    });
    
    this.avgEntryPrice = totalRemainingCost / totalRemainingQuantity;
    this.totalCost = totalRemainingCost;
    this.size = totalRemainingQuantity;
  }
  
  return { realizedPnL, totalCostConsumed };
};

// Calculate unrealized PnL
positionSchema.methods.computeUnrealized = function(markPrice) {
  if (this.status === 'closed' || this.size === 0) {
    this.unrealizedPnlUsd = 0;
    return 0;
  }
  
  const currentValue = this.size * markPrice;
  const openingValue = this.size * this.avgEntryPrice;
  
  if (this.side === 'buy' || this.side === 'long') {
    this.unrealizedPnlUsd = currentValue - openingValue;
  } else {
    this.unrealizedPnlUsd = openingValue - currentValue;
  }
  
  return this.unrealizedPnlUsd;
};

// Calculate liquidation price for futures
positionSchema.methods.computeLiquidationPrice = function(accountEquity, maintenanceMarginRate = 0.005) {
  if (this.market !== 'futures' || this.status === 'closed') {
    return null;
  }
  
  const positionValue = this.size * this.avgEntryPrice;
  const initialMargin = positionValue / this.leverage;
  const maintenanceMargin = positionValue * maintenanceMarginRate;
  
  // Liquidation occurs when equity = maintenance margin
  // equity = initial margin + unrealized PnL
  // For long: unrealized PnL = size * (mark - entry)
  // For short: unrealized PnL = size * (entry - mark)
  
  let liqPrice;
  if (this.side === 'long' || this.side === 'buy') {
    // Long position: liqPrice = entry - (initialMargin - maintenanceMargin) / size
    liqPrice = this.avgEntryPrice - (initialMargin - maintenanceMargin) / this.size;
  } else {
    // Short position: liqPrice = entry + (initialMargin - maintenanceMargin) / size  
    liqPrice = this.avgEntryPrice + (initialMargin - maintenanceMargin) / this.size;
  }
  
  this.liquidationPrice = Math.max(0, liqPrice);
  return this.liquidationPrice;
};

// Convert to DTO for API responses
positionSchema.methods.toDTO = function() {
  return {
    id: this._id,
    userId: this.userId,
    walletType: this.walletType,
    market: this.market,
    symbol: this.symbol,
    forexPair: this.forexPair,
    side: this.side,
    size: this.size,
    avgEntryPrice: this.avgEntryPrice,
    totalCost: this.totalCost,
    realizedPnlUsd: this.realizedPnlUsd,
    unrealizedPnlUsd: this.unrealizedPnlUsd,
    leverage: this.leverage,
    liquidationPrice: this.liquidationPrice,
    totalFees: this.totalFees,
    status: this.status,
    lots: this.lots,
    openedAt: this.openedAt,
    closedAt: this.closedAt,
    lastUpdatedAt: this.lastUpdatedAt
  };
};

// Static methods
positionSchema.statics.findOrCreatePosition = async function(params, session = null) {
  const {
    userId,
    walletType,
    market,
    symbol,
    forexPair,
    side,
    quantity,
    price,
    fee = 0
  } = params;
  
  // For futures - implement Binance-style position netting
  if (market === 'futures') {
    return await this.consolidateFuturesPosition({
      userId,
      walletType,
      market,
      symbol: symbol || forexPair,
      forexPair,
      side,
      quantity,
      price,
      fee,
      leverage: params.leverage || 1,
      marginMode: params.marginMode || 'cross'
    }, session);
  }
  
  // For spot trading - find or create position (similar to forex)
  if (market === 'spot') {
    const query = {
      userId,
      walletType,
      market,
      symbol: symbol || forexPair,
      side,
      status: 'open'
    };
    
    let position = await this.findOne(query).session(session);
    
    if (position) {
      // Update existing position with FIFO lot tracking
      position.applyFill(quantity, price, fee, 'same');
      await position.save({ session });
      console.log(`🔄 SPOT POSITION UPDATE: ${side} ${position.size} ${symbol || forexPair} @ avg $${position.avgEntryPrice}`);
    } else {
      // Create new position
      position = new this({
        userId,
        walletType,
        market,
        symbol: symbol || forexPair,
        forexPair,
        side,
        size: quantity,
        avgEntryPrice: price,
        totalCost: quantity * price,
        totalFees: fee,
        leverage: params.leverage || 1,
        marginMode: params.marginMode || 'cross'
      });
      
      // Initialize FIFO lots for spot trading
      position.lots.push({
        quantity: quantity,
        price: price,
        fee: fee,
        filledAt: new Date()
      });
      
      try {
        await position.save({ session });
        console.log(`🆕 NEW SPOT POSITION: ${side} ${quantity} ${symbol || forexPair} @ $${price}`);
      } catch (error) {
        if (error.code === 11000) {
          // Duplicate key error - position was created by another request or already exists
          console.log(`🔄 Duplicate detected, finding existing ${side} position for ${symbol || forexPair}`);
          const existingPos = await this.findOne({
            userId,
            walletType,
            market,
            symbol: symbol || forexPair,
            side,
            status: 'open'
          }).session(session);
          
          if (existingPos) {
            existingPos.applyFill(quantity, price, fee, 'same');
            await existingPos.save({ session });
            console.log(`🔄 SPOT POSITION UPDATE: ${side} ${existingPos.size} ${symbol || forexPair} @ avg $${existingPos.avgEntryPrice}`);
            return existingPos;
          }
        }
        throw error; // Re-throw if not a duplicate key error
      }
    }
    
    return position;
  }
  
  // For forex - use consolidation logic (same as before)
  const query = {
    userId,
    walletType,
    market,
    symbol: symbol || forexPair,
    side,
    status: 'open'
  };
  
  let position = await this.findOne(query).session(session);
  
  if (position) {
    // Update existing position
    position.applyFill(quantity, price, fee, 'same');
    await position.save({ session });
    console.log(`🔄 FOREX POSITION UPDATE: ${side} ${position.size} ${symbol || forexPair} @ avg $${position.avgEntryPrice}`);
  } else {
    // Create new position
    position = new this({
      userId,
      walletType,
      market,
      symbol: symbol || forexPair,
      forexPair,
      side,
      size: quantity,
      avgEntryPrice: price,
      totalCost: quantity * price,
      totalFees: fee,
      leverage: params.leverage || 1,
      marginMode: params.marginMode || 'cross'
    });
    
    await position.save({ session });
    console.log(`🆕 NEW FOREX POSITION: ${side} ${quantity} ${symbol || forexPair} @ $${price}`);
  }
  
  return position;
};

// Binance-style futures position consolidation
// In models/Position.js - Update the consolidateFuturesPosition method
positionSchema.statics.consolidateFuturesPosition = async function(params, session = null) {
  const {
    userId,
    walletType,
    market,
    symbol,
    forexPair,
    side,
    quantity,
    price,
    fee = 0,
    leverage = 1,
    marginMode = 'cross'
  } = params;
  
  // Normalize side first to ensure consistency
  const normalizedSide = this.normalizeSide(side, market);
  
  console.log(`🔄 FUTURES CONSOLIDATION: ${normalizedSide} ${quantity} ${symbol} @ $${price}`);
  
  // Try to find existing position with the same side
  let existingPosition = await this.findOne({
    userId,
    walletType,
    market,
    symbol,
    side: normalizedSide,
    status: 'open'
  }).session(session);
  
  if (existingPosition) {
    // Same side - add to existing position
    console.log(`📈 Adding to existing ${normalizedSide} position for ${symbol}`);
    existingPosition.applyFill(quantity, price, fee, 'same');
    await existingPosition.save({ session });
    console.log(`✅ UPDATED POSITION: ${existingPosition.side} ${existingPosition.size} ${symbol} @ avg $${existingPosition.avgEntryPrice}`);
    return existingPosition;
  }
  
  // Look for opposite side position for netting
  const oppositeSide = normalizedSide === 'long' ? 'short' : 'long';
  const oppositePosition = await this.findOne({
    userId,
    walletType,
    market,
    symbol,
    side: oppositeSide,
    status: 'open'
  }).session(session);
  
  if (oppositePosition) {
    // Opposite side exists - net the positions
    console.log(`⚖️ Netting ${normalizedSide} order against existing ${oppositeSide} position`);
    
    if (quantity < oppositePosition.size) {
      // Reduce existing opposite position
      oppositePosition.applyFill(quantity, price, fee, 'opposite');
      await oppositePosition.save({ session });
      console.log(`📉 REDUCED ${oppositeSide} POSITION: ${oppositePosition.size} ${symbol} remaining`);
      return oppositePosition;
    } else if (quantity === oppositePosition.size) {
      // Close existing position completely
      oppositePosition.applyFill(oppositePosition.size, price, fee, 'opposite');
      oppositePosition.status = 'closed';
      oppositePosition.closedAt = new Date();
      await oppositePosition.save({ session });
      console.log(`🔴 POSITION CLOSED: ${symbol} ${oppositeSide} fully netted out`);
      return oppositePosition;
    } else {
      // Close existing position and create new one with remaining quantity
      const remainingQuantity = quantity - oppositePosition.size;
      
      // Close existing position
      oppositePosition.applyFill(oppositePosition.size, price, fee, 'opposite');
      oppositePosition.status = 'closed';
      oppositePosition.closedAt = new Date();
      await oppositePosition.save({ session });
      
      // Create new position with remaining quantity
      try {
        const newPosition = new this({
          userId,
          walletType,
          market,
          symbol,
          forexPair,
          side: normalizedSide,
          size: remainingQuantity,
          avgEntryPrice: price,
          totalCost: remainingQuantity * price,
          totalFees: fee,
          leverage,
          marginMode
        });
        
        await newPosition.save({ session });
        console.log(`🔄 POSITION FLIPPED: ${oppositeSide} closed, new ${normalizedSide} ${remainingQuantity} ${symbol} @ $${price}`);
        return newPosition;
      } catch (error) {
        if (error.code === 11000) {
          // Race condition - position was created by another request
          console.log(`🔄 Race condition: ${normalizedSide} position already exists for ${symbol}`);
          const existingNewPos = await this.findOne({
            userId,
            walletType,
            market,
            symbol,
            side: normalizedSide,
            status: 'open'
          }).session(session);
          
          if (existingNewPos) {
            existingNewPos.applyFill(remainingQuantity, price, fee, 'same');
            await existingNewPos.save({ session });
            console.log(`✅ UPDATED NEW POSITION: ${existingNewPos.side} ${existingNewPos.size} ${symbol}`);
            return existingNewPos;
          }
        }
        throw error;
      }
    }
  }
  
  // No existing position - create new one
  try {
    const position = new this({
      userId,
      walletType,
      market,
      symbol,
      forexPair,
      side: normalizedSide,
      size: quantity,
      avgEntryPrice: price,
      totalCost: quantity * price,
      totalFees: fee,
      leverage,
      marginMode
    });
    
    await position.save({ session });
    console.log(`🆕 NEW FUTURES POSITION: ${normalizedSide} ${quantity} ${symbol} @ $${price}`);
    return position;
  } catch (error) {
    if (error.code === 11000) {
      // Race condition - position was created by another request
      console.log(`🔄 Race condition: ${normalizedSide} position already exists for ${symbol}`);
      const existingPos = await this.findOne({
        userId,
        walletType,
        market,
        symbol,
        side: normalizedSide,
        status: 'open'
      }).session(session);
      
      if (existingPos) {
        existingPos.applyFill(quantity, price, fee, 'same');
        await existingPos.save({ session });
        console.log(`✅ UPDATED EXISTING POSITION: ${existingPos.side} ${existingPos.size} ${symbol}`);
        return existingPos;
      }
    }
    throw error;
  }
};
// Get positions for a user
positionSchema.statics.getUserPositions = function(userId, filters = {}) {
  const query = { userId, ...filters };
  
  return this.find(query)
    .sort({ lastUpdatedAt: -1 });
};

// Get positions requiring liquidation monitoring (futures only)
positionSchema.statics.getPositionsForLiquidation = function() {
  return this.find({
    market: 'futures',
    status: 'open',
    liquidationPrice: { $exists: true, $gt: 0 }
  });
};

module.exports = mongoose.model('Position', positionSchema);