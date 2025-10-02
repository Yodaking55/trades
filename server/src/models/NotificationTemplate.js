const mongoose = require('mongoose');

const notificationTemplateSchema = new mongoose.Schema({
  templateId: { 
    type: String, 
    unique: true, 
    required: true 
  },
  name: { 
    type: String, 
    required: true 
  },
  category: { 
    type: String, 
    enum: [
      'trading', 'wallet', 'security', 'kyc', 'marketing', 
      'system', 'price_alert', 'order_update', 'deposit', 'withdrawal'
    ], 
    required: true 
  },
  
  // Template content for different channels
  content: {
    email: {
      subject: String,
      htmlBody: String,
      textBody: String
    },
    push: {
      title: String,
      body: String,
      icon: String,
      badge: String,
      sound: String
    },
    sms: {
      message: String
    },
    inApp: {
      title: String,
      message: String,
      actionUrl: String,
      iconType: String
    }
  },
  
  // Template variables
  variables: [{
    name: String,
    type: { 
      type: String, 
      enum: ['string', 'number', 'date', 'boolean'] 
    },
    required: { 
      type: Boolean, 
      default: false 
    },
    description: String
  }],
  
  // Template settings
  priority: { 
    type: String, 
    enum: ['low', 'normal', 'high', 'urgent'], 
    default: 'normal' 
  },
  isActive: { 
    type: Boolean, 
    default: true 
  },
  
  // Delivery preferences
  defaultChannels: [{
    type: String,
    enum: ['email', 'push', 'sms', 'inApp']
  }],
  
  // Throttling settings
  throttling: {
    enabled: { 
      type: Boolean, 
      default: false 
    },
    maxPerHour: Number,
    maxPerDay: Number
  },
  
  createdAt: { 
    type: Date, 
    default: Date.now 
  },
  updatedAt: { 
    type: Date, 
    default: Date.now 
  }
}, {
  collection: 'notificationtemplates'
});

// Update the updatedAt field before saving
notificationTemplateSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('NotificationTemplate', notificationTemplateSchema);