#!/usr/bin/env node

/**
 * Quick Super Admin Creation Script
 * Creates a super admin user with default credentials
 */

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
require('dotenv').config();

const User = require('../src/models/User');
const Profile = require('../src/models/Profile');
const Wallet = require('../src/models/Wallet');

async function createQuickSuperAdmin() {
  try {
    console.log('🔄 Connecting to MongoDB Atlas...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas successfully!');
    
    // Fix existing admin role if needed
    const existingAdmin = await User.findOne({ email: 'admin@quotetrader.com' });
    if (existingAdmin) {
      if (existingAdmin.role === 'admin') {
        existingAdmin.role = 'super_admin';
        await existingAdmin.save();
        console.log('✅ Fixed existing admin@quotetrader.com role to super_admin');
      }
      console.log('✅ Super admin already exists:');
      console.log('   📧 Email: admin@quotetrader.com');
      console.log('   🔐 Password: admin123');
      console.log('   🌐 Access: http://localhost:5000/super-admin');
      return;
    }
    
    // Create new super admin
    const email = 'superadmin@quotetrader.com';
    const password = 'superadmin123';
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const user = new User({
      email,
      password: hashedPassword,
      firstName: 'Super',
      lastName: 'Admin',
      username: 'superadmin',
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
      firstName: 'Super',
      lastName: 'Admin',
      email,
      kycStatus: 'approved',
      isActive: true
    });
    
    await profile.save();
    
    // Create wallet
    const wallet = new Wallet({
      userId: user._id,
      balances: { USD: 0, BTC: 0, ETH: 0 },
      lockedBalances: { USD: 0, BTC: 0, ETH: 0 }
    });
    
    await wallet.save();
    
    console.log('✅ Super Admin created successfully!');
    console.log('   📧 Email: superadmin@quotetrader.com');
    console.log('   🔐 Password: superadmin123');
    console.log('   🌐 Access: http://localhost:5000/super-admin');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Database connection closed');
  }
}

createQuickSuperAdmin();