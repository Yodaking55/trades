#!/usr/bin/env node

const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { EJSON } = require('bson');
require('dotenv').config();

/**
 * MongoDB Backup Script
 * 
 * Creates a complete backup of the MongoDB database
 * Exports all collections as EJSON files (preserves BSON types)
 */

async function backupDatabase() {
  try {
    console.log('💾 Starting MongoDB Database Backup...\n');

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas');

    const db = mongoose.connection.db;
    const backupDir = path.join(__dirname, '../../backups/mongodb');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupPath = path.join(backupDir, `backup_${timestamp}`);

    // Create backup directory
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    fs.mkdirSync(backupPath, { recursive: true });

    console.log(`📁 Backup directory: ${backupPath}`);

    // Get all collections
    const collections = await db.listCollections().toArray();
    console.log(`🗂️  Found ${collections.length} collections to backup`);

    let totalDocuments = 0;
    const backupSummary = [];

    // Backup each collection
    for (const collectionInfo of collections) {
      const collectionName = collectionInfo.name;
      console.log(`📄 Backing up collection: ${collectionName}`);

      try {
        const collection = db.collection(collectionName);
        const documents = await collection.find({}).toArray();
        
        // Write to EJSON file (preserves BSON types like ObjectId, Date, etc.)
        const filePath = path.join(backupPath, `${collectionName}.json`);
        fs.writeFileSync(filePath, EJSON.stringify(documents, null, 2));

        totalDocuments += documents.length;
        backupSummary.push({
          collection: collectionName,
          documents: documents.length,
          file: `${collectionName}.json`,
          size: fs.statSync(filePath).size
        });

        console.log(`  ✅ ${documents.length} documents saved`);
      } catch (error) {
        console.log(`  ❌ Error backing up ${collectionName}:`, error.message);
        backupSummary.push({
          collection: collectionName,
          documents: 0,
          error: error.message
        });
      }
    }

    // Create backup metadata
    const metadata = {
      timestamp: new Date().toISOString(),
      database: db.databaseName,
      totalCollections: collections.length,
      totalDocuments: totalDocuments,
      collections: backupSummary,
      mongoVersion: await db.admin().serverInfo().then(info => info.version).catch(() => 'unknown')
    };

    fs.writeFileSync(
      path.join(backupPath, 'backup_metadata.json'),
      JSON.stringify(metadata, null, 2)
    );

    // Create backup summary
    console.log('\n📊 Backup Summary:');
    console.log(`   📅 Timestamp: ${metadata.timestamp}`);
    console.log(`   🗃️  Database: ${metadata.database}`);
    console.log(`   📁 Collections: ${metadata.totalCollections}`);
    console.log(`   📄 Total Documents: ${metadata.totalDocuments.toLocaleString()}`);

    // Calculate total backup size
    let totalSize = 0;
    backupSummary.forEach(item => {
      if (item.size) totalSize += item.size;
    });
    console.log(`   💾 Backup Size: ${(totalSize / (1024 * 1024)).toFixed(2)} MB`);

    console.log('\n📋 Collection Details:');
    backupSummary.forEach(item => {
      if (item.error) {
        console.log(`   ❌ ${item.collection}: Error - ${item.error}`);
      } else {
        const sizeMB = (item.size / (1024 * 1024)).toFixed(2);
        console.log(`   ✅ ${item.collection}: ${item.documents} docs (${sizeMB} MB)`);
      }
    });

    // Create restore script
    const restoreScript = `#!/usr/bin/env node

// Restore script for backup created on ${metadata.timestamp}
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function restoreBackup() {
  try {
    console.log('🔄 Starting MongoDB Database Restore...');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas');
    
    const db = mongoose.connection.db;
    
    ${backupSummary.filter(item => !item.error).map(item => `
    // Restore ${item.collection}
    console.log('📄 Restoring ${item.collection}...');
    const ${item.collection}Data = JSON.parse(fs.readFileSync(path.join(__dirname, '${item.file}'), 'utf8'));
    if (${item.collection}Data.length > 0) {
      await db.collection('${item.collection}').deleteMany({});
      await db.collection('${item.collection}').insertMany(${item.collection}Data);
      console.log('✅ ${item.collection}: ${item.documents} documents restored');
    }`).join('')}
    
    console.log('\\n🎉 Database restore completed successfully!');
    await mongoose.disconnect();
    
  } catch (error) {
    console.error('❌ Restore failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  restoreBackup();
}

module.exports = { restoreBackup };
`;

    fs.writeFileSync(path.join(backupPath, 'restore.js'), restoreScript);

    console.log(`\n🎉 MongoDB Backup Completed Successfully!`);
    console.log(`📁 Backup Location: ${backupPath}`);
    console.log(`🔄 Restore Command: node ${path.join(backupPath, 'restore.js')}`);

    await mongoose.disconnect();
    
  } catch (error) {
    console.error('❌ MongoDB Backup failed:', error);
    process.exit(1);
  }
}

// Run backup if called directly
if (require.main === module) {
  backupDatabase();
}

module.exports = { backupDatabase };