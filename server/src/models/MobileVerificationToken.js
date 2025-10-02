const mongoose = require('mongoose');

const mobileVerificationTokenSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true
  },
  token: {
    type: String,
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  expiresAt: {
    type: Date,
    required: true,
    default: () => new Date(Date.now() + 10 * 60 * 1000) // 10 minutes from now
  },
  verified: {
    type: Boolean,
    default: false
  },
  attempts: {
    type: Number,
    default: 0,
    max: 5 // Limit verification attempts
  }
}, {
  timestamps: true
});

// Indexes
mobileVerificationTokenSchema.index({ phoneNumber: 1, userId: 1 });
mobileVerificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // Auto-delete expired tokens

// Static methods
mobileVerificationTokenSchema.statics.createToken = async function(phoneNumber, userId) {
  // Generate 6-digit token
  const token = Math.floor(100000 + Math.random() * 900000).toString();
  
  // Remove any existing tokens for this phone/user
  await this.deleteMany({ phoneNumber, userId });
  
  // Create new token
  const verificationToken = new this({
    phoneNumber,
    userId,
    token
  });
  
  await verificationToken.save();
  return token;
};

mobileVerificationTokenSchema.statics.verifyToken = async function(phoneNumber, userId, token) {
  const verificationToken = await this.findOne({
    phoneNumber,
    userId,
    token,
    verified: false,
    expiresAt: { $gt: new Date() }
  });
  
  if (!verificationToken) {
    return { success: false, error: 'Invalid or expired token' };
  }
  
  // Increment attempts
  verificationToken.attempts += 1;
  
  if (verificationToken.attempts > 5) {
    await verificationToken.deleteOne();
    return { success: false, error: 'Too many verification attempts' };
  }
  
  // Mark as verified
  verificationToken.verified = true;
  await verificationToken.save();
  
  return { success: true };
};

module.exports = mongoose.model('MobileVerificationToken', mobileVerificationTokenSchema);