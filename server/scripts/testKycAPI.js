#!/usr/bin/env node

/**
 * Test KYC API endpoints to ensure everything is working properly
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:3001/api';

// Test data
const testUser = {
  email: 'kyctest2@example.com',
  password: 'TestPassword123',
  confirmPassword: 'TestPassword123'
};

const testKycData = {
  firstName: 'John',
  lastName: 'Doe',
  middleName: 'William',
  dateOfBirth: '1990-01-15',
  nationality: 'United States',
  countryOfResidence: 'United States',
  stateOrProvince: 'California',
  city: 'San Francisco',
  postalCode: '94102',
  address: '123 Main Street, Apt 4B',
  phoneNumber: '+1-555-0123',
  idNumber: 'P1234567890',
  idType: 'passport',
  occupation: 'Software Engineer',
  employer: 'Tech Company Inc',
  annualIncome: '75000',
  sourceOfFunds: 'Employment'
};

let authToken = '';

const testRegistration = async () => {
  console.log('🔐 Testing user registration...');
  try {
    const response = await axios.post(`${BASE_URL}/auth/register`, testUser);
    authToken = response.data.tokens.accessToken;
    console.log('✅ Registration successful');
    console.log('📧 User email:', response.data.user.email);
    console.log('🔑 Token received:', authToken ? 'Yes' : 'No');
    return true;
  } catch (error) {
    if (error.response?.status === 400 && error.response.data.message.includes('already exists')) {
      console.log('ℹ️ User already exists, attempting login...');
      return testLogin();
    }
    console.error('❌ Registration failed:', error.response?.data?.message || error.message);
    return false;
  }
};

const testLogin = async () => {
  console.log('🔐 Testing user login...');
  try {
    const response = await axios.post(`${BASE_URL}/auth/login`, {
      email: testUser.email,
      password: testUser.password
    });
    authToken = response.data.tokens.accessToken;
    console.log('✅ Login successful');
    console.log('🔑 Token received:', authToken ? 'Yes' : 'No');
    return true;
  } catch (error) {
    console.error('❌ Login failed:', error.response?.data?.message || error.message);
    return false;
  }
};

const testKycStatus = async () => {
  console.log('\n📋 Testing KYC status endpoint...');
  try {
    const response = await axios.get(`${BASE_URL}/kyc/status`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✅ KYC status retrieved successfully');
    console.log('📊 Current status:', response.data.status);
    console.log('📈 Current step:', response.data.step);
    console.log('📄 Personal info keys:', Object.keys(response.data.personalInfo || {}));
    console.log('📁 Documents count:', response.data.documents?.length || 0);
    return response.data;
  } catch (error) {
    console.error('❌ KYC status failed:', error.response?.data?.message || error.message);
    return null;
  }
};

const testPersonalInfo = async () => {
  console.log('\n📝 Testing personal information submission...');
  try {
    const response = await axios.post(`${BASE_URL}/kyc/personal-info`, testKycData, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✅ Personal information submitted successfully');
    console.log('📊 Updated status:', response.data.status);
    console.log('📈 Updated step:', response.data.step);
    return true;
  } catch (error) {
    console.error('❌ Personal info submission failed:', error.response?.data?.message || error.message);
    return false;
  }
};

const testUploadUrl = async () => {
  console.log('\n📤 Testing upload URL generation...');
  try {
    const response = await axios.post(`${BASE_URL}/kyc/upload-url`, {
      documentType: 'passport'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    console.log('✅ Upload URL generated successfully');
    console.log('🔗 Upload URL received:', response.data.uploadURL ? 'Yes' : 'No');
    return response.data.uploadURL;
  } catch (error) {
    console.error('❌ Upload URL generation failed:', error.response?.data?.message || error.message);
    return null;
  }
};

const main = async () => {
  console.log('🚀 KYC API Testing Suite');
  console.log('='.repeat(50));
  
  // Test authentication
  const authSuccess = await testRegistration();
  if (!authSuccess) {
    console.log('❌ Authentication failed, stopping tests');
    return;
  }
  
  // Test KYC endpoints
  const initialStatus = await testKycStatus();
  if (!initialStatus) {
    console.log('❌ KYC status check failed, stopping tests');
    return;
  }
  
  // Test personal information submission
  const personalInfoSuccess = await testPersonalInfo();
  if (personalInfoSuccess) {
    // Check status after personal info submission
    const updatedStatus = await testKycStatus();
    console.log('📈 Status progression:', `${initialStatus.step} → ${updatedStatus?.step || 'error'}`);
  }
  
  // Test upload URL generation
  const uploadUrl = await testUploadUrl();
  
  console.log('\n✅ KYC API Testing Complete');
  console.log('Summary:');
  console.log(`  Authentication: ${authSuccess ? '✅' : '❌'}`);
  console.log(`  KYC Status: ${initialStatus ? '✅' : '❌'}`);
  console.log(`  Personal Info: ${personalInfoSuccess ? '✅' : '❌'}`);
  console.log(`  Upload URL: ${uploadUrl ? '✅' : '❌'}`);
};

// Run the tests
if (require.main === module) {
  main().catch(error => {
    console.error('❌ Test suite failed:', error.message);
    process.exit(1);
  });
}

module.exports = { testRegistration, testKycStatus, testPersonalInfo };