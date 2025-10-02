const mongoose = require('mongoose');
const User = require('../models/User');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
require('dotenv').config();

/**
 * MongoDB Script: Withdrawal Request System
 * Equivalent to: 004_create_withdrawal_requests_table.sql
 * 
 * Creates withdrawal management with:
 * - Withdrawal request processing
 * - Multi-stage approval workflow
 * - Security validations
 * - Audit trail
 */

async function createWithdrawalSystem() {
  try {
    console.log('💸 Setting up Withdrawal Request System...');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Create WithdrawalRequest collection
    const WithdrawalRequest = mongoose.model('WithdrawalRequest', new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      walletId: { type: mongoose.Schema.Types.ObjectId, ref: 'Wallet', required: true },
      transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
      requestId: { type: String, unique: true, required: true },
      
      // Withdrawal details
      amount: { type: Number, required: true, min: 0 },
      currency: { type: String, required: true },
      network: { 
        type: String,
        enum: ['ethereum', 'polygon', 'bsc', 'solana', 'tron', 'bank_transfer', 'paypal'],
        required: true
      },
      
      // Destination details
      destinationAddress: String, // For crypto withdrawals
      destinationTag: String, // For specific networks
      bankDetails: {
        accountNumber: String,
        routingNumber: String,
        bankName: String,
        accountHolderName: String,
        swiftCode: String
      },
      
      // Processing details
      status: { 
        type: String, 
        enum: [
          'pending', 'reviewing', 'approved', 'processing', 
          'completed', 'failed', 'cancelled', 'rejected'
        ], 
        default: 'pending' 
      },
      priority: { 
        type: String, 
        enum: ['low', 'normal', 'high', 'urgent'], 
        default: 'normal' 
      },
      
      // Fees and calculations
      fee: { type: Number, default: 0 },
      netAmount: { type: Number, required: true },
      exchangeRate: Number,
      fiatAmount: Number,
      fiatCurrency: String,
      
      // Security and verification
      verificationLevel: { 
        type: String, 
        enum: ['basic', 'enhanced', 'manual'], 
        default: 'basic' 
      },
      twoFactorVerified: { type: Boolean, default: false },
      emailVerified: { type: Boolean, default: false },
      kycStatus: { 
        type: String, 
        enum: ['pending', 'verified', 'rejected'], 
        default: 'pending' 
      },
      
      // Processing workflow
      submittedAt: { type: Date, default: Date.now },
      reviewedAt: Date,
      approvedAt: Date,
      processedAt: Date,
      completedAt: Date,
      
      // Staff processing
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      
      // Additional information
      reason: String, // For rejection/cancellation
      notes: String,
      adminNotes: String,
      
      // Blockchain specific
      txHash: String,
      blockNumber: Number,
      confirmations: { type: Number, default: 0 },
      
      // Audit trail
      statusHistory: [{
        status: String,
        timestamp: { type: Date, default: Date.now },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        notes: String
      }],
      
      metadata: {
        ipAddress: String,
        userAgent: String,
        deviceId: String,
        location: String,
        riskScore: Number
      }
    }));

    // Create WithdrawalLimit collection
    const WithdrawalLimit = mongoose.model('WithdrawalLimit', new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      currency: { type: String, required: true },
      
      // Limits
      dailyLimit: { type: Number, required: true },
      weeklyLimit: { type: Number, required: true },
      monthlyLimit: { type: Number, required: true },
      
      // Current usage
      dailyUsed: { type: Number, default: 0 },
      weeklyUsed: { type: Number, default: 0 },
      monthlyUsed: { type: Number, default: 0 },
      
      // Reset periods
      dailyResetAt: { type: Date, required: true },
      weeklyResetAt: { type: Date, required: true },
      monthlyResetAt: { type: Date, required: true },
      
      // Status
      isActive: { type: Boolean, default: true },
      updatedAt: { type: Date, default: Date.now }
    }));

    // Create WithdrawalAddress collection for whitelisted addresses
    const WithdrawalAddress = mongoose.model('WithdrawalAddress', new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      label: { type: String, required: true },
      address: { type: String, required: true },
      network: { 
        type: String,
        enum: ['ethereum', 'polygon', 'bsc', 'solana', 'tron'],
        required: true
      },
      currency: { type: String, required: true },
      
      // Verification
      isVerified: { type: Boolean, default: false },
      verifiedAt: Date,
      verificationCode: String,
      
      // Usage tracking
      timesUsed: { type: Number, default: 0 },
      totalWithdrawn: { type: Number, default: 0 },
      lastUsed: Date,
      
      // Status
      isActive: { type: Boolean, default: true },
      createdAt: { type: Date, default: Date.now }
    }));

    console.log('📊 Creating withdrawal system indexes...');

    // Helper function to safely create indexes
    const safeCreateIndex = async (collection, indexSpec, options = {}) => {
      try {
        await collection.createIndex(indexSpec, options);
      } catch (error) {
        if (error.code === 86) { // IndexKeySpecsConflict
          console.log(`ℹ️  Index already exists: ${JSON.stringify(indexSpec)}`);
        } else {
          throw error;
        }
      }
    };

    // Create indexes for withdrawal requests
    await safeCreateIndex(WithdrawalRequest.collection, { userId: 1 });
    await safeCreateIndex(WithdrawalRequest.collection, { requestId: 1 }, { unique: true });
    await safeCreateIndex(WithdrawalRequest.collection, { status: 1 });
    await safeCreateIndex(WithdrawalRequest.collection, { submittedAt: -1 });
    await safeCreateIndex(WithdrawalRequest.collection, { currency: 1 });
    await safeCreateIndex(WithdrawalRequest.collection, { network: 1 });
    await safeCreateIndex(WithdrawalRequest.collection, { txHash: 1 }, { sparse: true });

    // Create indexes for withdrawal limits
    await safeCreateIndex(WithdrawalLimit.collection, { userId: 1, currency: 1 }, { unique: true });

    // Create indexes for withdrawal addresses
    await safeCreateIndex(WithdrawalAddress.collection, { userId: 1 });
    await safeCreateIndex(WithdrawalAddress.collection, { address: 1, network: 1 });

    console.log('✅ Withdrawal system indexes created');

    // Set up default withdrawal limits
    console.log('🔧 Setting up default withdrawal limits...');

    const defaultLimits = {
      USD: { daily: 10000, weekly: 50000, monthly: 200000 },
      BTC: { daily: 1, weekly: 5, monthly: 20 },
      ETH: { daily: 10, weekly: 50, monthly: 200 },
      USDT: { daily: 10000, weekly: 50000, monthly: 200000 },
      USDC: { daily: 10000, weekly: 50000, monthly: 200000 }
    };

    // Apply limits to existing users
    const users = await User.find({ isActive: true });
    for (const user of users) {
      for (const [currency, limits] of Object.entries(defaultLimits)) {
        const now = new Date();
        
        await WithdrawalLimit.findOneAndUpdate(
          { userId: user._id, currency },
          {
            userId: user._id,
            currency,
            ...limits,
            dailyResetAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            weeklyResetAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            monthlyResetAt: new Date(now.getFullYear(), now.getMonth() + 1, 1),
            updatedAt: now
          },
          { upsert: true, new: true }
        );
      }
    }

    console.log(`✅ Default withdrawal limits set for ${users.length} users`);

    // Create withdrawal processing functions
    const generateWithdrawalRequestId = () => {
      return 'WR' + Date.now() + Math.random().toString(36).substr(2, 6).toUpperCase();
    };

    const validateWithdrawalRequest = async (userId, amount, currency) => {
      // Check withdrawal limits
      const limit = await WithdrawalLimit.findOne({ userId, currency });
      if (!limit) {
        throw new Error(`No withdrawal limits found for ${currency}`);
      }

      if (amount > limit.dailyLimit - limit.dailyUsed) {
        throw new Error(`Daily withdrawal limit exceeded for ${currency}`);
      }

      if (amount > limit.weeklyLimit - limit.weeklyUsed) {
        throw new Error(`Weekly withdrawal limit exceeded for ${currency}`);
      }

      if (amount > limit.monthlyLimit - limit.monthlyUsed) {
        throw new Error(`Monthly withdrawal limit exceeded for ${currency}`);
      }

      return true;
    };

    const processWithdrawalRequest = async (requestData) => {
      const session = await mongoose.startSession();
      
      try {
        return await session.withTransaction(async () => {
          // Validate request
          await validateWithdrawalRequest(
            requestData.userId, 
            requestData.amount, 
            requestData.currency
          );

          // Generate request ID
          const requestId = generateWithdrawalRequestId();

          // Calculate fees
          const feeRate = 0.001; // 0.1% withdrawal fee
          const fee = requestData.amount * feeRate;
          const netAmount = requestData.amount - fee;

          // Create withdrawal request
          const withdrawalRequest = new WithdrawalRequest({
            ...requestData,
            requestId,
            fee,
            netAmount,
            statusHistory: [{
              status: 'pending',
              timestamp: new Date(),
              notes: 'Withdrawal request submitted'
            }]
          });

          await withdrawalRequest.save({ session });

          // Update withdrawal limits
          await WithdrawalLimit.findOneAndUpdate(
            { userId: requestData.userId, currency: requestData.currency },
            {
              $inc: {
                dailyUsed: requestData.amount,
                weeklyUsed: requestData.amount,
                monthlyUsed: requestData.amount
              }
            },
            { session }
          );

          return withdrawalRequest;
        });
      } finally {
        await session.endSession();
      }
    };

    console.log('🧪 Testing withdrawal system...');

    // Test with demo user
    const testUser = await User.findOne({ email: 'demo@quotetrader.com' });
    if (testUser) {
      const limits = await WithdrawalLimit.find({ userId: testUser._id });
      console.log(`📊 Found ${limits.length} withdrawal limits for test user`);
      
      // Test limit validation
      try {
        await validateWithdrawalRequest(testUser._id, 100, 'USD');
        console.log('✅ Withdrawal validation test passed');
      } catch (error) {
        console.log('❌ Withdrawal validation test failed:', error.message);
      }
    }

    console.log('\n🎉 Withdrawal Request System setup completed successfully!');
    console.log('📋 Features enabled:');
    console.log('   - Multi-stage withdrawal workflow');
    console.log('   - Withdrawal limits and validation');
    console.log('   - Whitelisted address management');
    console.log('   - Security verification');
    console.log('   - Audit trail and status history');
    console.log('   - Fee calculation and processing');
    console.log('   - Risk assessment integration');

    await mongoose.connection.close();
    
  } catch (error) {
    console.error('❌ Withdrawal Request System setup failed:', error);
    process.exit(1);
  }
}

// Run setup if called directly
if (require.main === module) {
  createWithdrawalSystem();
}

module.exports = { createWithdrawalSystem };