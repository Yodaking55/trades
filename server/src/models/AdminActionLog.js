const mongoose = require('mongoose');

const adminActionLogSchema = new mongoose.Schema({
  // Actor information
  actorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  actorRole: {
    type: String,
    enum: ['user', 'sub_admin', 'super_admin'],
    required: true
  },
  actorEmail: {
    type: String,
    required: true
  },
  
  // Action details
  action: {
    type: String,
    required: true,
    maxlength: 100
  },
  category: {
    type: String,
    enum: ['user_management', 'organization', 'risk_policy', 'whitelist', 'wallet', 'trading', 'system', 'security'],
    required: true
  },
  description: {
    type: String,
    maxlength: 500
  },
  
  // Target information
  targetType: {
    type: String,
    enum: ['user', 'organization', 'risk_policy', 'whitelist', 'wallet', 'order', 'trade', 'system', 'invitation'],
    required: true
  },
  targetId: {
    type: mongoose.Schema.Types.ObjectId
  },
  targetIdentifier: {
    type: String, // email, name, code, etc.
    maxlength: 200
  },
  
  // Change tracking
  changes: {
    before: mongoose.Schema.Types.Mixed,
    after: mongoose.Schema.Types.Mixed,
    fields: [String] // specific fields that changed
  },
  
  // Request metadata
  metadata: {
    ip: String,
    userAgent: String,
    sessionId: String,
    requestId: String,
    apiEndpoint: String,
    httpMethod: String
  },
  
  // Impact assessment
  impact: {
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    affectedUsers: Number,
    financialImpact: Number, // USD amount if applicable
    systemWide: { type: Boolean, default: false }
  },
  
  // Status and result
  status: {
    type: String,
    enum: ['success', 'failure', 'partial', 'pending'],
    default: 'success'
  },
  errorMessage: String,
  
  // Compliance and retention
  retentionLevel: {
    type: String,
    enum: ['standard', 'extended', 'permanent'],
    default: 'standard'
  },
  complianceFlags: {
    audit: { type: Boolean, default: true },
    regulatory: { type: Boolean, default: false },
    forensic: { type: Boolean, default: false }
  },
  
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Compound indexes for efficient queries
adminActionLogSchema.index({ actorId: 1, createdAt: -1 });
adminActionLogSchema.index({ category: 1, createdAt: -1 });
adminActionLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
adminActionLogSchema.index({ 'impact.severity': 1, createdAt: -1 });
adminActionLogSchema.index({ status: 1, createdAt: -1 });

// Text index for search functionality
adminActionLogSchema.index({ 
  action: 'text', 
  description: 'text', 
  targetIdentifier: 'text' 
});

// Static method to log admin action
adminActionLogSchema.statics.logAction = async function(actionData) {
  try {
    const log = new this(actionData);
    await log.save();
    return log;
  } catch (error) {
    console.error('Failed to log admin action:', error);
    // Don't throw error to avoid breaking main operation
    return null;
  }
};

// Static method to get actions by actor
adminActionLogSchema.statics.getActionsByActor = function(actorId, options = {}) {
  const {
    limit = 100,
    skip = 0,
    category,
    startDate,
    endDate,
    severity
  } = options;
  
  let query = { actorId };
  
  if (category) query.category = category;
  if (severity) query['impact.severity'] = severity;
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .skip(skip)
    .populate('actorId', 'email role')
    .lean();
};

// Static method to get actions by target
adminActionLogSchema.statics.getActionsByTarget = function(targetType, targetId, options = {}) {
  const { limit = 50, skip = 0 } = options;
  
  return this.find({ targetType, targetId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .skip(skip)
    .populate('actorId', 'email role')
    .lean();
};

// Static method for compliance search
adminActionLogSchema.statics.complianceSearch = function(criteria = {}) {
  const {
    startDate,
    endDate,
    severity,
    category,
    actorId,
    searchText,
    limit = 1000
  } = criteria;
  
  let query = { 'complianceFlags.audit': true };
  
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }
  
  if (severity) query['impact.severity'] = severity;
  if (category) query.category = category;
  if (actorId) query.actorId = actorId;
  if (searchText) query.$text = { $search: searchText };
  
  return this.find(query)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('actorId', 'email role orgId')
    .lean();
};

// Method to anonymize sensitive data for retention
adminActionLogSchema.methods.anonymize = function() {
  this.actorEmail = 'anonymized@system.local';
  this.targetIdentifier = 'anonymized';
  this.metadata.ip = '0.0.0.0';
  this.metadata.userAgent = 'anonymized';
  
  if (this.changes && this.changes.before) {
    this.changes.before = { _anonymized: true };
  }
  if (this.changes && this.changes.after) {
    this.changes.after = { _anonymized: true };
  }
  
  return this.save();
};

module.exports = mongoose.model('AdminActionLog', adminActionLogSchema);