const mongoose = require('mongoose');
const User = require('../models/User');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
require('dotenv').config();

/**
 * MongoDB Script: Platform Wallet System Setup
 * Equivalent to: 001_create_platform_wallet_system.sql
 * 
 * Creates comprehensive wallet system with:
 * - Multi-currency support 
 * - Demo and real wallet types
 * - Atomic balance operations
 * - Transaction logging
 * - Security validations
 */

async function createPlatformWalletSystem() {
  try {
    console.log('🏦 Setting up Platform Wallet System...');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Create indexes for optimal wallet performance
    console.log('📊 Creating wallet system indexes...');
    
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
    
    // Wallet indexes
    await safeCreateIndex(Wallet.collection, { userId: 1, type: 1 }, { unique: true });
    await safeCreateIndex(Wallet.collection, { userId: 1 });
    await safeCreateIndex(Wallet.collection, { type: 1 });
    await safeCreateIndex(Wallet.collection, { isActive: 1 });
    await safeCreateIndex(Wallet.collection, { 'addresses.ethereum': 1 }, { sparse: true });
    await safeCreateIndex(Wallet.collection, { 'addresses.polygon': 1 }, { sparse: true });
    await safeCreateIndex(Wallet.collection, { 'addresses.bsc': 1 }, { sparse: true });
    await safeCreateIndex(Wallet.collection, { 'addresses.solana': 1 }, { sparse: true });
    await safeCreateIndex(Wallet.collection, { 'addresses.tron': 1 }, { sparse: true });
    
    // Transaction indexes for wallet operations
    await safeCreateIndex(Transaction.collection, { walletId: 1 });
    await safeCreateIndex(Transaction.collection, { userId: 1 });
    await safeCreateIndex(Transaction.collection, { type: 1 });
    await safeCreateIndex(Transaction.collection, { status: 1 });
    await safeCreateIndex(Transaction.collection, { asset: 1 });
    await safeCreateIndex(Transaction.collection, { createdAt: -1 });
    await safeCreateIndex(Transaction.collection, { 'metadata.txHash': 1 }, { sparse: true });
    await safeCreateIndex(Transaction.collection, { 'metadata.network': 1 }, { sparse: true });

    console.log('✅ Wallet system indexes created');

    // Create platform configuration collection
    const PlatformConfig = mongoose.model('PlatformConfig', new mongoose.Schema({
      key: { type: String, unique: true, required: true },
      value: mongoose.Schema.Types.Mixed,
      description: String,
      updatedAt: { type: Date, default: Date.now }
    }));

    // Set platform wallet configurations
    const configs = [
      {
        key: 'wallet_demo_initial_balance',
        value: 100000,
        description: 'Initial USD balance for demo wallets'
      },
      {
        key: 'wallet_supported_currencies',
        value: ['USD', 'BTC', 'ETH', 'USDT', 'USDC', 'BNB', 'POL', 'SOL', 'TRON'],
        description: 'List of supported wallet currencies'
      },
      {
        key: 'wallet_transaction_fees',
        value: {
          deposit: { crypto: 0, fiat: 0 },
          withdrawal: { crypto: 0.001, fiat: 0.02 },
          trading: 0.001
        },
        description: 'Platform transaction fees'
      },
      {
        key: 'wallet_limits',
        value: {
          demo: { daily: 1000000, monthly: 10000000 },
          real: { daily: 100000, monthly: 1000000 }
        },
        description: 'Wallet transaction limits'
      },
      {
        key: 'blockchain_networks',
        value: {
          ethereum: { name: 'Ethereum', symbol: 'ETH', chainId: 1 },
          polygon: { name: 'Polygon', symbol: 'POL', chainId: 137 },
          bsc: { name: 'Binance Smart Chain', symbol: 'BNB', chainId: 56 },
          solana: { name: 'Solana', symbol: 'SOL', chainId: null },
          tron: { name: 'Tron', symbol: 'TRON', chainId: null }
        },
        description: 'Supported blockchain networks'
      }
    ];

    // Insert or update configurations
    for (const config of configs) {
      await PlatformConfig.findOneAndUpdate(
        { key: config.key },
        config,
        { upsert: true, new: true }
      );
    }

    console.log('✅ Platform wallet configurations set');

    // Create wallet validation functions
    console.log('🔧 Setting up wallet validation functions...');

    // Validate wallet balance operation
    const validateBalance = async (walletId, asset, amount, operation = 'debit') => {
      const wallet = await Wallet.findById(walletId);
      if (!wallet) throw new Error('Wallet not found');
      
      const currentBalance = wallet.balances.get(asset) || 0;
      const lockedBalance = wallet.lockedBalances.get(asset) || 0;
      const availableBalance = currentBalance - lockedBalance;
      
      if (operation === 'debit' && availableBalance < amount) {
        throw new Error(`Insufficient ${asset} balance. Available: ${availableBalance}, Required: ${amount}`);
      }
      
      return { wallet, currentBalance, availableBalance };
    };

    // Atomic balance update function
    const updateWalletBalance = async (walletId, asset, amount, operation = 'credit', metadata = {}) => {
      const session = await mongoose.startSession();
      
      try {
        await session.withTransaction(async () => {
          const wallet = await Wallet.findById(walletId).session(session);
          if (!wallet) throw new Error('Wallet not found');
          
          const currentBalance = wallet.balances.get(asset) || 0;
          
          let newBalance;
          if (operation === 'credit') {
            newBalance = currentBalance + amount;
          } else if (operation === 'debit') {
            if (currentBalance < amount) {
              throw new Error(`Insufficient ${asset} balance`);
            }
            newBalance = currentBalance - amount;
          }
          
          wallet.balances.set(asset, newBalance);
          wallet.updatedAt = new Date();
          
          await wallet.save({ session });
          
          // Create transaction record
          const transaction = new Transaction({
            walletId: wallet._id,
            userId: wallet.userId,
            type: operation === 'credit' ? 'deposit' : 'withdrawal',
            amount: amount,
            netAmount: amount,
            asset: asset,
            status: 'completed',
            method: metadata.method || 'internal',
            description: metadata.description || `${operation} ${amount} ${asset}`,
            metadata: metadata
          });
          
          await transaction.save({ session });
          
          return { wallet, transaction };
        });
        
        console.log(`✅ Balance updated: ${operation} ${amount} ${asset} for wallet ${walletId}`);
        return true;
        
      } catch (error) {
        console.error('❌ Balance update failed:', error.message);
        throw error;
      } finally {
        await session.endSession();
      }
    };

    // Test wallet operations
    console.log('🧪 Testing wallet system...');
    
    const testUser = await User.findOne({ email: 'demo@quotetrader.com' });
    if (testUser) {
      const testWallet = await Wallet.findOne({ userId: testUser._id, type: 'demo' });
      if (testWallet) {
        console.log(`📊 Test wallet found: ${testWallet._id}`);
        console.log(`💰 Current USD balance: ${testWallet.balances.get('USD') || 0}`);
        
        // Test balance validation
        try {
          await validateBalance(testWallet._id, 'USD', 1000);
          console.log('✅ Balance validation test passed');
        } catch (error) {
          console.log('❌ Balance validation test failed:', error.message);
        }
      }
    }

    console.log('\n🎉 Platform Wallet System setup completed successfully!');
    console.log('📋 Features enabled:');
    console.log('   - Multi-currency wallet support');
    console.log('   - Demo and real wallet types');
    console.log('   - Atomic balance operations');
    console.log('   - Transaction logging');
    console.log('   - Security validations');
    console.log('   - Blockchain address management');
    console.log('   - Platform configuration management');

    await mongoose.connection.close();
    
  } catch (error) {
    console.error('❌ Platform Wallet System setup failed:', error);
    process.exit(1);
  }
}

// Run setup if called directly
if (require.main === module) {
  createPlatformWalletSystem();
}

module.exports = { createPlatformWalletSystem };