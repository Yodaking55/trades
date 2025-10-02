#!/usr/bin/env node

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { EJSON } = require('bson');
require('dotenv').config();

/**
 * MongoDB Restore Script
 * 
 * Restores database from backup created by backup_mongodb.js
 * Provides interactive selection of available backups
 */

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function getAvailableBackups() {
  const backupDir = path.join(__dirname, '../../backups/mongodb');
  
  if (!fs.existsSync(backupDir)) {
    console.log('📁 No backup directory found.');
    console.log('   Run backup first: npm run db:backup');
    return [];
  }
  
  const backups = fs.readdirSync(backupDir)
    .filter(name => name.startsWith('backup_') && fs.statSync(path.join(backupDir, name)).isDirectory())
    .map(name => {
      const fullPath = path.join(backupDir, name);
      const metadataPath = path.join(fullPath, 'backup_metadata.json');
      
      let metadata = null;
      if (fs.existsSync(metadataPath)) {
        try {
          metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
        } catch (error) {
          console.warn(`Warning: Cannot read metadata for ${name}`);
        }
      }
      
      const stats = fs.statSync(fullPath);
      return {
        name,
        path: fullPath,
        created: stats.birthtime,
        metadata
      };
    })
    .sort((a, b) => new Date(b.created) - new Date(a.created));
  
  return backups;
}

async function selectBackup(backups) {
  if (backups.length === 0) {
    console.log('❌ No backups available for restore.');
    return null;
  }
  
  console.log('\n📁 Available Backups:\n');
  backups.forEach((backup, index) => {
    console.log(`${index + 1}. ${backup.name}`);
    console.log(`   Created: ${backup.created.toLocaleString()}`);
    if (backup.metadata) {
      console.log(`   Database: ${backup.metadata.database}`);
      console.log(`   Collections: ${backup.metadata.totalCollections}`);
      console.log(`   Documents: ${backup.metadata.totalDocuments?.toLocaleString() || 'Unknown'}`);
    }
    console.log('');
  });
  
  const answer = await question('Select backup to restore (1-' + backups.length + ', or 0 to cancel): ');
  const selection = parseInt(answer);
  
  if (selection === 0 || isNaN(selection) || selection < 1 || selection > backups.length) {
    console.log('❌ Restore cancelled.');
    return null;
  }
  
  return backups[selection - 1];
}

async function confirmRestore(backup) {
  console.log(`\n⚠️  WARNING: This will completely replace your current database!`);
  console.log(`   Selected backup: ${backup.name}`);
  console.log(`   Created: ${backup.created.toLocaleString()}`);
  
  if (backup.metadata) {
    console.log(`   Database: ${backup.metadata.database}`);
    console.log(`   Collections: ${backup.metadata.totalCollections}`);
    console.log(`   Documents: ${backup.metadata.totalDocuments?.toLocaleString() || 'Unknown'}`);
  }
  
  console.log('\n❌ ALL CURRENT DATA WILL BE LOST!');
  
  const confirm = await question('\nType "YES" to confirm restore (anything else cancels): ');
  return confirm === 'YES';
}

async function restoreBackup(backupPath) {
  try {
    console.log('\n🔄 Starting MongoDB Database Restore...\n');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas');
    
    const db = mongoose.connection.db;
    
    // Security: Never execute custom restore scripts from backup directories
    // This prevents potential code execution vulnerabilities
    
    // Manual restore process
    console.log('📋 Performing manual restore...');
    
    // Get all JSON files in backup directory
    const jsonFiles = fs.readdirSync(backupPath)
      .filter(file => file.endsWith('.json') && file !== 'backup_metadata.json');
    
    if (jsonFiles.length === 0) {
      throw new Error('No collection data files found in backup');
    }
    
    console.log(`🗂️  Found ${jsonFiles.length} collection files to restore`);
    
    // Complete database replacement: drop all existing collections first
    console.log('🗑️  Dropping all existing collections...');
    const existingCollections = await db.listCollections().toArray();
    for (const collection of existingCollections) {
      try {
        await db.collection(collection.name).drop();
        console.log(`   🗑️  Dropped collection: ${collection.name}`);
      } catch (error) {
        // Collection might not exist, continue
        console.log(`   ⚠️  Could not drop ${collection.name}: ${error.message}`);
      }
    }
    
    let restoredCollections = 0;
    let totalDocuments = 0;
    
    for (const file of jsonFiles) {
      const collectionName = path.basename(file, '.json');
      const filePath = path.join(backupPath, file);
      
      console.log(`📄 Restoring collection: ${collectionName}`);
      
      try {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        
        // Try EJSON first (preserves BSON types), fallback to JSON
        let data;
        try {
          data = EJSON.parse(fileContent);
          console.log(`   🔧 Using EJSON (preserves BSON types)`);
        } catch (ejsonError) {
          console.log(`   ⚠️  EJSON failed, falling back to JSON (type loss possible)`);
          data = JSON.parse(fileContent);
        }
        
        if (Array.isArray(data) && data.length > 0) {
          // Insert backup data with proper types
          await db.collection(collectionName).insertMany(data);
          
          console.log(`   ✅ ${data.length} documents restored`);
          totalDocuments += data.length;
          restoredCollections++;
        } else {
          console.log(`   ⏭️  Collection empty, skipping`);
        }
      } catch (error) {
        console.log(`   ❌ Error restoring ${collectionName}:`, error.message);
      }
    }
    
    console.log('\n🎉 Database restore completed successfully!');
    console.log(`   📁 Collections restored: ${restoredCollections}`);
    console.log(`   📄 Total documents: ${totalDocuments.toLocaleString()}`);
    
  } catch (error) {
    console.error('\n❌ Restore failed:', error.message);
    throw error;
  } finally {
    await mongoose.disconnect();
    rl.close();
  }
}

async function main() {
  try {
    console.log('🔄 MongoDB Database Restore Utility\n');
    
    const backups = await getAvailableBackups();
    const selectedBackup = await selectBackup(backups);
    
    if (!selectedBackup) {
      process.exit(0);
    }
    
    const confirmed = await confirmRestore(selectedBackup);
    if (!confirmed) {
      console.log('❌ Restore cancelled by user.');
      process.exit(0);
    }
    
    await restoreBackup(selectedBackup.path);
    
    console.log('\n✅ Restore process completed successfully!');
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Restore process failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { restoreBackup, getAvailableBackups };