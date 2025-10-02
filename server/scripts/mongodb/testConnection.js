const mongoose = require('mongoose');
require('dotenv').config();

async function testMongoConnection() {
  try {
    console.log('🔄 Testing MongoDB Atlas connection...');
    console.log('📍 Connection string:', process.env.MONGODB_URI?.replace(/\/\/.*@/, '//***:***@'));
    
    // Set connection timeout
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000, // 10 seconds
      connectTimeoutMS: 10000,
    });
    
    console.log('✅ MongoDB Atlas connection successful!');
    console.log('📊 Database:', mongoose.connection.db.databaseName);
    console.log('🏢 Host:', mongoose.connection.host);
    console.log('🔌 Port:', mongoose.connection.port);
    console.log('📈 Ready State:', mongoose.connection.readyState);
    
    // Test basic operations
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('📁 Existing collections:', collections.map(c => c.name));
    
    // Close connection
    await mongoose.connection.close();
    console.log('✅ Connection test completed successfully');
    
    return true;
  } catch (error) {
    console.error('❌ MongoDB connection test failed:');
    console.error('Error details:', error.message);
    console.error('Error code:', error.code);
    
    if (error.message.includes('IP')) {
      console.log('\n💡 Troubleshooting suggestions:');
      console.log('1. Check MongoDB Atlas Network Access settings');
      console.log('2. Add 0.0.0.0/0 to allow all IPs (for development)');
      console.log('3. Wait 2-3 minutes after adding IP whitelist');
      console.log('4. Verify connection string is correct');
    }
    
    return false;
  }
}

// Run test if called directly
if (require.main === module) {
  testMongoConnection().then(success => {
    process.exit(success ? 0 : 1);
  });
}

module.exports = { testMongoConnection };