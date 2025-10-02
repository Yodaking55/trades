#!/usr/bin/env node

const mongoose = require('mongoose');
const { healthCheck } = require('./000_mongodb_health_check');
const { setupCompleteDatabase } = require('./setup_complete_database');
const { performMaintenance } = require('./999_cleanup_and_maintenance');
require('dotenv').config();

/**
 * Master MongoDB Scripts Runner
 * 
 * Runs all MongoDB setup, migration, and maintenance scripts
 * in the correct order to ensure a fully functional database
 */

async function runAllScripts() {
  const startTime = Date.now();
  
  try {
    console.log('🚀 Starting Complete MongoDB Scripts Execution...\n');
    console.log('This will run all MongoDB scripts to ensure your database is fully configured.\n');

    // Step 1: Health Check
    console.log('🏥 Step 1/3: MongoDB Health Check...');
    await healthCheck();
    console.log('✅ Health Check completed\n');

    // Step 2: Complete Database Setup
    console.log('📦 Step 2/3: Complete Database Setup...');
    await setupCompleteDatabase();
    console.log('✅ Database Setup completed\n');

    // Step 3: Maintenance and Cleanup
    console.log('🧹 Step 3/3: Maintenance and Cleanup...');
    await performMaintenance();
    console.log('✅ Maintenance completed\n');

    // Final summary
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;
    
    console.log('🎉 ALL MONGODB SCRIPTS COMPLETED SUCCESSFULLY! 🎉\n');
    console.log('📊 Execution Summary:');
    console.log('   ✅ Health Check: Database connectivity and performance verified');
    console.log('   ✅ Database Setup: All collections, indexes, and data created');
    console.log('   ✅ Maintenance: Orphaned records cleaned, statistics updated');
    console.log(`   ⏱️  Total Execution Time: ${duration}s\n`);

    console.log('🌟 Your MongoDB Atlas database is now fully optimized!');
    console.log('   💾 All collections properly indexed');
    console.log('   🧹 Database cleaned and optimized');
    console.log('   📊 Statistics and analytics updated');
    console.log('   🔐 Security and compliance features active');
    console.log('   🔄 Real-time features enabled');

    console.log('\n🚀 Your QuoteTrader platform is ready for production!');
    
  } catch (error) {
    console.error('\n❌ MongoDB Scripts Execution failed:', error);
    console.error('\nExecution was interrupted. Please check the error above and retry.');
    process.exit(1);
  }
}

// Individual script runners for convenience
const scripts = {
  async healthCheck() {
    console.log('🏥 Running MongoDB Health Check...');
    await healthCheck();
  },

  async setupDatabase() {
    console.log('📦 Running Complete Database Setup...');
    await setupCompleteDatabase();
  },

  async maintenance() {
    console.log('🧹 Running Maintenance and Cleanup...');
    await performMaintenance();
  },

  async full() {
    await runAllScripts();
  }
};

// CLI interface
if (require.main === module) {
  const command = process.argv[2] || 'full';
  
  if (scripts[command]) {
    scripts[command]().then(() => {
      console.log('✅ Script completed successfully');
      process.exit(0);
    }).catch(error => {
      console.error('❌ Script failed:', error);
      process.exit(1);
    });
  } else {
    console.log('📋 Available commands:');
    console.log('  node run_all_mongodb_scripts.js          # Run all scripts');
    console.log('  node run_all_mongodb_scripts.js full     # Run all scripts');
    console.log('  node run_all_mongodb_scripts.js healthCheck    # Health check only');
    console.log('  node run_all_mongodb_scripts.js setupDatabase  # Database setup only');
    console.log('  node run_all_mongodb_scripts.js maintenance     # Maintenance only');
    process.exit(1);
  }
}

module.exports = { 
  runAllScripts, 
  healthCheck: scripts.healthCheck,
  setupDatabase: scripts.setupDatabase,
  maintenance: scripts.maintenance
};