const { MongoAtlasMigrationUtility } = require('./migration-utility');
const path = require('path');
require('dotenv').config();

/**
 * Setup and Test MongoDB Atlas Migration Utility
 * 
 * This script helps you get started with the migration utility
 * and provides examples of common migration scenarios.
 */

async function setupMigrationEnvironment() {
  console.log('🔧 Setting up MongoDB Atlas Migration Environment...\n');
  
  const utility = new MongoAtlasMigrationUtility();
  const backupDir = path.join(__dirname, '../../migrations/backups');
  
  try {
    // Test database connection
    console.log('📡 Testing database connection...');
    const connection = await utility.connectToDatabase(process.env.MONGODB_URI, 'current');
    console.log('✅ Database connection successful\n');
    await connection.close();
    
    // Create migrations directory structure
    console.log('📁 Creating migration directories...');
    const fs = require('fs').promises;
    await fs.mkdir(backupDir, { recursive: true });
    console.log('✅ Directories created\n');
    
    // Generate example backup
    console.log('💾 Creating example backup of current data...');
    const exportSummary = await utility.exportData(
      process.env.MONGODB_URI,
      path.join(backupDir, `current_backup_${new Date().toISOString().split('T')[0]}`)
    );
    
    console.log('🎉 Migration environment setup complete!\n');
    console.log('📋 What you can do now:');
    console.log('   1. Export data: node migration-utility.js export $MONGODB_URI ./backup-folder');
    console.log('   2. Import data: node migration-utility.js import $MONGODB_URI ./backup-folder');
    console.log('   3. Full migration: node migration-utility.js migrate $SOURCE_URI $TARGET_URI');
    console.log('   4. View backups in: server/migrations/backups/\n');
    
    return exportSummary;
    
  } catch (error) {
    console.error('❌ Setup failed:', error.message);
    throw error;
  }
}

async function testMigrationWorkflow() {
  console.log('🧪 Testing Migration Workflow...\n');
  
  const utility = new MongoAtlasMigrationUtility();
  const testDir = path.join(__dirname, '../../migrations/test');
  
  try {
    // Step 1: Export current data
    console.log('📤 Step 1: Exporting current database...');
    const exportSummary = await utility.exportData(process.env.MONGODB_URI, testDir);
    
    // Step 2: Validate export files
    console.log('🔍 Step 2: Validating export files...');
    const fs = require('fs').promises;
    const files = await fs.readdir(testDir);
    console.log(`✅ Generated ${files.length} export files: ${files.join(', ')}\n`);
    
    // Step 3: Test import to same database (dry run)
    console.log('📥 Step 3: Testing import (validation only)...');
    // Note: This would normally import to a different database in production
    console.log('⚠️  Skipping actual import to prevent data duplication\n');
    
    console.log('🎉 Migration workflow test completed successfully!\n');
    console.log('📊 Export Summary:');
    console.log(`   - Collections: ${exportSummary.totalCollections}`);
    console.log(`   - Total Records: ${exportSummary.totalRecords}`);
    console.log(`   - Duration: ${exportSummary.duration / 1000}s`);
    console.log(`   - Location: ${exportSummary.exportPath}\n`);
    
    return exportSummary;
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    throw error;
  }
}

async function showMigrationExamples() {
  console.log('📚 MongoDB Atlas Migration Examples\n');
  
  console.log('1️⃣  BACKUP CURRENT PRODUCTION DATA');
  console.log('   node migration-utility.js export $MONGODB_URI ./backups/prod-backup-2025-01-01');
  console.log('   → Creates a complete backup of your current database\n');
  
  console.log('2️⃣  RESTORE FROM BACKUP');
  console.log('   node migration-utility.js import $MONGODB_URI ./backups/prod-backup-2025-01-01');
  console.log('   → Restores data from a previous backup\n');
  
  console.log('3️⃣  MIGRATE TO NEW ENVIRONMENT');
  console.log('   node migration-utility.js migrate $PROD_MONGODB_URI $STAGING_MONGODB_URI');
  console.log('   → Complete migration from production to staging\n');
  
  console.log('4️⃣  MIGRATE WITH CUSTOM BACKUP LOCATION');
  console.log('   node migration-utility.js migrate $SOURCE_URI $TARGET_URI ./custom-backup');
  console.log('   → Migration with custom temporary backup directory\n');
  
  console.log('🔧 Environment Variables:');
  console.log('   MONGODB_URI - Your current MongoDB Atlas connection string');
  console.log('   STAGING_MONGODB_URI - Staging environment connection string');
  console.log('   PROD_MONGODB_URI - Production environment connection string\n');
  
  console.log('💡 Pro Tips:');
  console.log('   • Always test migrations on staging first');
  console.log('   • Create backups before major migrations');
  console.log('   • Use specific date folders for backup organization');
  console.log('   • Validate data integrity after migrations');
  console.log('   • Keep temporary migration files for troubleshooting\n');
}

// CLI Interface
async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'setup';
  
  try {
    switch (command) {
      case 'setup':
        await setupMigrationEnvironment();
        break;
        
      case 'test':
        await testMigrationWorkflow();
        break;
        
      case 'examples':
        await showMigrationExamples();
        break;
        
      default:
        console.log(`
🔄 MongoDB Atlas Migration Setup

Usage:
  node setup-migration.js [command]

Commands:
  setup     - Set up migration environment and create initial backup (default)
  test      - Test migration workflow with current database
  examples  - Show migration examples and usage patterns

Examples:
  node setup-migration.js setup
  node setup-migration.js test
  node setup-migration.js examples
        `);
    }
    
    process.exit(0);
    
  } catch (error) {
    console.error('❌ Command failed:', error.message);
    process.exit(1);
  }
}

// Run CLI if called directly
if (require.main === module) {
  main();
}

module.exports = { 
  setupMigrationEnvironment, 
  testMigrationWorkflow, 
  showMigrationExamples 
};