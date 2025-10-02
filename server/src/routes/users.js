const express = require('express');
const { authenticate, requireVerified } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validation');
const User = require('../models/User');
const Profile = require('../models/Profile');

const router = express.Router();

// Get user profile
router.get('/profile', authenticate, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user.userId })
      .populate('userId', 'email isVerified lastLogin');

    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    res.json(profile);
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Update user profile
router.put('/profile', authenticate, validate(schemas.updateProfile), async (req, res) => {
  try {
    const updates = req.body;
    
    const profile = await Profile.findOneAndUpdate(
      { userId: req.user.userId },
      updates,
      { new: true, runValidators: true }
    );

    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    res.json(profile);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get trading statistics
router.get('/stats', authenticate, async (req, res) => {
  try {
    const profile = await Profile.findOne({ userId: req.user.userId });
    
    if (!profile) {
      return res.status(404).json({ message: 'Profile not found' });
    }

    const stats = {
      totalTrades: profile.totalTrades,
      winningTrades: profile.winningTrades,
      winRate: profile.winRate,
      totalVolume: profile.totalVolume,
      totalPnL: profile.totalPnL
    };

    res.json(stats);
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;