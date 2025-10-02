#!/usr/bin/env node

/**
 * QuoteTrader Admin User Creation Utility
 * 
 * This script allows you to create super admin and sub admin users
 * Usage: node scripts/createAdminUser.js
 */

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const readline = require('readline');
require('dotenv').config();

// Import models
const User = require('../src/models/User');
const Profile = require('../src/models/Profile');
const Wallet = require('../src/models/Wallet');
const Organization = require('../src/models/Organization');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function connectToDatabase() {
  try {
    console.log('🔄 Connecting to MongoDB Atlas...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas successfully!');
    return true;
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    return false;
  }
}

async function fixExistingAdminRole() {
  try {
    // Fix the existing admin user from seed data
    const existingAdmin = await User.findOne({ email: 'admin@quotetrader.com' });
    if (existingAdmin && existingAdmin.role === 'admin') {
      existingAdmin.role = 'super_admin';
      await existingAdmin.save();
      console.log('✅ Fixed existing admin@quotetrader.com role to super_admin');
      return true;
    }
    return false;
  } catch (error) {
    console.error('❌ Error fixing existing admin role:', error);
    return false;
  }
}

async function createSuperAdmin() {
  console.log('\n🚀 Creating Super Admin User');
  console.log('Super admins have full platform access');
  
  const email = await question('Email: ');
  const password = await question('Password: ');
  const firstName = await question('First Name: ');
  const lastName = await question('Last Name: ');
  
  try {
    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      console.log('❌ User with this email already exists');
      return false;
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Create user
    const user = new User({
      email,
      password: hashedPassword,
      firstName,
      lastName,
      username: email.split('@')[0], // Use email prefix as username
      role: 'super_admin',
      isVerified: true,
      isActive: true,
      permissions: [
        'manage_users',
        'manage_withdrawals', 
        'view_analytics',
        'manage_risk_policies',
        'create_sub_admins',
        'system_settings'
      ]
    });
    
    await user.save();
    
    // Create profile
    const profile = new Profile({
      userId: user._id,
      firstName,
      lastName,
      email,
      phone: '',
      dateOfBirth: null,
      address: {
        street: '',
        city: '',
        state: '',
        zipCode: '',
        country: ''
      },
      kycStatus: 'approved', // Auto-approve admin KYC
      isActive: true
    });
    
    await profile.save();
    
    // Create wallet
    const wallet = new Wallet({
      userId: user._id,
      balances: {
        USD: 0,
        BTC: 0,
        ETH: 0
      },
      lockedBalances: {
        USD: 0,
        BTC: 0,
        ETH: 0
      }
    });
    
    await wallet.save();
    
    console.log('✅ Super Admin created successfully!');
    console.log(`📧 Email: ${email}`);
    console.log(`🔐 Password: ${password}`);
    console.log(`🌐 Access: http://localhost:5000/super-admin`);
    
    return true;
  } catch (error) {
    console.error('❌ Error creating super admin:', error);
    return false;
  }
}

async function createSubAdmin() {
  console.log('\n👥 Creating Sub Admin User');
  console.log('Sub admins have organization-scoped access');
  
  const email = await question('Email: ');
  const password = await question('Password: ');
  const firstName = await question('First Name: ');
  const lastName = await question('Last Name: ');
  
  // List existing organizations
  const organizations = await Organization.find({}).select('name _id');
  if (organizations.length === 0) {
    console.log('❌ No organizations found. Create an organization first or contact a super admin.');
    return false;
  }
  
  console.log('\nAvailable Organizations:');
  organizations.forEach((org, index) => {
    console.log(`${index + 1}. ${org.name} (ID: ${org._id})`);
  });
  
  const orgChoice = await question('Select organization number: ');
  const selectedOrg = organizations[parseInt(orgChoice) - 1];
  
  if (!selectedOrg) {
    console.log('❌ Invalid organization selection');
    return false;
  }
  
  try {
    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      console.log('❌ User with this email already exists');
      return false;
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Create user
    const user = new User({
      email,
      password: hashedPassword,
      firstName,
      lastName,
      username: email.split('@')[0],
      role: 'sub_admin',
      orgId: selectedOrg._id,
      isVerified: true,
      isActive: true,
      permissions: [
        'manage_org_users',
        'view_org_analytics',
        'manage_org_risk',
        'org_notifications'
      ]
    });
    
    await user.save();
    
    // Create profile
    const profile = new Profile({
      userId: user._id,
      firstName,
      lastName,
      email,
      phone: '',
      dateOfBirth: null,
      address: {
        street: '',
        city: '',
        state: '',
        zipCode: '',
        country: ''
      },
      kycStatus: 'approved',
      isActive: true
    });
    
    await profile.save();
    
    // Create wallet
    const wallet = new Wallet({
      userId: user._id,
      balances: {
        USD: 0,
        BTC: 0,
        ETH: 0
      },
      lockedBalances: {
        USD: 0,
        BTC: 0,
        ETH: 0
      }
    });
    
    await wallet.save();
    
    console.log('✅ Sub Admin created successfully!');
    console.log(`📧 Email: ${email}`);
    console.log(`🔐 Password: ${password}`);
    console.log(`🏢 Organization: ${selectedOrg.name}`);
    console.log(`🌐 Access: http://localhost:5000/sub-admin`);
    
    return true;
  } catch (error) {
    console.error('❌ Error creating sub admin:', error);
    return false;
  }
}

