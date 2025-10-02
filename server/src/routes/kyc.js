const express = require('express');
const multer = require('multer');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const { authenticate } = require('../middleware/auth');
const Profile = require('../models/Profile');
const MobileVerificationToken = require('../models/MobileVerificationToken');
const { ObjectStorageService } = require('../objectStorage');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }); // 10MB limit

// Get current KYC status
router.get('/status', authenticate, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user.userId }).select(
      'kycStatus kycLevel kycStep kycSubmittedAt kycApprovedAt kycRejectedAt kycExpiresAt kycRejectionReason personalInfo kycDocuments faceVerification'
    );
    
    if (!profile) {
      return res.json({ 
        status: 'none',
        step: 0,
        level: 0,
        personalInfo: {},
        documents: [],
        faceVerification: { status: 'none' }
      });
    }
    
    res.json({ 
      status: profile.kycStatus,
      step: profile.kycStep || 0,
      level: profile.kycLevel || 0,
      submittedAt: profile.kycSubmittedAt,
      approvedAt: profile.kycApprovedAt,
      rejectedAt: profile.kycRejectedAt,
      expiresAt: profile.kycExpiresAt,
      rejectionReason: profile.kycRejectionReason,
      personalInfo: profile.personalInfo || {},
      documents: profile.kycDocuments || [],
      faceVerification: profile.faceVerification || { status: 'none' }
    });
  } catch (e) {
    console.error('KYC status error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Submit personal information (Step 1)
router.post('/personal-info', authenticate, async (req, res) => {
  try {
    const {
      firstName, lastName, middleName, dateOfBirth, nationality, countryOfResidence,
      stateOrProvince, city, postalCode, address, phoneNumber, idNumber, idType,
      occupation, employer, annualIncome, sourceOfFunds
    } = req.body;

    const profile = await Profile.findOneAndUpdate(
      { userId: req.user.userId },
      { 
        $set: {
          'personalInfo.firstName': firstName,
          'personalInfo.lastName': lastName,
          'personalInfo.middleName': middleName,
          'personalInfo.dateOfBirth': new Date(dateOfBirth),
          'personalInfo.nationality': nationality,
          'personalInfo.countryOfResidence': countryOfResidence,
          'personalInfo.stateOrProvince': stateOrProvince,
          'personalInfo.city': city,
          'personalInfo.postalCode': postalCode,
          'personalInfo.address': address,
          'personalInfo.phoneNumber': phoneNumber,
          'personalInfo.idNumber': idNumber,
          'personalInfo.idType': idType,
          'personalInfo.occupation': occupation,
          'personalInfo.employer': employer,
          'personalInfo.annualIncome': annualIncome,
          'personalInfo.sourceOfFunds': sourceOfFunds,
          kycStep: 1,
          kycStatus: 'pending'
        }
      },
      { upsert: true, new: true }
    );

    res.json({ 
      message: 'Personal information saved', 
      status: profile.kycStatus,
      step: profile.kycStep
    });
  } catch (e) {
    console.error('KYC personal info error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get upload URL for documents
router.post('/upload-url', authenticate, async (req, res) => {
  try {
    const { documentType } = req.body;
    
    if (!documentType || !['passport', 'drivers_license', 'national_id', 'proof_of_address', 'selfie', 'id_selfie'].includes(documentType)) {
      return res.status(400).json({ message: 'Invalid document type' });
    }

    const objectStorageService = new ObjectStorageService();
    const uploadURL = await objectStorageService.getKYCDocumentUploadURL(req.user.userId, documentType);
    
    res.json({ uploadURL });
  } catch (e) {
    console.error('KYC upload URL error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Submit document information (Step 2)
router.post('/documents', authenticate, upload.single('document'), async (req, res) => {
  try {
    const { documentType, documentNumber, issuingCountry } = req.body;
    const file = req.file;
    
    if (!file) {
      return res.status(400).json({ message: 'No document file provided' });
    }
    
    if (!['passport', 'national_id', 'drivers_license'].includes(documentType)) {
      return res.status(400).json({ message: 'Invalid document type' });
    }
    
    const profile = await Profile.findOne({ userId: req.user.userId });
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    // Store file as base64 for now (in production, use proper file storage)
    const documentData = {
      type: documentType,
      status: 'pending',
      uploadedAt: new Date(),
      frontImageUrl: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
      documentNumber: documentNumber || '',
      issuingCountry: issuingCountry || '',
      verifiedAt: null,
      rejectionReason: null
    };

    // Remove existing document of the same type and add new one
    profile.kycDocuments = profile.kycDocuments.filter(doc => doc.type !== documentType);
    profile.kycDocuments.push(documentData);
    
    // Update KYC step
    profile.kycStep = Math.max(profile.kycStep, 2);
    
    await profile.save();

    res.json({ 
      message: 'Document uploaded successfully',
      status: profile.kycStatus,
      step: profile.kycStep,
      documents: profile.kycDocuments
    });
  } catch (e) {
    console.error('KYC document upload error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Generate mobile verification token and QR code
router.post('/mobile-verification-token', authenticate, async (req, res) => {
  try {
    const token = uuidv4();
    const mobileVerificationUrl = `${process.env.FRONTEND_URL || 'https://quotetrader.com'}/mobile-face-verification/${token}`;
    
    // Store token with user info in MongoDB
    await MobileVerificationToken.deleteMany({ userId: req.user.userId }); // Remove old tokens
    const verificationToken = new MobileVerificationToken({
      phoneNumber: token, // Using token as identifier for face verification
      userId: req.user.userId,
      token: token,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes
    });
    await verificationToken.save();
    
    // Generate QR code
    const qrCodeData = await QRCode.toDataURL(mobileVerificationUrl, {
      width: 200,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    });
    
    res.json({
      token,
      qrCodeData,
      mobileUrl: mobileVerificationUrl
    });
  } catch (e) {
    console.error('Mobile verification token error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Check mobile verification status
router.get('/mobile-verification-status/:token', authenticate, async (req, res) => {
  try {
    const { token } = req.params;
    const verification = await MobileVerificationToken.findOne({ 
      token,
      userId: req.user.userId,
      expiresAt: { $gt: new Date() }
    });
    
    if (!verification) {
      return res.status(404).json({ message: 'Token not found or expired' });
    }
    
    if (verification.expiresAt < new Date()) {
      await MobileVerificationToken.deleteOne({ token });
      return res.status(410).json({ message: 'Token expired' });
    }
    
    res.json({
      status: verification.verified ? 'completed' : 'pending',
      userId: verification.userId,
      createdAt: verification.createdAt,
      expiresAt: verification.expiresAt
    });
  } catch (e) {
    console.error('Mobile verification status error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Mobile face verification submission
router.post('/mobile-face-verification/:token', upload.single('faceImage'), async (req, res) => {
  try {
    const { token } = req.params;
    const file = req.file;
    
    const verification = await MobileVerificationToken.findOne({ 
      token,
      expiresAt: { $gt: new Date() }
    });
    if (!verification) {
      return res.status(404).json({ message: 'Token not found or expired' });
    }
    
    if (verification.expiresAt < new Date()) {
      await MobileVerificationToken.deleteOne({ token });
      return res.status(410).json({ message: 'Token expired' });
    }
    
    if (!file) {
      return res.status(400).json({ message: 'No face image provided' });
    }
    
    const imageDataUrl = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    
    // Update verification status
    verification.verified = true;
    await verification.save();
    
    // Update user's profile
    const profile = await Profile.findOne({ userId: verification.userId });
    if (profile) {
      profile.faceVerification = {
        status: 'pending',
        livenessScore: null,
        confidenceScore: null,
        faceImageUrl: imageDataUrl,
        verificationAttempts: (profile.faceVerification?.verificationAttempts || 0) + 1,
        lastAttemptAt: new Date(),
        verifiedAt: null,
        rejectionReason: null
      };
      
      profile.kycStep = Math.max(profile.kycStep, 3);
      await profile.save();
    }
    
    res.json({ 
      message: 'Face verification submitted successfully',
      status: 'completed'
    });
  } catch (e) {
    console.error('Mobile face verification error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Submit face verification (Step 3)
router.post('/face-verification', authenticate, async (req, res) => {
  try {
    const { faceImageUrl } = req.body;
    
    const profile = await Profile.findOne({ userId: req.user.userId });
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    if (!faceImageUrl) {
      return res.status(400).json({ message: 'Face image is required' });
    }

    // Store face verification data and mark as pending for manual review
    // In production, integrate with a real verification service like Onfido, Veriff, or Sumsub
    profile.faceVerification = {
      status: 'pending', // Always pending for manual/service review
      livenessScore: null, // Will be set by verification service
      confidenceScore: null, // Will be set by verification service  
      faceImageUrl,
      verificationAttempts: (profile.faceVerification?.verificationAttempts || 0) + 1,
      lastAttemptAt: new Date(),
      verifiedAt: null,
      rejectionReason: null
    };
    
    // Move to next step to show review stage
    profile.kycStep = Math.max(profile.kycStep, 3);
    
    await profile.save();

    res.json({ 
      message: 'Face verification submitted for review',
      status: profile.kycStatus,
      step: profile.kycStep,
      faceVerification: profile.faceVerification
    });
  } catch (e) {
    console.error('KYC face verification error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Submit complete KYC for review (Step 4)
router.post('/submit', authenticate, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user.userId });
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    // Check if all steps are completed
    if (!profile.personalInfo || profile.kycDocuments.length === 0 || !profile.faceVerification || profile.faceVerification.status === 'none') {
      return res.status(400).json({ message: 'Please complete all KYC steps before submitting' });
    }

    // Update profile status
    profile.kycStatus = 'submitted';
    profile.kycStep = 4;
    profile.kycSubmittedAt = new Date();
    
    await profile.save();

    res.json({ 
      message: 'KYC application submitted successfully',
      status: profile.kycStatus,
      step: profile.kycStep
    });
  } catch (e) {
    console.error('KYC submit error:', e);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;