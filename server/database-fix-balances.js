const mongoose = require('mongoose');
require('dotenv').config({ path: './.env' });

// Import the wallet model
require('./src/models/Wallet');
const Wallet = mongoose.model('Wallet');

async function fixWalletBalances() {
  try {
    console.log('🔗 Connecting to MongoDB Atlas...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas');
    
    // Find all wallets that don't have forexBalances
    const walletsToUpdate = await Wallet.find({
      $or: [
        { forexBalances: { $exists: false } },
        { forexLockedBalances: { $exists: false } }
      ]
    });
    
    console.log(`🔍 Found ${walletsToUpdate.length} wallets to update`);
    
    if (walletsToUpdate.length === 0) {
      console.log('✅ All wallets already have forex balance fields');
      return;
    }
    
    // Update each wallet with missing fields
    const updatePromises = walletsToUpdate.map(async (wallet) => {
      const updateData = {};
      
      // Add forexBalances if missing
      if (!wallet.forexBalances) {
        updateData.forexBalances = {
          USD: 0,
          BTC: 0,
          ETH: 0,
          USDT: 0,
          USDC: 0
        };
      }
      
      // Add forexLockedBalances if missing
      if (!wallet.forexLockedBalances) {
        updateData.forexLockedBalances = {
          USD: 0,
          BTC: 0,
          ETH: 0,
          USDT: 0,
          USDC: 0
        };
      }
      
      console.log(`📝 Updating wallet ${wallet.userId} (${wallet.type})`);
      return Wallet.findByIdAndUpdate(wallet._id, updateData, { new: true });
    });
    
    await Promise.all(updatePromises);
    console.log(`✅ Updated ${walletsToUpdate.length} wallets with forex balance fields`);
    
    // Check demo wallets and initialize balances if needed
    const demoWallets = await Wallet.find({ type: 'demo' });
    console.log(`🎮 Found ${demoWallets.length} demo wallets`);
    
    for (const wallet of demoWallets) {
      const totalBalance = wallet.totalBalanceUSD;
      console.log(`💰 Demo wallet ${wallet.userId}: Total balance = $${totalBalance}`);
      
      // If total balance is 0 but should have starter balance, add it
      if (totalBalance === 0) {
        console.log(`🚀 Initializing demo wallet with $10,000 starter balance`);
        await Wallet.findByIdAndUpdate(wallet._id, {
          'spotBalances.USD': 10000
        });
        console.log(`✅ Added $10,000 to spot balance for demo wallet ${wallet.userId}`);
      }
    }
    
    console.log('🎉 Balance migration completed successfully!');
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
  }
}

// Run the migration
fixWalletBalances();