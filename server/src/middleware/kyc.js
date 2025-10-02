const Profile = require('../models/Profile');
const User = require('../models/User');

/**
 * Ensures the authenticated user has a verified email AND an approved KYC.
 * Use for sensitive actions like withdrawals.
 */
const requireKycApproved = async (req, res, next) => {
  try {
    if (!req.user || !req.user.userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const user = await User.findById(req.user.userId).select('isVerified');
    if (!user) return res.status(401).json({ message: 'Unauthorized' });

    if (!user.isVerified) {
      return res.status(403).json({ message: 'Email verification required for withdrawals' });
    }

    const profile = await Profile.findOne({ userId: req.user.userId }).select('kycStatus livenessScore');
    if (!profile || (profile.kycStatus !== 'approved')) {
      return res.status(403).json({ message: 'KYC approval required for withdrawals' });
    }

    // Optional: check for a minimal liveness score if present
    if (typeof profile.livenessScore === 'number' && profile.livenessScore < 0.6) {
      return res.status(403).json({ message: 'Liveness check failed; please re-submit KYC' });
    }

    next();
  } catch (err) {
    console.error('KYC middleware error:', err);
    res.status(500).json({ message: 'Internal server error' });
  }
};

module.exports = { requireKycApproved };
