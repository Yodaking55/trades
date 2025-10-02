#!/usr/bin/env node

// Restore script for backup created on 2025-09-25T08:58:47.107Z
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
    
    
    // Restore marketstatistics
    console.log('📄 Restoring marketstatistics...');
    const marketstatisticsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'marketstatistics.json'), 'utf8'));
    if (marketstatisticsData.length > 0) {
      await db.collection('marketstatistics').deleteMany({});
      await db.collection('marketstatistics').insertMany(marketstatisticsData);
      console.log('✅ marketstatistics: 13 documents restored');
    }
    // Restore aiinvestments
    console.log('📄 Restoring aiinvestments...');
    const aiinvestmentsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'aiinvestments.json'), 'utf8'));
    if (aiinvestmentsData.length > 0) {
      await db.collection('aiinvestments').deleteMany({});
      await db.collection('aiinvestments').insertMany(aiinvestmentsData);
      console.log('✅ aiinvestments: 1 documents restored');
    }
    // Restore withdrawallimits
    console.log('📄 Restoring withdrawallimits...');
    const withdrawallimitsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'withdrawallimits.json'), 'utf8'));
    if (withdrawallimitsData.length > 0) {
      await db.collection('withdrawallimits').deleteMany({});
      await db.collection('withdrawallimits').insertMany(withdrawallimitsData);
      console.log('✅ withdrawallimits: 0 documents restored');
    }
    // Restore whitelists
    console.log('📄 Restoring whitelists...');
    const whitelistsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'whitelists.json'), 'utf8'));
    if (whitelistsData.length > 0) {
      await db.collection('whitelists').deleteMany({});
      await db.collection('whitelists').insertMany(whitelistsData);
      console.log('✅ whitelists: 0 documents restored');
    }
    // Restore compliancereports
    console.log('📄 Restoring compliancereports...');
    const compliancereportsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'compliancereports.json'), 'utf8'));
    if (compliancereportsData.length > 0) {
      await db.collection('compliancereports').deleteMany({});
      await db.collection('compliancereports').insertMany(compliancereportsData);
      console.log('✅ compliancereports: 0 documents restored');
    }
    // Restore depositmonitors
    console.log('📄 Restoring depositmonitors...');
    const depositmonitorsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'depositmonitors.json'), 'utf8'));
    if (depositmonitorsData.length > 0) {
      await db.collection('depositmonitors').deleteMany({});
      await db.collection('depositmonitors').insertMany(depositmonitorsData);
      console.log('✅ depositmonitors: 0 documents restored');
    }
    // Restore adminactionlogs
    console.log('📄 Restoring adminactionlogs...');
    const adminactionlogsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'adminactionlogs.json'), 'utf8'));
    if (adminactionlogsData.length > 0) {
      await db.collection('adminactionlogs').deleteMany({});
      await db.collection('adminactionlogs').insertMany(adminactionlogsData);
      console.log('✅ adminactionlogs: 0 documents restored');
    }
    // Restore pricealerts
    console.log('📄 Restoring pricealerts...');
    const pricealertsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'pricealerts.json'), 'utf8'));
    if (pricealertsData.length > 0) {
      await db.collection('pricealerts').deleteMany({});
      await db.collection('pricealerts').insertMany(pricealertsData);
      console.log('✅ pricealerts: 0 documents restored');
    }
    // Restore conversions
    console.log('📄 Restoring conversions...');
    const conversionsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'conversions.json'), 'utf8'));
    if (conversionsData.length > 0) {
      await db.collection('conversions').deleteMany({});
      await db.collection('conversions').insertMany(conversionsData);
      console.log('✅ conversions: 0 documents restored');
    }
    // Restore users
    console.log('📄 Restoring users...');
    const usersData = JSON.parse(fs.readFileSync(path.join(__dirname, 'users.json'), 'utf8'));
    if (usersData.length > 0) {
      await db.collection('users').deleteMany({});
      await db.collection('users').insertMany(usersData);
      console.log('✅ users: 9 documents restored');
    }
    // Restore notificationqueues
    console.log('📄 Restoring notificationqueues...');
    const notificationqueuesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'notificationqueues.json'), 'utf8'));
    if (notificationqueuesData.length > 0) {
      await db.collection('notificationqueues').deleteMany({});
      await db.collection('notificationqueues').insertMany(notificationqueuesData);
      console.log('✅ notificationqueues: 0 documents restored');
    }
    // Restore platformconfigs
    console.log('📄 Restoring platformconfigs...');
    const platformconfigsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'platformconfigs.json'), 'utf8'));
    if (platformconfigsData.length > 0) {
      await db.collection('platformconfigs').deleteMany({});
      await db.collection('platformconfigs').insertMany(platformconfigsData);
      console.log('✅ platformconfigs: 5 documents restored');
    }
    // Restore orders
    console.log('📄 Restoring orders...');
    const ordersData = JSON.parse(fs.readFileSync(path.join(__dirname, 'orders.json'), 'utf8'));
    if (ordersData.length > 0) {
      await db.collection('orders').deleteMany({});
      await db.collection('orders').insertMany(ordersData);
      console.log('✅ orders: 77 documents restored');
    }
    // Restore profiles
    console.log('📄 Restoring profiles...');
    const profilesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'profiles.json'), 'utf8'));
    if (profilesData.length > 0) {
      await db.collection('profiles').deleteMany({});
      await db.collection('profiles').insertMany(profilesData);
      console.log('✅ profiles: 5 documents restored');
    }
    // Restore organizations
    console.log('📄 Restoring organizations...');
    const organizationsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'organizations.json'), 'utf8'));
    if (organizationsData.length > 0) {
      await db.collection('organizations').deleteMany({});
      await db.collection('organizations').insertMany(organizationsData);
      console.log('✅ organizations: 0 documents restored');
    }
    // Restore invitations
    console.log('📄 Restoring invitations...');
    const invitationsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'invitations.json'), 'utf8'));
    if (invitationsData.length > 0) {
      await db.collection('invitations').deleteMany({});
      await db.collection('invitations').insertMany(invitationsData);
      console.log('✅ invitations: 0 documents restored');
    }
    // Restore aitradingplans
    console.log('📄 Restoring aitradingplans...');
    const aitradingplansData = JSON.parse(fs.readFileSync(path.join(__dirname, 'aitradingplans.json'), 'utf8'));
    if (aitradingplansData.length > 0) {
      await db.collection('aitradingplans').deleteMany({});
      await db.collection('aitradingplans').insertMany(aitradingplansData);
      console.log('✅ aitradingplans: 5 documents restored');
    }
    // Restore notificationtemplates
    console.log('📄 Restoring notificationtemplates...');
    const notificationtemplatesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'notificationtemplates.json'), 'utf8'));
    if (notificationtemplatesData.length > 0) {
      await db.collection('notificationtemplates').deleteMany({});
      await db.collection('notificationtemplates').insertMany(notificationtemplatesData);
      console.log('✅ notificationtemplates: 5 documents restored');
    }
    // Restore notifications
    console.log('📄 Restoring notifications...');
    const notificationsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'notifications.json'), 'utf8'));
    if (notificationsData.length > 0) {
      await db.collection('notifications').deleteMany({});
      await db.collection('notifications').insertMany(notificationsData);
      console.log('✅ notifications: 0 documents restored');
    }
    // Restore tradingstatistics
    console.log('📄 Restoring tradingstatistics...');
    const tradingstatisticsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'tradingstatistics.json'), 'utf8'));
    if (tradingstatisticsData.length > 0) {
      await db.collection('tradingstatistics').deleteMany({});
      await db.collection('tradingstatistics').insertMany(tradingstatisticsData);
      console.log('✅ tradingstatistics: 2 documents restored');
    }
    // Restore withdrawaladdresses
    console.log('📄 Restoring withdrawaladdresses...');
    const withdrawaladdressesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'withdrawaladdresses.json'), 'utf8'));
    if (withdrawaladdressesData.length > 0) {
      await db.collection('withdrawaladdresses').deleteMany({});
      await db.collection('withdrawaladdresses').insertMany(withdrawaladdressesData);
      console.log('✅ withdrawaladdresses: 0 documents restored');
    }
    // Restore depositaddresses
    console.log('📄 Restoring depositaddresses...');
    const depositaddressesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'depositaddresses.json'), 'utf8'));
    if (depositaddressesData.length > 0) {
      await db.collection('depositaddresses').deleteMany({});
      await db.collection('depositaddresses').insertMany(depositaddressesData);
      console.log('✅ depositaddresses: 1 documents restored');
    }
    // Restore kycprofiles
    console.log('📄 Restoring kycprofiles...');
    const kycprofilesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'kycprofiles.json'), 'utf8'));
    if (kycprofilesData.length > 0) {
      await db.collection('kycprofiles').deleteMany({});
      await db.collection('kycprofiles').insertMany(kycprofilesData);
      console.log('✅ kycprofiles: 0 documents restored');
    }
    // Restore mobileverificationtokens
    console.log('📄 Restoring mobileverificationtokens...');
    const mobileverificationtokensData = JSON.parse(fs.readFileSync(path.join(__dirname, 'mobileverificationtokens.json'), 'utf8'));
    if (mobileverificationtokensData.length > 0) {
      await db.collection('mobileverificationtokens').deleteMany({});
      await db.collection('mobileverificationtokens').insertMany(mobileverificationtokensData);
      console.log('✅ mobileverificationtokens: 0 documents restored');
    }
    // Restore notificationdeliveries
    console.log('📄 Restoring notificationdeliveries...');
    const notificationdeliveriesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'notificationdeliveries.json'), 'utf8'));
    if (notificationdeliveriesData.length > 0) {
      await db.collection('notificationdeliveries').deleteMany({});
      await db.collection('notificationdeliveries').insertMany(notificationdeliveriesData);
      console.log('✅ notificationdeliveries: 0 documents restored');
    }
    // Restore wallets
    console.log('📄 Restoring wallets...');
    const walletsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'wallets.json'), 'utf8'));
    if (walletsData.length > 0) {
      await db.collection('wallets').deleteMany({});
      await db.collection('wallets').insertMany(walletsData);
      console.log('✅ wallets: 15 documents restored');
    }
    // Restore notificationpreferences
    console.log('📄 Restoring notificationpreferences...');
    const notificationpreferencesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'notificationpreferences.json'), 'utf8'));
    if (notificationpreferencesData.length > 0) {
      await db.collection('notificationpreferences').deleteMany({});
      await db.collection('notificationpreferences').insertMany(notificationpreferencesData);
      console.log('✅ notificationpreferences: 0 documents restored');
    }
    // Restore blockchaintransactions
    console.log('📄 Restoring blockchaintransactions...');
    const blockchaintransactionsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'blockchaintransactions.json'), 'utf8'));
    if (blockchaintransactionsData.length > 0) {
      await db.collection('blockchaintransactions').deleteMany({});
      await db.collection('blockchaintransactions').insertMany(blockchaintransactionsData);
      console.log('✅ blockchaintransactions: 0 documents restored');
    }
    // Restore quotes
    console.log('📄 Restoring quotes...');
    const quotesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'quotes.json'), 'utf8'));
    if (quotesData.length > 0) {
      await db.collection('quotes').deleteMany({});
      await db.collection('quotes').insertMany(quotesData);
      console.log('✅ quotes: 13 documents restored');
    }
    // Restore transactions
    console.log('📄 Restoring transactions...');
    const transactionsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'transactions.json'), 'utf8'));
    if (transactionsData.length > 0) {
      await db.collection('transactions').deleteMany({});
      await db.collection('transactions').insertMany(transactionsData);
      console.log('✅ transactions: 76 documents restored');
    }
    // Restore platformstatistics
    console.log('📄 Restoring platformstatistics...');
    const platformstatisticsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'platformstatistics.json'), 'utf8'));
    if (platformstatisticsData.length > 0) {
      await db.collection('platformstatistics').deleteMany({});
      await db.collection('platformstatistics').insertMany(platformstatisticsData);
      console.log('✅ platformstatistics: 1 documents restored');
    }
    // Restore withdrawalrequests
    console.log('📄 Restoring withdrawalrequests...');
    const withdrawalrequestsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'withdrawalrequests.json'), 'utf8'));
    if (withdrawalrequestsData.length > 0) {
      await db.collection('withdrawalrequests').deleteMany({});
      await db.collection('withdrawalrequests').insertMany(withdrawalrequestsData);
      console.log('✅ withdrawalrequests: 0 documents restored');
    }
    // Restore aitransactions
    console.log('📄 Restoring aitransactions...');
    const aitransactionsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'aitransactions.json'), 'utf8'));
    if (aitransactionsData.length > 0) {
      await db.collection('aitransactions').deleteMany({});
      await db.collection('aitransactions').insertMany(aitransactionsData);
      console.log('✅ aitransactions: 1 documents restored');
    }
    // Restore riskpolicies
    console.log('📄 Restoring riskpolicies...');
    const riskpoliciesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'riskpolicies.json'), 'utf8'));
    if (riskpoliciesData.length > 0) {
      await db.collection('riskpolicies').deleteMany({});
      await db.collection('riskpolicies').insertMany(riskpoliciesData);
      console.log('✅ riskpolicies: 0 documents restored');
    }
    // Restore trades
    console.log('📄 Restoring trades...');
    const tradesData = JSON.parse(fs.readFileSync(path.join(__dirname, 'trades.json'), 'utf8'));
    if (tradesData.length > 0) {
      await db.collection('trades').deleteMany({});
      await db.collection('trades').insertMany(tradesData);
      console.log('✅ trades: 0 documents restored');
    }
    // Restore networkconfigurations
    console.log('📄 Restoring networkconfigurations...');
    const networkconfigurationsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'networkconfigurations.json'), 'utf8'));
    if (networkconfigurationsData.length > 0) {
      await db.collection('networkconfigurations').deleteMany({});
      await db.collection('networkconfigurations').insertMany(networkconfigurationsData);
      console.log('✅ networkconfigurations: 5 documents restored');
    }
    // Restore kycdocuments
    console.log('📄 Restoring kycdocuments...');
    const kycdocumentsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'kycdocuments.json'), 'utf8'));
    if (kycdocumentsData.length > 0) {
      await db.collection('kycdocuments').deleteMany({});
      await db.collection('kycdocuments').insertMany(kycdocumentsData);
      console.log('✅ kycdocuments: 0 documents restored');
    }
    // Restore positions
    console.log('📄 Restoring positions...');
    const positionsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'positions.json'), 'utf8'));
    if (positionsData.length > 0) {
      await db.collection('positions').deleteMany({});
      await db.collection('positions').insertMany(positionsData);
      console.log('✅ positions: 0 documents restored');
    }
    
    console.log('\n🎉 Database restore completed successfully!');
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
