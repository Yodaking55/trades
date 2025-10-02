const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  type: {
    type: String,
    enum: [
      'trade_executed',
      'order_filled',
      'order_cancelled',
      'deposit_confirmed',
      'withdrawal_processed',
      'price_alert',
      'system_announcement',
      'security_alert',
      'kyc_update',
      'referral_reward',
      'maintenance_notice',
      'admin_payment_request',
      'account_approved',
      'account_rejected'
    ],
    required: true
  },
  
  title: {
    type: String,
    required: true,
    trim: true
  },
  
  message: {
    type: String,
    required: true,
    trim: true
  },
  
  // Priority level
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  
  // Status
  isRead: {
    type: Boolean,
    default: false
  },
  readAt: Date,
  
  // Action data
  actionUrl: String,
  actionLabel: String,
  
  // Related data
  relatedData: {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order'
    },
    tradeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trade'
    },
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction'
    },
    quoteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Quote'
    },
    amount: Number,
    asset: String,
    price: Number,
    // Fields for admin payment request notifications
    transactionHash: String,
    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Wallet'
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  
  // Delivery channels
  channels: {
    web: { type: Boolean, default: true },
    email: { type: Boolean, default: false },
    push: { type: Boolean, default: false },
    sms: { type: Boolean, default: false }
  },
  
  // Delivery status
  deliveryStatus: {
    web: {
      sent: { type: Boolean, default: false },
      sentAt: Date
    },
    email: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      error: String
    },
    push: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      error: String
    },
    sms: {
      sent: { type: Boolean, default: false },
      sentAt: Date,
      error: String
    }
  },
  
  // Metadata
  source: {
    type: String,
    enum: ['system', 'admin', 'trading_engine', 'blockchain_monitor'],
    default: 'system'
  },
  
  expiresAt: Date // For temporary notifications
}, {
  timestamps: true
});

// Indexes
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ type: 1 });
notificationSchema.index({ priority: 1 });
notificationSchema.index({ expiresAt: 1 });
notificationSchema.index({ 'relatedData.orderId': 1 });
notificationSchema.index({ 'relatedData.tradeId': 1 });
notificationSchema.index({ 'relatedData.transactionId': 1 });

// TTL index for expired notifications (removed duplicate)
// Note: This is not a duplicate as it has special expireAfterSeconds option

// Methods
notificationSchema.methods.markAsRead = function() {
  this.isRead = true;
  this.readAt = new Date();
  return this.save();
};

notificationSchema.methods.markDelivered = function(channel) {
  if (this.deliveryStatus[channel]) {
    this.deliveryStatus[channel].sent = true;
    this.deliveryStatus[channel].sentAt = new Date();
  }
  return this.save();
};

notificationSchema.methods.markDeliveryFailed = function(channel, error) {
  if (this.deliveryStatus[channel]) {
    this.deliveryStatus[channel].sent = false;
    this.deliveryStatus[channel].error = error;
  }
  return this.save();
};

// Statics
notificationSchema.statics.createTradeNotification = function(userId, tradeData) {
  return this.create({
    userId,
    type: 'trade_executed',
    title: 'Trade Executed',
    message: `Your ${tradeData.side} order for ${tradeData.quantity} ${tradeData.symbol} was executed at $${tradeData.price}`,
    relatedData: {
      tradeId: tradeData.tradeId,
      orderId: tradeData.orderId,
      quoteId: tradeData.quoteId,
      amount: tradeData.quantity,
      price: tradeData.price
    },
    actionUrl: `/trading/history/${tradeData.tradeId}`,
    actionLabel: 'View Trade'
  });
};

notificationSchema.statics.createDepositNotification = function(userId, transactionData) {
  return this.create({
    userId,
    type: 'deposit_confirmed',
    title: 'Deposit Confirmed',
    message: `Your deposit of ${transactionData.amount} ${transactionData.asset} has been confirmed`,
    relatedData: {
      transactionId: transactionData.transactionId,
      amount: transactionData.amount,
      asset: transactionData.asset
    },
    actionUrl: `/wallet/transactions/${transactionData.transactionId}`,
    actionLabel: 'View Transaction'
  });
};

notificationSchema.statics.createPriceAlert = function(userId, alertData) {
  return this.create({
    userId,
    type: 'price_alert',
    title: 'Price Alert',
    message: `${alertData.symbol} has ${alertData.direction === 'up' ? 'risen above' : 'fallen below'} $${alertData.targetPrice}`,
    relatedData: {
      quoteId: alertData.quoteId,
      price: alertData.currentPrice
    },
    actionUrl: `/trading/spot/${alertData.symbol}`,
    actionLabel: 'View Chart'
  });
};

notificationSchema.statics.createSystemNotification = function(title, message, priority = 'medium') {
  // Broadcast to all users (admin feature)
  return this.create({
    type: 'system_announcement',
    title,
    message,
    priority,
    channels: {
      web: true,
      email: true,
      push: true
    }
  });
};

notificationSchema.statics.createAdminPaymentRequestNotification = function(adminUserId, paymentData) {
  return this.create({
    userId: adminUserId,
    type: 'admin_payment_request',
    title: 'New Funded Account Payment Request',
    message: `${paymentData.username} has submitted a payment of ${paymentData.amount} ${paymentData.currency} for funded account activation`,
    priority: 'high',
    relatedData: {
      amount: paymentData.amount,
      asset: paymentData.currency,
      transactionHash: paymentData.transactionId,
      walletId: paymentData.walletId,
      userId: paymentData.userId
    },
    actionUrl: `/admin/funded-accounts/pending`,
    actionLabel: 'Review Request',
    channels: {
      web: true,
      email: false,
      push: false
    }
  });
};

notificationSchema.statics.getUnreadCount = function(userId) {
  return this.countDocuments({ userId, isRead: false });
};

notificationSchema.statics.markAllAsRead = function(userId) {
  return this.updateMany(
    { userId, isRead: false },
    { 
      isRead: true,
      readAt: new Date()
    }
  );
};

module.exports = mongoose.model('Notification', notificationSchema);