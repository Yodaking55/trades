const mongoose = require('mongoose');

const notificationPreferenceSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Channel preferences
  channels: {
    email: {
      enabled: { type: Boolean, default: true },
      categories: [{
        type: String,
        enum: ['trading', 'wallet', 'security', 'kyc', 'marketing', 'system']
      }]
    },
    push: {
      enabled: { type: Boolean, default: true },
      categories: [{
        type: String,
        enum: ['trading', 'wallet', 'security', 'kyc', 'marketing', 'system']
      }]
    },
    sms: {
      enabled: { type: Boolean, default: false },
      categories: [{
        type: String,
        enum: ['security', 'kyc']
      }]
    },
    inApp: {
      enabled: { type: Boolean, default: true },
      categories: [{
        type: String,
        enum: ['trading', 'wallet', 'security', 'kyc', 'marketing', 'system']
      }]
    }
  },
  
  // Global settings
  doNotDisturb: {
    enabled: { type: Boolean, default: false },
    startTime: String, // HH:MM format
    endTime: String, // HH:MM format
    timezone: String
  },
  
  // Frequency limits
  frequency: {
    maxDailyNotifications: { type: Number, default: 50 },
    groupSimilar: { type: Boolean, default: true },
    digestMode: { type: Boolean, default: false }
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
  collection: 'notificationpreferences'
});

// Update the updatedAt field before saving
notificationPreferenceSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Ensure one preference per user
notificationPreferenceSchema.index({ userId: 1 }, { unique: true });

module.exports = mongoose.model('NotificationPreference', notificationPreferenceSchema);