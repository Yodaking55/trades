const mongoose = require('mongoose');
const { seedDatabase } = require('./seedDatabase');
const { createPlatformWalletSystem } = require('./001_create_platform_wallet_system');
const { createBlockchainWalletSystem } = require('./002_create_blockchain_wallet_system');
const { createWithdrawalSystem } = require('./003_create_withdrawal_system');
const { createTradingStatisticsSystem } = require('./004_create_trading_statistics');
const { createKYCSystem } = require('./005_create_kyc_system');
const { createNotificationsSystem } = require('./006_create_notifications_system');
require('dotenv').config();

/**
 * MongoDB Script: Complete Database Setup
 * 
 * Runs all database setup scripts in the correct order to create
 * a fully functional QuoteTrader platform database with all features
 * equivalent to the original SQL scripts.
 */

async function setupCompleteDatabase() {
  const startTime = Date.now();
  
  try {
    console.log('🚀 Starting Complete QuoteTrader Database Setup...\n');
    console.log('This will create all collections, indexes, and seed data equivalent to the SQL scripts.\n');

    // Step 1: Test database connection
    console.log('📡 Testing database connection...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas successfully!\n');

    // Step 2: Seed basic data (users, quotes, wallets, transactions)
    console.log('📦 Step 1/7: Seeding basic database with users, quotes, and wallets...');
    await seedDatabase();
    console.log('✅ Basic seeding completed\n');

    // Close connection from seedDatabase and reconnect for next scripts
    await mongoose.connection.close();

    // Step 3: Set up platform wallet system
    console.log('🏦 Step 2/7: Setting up Platform Wallet System...');
    await createPlatformWalletSystem();
    console.log('✅ Platform Wallet System completed\n');

    // Step 4: Set up blockchain wallet system
    console.log('🔗 Step 3/7: Setting up Blockchain Wallet System...');
    await createBlockchainWalletSystem();
    console.log('✅ Blockchain Wallet System completed\n');

    // Step 5: Set up withdrawal system
    console.log('💸 Step 4/7: Setting up Withdrawal Request System...');
    await createWithdrawalSystem();
    console.log('✅ Withdrawal Request System completed\n');

    // Step 6: Set up trading statistics
    console.log('📊 Step 5/7: Setting up Trading Statistics System...');
    await createTradingStatisticsSystem();
    console.log('✅ Trading Statistics System completed\n');

    // Step 7: Set up KYC system
    console.log('🆔 Step 6/7: Setting up KYC Status and Profile Enhancement System...');
    await createKYCSystem();
    console.log('✅ KYC System completed\n');

    // Step 8: Set up notifications system
    console.log('🔔 Step 7/7: Setting up Comprehensive Notifications System...');
    await createNotificationsSystem();
    console.log('✅ Notifications System completed\n');

    // Final summary
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;
    
    console.log('🎉 COMPLETE DATABASE SETUP FINISHED SUCCESSFULLY! 🎉\n');
    console.log('📊 Setup Summary:');
    console.log('   ✅ Basic Data Seeding (users, quotes, wallets, transactions, orders)');
    console.log('   ✅ Platform Wallet System (multi-currency, atomic operations)');
    console.log('   ✅ Blockchain Wallet System (multi-network, address generation)');
    console.log('   ✅ Withdrawal Request System (limits, approvals, audit trail)');
    console.log('   ✅ Trading Statistics System (performance, analytics, rankings)');
    console.log('   ✅ KYC Status System (verification, compliance, risk assessment)');
    console.log('   ✅ Notifications System (multi-channel, templates, preferences)');
    console.log(`   ⏱️  Total Setup Duration: ${duration}s\n`);

    console.log('📋 All MongoDB Collections Created:');
    const collections = [
      'users', 'quotes', 'wallets', 'transactions', 'orders', 'trades',
      'notifications', 'platformconfigs', 'depositaddresses', 'blockchaintransactions',
      'networkconfigurations', 'withdrawalrequests', 'withdrawallimits', 
      'withdrawaladdresses', 'tradingstatistics', 'marketstatistics', 
      'platformstatistics', 'kycprofiles', 'kycdocuments', 'compliancereports',
      'notificationtemplates', 'notificationpreferences', 'notificationqueues',
      'notificationdeliveries', 'pricealerts'
    ];
    
    collections.forEach(collection => {
      console.log(`   📁 ${collection}`);
    });

    console.log('\n🌟 Your QuoteTrader platform is now fully configured with:');
    console.log('   💰 Demo accounts with $100,000 balance');
    console.log('   🔗 Multi-network crypto support (Ethereum, BSC, Polygon, Solana, Tron)');
    console.log('   📈 13+ trading quotes with real-time price simulation');
    console.log('   🎯 Complete trading modes (Spot, Futures, Binary Options)');
    console.log('   🔐 KYC verification workflow');
    console.log('   🔔 Multi-channel notification system');
    console.log('   📊 Advanced trading analytics');
    console.log('   💸 Withdrawal management system');
    console.log('   🛡️  Security and compliance features');

    console.log('\n👥 Test Accounts Available:');
    console.log('   📧 demo@quotetrader.com (password123) - Demo user');
    console.log('   📧 trader@quotetrader.com (password123) - Pro trader');
    console.log('   📧 admin@quotetrader.com (admin123) - Admin user');

    console.log('\n🚀 Ready to start trading inspirational quotes!');
    console.log('   Visit your application and log in with any test account.');
    console.log('   All features are now available including crypto deposits,');
    console.log('   multi-network support, and comprehensive trading tools.\n');
    
  } catch (error) {
    console.error('\n❌ Complete Database Setup failed:', error);
    console.error('\nSetup was interrupted. Please check the error above and retry.');
    process.exit(1);
  }
}

// Run complete setup if called directly
if (require.main === module) {
  setupCompleteDatabase().then(() => {
    console.log('✅ Setup script completed. Exiting...');
    process.exit(0);
  }).catch(error => {
    console.error('❌ Setup script failed:', error);
    process.exit(1);
  });
}

module.exports = { setupCompleteDatabase };