async function updateExistingUserRole() {
  console.log('\n🔄 Update Existing User Role');
  
  const email = await question('User email to update: ');
  
  try {
    const user = await User.findOne({ email });
    if (!user) {
      console.log('❌ User not found');
      return false;
    }
    
    console.log(`Current role: ${user.role}`);
    console.log('Available roles:');
    console.log('1. user (regular user)');
    console.log('2. sub_admin (organization admin)');
    console.log('3. super_admin (platform admin)');
    
    const roleChoice = await question('Select new role (1-3): ');
    const roles = ['user', 'sub_admin', 'super_admin'];
    const newRole = roles[parseInt(roleChoice) - 1];
    
    if (!newRole) {
      console.log('❌ Invalid role selection');
      return false;
    }
    
    let orgId = null;
    if (newRole === 'sub_admin') {
      const organizations = await Organization.find({}).select('name _id');
      if (organizations.length === 0) {
        console.log('❌ No organizations found. Create an organization first.');
        return false;
      }
      
      console.log('\nAvailable Organizations:');
      organizations.forEach((org, index) => {
        console.log(`${index + 1}. ${org.name} (ID: ${org._id})`);
      });
      
      const orgChoice = await question('Select organization number: ');
      const selectedOrg = organizations[parseInt(orgChoice) - 1];
      
      if (!selectedOrg) {
        console.log('❌ Invalid organization selection');
        return false;
      }
      
      orgId = selectedOrg._id;
    }
    
    user.role = newRole;
    user.orgId = orgId;
    
    // Set appropriate permissions
    if (newRole === 'super_admin') {
      user.permissions = [
        'manage_users',
        'manage_withdrawals',
        'view_analytics',
        'manage_risk_policies',
        'create_sub_admins',
        'system_settings'
      ];
    } else if (newRole === 'sub_admin') {
      user.permissions = [
        'manage_org_users',
        'view_org_analytics',
        'manage_org_risk',
        'org_notifications'
      ];
    } else {
      user.permissions = [];
    }
    
    await user.save();
    
    console.log('✅ User role updated successfully!');
    console.log(`📧 Email: ${email}`);
    console.log(`👤 New Role: ${newRole}`);
    if (orgId) {
      console.log(`🏢 Organization: ${orgId}`);
    }
    
    return true;
  } catch (error) {
    console.error('❌ Error updating user role:', error);
    return false;
  }
}

async function main() {
  console.log('🎯 QuoteTrader Admin User Management');
  console.log('=====================================');
  
  const connected = await connectToDatabase();
  if (!connected) {
    process.exit(1);
  }
  
  // Fix existing admin role if needed
  await fixExistingAdminRole();
  
  console.log('\nWhat would you like to do?');
  console.log('1. Create Super Admin');
  console.log('2. Create Sub Admin');  
  console.log('3. Update existing user role');
  console.log('4. Exit');
  
  const choice = await question('\nSelect option (1-4): ');
  
  let success = false;
  switch (choice) {
    case '1':
      success = await createSuperAdmin();
      break;
    case '2':
      success = await createSubAdmin();
      break;
    case '3':
      success = await updateExistingUserRole();
      break;
    case '4':
      console.log('👋 Goodbye!');
      break;
    default:
      console.log('❌ Invalid option');
  }
  
  if (success) {
    console.log('\n✅ Operation completed successfully!');
  }
  
  rl.close();
  await mongoose.disconnect();
  console.log('🔌 Database connection closed');
}

main().catch(error => {
  console.error('❌ Script failed:', error);
  process.exit(1);
});