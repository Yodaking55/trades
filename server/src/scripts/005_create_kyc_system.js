const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

/**
 * MongoDB Script: KYC Status and Profile Enhancement System
 * Equivalent to: add_kyc_status_to_profiles.sql
 * 
 * Creates comprehensive KYC management with:
 * - Identity verification workflow
 * - Document management
 * - Compliance tracking
 * - Risk assessment
 */

async function createKYCSystem() {
  try {
    console.log('🆔 Setting up KYC Status and Profile Enhancement System...');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Create KYCProfile collection for detailed verification data
    const KYCProfile = mongoose.model('KYCProfile', new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
      
      // KYC Status and Level
      kycStatus: { 
        type: String, 
        enum: ['pending', 'submitted', 'reviewing', 'approved', 'rejected', 'suspended'], 
        default: 'pending' 
      },
      kycLevel: { 
        type: String, 
        enum: ['none', 'basic', 'intermediate', 'advanced'], 
        default: 'none' 
      },
      verificationTier: { 
        type: String, 
        enum: ['tier0', 'tier1', 'tier2', 'tier3'], 
        default: 'tier0' 
      },
      
      // Personal Information
      personalInfo: {
        firstName: String,
        lastName: String,
        middleName: String,
        dateOfBirth: Date,
        nationality: String,
        countryOfResidence: String,
        gender: { type: String, enum: ['male', 'female', 'other', 'prefer_not_to_say'] },
        phoneNumber: String,
        phoneVerified: { type: Boolean, default: false },
        phoneVerifiedAt: Date
      },
      
      // Address Information
      addressInfo: {
        street: String,
        city: String,
        state: String,
        postalCode: String,
        country: String,
        addressType: { type: String, enum: ['residential', 'business'] },
        addressVerified: { type: Boolean, default: false },
        addressVerifiedAt: Date
      },
      
      // Identity Documents
      identityDocuments: [{
        type: { 
          type: String, 
          enum: ['passport', 'drivers_license', 'national_id', 'utility_bill', 'bank_statement'] 
        },
        number: String,
        expiryDate: Date,
        issuingCountry: String,
        issuingAuthority: String,
        
        // Document files
        frontImageUrl: String,
        backImageUrl: String,
        
        // Verification status
        status: { 
          type: String, 
          enum: ['pending', 'approved', 'rejected'], 
          default: 'pending' 
        },
        verifiedAt: Date,
        verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        rejectionReason: String,
        
        uploadedAt: { type: Date, default: Date.now }
      }],
      
      // Financial Information
      financialInfo: {
        occupation: String,
        employer: String,
        annualIncome: String,
        sourceOfFunds: { 
          type: String, 
          enum: ['salary', 'business', 'investment', 'inheritance', 'other'] 
        },
        sourceOfWealth: String,
        expectedTransactionVolume: String,
        investmentExperience: { 
          type: String, 
          enum: ['none', 'basic', 'intermediate', 'advanced'] 
        }
      },
      
      // Enhanced Due Diligence (EDD)
      eddInfo: {
        isPoliticallyExposed: { type: Boolean, default: false },
        politicalPosition: String,
        isRelatedToPEP: { type: Boolean, default: false },
        pepRelationship: String,
        isSanctioned: { type: Boolean, default: false },
        sanctionDetails: String,
        riskRating: { 
          type: String, 
          enum: ['low', 'medium', 'high', 'prohibited'], 
          default: 'medium' 
        }
      },
      
      // Verification Process
      verificationSteps: {
        emailVerified: { type: Boolean, default: false },
        phoneVerified: { type: Boolean, default: false },
        identityVerified: { type: Boolean, default: false },
        addressVerified: { type: Boolean, default: false },
        facialVerificationCompleted: { type: Boolean, default: false },
        backgroundCheckCompleted: { type: Boolean, default: false }
      },
      
      // Compliance and Limits
      complianceInfo: {
        isBlacklisted: { type: Boolean, default: false },
        blacklistReason: String,
        tradingLimits: {
          daily: { type: Number, default: 1000 },
          monthly: { type: Number, default: 10000 },
          annual: { type: Number, default: 100000 }
        },
        withdrawalLimits: {
          daily: { type: Number, default: 1000 },
          monthly: { type: Number, default: 10000 },
          annual: { type: Number, default: 100000 }
        },
        features: {
          spotTrading: { type: Boolean, default: true },
          futuresTrading: { type: Boolean, default: false },
          marginTrading: { type: Boolean, default: false },
          apiAccess: { type: Boolean, default: false }
        }
      },
      
      // Audit Trail
      statusHistory: [{
        status: String,
        timestamp: { type: Date, default: Date.now },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        reason: String,
        notes: String
      }],
      
      // Processing Information
      submittedAt: Date,
      reviewStartedAt: Date,
      reviewCompletedAt: Date,
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      approvedAt: Date,
      rejectedAt: Date,
      rejectionReason: String,
      reviewNotes: String,
      
      // External Provider Integration
      externalVerification: {
        provider: String, // e.g., 'jumio', 'onfido', 'trulioo'
        externalId: String,
        score: Number,
        status: String,
        completedAt: Date,
        rawData: mongoose.Schema.Types.Mixed
      },
      
      // Metadata
      ipAddress: String,
      userAgent: String,
      deviceFingerprint: String,
      location: {
        country: String,
        region: String,
        city: String,
        coordinates: [Number] // [longitude, latitude]
      },
      
      createdAt: { type: Date, default: Date.now },
      updatedAt: { type: Date, default: Date.now }
    }));

    // Create KYCDocument collection for file management
    const KYCDocument = mongoose.model('KYCDocument', new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      kycProfileId: { type: mongoose.Schema.Types.ObjectId, ref: 'KYCProfile', required: true },
      
      // Document details
      documentType: { 
        type: String, 
        enum: ['passport', 'drivers_license', 'national_id', 'utility_bill', 'bank_statement', 'selfie'], 
        required: true 
      },
      documentSide: { 
        type: String, 
        enum: ['front', 'back', 'selfie'], 
        required: true 
      },
      
      // File information
      fileName: String,
      originalName: String,
      fileSize: Number,
      mimeType: String,
      fileUrl: String,
      thumbnailUrl: String,
      
      // Processing status
      status: { 
        type: String, 
        enum: ['uploaded', 'processing', 'verified', 'rejected'], 
        default: 'uploaded' 
      },
      
      // Verification results
      verificationResults: {
        isAuthentic: Boolean,
        confidence: Number,
        extractedData: mongoose.Schema.Types.Mixed,
        warnings: [String],
        errors: [String]
      },
      
      // Processing information
      processedAt: Date,
      verifiedAt: Date,
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      rejectionReason: String,
      
      uploadedAt: { type: Date, default: Date.now }
    }));

    // Create ComplianceReport collection for regulatory reporting
    const ComplianceReport = mongoose.model('ComplianceReport', new mongoose.Schema({
      reportType: { 
        type: String, 
        enum: ['monthly_kyc', 'quarterly_aml', 'suspicious_activity', 'regulatory_filing'], 
        required: true 
      },
      reportPeriod: {
        startDate: Date,
        endDate: Date
      },
      
      // Report data
      data: {
        totalUsers: Number,
        kycCompliant: Number,
        pendingVerification: Number,
        rejectedApplications: Number,
        suspiciousActivities: Number,
        highRiskUsers: Number
      },
      
      // File references
      reportFileUrl: String,
      exportedAt: Date,
      exportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      
      status: { 
        type: String, 
        enum: ['generating', 'completed', 'filed'], 
        default: 'generating' 
      },
      
      createdAt: { type: Date, default: Date.now }
    }));

    console.log('📊 Creating KYC system indexes...');

    // Create indexes for KYC profiles
    await KYCProfile.collection.createIndex({ userId: 1 }, { unique: true });
    await KYCProfile.collection.createIndex({ kycStatus: 1 });
    await KYCProfile.collection.createIndex({ kycLevel: 1 });
    await KYCProfile.collection.createIndex({ verificationTier: 1 });
    await KYCProfile.collection.createIndex({ 'personalInfo.nationality': 1 });
    await KYCProfile.collection.createIndex({ 'eddInfo.riskRating': 1 });
    await KYCProfile.collection.createIndex({ submittedAt: -1 });

    // Create indexes for KYC documents
    await KYCDocument.collection.createIndex({ userId: 1 });
    await KYCDocument.collection.createIndex({ kycProfileId: 1 });
    await KYCDocument.collection.createIndex({ documentType: 1 });
    await KYCDocument.collection.createIndex({ status: 1 });

    // Create indexes for compliance reports
    await ComplianceReport.collection.createIndex({ reportType: 1 });
    await ComplianceReport.collection.createIndex({ 'reportPeriod.startDate': 1 });

    console.log('✅ KYC system indexes created');

    // Initialize KYC profiles for existing users
    console.log('🔧 Initializing KYC profiles for existing users...');

    const users = await User.find({ isActive: true });
    
    for (const user of users) {
      // Check if KYC profile already exists
      const existingProfile = await KYCProfile.findOne({ userId: user._id });
      
      if (!existingProfile) {
        const kycProfile = new KYCProfile({
          userId: user._id,
          personalInfo: {
            firstName: user.firstName,
            lastName: user.lastName,
            phoneNumber: user.phoneNumber
          },
          verificationSteps: {
            emailVerified: user.isVerified || false
          },
          statusHistory: [{
            status: 'pending',
            timestamp: new Date(),
            reason: 'Initial profile creation'
          }]
        });
        
        await kycProfile.save();
      }
    }

    console.log(`✅ KYC profiles initialized for ${users.length} users`);

    // Set default limits based on KYC level
    const updateUserLimitsByKYCLevel = async (userId, kycLevel) => {
      const limits = {
        none: { trading: 1000, withdrawal: 100 },
        basic: { trading: 10000, withdrawal: 1000 },
        intermediate: { trading: 50000, withdrawal: 10000 },
        advanced: { trading: 1000000, withdrawal: 100000 }
      };

      const userLimits = limits[kycLevel] || limits.none;

      await KYCProfile.findOneAndUpdate(
        { userId },
        {
          'complianceInfo.tradingLimits.daily': userLimits.trading,
          'complianceInfo.tradingLimits.monthly': userLimits.trading * 30,
          'complianceInfo.withdrawalLimits.daily': userLimits.withdrawal,
          'complianceInfo.withdrawalLimits.monthly': userLimits.withdrawal * 30,
          updatedAt: new Date()
        }
      );
    };

    // Update limits for all users based on current KYC level
    const kycProfiles = await KYCProfile.find();
    for (const profile of kycProfiles) {
      await updateUserLimitsByKYCLevel(profile.userId, profile.kycLevel);
    }

    console.log('🧪 Testing KYC system functionality...');

    // Test KYC profile creation and updates
    const testUser = await User.findOne({ email: 'demo@quotetrader.com' });
    if (testUser) {
      const testProfile = await KYCProfile.findOne({ userId: testUser._id });
      if (testProfile) {
        console.log(`📊 Test KYC profile found: ${testProfile.kycStatus} (${testProfile.kycLevel})`);
        console.log(`💰 Trading limit: ${testProfile.complianceInfo.tradingLimits.daily}`);
        
        // Test status update
        testProfile.statusHistory.push({
          status: 'pending',
          timestamp: new Date(),
          reason: 'System test'
        });
        await testProfile.save();
        
        console.log('✅ KYC status update test passed');
      }
    }

    console.log('\n🎉 KYC Status and Profile Enhancement System setup completed successfully!');
    console.log('📋 Features enabled:');
    console.log('   - Multi-tier KYC verification');
    console.log('   - Identity document management');
    console.log('   - Enhanced due diligence (EDD)');
    console.log('   - Risk-based compliance');
    console.log('   - Automated limit management');
    console.log('   - Audit trail and reporting');
    console.log('   - External provider integration');
    console.log('   - Regulatory compliance tracking');

    await mongoose.connection.close();
    
  } catch (error) {
    console.error('❌ KYC Status and Profile Enhancement System setup failed:', error);
    process.exit(1);
  }
}

// Run setup if called directly
if (require.main === module) {
  createKYCSystem();
}

module.exports = { createKYCSystem };