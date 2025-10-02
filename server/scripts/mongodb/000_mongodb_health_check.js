#!/usr/bin/env node

const mongoose = require('mongoose');
require('dotenv').config();

/**
 * MongoDB Health Check and Connection Test
 * 
 * Verifies MongoDB Atlas connection and database health
 * Tests authentication, collections access, and performance
 */

async function healthCheck() {
  try {
    console.log('🏥 MongoDB Health Check Starting...\n');

    // Connection test
    console.log('🔗 Testing MongoDB Atlas connection...');
    const startTime = Date.now();
    
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000, // 5 second timeout
    });
    
    const connectionTime = Date.now() - startTime;
    console.log(`✅ Connected to MongoDB Atlas in ${connectionTime}ms`);

    // Database info
    const db = mongoose.connection.db;
    const admin = db.admin();
    
    try {
      const dbStats = await db.stats();
      console.log(`📊 Database: ${db.databaseName}`);
      console.log(`📁 Collections: ${dbStats.collections}`);
      console.log(`📄 Documents: ${dbStats.objects.toLocaleString()}`);
      console.log(`💾 Storage Size: ${(dbStats.storageSize / (1024 * 1024)).toFixed(2)} MB`);
      console.log(`📈 Data Size: ${(dbStats.dataSize / (1024 * 1024)).toFixed(2)} MB`);
      console.log(`🗂️ Indexes: ${dbStats.indexes}`);
    } catch (error) {
      console.log('ℹ️  Database stats not available (limited permissions)');
    }

    // Test collection access
    console.log('\n🔍 Testing collection access...');
    const collections = await db.listCollections().toArray();
    const importantCollections = [
      'users', 'profiles', 'wallets', 'quotes', 'orders', 'trades',
      'transactions', 'notifications', 'aibots', 'aibotperformances'
    ];

    let accessibleCollections = 0;
    for (const collectionName of importantCollections) {
      try {
        const count = await db.collection(collectionName).countDocuments();
        console.log(`  ✅ ${collectionName}: ${count} documents`);
        accessibleCollections++;
      } catch (error) {
        console.log(`  ❌ ${collectionName}: Access error`);
      }
    }

    // Performance test
    console.log('\n⚡ Performance test...');
    const perfStart = Date.now();
    
    try {
      await db.collection('users').findOne();
      const queryTime = Date.now() - perfStart;
      console.log(`✅ Query performance: ${queryTime}ms`);
    } catch (error) {
      console.log('❌ Query test failed');
    }

    // Index verification
    console.log('\n📇 Checking important indexes...');
    try {
      const userIndexes = await db.collection('users').indexes();
      const walletIndexes = await db.collection('wallets').indexes();
      const orderIndexes = await db.collection('orders').indexes();
      
      console.log(`  📋 Users indexes: ${userIndexes.length}`);
      console.log(`  📋 Wallets indexes: ${walletIndexes.length}`);
      console.log(`  📋 Orders indexes: ${orderIndexes.length}`);
    } catch (error) {
      console.log('ℹ️  Index information not available');
    }

    // Health summary
    console.log('\n🎯 Health Check Summary:');
    console.log(`✅ Connection: OK (${connectionTime}ms)`);
    console.log(`✅ Collections: ${accessibleCollections}/${importantCollections.length} accessible`);
    console.log(`✅ Database: ${db.databaseName} operational`);
    
    if (accessibleCollections >= 8) {
      console.log('🟢 MongoDB Health: EXCELLENT');
    } else if (accessibleCollections >= 5) {
      console.log('🟡 MongoDB Health: GOOD');
    } else {
      console.log('🔴 MongoDB Health: NEEDS ATTENTION');
    }

    await mongoose.disconnect();
    console.log('\n✅ Health check completed successfully');
    
  } catch (error) {
    console.error('\n❌ MongoDB Health Check Failed:');
    console.error('Error:', error.message);
    
    if (error.name === 'MongoServerSelectionError') {
      console.error('\n🔧 Troubleshooting:');
      console.error('1. Check your MongoDB Atlas connection string');
      console.error('2. Verify network access (IP whitelist)');
      console.error('3. Confirm database user permissions');
      console.error('4. Check if MongoDB Atlas cluster is running');
    }
    
    process.exit(1);
  }
}

// Run health check if called directly
if (require.main === module) {
  healthCheck();
}

module.exports = { healthCheck };