const mongoose = require('mongoose');

const organizationSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  inviteCode: {
    type: String,
    unique: true,
    required: true,
    uppercase: true,
    minlength: 8,
    maxlength: 12
  },
  description: {
    type: String,
    maxlength: 500
  },
  membersCount: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  settings: {
    maxMembers: { type: Number, default: 100 },
    allowPublicInvites: { type: Boolean, default: true },
    autoApproveMembers: { type: Boolean, default: true }
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Generate unique invite code
organizationSchema.pre('save', async function(next) {
  if (!this.inviteCode) {
    this.inviteCode = await this.constructor.generateInviteCode();
  }
  this.updatedAt = new Date();
  next();
});

// Static method to generate unique invite code
organizationSchema.statics.generateInviteCode = async function() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code;
  let exists = true;
  
  while (exists) {
    code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    const existing = await this.findOne({ inviteCode: code });
    exists = !!existing;
  }
  
  return code;
};

// Update members count
organizationSchema.methods.updateMemberCount = async function() {
  const User = mongoose.model('User');
  const count = await User.countDocuments({ orgId: this._id });
  this.membersCount = count;
  return this.save();
};

// Index for efficient queries (inviteCode already has unique: true, so no need to duplicate)
organizationSchema.index({ ownerId: 1 });
organizationSchema.index({ isActive: 1 });

module.exports = mongoose.model('Organization', organizationSchema);