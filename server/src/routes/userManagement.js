const express = require('express');
const User = require('../models/User');
const Organization = require('../models/Organization');
const Invitation = require('../models/Invitation');
const { requireRole, requirePermission, requireOrgScope, logAdminAction } = require('../middleware/rbac');
const { adminRateLimit } = require('../middleware/rbac');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const router = express.Router();

// Get all users with filtering and pagination
router.get('/',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { 
          page = 1, 
          limit = 20, 
          role, 
          orgId, 
          search,
          status = 'active'
        } = req.query;

        let query = {};
        
        // Sub-admins can only see users in their organization
        if (req.user.role === 'sub_admin') {
          query.orgId = req.user.orgId;
        } else if (orgId) {
          query.orgId = orgId;
        }

        // Filter by role
        if (role && ['user', 'sub_admin', 'super_admin'].includes(role)) {
          query.role = role;
        }

        // Search by email or name
        if (search) {
          query.$or = [
            { email: { $regex: search, $options: 'i' } },
            { firstName: { $regex: search, $options: 'i' } },
            { lastName: { $regex: search, $options: 'i' } }
          ];
        }

        // Filter by status
        if (status === 'active') {
          query.isActive = { $ne: false };
        } else if (status === 'inactive') {
          query.isActive = false;
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        
        const users = await User.find(query)
          .select('email firstName lastName role permissions orgId isActive createdAt lastLoginAt')
          .populate('orgId', 'name')
          .populate('invitedBy', 'email')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit));

        const total = await User.countDocuments(query);

        const formattedUsers = users.map(user => ({
          id: user._id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName || ''} ${user.lastName || ''}`.trim(),
          role: user.role,
          permissions: user.permissions || [],
          organization: user.orgId ? {
            id: user.orgId._id,
            name: user.orgId.name
          } : null,
          invitedBy: user.invitedBy ? user.invitedBy.email : null,
          isActive: user.isActive !== false,
          createdAt: user.createdAt,
          lastLoginAt: user.lastLoginAt
        }));

        res.json({
          success: true,
          users: formattedUsers,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / parseInt(limit))
          },
          filters: { role, orgId, search, status }
        });
      }, 'list', 'user', null, `Retrieved users list (page ${req.query.page || 1})`);
    } catch (error) {
      console.error('Error fetching users:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch users' });
    }
  }
);

// Get user details
router.get('/:userId',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;
        
        const user = await User.findById(userId)
          .populate('orgId', 'name')
          .populate('invitedBy', 'email firstName lastName');

        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only view users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId._id.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot access user outside organization' });
          }
        }

        res.json({
          success: true,
          user: {
            id: user._id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
            permissions: user.permissions || [],
            organization: user.orgId ? {
              id: user.orgId._id,
              name: user.orgId.name
            } : null,
            invitedBy: user.invitedBy ? {
              email: user.invitedBy.email,
              name: `${user.invitedBy.firstName || ''} ${user.invitedBy.lastName || ''}`.trim()
            } : null,
            isActive: user.isActive !== false,
            isEmailVerified: user.isEmailVerified,
            lastLoginAt: user.lastLoginAt,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt
          }
        });
      }, 'view', 'user', userId, `Retrieved details for user ${userId}`);
    } catch (error) {
      console.error('Error fetching user details:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch user details' });
    }
  }
);

// Update user profile
router.put('/:userId',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;
        const { firstName, lastName, isActive } = req.body;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only update users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot update user outside organization' });
          }
        }

        const updates = {};
        if (firstName !== undefined) updates.firstName = firstName;
        if (lastName !== undefined) updates.lastName = lastName;
        if (isActive !== undefined && req.user.role === 'super_admin') {
          updates.isActive = isActive;
        }

        const updatedUser = await User.findByIdAndUpdate(
          userId,
          updates,
          { new: true }
        ).populate('orgId', 'name');

        res.json({
          success: true,
          message: 'User updated successfully',
          user: {
            id: updatedUser._id,
            email: updatedUser.email,
            firstName: updatedUser.firstName,
            lastName: updatedUser.lastName,
            role: updatedUser.role,
            organization: updatedUser.orgId ? updatedUser.orgId.name : null,
            isActive: updatedUser.isActive !== false
          }
        });
      }, 'update', 'user', userId, `Updated profile for user ${userId}`, req.body);
    } catch (error) {
      console.error('Error updating user:', error);
      res.status(500).json({ success: false, message: 'Failed to update user' });
    }
  }
);

// Change user role
router.put('/:userId/role',
  requireRole(['super_admin']),
  requirePermission('create_sub_admins'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;
        const { role, orgId } = req.body;

        if (!['user', 'sub_admin', 'super_admin'].includes(role)) {
          return res.status(400).json({ success: false, message: 'Invalid role' });
        }

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Prevent changing your own role
        if (user._id.toString() === req.user._id.toString()) {
          return res.status(400).json({ success: false, message: 'Cannot change your own role' });
        }

        const oldRole = user.role;
        const oldOrgId = user.orgId;

        user.role = role;

        // Handle organization assignment for sub_admin
        if (role === 'sub_admin') {
          if (!orgId) {
            return res.status(400).json({ success: false, message: 'Organization required for sub_admin role' });
          }
          
          const org = await Organization.findById(orgId);
          if (!org) {
            return res.status(404).json({ success: false, message: 'Organization not found' });
          }
          
          user.orgId = orgId;
        } else if (role === 'user') {
          // Regular users don't need orgId
          user.orgId = null;
          user.permissions = []; // Clear permissions for regular users
        } else if (role === 'super_admin') {
          user.orgId = null; // Super admins aren't tied to organizations
        }

        await user.save();

        res.json({
          success: true,
          message: `User role changed from ${oldRole} to ${role}`,
          user: {
            id: user._id,
            email: user.email,
            role: user.role,
            orgId: user.orgId,
            permissions: user.permissions
          },
          changes: {
            oldRole,
            newRole: role,
            oldOrgId,
            newOrgId: user.orgId
          }
        });
      }, 'role_change', 'user', userId, `Changed user role from ${req.body.oldRole} to ${req.body.role}`, {
        oldRole: req.body.oldRole,
        newRole: req.body.role,
        orgId: req.body.orgId
      });
    } catch (error) {
      console.error('Error changing user role:', error);
      res.status(500).json({ success: false, message: 'Failed to change user role' });
    }
  }
);

// Deactivate/activate user
router.put('/:userId/status',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;
        const { isActive } = req.body;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only modify users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot modify user outside organization' });
          }
        }

        // Prevent deactivating yourself
        if (user._id.toString() === req.user._id.toString()) {
          return res.status(400).json({ success: false, message: 'Cannot change your own status' });
        }

        user.isActive = isActive;
        await user.save();

        res.json({
          success: true,
          message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
          user: {
            id: user._id,
            email: user.email,
            isActive: user.isActive
          }
        });
      }, isActive ? 'activate' : 'deactivate', 'user', userId, `${isActive ? 'Activated' : 'Deactivated'} user ${userId}`);
    } catch (error) {
      console.error('Error updating user status:', error);
      res.status(500).json({ success: false, message: 'Failed to update user status' });
    }
  }
);

// Reset user password (admin action)
router.post('/:userId/reset-password',
  requireRole(['super_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Generate temporary password
        const tempPassword = crypto.randomBytes(12).toString('hex');
        const hashedPassword = await bcrypt.hash(tempPassword, 12);

        user.password = hashedPassword;
        user.passwordResetRequired = true; // Flag to force password change on next login
        await user.save();

        res.json({
          success: true,
          message: 'Password reset successfully',
          temporaryPassword: tempPassword,
          user: {
            id: user._id,
            email: user.email
          }
        });
      }, 'password_reset', 'user', userId, `Reset password for user ${userId}`);
    } catch (error) {
      console.error('Error resetting password:', error);
      res.status(500).json({ success: false, message: 'Failed to reset password' });
    }
  }
);

// Delete user (soft delete)
router.delete('/:userId',
  requireRole(['super_admin']),
  requirePermission('manage_users'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Prevent deleting yourself
        if (user._id.toString() === req.user._id.toString()) {
          return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
        }

        // Soft delete - just deactivate the user
        user.isActive = false;
        user.deletedAt = new Date();
        user.deletedBy = req.user._id;
        await user.save();

        res.json({
          success: true,
          message: 'User deleted successfully',
          user: {
            id: user._id,
            email: user.email,
            deletedAt: user.deletedAt
          }
        });
      }, 'delete', 'user', userId, `Deleted user ${userId}`);
    } catch (error) {
      console.error('Error deleting user:', error);
      res.status(500).json({ success: false, message: 'Failed to delete user' });
    }
  }
);

// Get user activity summary
router.get('/:userId/activity',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { userId } = req.params;

        const user = await User.findById(userId);
        if (!user) {
          return res.status(404).json({ success: false, message: 'User not found' });
        }

        // Sub-admins can only view activity for users in their organization
        if (req.user.role === 'sub_admin') {
          if (!user.orgId || user.orgId.toString() !== req.user.orgId.toString()) {
            return res.status(403).json({ success: false, message: 'Cannot view activity for user outside organization' });
          }
        }

        // This would typically include trade history, login history, etc.
        // For now, return basic information
        const activity = {
          userId: user._id,
          email: user.email,
          lastLogin: user.lastLoginAt,
          accountCreated: user.createdAt,
          totalLogins: user.loginCount || 0,
          // Add more activity metrics as needed
        };

        res.json({
          success: true,
          activity
        });
      }, 'view_activity', 'user', userId, `Viewed activity for user ${userId}`);
    } catch (error) {
      console.error('Error fetching user activity:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch user activity' });
    }
  }
);

module.exports = router;