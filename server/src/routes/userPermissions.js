const express = require('express');
const User = require('../models/User');
const { requireRole, requirePermission, logAdminAction } = require('../middleware/rbac');
const { adminRateLimit } = require('../middleware/rbac');
const router = express.Router();

// Define available permissions
const AVAILABLE_PERMISSIONS = [
  'manage_users',
  'manage_organizations', 
  'manage_risk_policies',
  'manage_whitelist',
  'view_admin_logs',
  'manage_withdrawals',
  'manage_trades',
  'view_analytics',
  'manage_ai_trading',
  'manage_wallet_fees',
  'assign_permissions',
  'create_sub_admins'
];

// Get available permissions
router.get('/available', 
  requireRole(['super_admin', 'sub_admin']),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        res.json({
          success: true,
          permissions: AVAILABLE_PERMISSIONS.map(permission => ({
            value: permission,
            label: permission.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
            description: getPermissionDescription(permission)
          }))
        });
      }, 'list', 'system', null, 'Retrieved available permissions');
    } catch (error) {
      console.error('Error fetching available permissions:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch permissions' });
    }
  }
);

// Get user permissions
router.get('/:userId', 
  requireRole(['super_admin', 'sub_admin']),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;
        
        const user = await User.findById(userId).select('email role permissions orgId');
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only view users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot access user outside organization' });
          }
        }

        res.json({
          success: true,
          user: {
            id: user._id,
            email: user.email,
            role: user.role,
            permissions: user.permissions || [],
            orgId: user.orgId
          }
        });
      }, 'view', 'user', userId, `Retrieved permissions for user ${req.params.userId}`);
    } catch (error) {
      console.error('Error fetching user permissions:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch user permissions' });
    }
  }
);

// Update user permissions
router.put('/:userId/permissions',
  requireRole(['super_admin']),
  requirePermission('assign_permissions'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;
        const { permissions } = req.body;

        if (!Array.isArray(permissions)) {
          return res.status(400).json({ success: false, message: 'Permissions must be an array' });
        }

        // Validate permissions
        const invalidPermissions = permissions.filter(p => !AVAILABLE_PERMISSIONS.includes(p));
        if (invalidPermissions.length > 0) {
          return res.status(400).json({ 
            success: false, 
            message: 'Invalid permissions', 
            invalid: invalidPermissions 
          });
        }

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        const oldPermissions = user.permissions || [];
        user.permissions = permissions;
        await user.save();

        res.json({
          success: true,
          message: 'User permissions updated successfully',
          user: {
            id: user._id,
            email: user.email,
            role: user.role,
            permissions: user.permissions
          },
          changes: {
            added: permissions.filter(p => !oldPermissions.includes(p)),
            removed: oldPermissions.filter(p => !permissions.includes(p))
          }
        });
      }, 'update', 'user', userId, `Updated permissions for user ${userId}`, {
        oldPermissions: req.body.oldPermissions,
        newPermissions: req.body.permissions
      });
    } catch (error) {
      console.error('Error updating user permissions:', error);
      res.status(500).json({ success: false, message: 'Failed to update user permissions' });
    }
  }
);

// Grant specific permission to user
router.post('/:userId/permissions/:permission',
  requireRole(['super_admin']),
  requirePermission('assign_permissions'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId, permission } = req.params;

        if (!AVAILABLE_PERMISSIONS.includes(permission)) {
          return res.status(400).json({ success: false, message: 'Invalid permission' });
        }

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        if (!user.permissions) {
          user.permissions = [];
        }

        if (user.permissions.includes(permission)) {
          return res.status(400).json({ 
            success: false, 
            message: 'User already has this permission' 
          });
        }

        user.permissions.push(permission);
        await user.save();

        res.json({
          success: true,
          message: `Permission '${permission}' granted to user`,
          user: {
            id: user._id,
            email: user.email,
            permissions: user.permissions
          }
        });
      }, 'grant', 'user', userId, `Granted permission '${req.params.permission}' to user ${userId}`);
    } catch (error) {
      console.error('Error granting permission:', error);
      res.status(500).json({ success: false, message: 'Failed to grant permission' });
    }
  }
);

// Revoke specific permission from user
router.delete('/:userId/permissions/:permission',
  requireRole(['super_admin']),
  requirePermission('assign_permissions'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId, permission } = req.params;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        if (!user.permissions || !user.permissions.includes(permission)) {
          return res.status(400).json({ 
            success: false, 
            message: 'User does not have this permission' 
          });
        }

        user.permissions = user.permissions.filter(p => p !== permission);
        await user.save();

        res.json({
          success: true,
          message: `Permission '${permission}' revoked from user`,
          user: {
            id: user._id,
            email: user.email,
            permissions: user.permissions
          }
        });
      }, 'revoke', 'user', userId, `Revoked permission '${req.params.permission}' from user ${userId}`);
    } catch (error) {
      console.error('Error revoking permission:', error);
      res.status(500).json({ success: false, message: 'Failed to revoke permission' });
    }
  }
);

// Get users by permission
router.get('/by-permission/:permission',
  requireRole(['super_admin', 'sub_admin']),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { permission } = req.params;

        if (!AVAILABLE_PERMISSIONS.includes(permission)) {
          return res.status(400).json({ success: false, message: 'Invalid permission' });
        }

        let query = { permissions: permission };
        
        // Sub-admins can only see users in their organization
        if (req.user.role === 'sub_admin') {
          query.orgId = req.user.orgId;
        }

        const users = await User.find(query)
          .select('email role permissions orgId createdAt')
          .populate('orgId', 'name')
          .sort({ createdAt: -1 });

        res.json({
          success: true,
          permission,
          users: users.map(user => ({
            id: user._id,
            email: user.email,
            role: user.role,
            permissions: user.permissions,
            organization: user.orgId ? user.orgId.name : null,
            createdAt: user.createdAt
          }))
        });
      }, 'query', 'user', null, `Retrieved users with permission '${req.params.permission}'`);
    } catch (error) {
      console.error('Error fetching users by permission:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch users' });
    }
  }
);

// Helper function to get permission descriptions
function getPermissionDescription(permission) {
  const descriptions = {
    'manage_users': 'Create, update, and delete user accounts',
    'manage_organizations': 'Create and manage organizations',
    'manage_risk_policies': 'Create and update risk management policies',
    'manage_whitelist': 'Manage whitelist entries for users and organizations',
    'view_admin_logs': 'View administrative action logs',
    'manage_withdrawals': 'Approve and manage withdrawal requests',
    'manage_trades': 'Monitor and manage trading activities',
    'view_analytics': 'Access platform analytics and reports',
    'manage_ai_trading': 'Configure AI trading systems and plans',
    'manage_wallet_fees': 'Configure and collect platform wallet fees',
    'assign_permissions': 'Grant and revoke permissions to other users',
    'create_sub_admins': 'Create sub-administrator accounts'
  };
  return descriptions[permission] || 'Permission description not available';
}

module.exports = router;