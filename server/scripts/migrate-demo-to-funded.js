const mongoose = require('mongoose');
const Wallet = require('../src/models/Wallet');

// Load environment variables
require('dotenv').config();

async function migrateDemoToFunded() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    // Find all demo wallets
    const demoWallets = await Wallet.find({ type: 'demo' });
    console.log(`📊 Found ${demoWallets.length} demo wallets to migrate`);
    
    if (demoWallets.length === 0) {
      console.log('✅ No demo wallets found to migrate');
      return;
    }
    
    // Update demo wallets to funded wallets
    const result = await Wallet.updateMany(
      { type: 'demo' },
      { 
        $set: { 
          type: 'funded',
          fundedAccountStatus: 'not_activated',
          canWithdraw: false
        } 
      }
    );
    
    console.log(`✅ Successfully migrated ${result.modifiedCount} wallets from 'demo' to 'funded'`);
    
    // Verify the migration
    const remainingDemoWallets = await Wallet.find({ type: 'demo' });
    const newFundedWallets = await Wallet.find({ type: 'funded' });
    
    console.log(`📊 Verification:`);
    console.log(`   - Remaining demo wallets: ${remainingDemoWallets.length}`);
    console.log(`   - Total funded wallets: ${newFundedWallets.length}`);
    
  } catch (error) {
    console.error('❌ Migration failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  }
}

// Run the migration
migrateDemoToFunded();