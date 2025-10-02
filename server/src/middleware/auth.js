const { verifyAccessToken } = require('../utils/jwt');
const User = require('../models/User');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    const decoded = verifyAccessToken(token);
    
    // Get user from database to ensure they still exist and aren't suspended
    const user = await User.findById(decoded.userId);
    
    if (!user) {
      return res.status(401).json({ message: 'User not found' });
    }
    
    if (user.isSuspended) {
      return res.status(403).json({ message: 'Account suspended' });
    }
    
    if (user.isLocked) {
      return res.status(423).json({ message: 'Account locked due to multiple failed login attempts' });
    }

    // Determine role consistently
    const userRole = user.role || (user.isAdmin ? 'super_admin' : 'user');
    
    // Attach user info to request with role-based information
    req.user = {
      _id: user._id,
      userId: user._id,
      email: user.email,
      isAdmin: userRole === 'super_admin', // Computed from role for backward compatibility
      isVerified: user.isVerified,
      role: userRole,
      permissions: user.permissions || [],
      orgId: user.orgId,
      isSuspended: user.isSuspended
    };
    
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

const requireAuth = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  next();
};

const requireVerified = (req, res, next) => {
  if (!req.user || !req.user.isVerified) {
    return res.status(403).json({ message: 'Email verification required' });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  
  // Check role-based authorization instead of legacy isAdmin
  const adminRoles = ['super_admin', 'sub_admin'];
  if (!adminRoles.includes(req.user.role)) {
    return res.status(403).json({ 
      message: 'Admin access required',
      required: adminRoles,
      current: req.user.role
    });
  }
  
  next();
};

// Optional authentication - doesn't fail if no token
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // Continue without auth
    }

    const token = authHeader.substring(7);
    const decoded = verifyAccessToken(token);
    
    const user = await User.findById(decoded.userId);
    
    if (user && !user.isSuspended && !user.isLocked) {
      // Determine role consistently
      const userRole = user.role || (user.isAdmin ? 'super_admin' : 'user');
      
      req.user = {
        _id: user._id,
        userId: user._id,
        email: user.email,
        isAdmin: userRole === 'super_admin', // Computed from role for backward compatibility
        isVerified: user.isVerified,
        role: userRole,
        permissions: user.permissions || [],
        orgId: user.orgId,
        isSuspended: user.isSuspended
      };
    }
    
    next();
  } catch (error) {
    // Continue without auth if token is invalid
    next();
  }
};

module.exports = {
  authenticate,
  requireAuth,
  requireVerified,
  requireAdmin,
  optionalAuth
};