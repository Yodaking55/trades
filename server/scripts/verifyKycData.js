#!/usr/bin/env node

/**
 * MongoDB KYC Data Verification Script
 * This script verifies that all KYC data is properly stored in MongoDB
 * and provides utilities to check the database connection and data integrity
 */

const mongoose = require('mongoose');
const User = require('../src/models/User');
const Profile = require('../src/models/Profile');

// MongoDB connection
const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL;
    if (!mongoUri) {
      throw new Error('MongoDB connection string not found. Please set MONGODB_URI or DATABASE_URL environment variable.');
    }
    
    const conn = await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

// Verify KYC data structure and integrity
const verifyKycData = async () => {
  console.log('\n🔍 Verifying KYC Data Structures...\n');
  
  try {
    // Get all users with KYC data
    const usersWithKyc = await User.find({}).populate('profile');
    console.log(`📊 Total users in database: ${usersWithKyc.length}`);
    
    // Get all profiles with KYC information
    const profiles = await Profile.find({});
    console.log(`📋 Total profiles in database: ${profiles.length}`);
    
    let kycStats = {
      none: 0,
      pending: 0,
      submitted: 0,
      under_review: 0,
      approved: 0,
      rejected: 0,
      withPersonalInfo: 0,
      withDocuments: 0,
      withFaceVerification: 0
    };
    
    console.log('\n📈 KYC Status Breakdown:');
    console.log('='.repeat(40));
    
    for (const profile of profiles) {
      const status = profile.kycStatus || 'none';
      kycStats[status]++;
      
      if (profile.personalInfo && Object.keys(profile.personalInfo).length > 0) {
        kycStats.withPersonalInfo++;
      }
      
      if (profile.kycDocuments && profile.kycDocuments.length > 0) {
        kycStats.withDocuments++;
      }
      
      if (profile.faceVerification && profile.faceVerification.status !== 'none') {
        kycStats.withFaceVerification++;
      }
      
      console.log(`User ID: ${profile.userId}`);
      console.log(`  KYC Status: ${status}`);
      console.log(`  KYC Step: ${profile.kycStep || 0}`);
      console.log(`  KYC Level: ${profile.kycLevel || 0}`);
      console.log(`  Personal Info: ${profile.personalInfo ? '✅' : '❌'}`);
      console.log(`  Documents: ${profile.kycDocuments?.length || 0}`);
      console.log(`  Face Verification: ${profile.faceVerification?.status || 'none'}`);
      console.log('  ' + '-'.repeat(30));
    }
    
    console.log('\n📊 Summary Statistics:');
    console.log('='.repeat(40));
    Object.entries(kycStats).forEach(([key, value]) => {
      console.log(`${key.charAt(0).toUpperCase() + key.slice(1)}: ${value}`);
    });
    
  } catch (error) {
    console.error('❌ Error verifying KYC data:', error);
  }
};

// Test KYC data storage by creating a sample entry
const testKycStorage = async () => {
  console.log('\n🧪 Testing KYC Data Storage...\n');
  
  try {
    // Create a test user if doesn't exist
    const testEmail = 'kyctest@example.com';
    let testUser = await User.findOne({ email: testEmail });
    
    if (!testUser) {
      testUser = new User({
        email: testEmail,
        password: 'hashedpassword123', // In real app, this would be properly hashed
        isEmailVerified: true,
      });
      await testUser.save();
      console.log('✅ Created test user');
    }
    
    // Create or update profile with KYC data
    let testProfile = await Profile.findOne({ userId: testUser._id });
    
    if (!testProfile) {
      testProfile = new Profile({
        userId: testUser._id,
        kycStatus: 'pending',
        kycStep: 1,
        kycLevel: 0,
        personalInfo: {
          firstName: 'Test',
          lastName: 'User',
          dateOfBirth: new Date('1990-01-01'),
          nationality: 'US',
          countryOfResidence: 'United States',
          address: '123 Test Street',
          phoneNumber: '+1234567890',
          idType: 'passport',
          idNumber: 'TEST123456'
        },
        kycDocuments: [],
        faceVerification: {
          status: 'none'
        }
      });
    } else {
      // Update existing profile
      testProfile.personalInfo = {
        firstName: 'Test',
        lastName: 'User', 
        dateOfBirth: new Date('1990-01-01'),
        nationality: 'US',
        countryOfResidence: 'United States',
        address: '123 Test Street',
        phoneNumber: '+1234567890',
        idType: 'passport',
        idNumber: 'TEST123456'
      };
      testProfile.kycStatus = 'pending';
      testProfile.kycStep = 1;
    }
    
    await testProfile.save();
    console.log('✅ Test KYC data stored successfully');
    
    // Verify the data was stored correctly
    const storedProfile = await Profile.findOne({ userId: testUser._id });
    console.log('📋 Stored KYC data verification:');
    console.log(`  Personal Info: ${JSON.stringify(storedProfile.personalInfo, null, 2)}`);
    console.log(`  KYC Status: ${storedProfile.kycStatus}`);
    console.log(`  KYC Step: ${storedProfile.kycStep}`);
    
  } catch (error) {
    console.error('❌ Error testing KYC storage:', error);
  }
};

// Main execution
const main = async () => {
  console.log('🚀 MongoDB KYC Data Verification Script');
  console.log('='.repeat(50));
  
  await connectDB();
  await verifyKycData();
  await testKycStorage();
  
  console.log('\n✅ KYC Data Verification Complete');
  process.exit(0);
};

// Run the script
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });
}

module.exports = { verifyKycData, testKycStorage };