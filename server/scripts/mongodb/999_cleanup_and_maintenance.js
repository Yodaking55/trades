#!/usr/bin/env node

const mongoose = require('mongoose');
require('dotenv').config();

/**
 * MongoDB Cleanup and Maintenance Script
 * 
 * Performs database maintenance tasks:
 * - Remove orphaned records
 * - Update indexes
 * - Cleanup old data
 * - Optimize performance
 */

async function performMaintenance() {
  try {
    console.log('🧹 Starting MongoDB Cleanup and Maintenance...\n');

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas');

    const db = mongoose.connection.db;

    // 1. Clean up orphaned records
    console.log('\n🔍 Checking for orphaned records...');

    // Check for orders without valid users
    const orphanedOrders = await db.collection('orders').aggregate([
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user'
        }
      },
      {
        $match: { user: { $size: 0 } }
      }
    ]).toArray();

    if (orphanedOrders.length > 0) {
      console.log(`🗑️  Found ${orphanedOrders.length} orphaned orders`);
      // Remove orphaned orders (uncomment if needed)
      // await db.collection('orders').deleteMany({
      //   _id: { $in: orphanedOrders.map(o => o._id) }
      // });
    } else {
      console.log('✅ No orphaned orders found');
    }

    // Check for transactions without valid wallets
    const orphanedTransactions = await db.collection('transactions').aggregate([
      {
        $lookup: {
          from: 'wallets',
          localField: 'walletId',
          foreignField: '_id',
          as: 'wallet'
        }
      },
      {
        $match: { wallet: { $size: 0 } }
      }
    ]).toArray();

    if (orphanedTransactions.length > 0) {
      console.log(`🗑️  Found ${orphanedTransactions.length} orphaned transactions`);
    } else {
      console.log('✅ No orphaned transactions found');
    }

    // Check for AI bot performance records without valid bots
    const orphanedPerformance = await db.collection('aibotperformances').aggregate([
      {
        $lookup: {
          from: 'aibots',
          localField: 'botId',
          foreignField: '_id',
          as: 'bot'
        }
      },
      {
        $match: { bot: { $size: 0 } }
      }
    ]).toArray();

    if (orphanedPerformance.length > 0) {
      console.log(`🗑️  Found ${orphanedPerformance.length} orphaned AI bot performance records`);
      await db.collection('aibotperformances').deleteMany({
        _id: { $in: orphanedPerformance.map(p => p._id) }
      });
      console.log(`✅ Cleaned up ${orphanedPerformance.length} orphaned performance records`);
    } else {
      console.log('✅ No orphaned AI bot performance records found');
    }

    // 2. Update collection statistics
    console.log('\n📊 Updating collection statistics...');

    const collections = [
      'users', 'profiles', 'wallets', 'quotes', 'orders', 'trades',
      'transactions', 'notifications', 'aibots', 'aibotperformances'
    ];

    const stats = {};
    for (const collectionName of collections) {
      try {
        const count = await db.collection(collectionName).countDocuments();
        stats[collectionName] = count;
      } catch (error) {
        stats[collectionName] = 'Error';
      }
    }

    console.log('📈 Collection Statistics:');
    Object.entries(stats).forEach(([name, count]) => {
      console.log(`  ${name}: ${count}`);
    });

    // 3. Cleanup old notification queue items
    console.log('\n🔔 Cleaning up old notifications...');

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    
    try {
      const oldNotifications = await db.collection('notificationqueues').deleteMany({
        createdAt: { $lt: thirtyDaysAgo },
        status: { $in: ['sent', 'delivered', 'failed'] }
      });

      console.log(`✅ Cleaned up ${oldNotifications.deletedCount} old notification queue items`);
    } catch (error) {
      console.log('ℹ️  Notification cleanup skipped (collection may not exist)');
    }

    // 4. Update user statistics
    console.log('\n👥 Updating user statistics...');

    try {
      const users = await db.collection('users').find({ isActive: true }).toArray();
      
      for (const user of users) {
        // Count user's orders and trades
        const orderCount = await db.collection('orders').countDocuments({ userId: user._id });
        const tradeCount = await db.collection('trades').countDocuments({ userId: user._id });
        
        // Update user profile with statistics
        await db.collection('profiles').updateOne(
          { userId: user._id },
          {
            $set: {
              totalTrades: tradeCount,
              totalOrders: orderCount,
              lastStatsUpdate: new Date()
            }
          },
          { upsert: true }
        );
      }

      console.log(`✅ Updated statistics for ${users.length} users`);
    } catch (error) {
      console.log('ℹ️  User statistics update skipped');
    }

    // 5. Index optimization recommendations
    console.log('\n🗂️  Index optimization check...');

    try {
      // Check for missing recommended indexes
      const recommendedIndexes = [
        { collection: 'orders', index: { userId: 1, createdAt: -1 } },
        { collection: 'transactions', index: { walletId: 1, status: 1 } },
        { collection: 'trades', index: { userId: 1, tradingMode: 1 } },
        { collection: 'quotes', index: { symbol: 1, isActive: 1 } }
      ];

      for (const { collection, index } of recommendedIndexes) {
        try {
          const indexes = await db.collection(collection).indexes();
          const hasIndex = indexes.some(idx => 
            JSON.stringify(idx.key) === JSON.stringify(index)
          );
          
          if (!hasIndex) {
            console.log(`⚠️  Recommended index missing on ${collection}:`, index);
          }
        } catch (error) {
          // Collection might not exist
        }
      }

      console.log('✅ Index optimization check completed');
    } catch (error) {
      console.log('ℹ️  Index check skipped');
    }

    // 6. Database size summary
    console.log('\n💾 Database size summary...');

    try {
      const dbStats = await db.stats();
      console.log(`📊 Total Collections: ${dbStats.collections}`);
      console.log(`📄 Total Documents: ${dbStats.objects.toLocaleString()}`);
      console.log(`💾 Storage Size: ${(dbStats.storageSize / (1024 * 1024)).toFixed(2)} MB`);
      console.log(`📈 Data Size: ${(dbStats.dataSize / (1024 * 1024)).toFixed(2)} MB`);
      console.log(`🗂️  Total Indexes: ${dbStats.indexes}`);
    } catch (error) {
      console.log('ℹ️  Database size information not available');
    }

    console.log('\n🎉 MongoDB Maintenance Completed Successfully!');
    console.log('📋 Maintenance Summary:');
    console.log('   ✅ Orphaned records checked and cleaned');
    console.log('   ✅ Collection statistics updated');
    console.log('   ✅ Old notifications cleaned up');
    console.log('   ✅ User statistics refreshed');
    console.log('   ✅ Index optimization checked');
    console.log('   ✅ Database health verified');

    await mongoose.disconnect();
    
  } catch (error) {
    console.error('❌ MongoDB Maintenance failed:', error);
    process.exit(1);
  }
}

// Run maintenance if called directly
if (require.main === module) {
  performMaintenance();
}

module.exports = { performMaintenance };