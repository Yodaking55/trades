const mongoose = require('mongoose');

const priceAlertSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  quoteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Quote',
    required: true
  },
  
  symbol: {
    type: String,
    required: true,
    trim: true
  },
  
  alertType: {
    type: String,
    enum: ['price_above', 'price_below', 'price_change_percent'],
    required: true
  },
  
  targetValue: {
    type: Number,
    required: true
  },
  
  currentValue: {
    type: Number,
    required: true
  },
  
  isActive: {
    type: Boolean,
    default: true
  },
  
  isTriggered: {
    type: Boolean,
    default: false
  },
  
  triggerCount: {
    type: Number,
    default: 0
  },
  
  maxTriggers: {
    type: Number,
    default: 1
  },
  
  // Delivery channels for this alert
  deliveryChannels: {
    web: { type: Boolean, default: true },
    email: { type: Boolean, default: false },
    push: { type: Boolean, default: false },
    sms: { type: Boolean, default: false }
  },
  
  // Alert frequency (prevent spam)
  frequency: {
    type: String,
    enum: ['once', 'hourly', 'daily', 'always'],
    default: 'once'
  },
  
  lastTriggeredAt: Date,
  
  expiresAt: {
    type: Date,
    default: function() {
      // Default to 30 days from creation
      return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }
  }
}, {
  timestamps: true
});

// Indexes for efficient querying
priceAlertSchema.index({ userId: 1 });
priceAlertSchema.index({ symbol: 1 });
priceAlertSchema.index({ isActive: 1, isTriggered: 1 });

// TTL index for automatic cleanup of expired alerts (also creates the basic expiresAt index)
priceAlertSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Methods
priceAlertSchema.methods.trigger = async function() {
  this.isTriggered = true;
  this.triggerCount += 1;
  this.lastTriggeredAt = new Date();
  
  // Deactivate if max triggers reached
  if (this.triggerCount >= this.maxTriggers) {
    this.isActive = false;
  }
  
  return this.save();
};

priceAlertSchema.methods.reset = function() {
  this.isTriggered = false;
  this.triggerCount = 0;
  this.lastTriggeredAt = undefined;
  this.isActive = true;
  
  return this.save();
};

// Statics
priceAlertSchema.statics.getActiveAlerts = function(symbol) {
  return this.find({
    symbol,
    isActive: true,
    expiresAt: { $gt: new Date() }
  });
};

priceAlertSchema.statics.getUserAlerts = function(userId) {
  return this.find({ userId })
    .populate('quoteId', 'symbol name currentPrice')
    .sort({ createdAt: -1 });
};

priceAlertSchema.statics.checkPriceAlerts = async function(symbol, currentPrice) {
  const alerts = await this.getActiveAlerts(symbol);
  const triggeredAlerts = [];
  
  for (const alert of alerts) {
    let shouldTrigger = false;
    
    switch (alert.alertType) {
      case 'price_above':
        shouldTrigger = currentPrice >= alert.targetValue;
        break;
      case 'price_below':
        shouldTrigger = currentPrice <= alert.targetValue;
        break;
      case 'price_change_percent':
        const changePercent = ((currentPrice - alert.currentValue) / alert.currentValue) * 100;
        shouldTrigger = Math.abs(changePercent) >= alert.targetValue;
        break;
    }
    
    if (shouldTrigger) {
      // Check frequency to prevent spam
      if (alert.frequency === 'once' && alert.triggerCount > 0) {
        continue;
      }
      
      const now = new Date();
      if (alert.frequency === 'hourly' && alert.lastTriggeredAt) {
        const hoursSinceLastTrigger = (now - alert.lastTriggeredAt) / (1000 * 60 * 60);
        if (hoursSinceLastTrigger < 1) continue;
      }
      
      if (alert.frequency === 'daily' && alert.lastTriggeredAt) {
        const daysSinceLastTrigger = (now - alert.lastTriggeredAt) / (1000 * 60 * 60 * 24);
        if (daysSinceLastTrigger < 1) continue;
      }
      
      await alert.trigger();
      triggeredAlerts.push(alert);
    }
  }
  
  return triggeredAlerts;
};

module.exports = mongoose.model('PriceAlert', priceAlertSchema);