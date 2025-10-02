const User = require('../models/User');
const Organization = require('../models/Organization');
const AdminActionLog = require('../models/AdminActionLog');

// Role-based access control middleware
const requireRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      // Check if user has required role
      if (!allowedRoles.includes(req.user.role)) {
        // Log unauthorized access attempt with proper role validation
        try {
          await AdminActionLog.logAction({
            actorId: req.user._id,
            actorRole: req.user.role,
            actorEmail: req.user.email,
            action: 'unauthorized_access_attempt',
            category: 'security',
            description: `User attempted to access ${req.originalUrl} without required role`,
            targetType: 'system',
            metadata: {
              ip: req.ip,
              userAgent: req.get('User-Agent'),
              requiredRoles: allowedRoles,
              userRole: req.user.role
            },
            impact: { severity: 'medium' },
            status: 'failure'
          });
        } catch (logError) {
          console.error('Failed to log unauthorized access attempt:', logError);
        }

        return res.status(403).json({ 
          message: 'Insufficient permissions',
          required: allowedRoles,
          current: req.user.role
        });
      }

      next();
    } catch (error) {
      console.error('RBAC middleware error:', error);
      res.status(500).json({ message: 'Authorization check failed' });
    }
  };
};

// Organization scope middleware - ensures sub-admins can only access their org data
const requireOrgScope = (targetField = 'orgId') => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({ message: 'Authentication required' });
      }

      // Super admins can access all orgs
      if (req.user.role === 'super_admin') {
        return next();
      }

      // Sub-admins must own the organization they're trying to access
      if (req.user.role === 'sub_admin') {
        const targetOrgId = req.params[targetField] || req.body[targetField] || req.query[targetField];
        
        if (!targetOrgId) {
          return res.status(400).json({ message: 'Organization ID required' });
        }

        // Check if sub-admin owns this organization
        const org = await Organization.findOne({
          _id: targetOrgId,
          ownerId: req.user._id
        });

        if (!org) {
          return res.status(403).json({ 
            message: 'You can only access your own organization' 
          });
        }

        req.organization = org;
      }

      next();
    } catch (error) {
      console.error('Organization scope middleware error:', error);
      res.status(500).json({ message: 'Organization access check failed' });
    }
  };
};

// Admin action logging middleware
const logAdminAction = (actionName, category, targetType) => {
  return async (req, res, next) => {
    const originalSend = res.json;
    
    res.json = function(data) {
      // Log the action after response
      setImmediate(async () => {
        try {
          const status = res.statusCode >= 200 && res.statusCode < 300 ? 'success' : 'failure';
          const severity = status === 'failure' ? 'medium' : 'low';
          
          const actionLog = await AdminActionLog.logAction({
            actorId: req.user._id,
            actorRole: req.user.role,
            actorEmail: req.user.email,
            action: actionName,
            category,
            description: `${actionName} via ${req.method} ${req.originalUrl}`,
            targetType,
            targetId: req.params.id || req.params.orgId || req.params.policyId || req.params.entryId || req.body._id,
            changes: {
              before: req.originalData,
              after: status === 'success' ? data : null
            },
            metadata: {
              ip: req.ip,
              userAgent: req.get('User-Agent'),
              apiEndpoint: req.originalUrl,
              httpMethod: req.method
            },
            impact: { 
              severity,
              systemWide: targetType === 'system'
            },
            status
          });
          
          // Emit real-time admin action update via Socket.IO
          if (req.io && actionLog) {
            const { emitAdminAction } = require('../socket/socketHandlers');
            emitAdminAction(req.io, {
              id: actionLog._id,
              actor: req.user.email,
              action: actionName,
              category,
              targetType,
              status,
              timestamp: new Date(),
              orgId: req.user.orgId
            });
          }
        } catch (error) {
          console.error('Failed to log admin action:', error);
        }
      });

      // Call original res.json
      originalSend.call(this, data);
    };

    next();
  };
};

// Permission check for specific permissions
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    if (req.user.role === 'super_admin') {
      return next(); // Super admins have all permissions
    }

    if (!req.user.permissions || !req.user.permissions.includes(permission)) {
      return res.status(403).json({ 
        message: `Permission '${permission}' required`,
        userPermissions: req.user.permissions
      });
    }

    next();
  };
};

// Rate limiting for admin actions
const adminRateLimit = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  const requestCounts = new Map();
  
  return (req, res, next) => {
    const key = `${req.user._id}-${req.ip}`;
    const now = Date.now();
    const windowStart = now - windowMs;
    
    // Clean old entries
    const userRequests = requestCounts.get(key) || [];
    const recentRequests = userRequests.filter(time => time > windowStart);
    
    if (recentRequests.length >= maxRequests) {
      return res.status(429).json({ 
        message: 'Rate limit exceeded for admin actions',
        resetTime: new Date(recentRequests[0] + windowMs)
      });
    }
    
    recentRequests.push(now);
    requestCounts.set(key, recentRequests);
    
    next();
  };
};

// Enhanced authentication middleware that supports new role system
const enhancedAuth = async (req, res, next) => {
  try {
    // First run the existing auth middleware logic
    // This assumes we already have the basic auth middleware
    
    if (req.user) {
      // Populate organization data if user belongs to one
      if (req.user.orgId) {
        req.userOrganization = await Organization.findById(req.user.orgId);
      }
      
      // Add role hierarchy helpers
      req.user.isSuperAdmin = req.user.role === 'super_admin';
      req.user.isSubAdmin = req.user.role === 'sub_admin';
      req.user.isRegularUser = req.user.role === 'user';
      
      // Backward compatibility with legacy isAdmin field
      if (req.user.isAdmin && !req.user.role || req.user.role === 'user') {
        req.user.role = 'super_admin';
      }
    }
    
    next();
  } catch (error) {
    console.error('Enhanced auth middleware error:', error);
    res.status(500).json({ message: 'Authentication processing failed' });
  }
};

module.exports = {
  requireRole,
  requireOrgScope,
  logAdminAction,
  requirePermission,
  adminRateLimit,
  enhancedAuth
};