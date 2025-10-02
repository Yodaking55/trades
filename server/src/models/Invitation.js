const mongoose = require('mongoose');

const invitationSchema = new mongoose.Schema({
  code: {
    type: String,
    unique: true,
    required: true,
    uppercase: true
  },
  inviterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  },
  role: {
    type: String,
    enum: ['user', 'sub_admin'],
    default: 'user'
  },
  email: {
    type: String,
    lowercase: true,
    trim: true
  },
  maxUses: {
    type: Number,
    default: 1
  },
  usedCount: {
    type: Number,
    default: 0
  },
  expiresAt: {
    type: Date,
    required: true
  },
  acceptedBy: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    acceptedAt: {
      type: Date,
      default: Date.now
    }
  }],
  status: {
    type: String,
    enum: ['active', 'expired', 'exhausted', 'revoked'],
    default: 'active'
  },
  metadata: {
    permissions: [String],
    notes: String
  },
  
  // Marketing campaign tracking
  campaign: {
    name: String, // Campaign name (e.g., "Q4 Social Media Push")
    source: String, // Source (e.g., "facebook", "email", "linkedin")
    medium: String, // Medium (e.g., "social", "email", "paid-ads")
    term: String, // Campaign term/keyword
    content: String, // Content variant (e.g., "banner-v1")
    utmSource: String,
    utmMedium: String,
    utmCampaign: String,
    utmTerm: String,
    utmContent: String
  },
  
  // Referral tracking
  referralReward: {
    enabled: { type: Boolean, default: false },
    amount: { type: Number, default: 0 },
    currency: { type: String, default: 'USD' },
    tier: { type: String, enum: ['bronze', 'silver', 'gold', 'platinum'], default: 'bronze' }
  },
  
  // Performance metrics
  analytics: {
    clicks: { type: Number, default: 0 },
    conversions: { type: Number, default: 0 },
    lastClicked: Date,
    clicksHistory: [{
      timestamp: { type: Date, default: Date.now },
      userAgent: String,
      ip: String,
      referer: String
    }]
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Generate unique invitation code
invitationSchema.pre('save', async function(next) {
  if (!this.code) {
    this.code = await this.constructor.generateCode();
  }
  next();
});

// Static method to generate unique code
invitationSchema.statics.generateCode = async function() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  let exists = true;
  
  while (exists) {
    code = 'INV-';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    const existing = await this.findOne({ code });
    exists = !!existing;
  }
  
  return code;
};

// Check if invitation is valid
invitationSchema.methods.isValid = function() {
  const now = new Date();
  return this.status === 'active' && 
         this.expiresAt > now && 
         this.usedCount < this.maxUses;
};

// Use invitation
invitationSchema.methods.use = async function(userId) {
  if (!this.isValid()) {
    throw new Error('Invitation is not valid or has expired');
  }
  
  this.acceptedBy.push({ userId });
  this.usedCount += 1;
  this.analytics.conversions += 1;
  
  if (this.usedCount >= this.maxUses) {
    this.status = 'exhausted';
  }
  
  return this.save();
};

// Track click analytics
invitationSchema.methods.trackClick = async function(userAgent, ip, referer) {
  this.analytics.clicks += 1;
  this.analytics.lastClicked = new Date();
  
  // Keep only last 100 clicks for performance
  this.analytics.clicksHistory.push({
    timestamp: new Date(),
    userAgent: userAgent || '',
    ip: ip || '',
    referer: referer || ''
  });
  
  if (this.analytics.clicksHistory.length > 100) {
    this.analytics.clicksHistory = this.analytics.clicksHistory.slice(-100);
  }
  
  return this.save();
};

// Get conversion rate
invitationSchema.methods.getConversionRate = function() {
  if (this.analytics.clicks === 0) return 0;
  return ((this.analytics.conversions / this.analytics.clicks) * 100).toFixed(2);
};

// Set campaign info
invitationSchema.methods.setCampaign = function(campaignData) {
  if (campaignData) {
    this.campaign = {
      name: campaignData.name || '',
      source: campaignData.source || '',
      medium: campaignData.medium || '',
      term: campaignData.term || '',
      content: campaignData.content || '',
      utmSource: campaignData.utm_source || campaignData.utmSource || '',
      utmMedium: campaignData.utm_medium || campaignData.utmMedium || '',
      utmCampaign: campaignData.utm_campaign || campaignData.utmCampaign || '',
      utmTerm: campaignData.utm_term || campaignData.utmTerm || '',
      utmContent: campaignData.utm_content || campaignData.utmContent || ''
    };
  }
  return this;
};

// Static method for campaign analytics
invitationSchema.statics.getCampaignAnalytics = async function(filters = {}) {
  const matchStage = {};
  
  if (filters.campaignName) {
    matchStage['campaign.name'] = new RegExp(filters.campaignName, 'i');
  }
  if (filters.source) {
    matchStage['campaign.source'] = filters.source;
  }
  if (filters.dateFrom) {
    matchStage.createdAt = { $gte: new Date(filters.dateFrom) };
  }
  if (filters.dateTo) {
    matchStage.createdAt = { ...matchStage.createdAt, $lte: new Date(filters.dateTo) };
  }
  
  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: {
          campaign: '$campaign.name',
          source: '$campaign.source',
          medium: '$campaign.medium'
        },
        totalInvitations: { $sum: 1 },
        totalClicks: { $sum: '$analytics.clicks' },
        totalConversions: { $sum: '$analytics.conversions' },
        activeInvitations: {
          $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] }
        },
        rewardAmount: { $sum: '$referralReward.amount' }
      }
    },
    {
      $addFields: {
        conversionRate: {
          $cond: [
            { $gt: ['$totalClicks', 0] },
            { $multiply: [{ $divide: ['$totalConversions', '$totalClicks'] }, 100] },
            0
          ]
        }
      }
    },
    { $sort: { totalConversions: -1 } }
  ]);
};

// Auto-expire invitations
invitationSchema.methods.checkExpiry = function() {
  if (this.expiresAt <= new Date() && this.status === 'active') {
    this.status = 'expired';
    return this.save();
  }
  return Promise.resolve(this);
};

// Indexes (code already has unique: true, so no need to duplicate)
invitationSchema.index({ inviterId: 1 });
invitationSchema.index({ orgId: 1 });
invitationSchema.index({ status: 1 });
invitationSchema.index({ expiresAt: 1 });

module.exports = mongoose.model('Invitation', invitationSchema);