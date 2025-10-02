const mongoose = require('mongoose');

const profileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  displayName: {
    type: String,
    trim: true
  },
  username: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },
  firstName: String,
  lastName: String,
  phoneNumber: String,
  country: String,
  dateOfBirth: Date,
  avatar: String,
  
  // KYC Information
  kycStatus: {
    type: String,
    enum: ['none', 'pending', 'submitted', 'under_review', 'approved', 'rejected', 'expired'],
    default: 'none'
  },
  kycLevel: {
    type: Number,
    default: 0,
    min: 0,
    max: 3
  },
  kycStep: {
    type: Number,
    default: 0, // 0: not started, 1: personal info, 2: documents, 3: face verification, 4: completed
    min: 0,
    max: 4
  },
  kycSubmittedAt: Date,
  kycApprovedAt: Date,
  kycRejectedAt: Date,
  kycExpiresAt: Date,
  kycRejectionReason: String,
  
  // Personal Information for KYC
  personalInfo: {
    firstName: String,
    lastName: String,
    middleName: String,
    dateOfBirth: Date,
    nationality: String,
    countryOfResidence: String,
    stateOrProvince: String,
    city: String,
    postalCode: String,
    address: String,
    phoneNumber: String,
    phoneVerified: { type: Boolean, default: false },
    idNumber: String,
    idType: {
      type: String,
      enum: ['passport', 'national_id', 'drivers_license', 'other']
    },
    occupation: String,
    employer: String,
    annualIncome: String,
    sourceOfFunds: String
  },
  
  // KYC Documents
  kycDocuments: [{
    type: {
      type: String,
      enum: ['passport', 'drivers_license', 'national_id', 'proof_of_address', 'selfie', 'id_selfie']
    },
    url: String,
    frontImageUrl: String,
    backImageUrl: String,
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending'
    },
    uploadedAt: {
      type: Date,
      default: Date.now
    },
    expiryDate: Date,
    documentNumber: String,
    issuingCountry: String,
    verifiedAt: Date,
    rejectionReason: String
  }],
  
  // Face Verification
  faceVerification: {
    status: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected'],
      default: 'none'
    },
    livenessScore: Number,
    confidenceScore: Number,
    faceImageUrl: String,
    verificationAttempts: { type: Number, default: 0 },
    lastAttemptAt: Date,
    verifiedAt: Date,
    rejectionReason: String
  },
  
  // Preferences
  preferences: {
    notifications: {
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
      trading: { type: Boolean, default: true },
      security: { type: Boolean, default: true }
    },
    trading: {
      defaultView: {
        type: String,
        enum: ['spot', 'futures', 'binary'],
        default: 'spot'
      },
      riskLevel: {
        type: String,
        enum: ['conservative', 'moderate', 'aggressive'],
        default: 'moderate'
      }
    },
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system'
    }
  },
  
  // Trading Statistics
  totalTrades: { type: Number, default: 0 },
  winningTrades: { type: Number, default: 0 },
  totalVolume: { type: Number, default: 0 },
  totalPnL: { type: Number, default: 0 },
  
  // Registration metadata
  registrationIp: String,
  referralCode: String,
  referredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Indexes (removed duplicates - unique: true and sparse: true already create indexes)
profileSchema.index({ kycStatus: 1 });
profileSchema.index({ referralCode: 1 });

// Virtual for full name
profileSchema.virtual('fullName').get(function() {
  if (this.firstName && this.lastName) {
    return `${this.firstName} ${this.lastName}`;
  }
  return this.displayName || this.username || 'User';
});

// Virtual for win rate
profileSchema.virtual('winRate').get(function() {
  if (this.totalTrades === 0) return 0;
  return (this.winningTrades / this.totalTrades) * 100;
});

module.exports = mongoose.model('Profile', profileSchema);