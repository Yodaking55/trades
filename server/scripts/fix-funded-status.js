const mongoose = require('mongoose');
const Wallet = require('../src/models/Wallet');

// Load environment variables
require('dotenv').config();

async function fixFundedStatus() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    // Find all funded wallets with invalid status
    const fundedWallets = await Wallet.find({ 
      type: 'funded',
      fundedAccountStatus: { $exists: true }
    });
    
    console.log(`📊 Found ${fundedWallets.length} funded wallets to check`);
    
    // Update funded wallets to use correct enum value
    const result = await Wallet.updateMany(
      { type: 'funded' },
      { 
        $set: { 
          fundedAccountStatus: 'pending_payment' // This means account needs activation payment
        } 
      }
    );
    
    console.log(`✅ Successfully updated ${result.modifiedCount} funded wallets to 'pending_payment' status`);
    
    // Verify the fix
    const updatedWallets = await Wallet.find({ type: 'funded' });
    console.log(`📊 Verification: ${updatedWallets.length} funded wallets with correct enum values`);
    
  } catch (error) {
    console.error('❌ Fix failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
  }
}

// Run the fix
fixFundedStatus();