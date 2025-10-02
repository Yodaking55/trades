const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireOrgScope, logAdminAction, adminRateLimit } = require('../middleware/rbac');
const Organization = require('../models/Organization');
const User = require('../models/User');
const Invitation = require('../models/Invitation');

const router = express.Router();

// Apply authentication and rate limiting to all routes
router.use(authenticate);
router.use(adminRateLimit(50, 15 * 60 * 1000)); // 50 requests per 15 minutes

// Get all organizations (super admin only)
router.get('/',
  requireRole(['super_admin']),
  logAdminAction('list_organizations', 'organization', 'organization'),
  async (req, res) => {
    try {
      const { page = 1, limit = 20, search, isActive } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { inviteCode: { $regex: search, $options: 'i' } }
        ];
      }
      if (isActive !== undefined) {
        query.isActive = isActive === 'true';
      }

      const [organizations, total] = await Promise.all([
        Organization.find(query)
          .populate('ownerId', 'email role createdAt')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        Organization.countDocuments(query)
      ]);

      res.json({
        success: true,
        organizations,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get organizations error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch organizations' 
      });
    }
  }
);

// Get organization by ID
router.get('/:orgId',
  requireRole(['super_admin', 'sub_admin']),
  requireOrgScope('orgId'),
  async (req, res) => {
    try {
      const organization = await Organization.findById(req.params.orgId)
        .populate('ownerId', 'email role createdAt lastLogin');

      if (!organization) {
        return res.status(404).json({ 
          success: false, 
          message: 'Organization not found' 
        });
      }

      // Get members count and recent members
      const [membersCount, recentMembers] = await Promise.all([
        User.countDocuments({ orgId: organization._id }),
        User.find({ orgId: organization._id })
          .select('email role createdAt lastLogin')
          .sort({ createdAt: -1 })
          .limit(10)
      ]);

      res.json({
        success: true,
        organization: {
          ...organization.toObject(),
          membersCount,
          recentMembers
        }
      });
    } catch (error) {
      console.error('Get organization error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch organization' 
      });
    }
  }
);

// Create new organization (super admin only)
router.post('/',
  requireRole(['super_admin']),
  logAdminAction('create_organization', 'organization', 'organization'),
  async (req, res) => {
    const session = await mongoose.startSession();
    
    try {
      const result = await session.withTransaction(async () => {
        const { name, description, ownerId, settings } = req.body;

        // Validate input
        if (!name || !ownerId) {
          throw new Error('Name and owner ID are required');
        }

        // Check if owner exists and is eligible
        const owner = await User.findById(ownerId).session(session);
        if (!owner) {
          throw new Error('Owner user not found');
        }

        if (owner.orgId) {
          throw new Error('User already belongs to an organization');
        }

        // Create organization
        const organization = new Organization({
          name: name.trim(),
          description: description?.trim(),
          ownerId,
          settings: {
            maxMembers: settings?.maxMembers || 100,
            allowPublicInvites: settings?.allowPublicInvites !== false,
            autoApproveMembers: settings?.autoApproveMembers !== false
          }
        });

        await organization.save({ session });

        // Update owner to sub_admin role and assign to org
        await User.findByIdAndUpdate(ownerId, {
          role: 'sub_admin',
          orgId: organization._id
        }, { session });

        return organization;
      });

      res.status(201).json({
        success: true,
        organization: result,
        message: 'Organization created successfully'
      });
    } catch (error) {
      console.error('Create organization error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to create organization' 
      });
    } finally {
      await session.endSession();
    }
  }
);

// Update organization
router.put('/:orgId',
  requireRole(['super_admin', 'sub_admin']),
  requireOrgScope('orgId'),
  logAdminAction('update_organization', 'organization', 'organization'),
  async (req, res) => {
    try {
      const { name, description, settings, isActive } = req.body;
      const orgId = req.params.orgId;

      // Store original data for logging
      req.originalData = await Organization.findById(orgId);

      const updateData = {};
      if (name) updateData.name = name.trim();
      if (description !== undefined) updateData.description = description?.trim();
      if (isActive !== undefined) updateData.isActive = isActive;
      if (settings) updateData.settings = { ...req.originalData.settings, ...settings };

      const organization = await Organization.findByIdAndUpdate(
        orgId,
        updateData,
        { new: true, runValidators: true }
      );

      if (!organization) {
        return res.status(404).json({ 
          success: false, 
          message: 'Organization not found' 
        });
      }

      res.json({
        success: true,
        organization,
        message: 'Organization updated successfully'
      });
    } catch (error) {
      console.error('Update organization error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to update organization' 
      });
    }
  }
);

// Delete organization (super admin only)
router.delete('/:orgId',
  requireRole(['super_admin']),
  logAdminAction('delete_organization', 'organization', 'organization'),
  async (req, res) => {
    const session = await mongoose.startSession();
    
    try {
      const result = await session.withTransaction(async () => {
        const orgId = req.params.orgId;

        // Store original data for logging
        req.originalData = await Organization.findById(orgId).session(session);
        
        if (!req.originalData) {
          throw new Error('Organization not found');
        }

        // Check if organization has members
        const memberCount = await User.countDocuments({ orgId }).session(session);
        if (memberCount > 1) { // More than just the owner
          throw new Error(`Cannot delete organization with ${memberCount} members. Remove members first.`);
        }

        // Remove organization reference from owner
        await User.findByIdAndUpdate(req.originalData.ownerId, {
          role: 'user',
          $unset: { orgId: 1 }
        }, { session });

        // Delete related invitations
        await Invitation.deleteMany({ orgId }, { session });

        // Delete organization
        await Organization.findByIdAndDelete(orgId, { session });

        return { orgId, deletedMembers: memberCount };
      });

      res.json({
        success: true,
        message: 'Organization deleted successfully',
        result
      });
    } catch (error) {
      console.error('Delete organization error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to delete organization' 
      });
    } finally {
      await session.endSession();
    }
  }
);

// Get organization members
router.get('/:orgId/members',
  requireRole(['super_admin', 'sub_admin']),
  requireOrgScope('orgId'),
  async (req, res) => {
    try {
      const { page = 1, limit = 50, role, search } = req.query;
      const skip = (page - 1) * limit;

      let query = { orgId: req.params.orgId };
      if (role) query.role = role;
      if (search) {
        query.email = { $regex: search, $options: 'i' };
      }

      const [members, total] = await Promise.all([
        User.find(query)
          .select('email role createdAt lastLogin isVerified isSuspended')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        User.countDocuments(query)
      ]);

      res.json({
        success: true,
        members,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get organization members error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch organization members' 
      });
    }
  }
);

// Remove member from organization
router.delete('/:orgId/members/:userId',
  requireRole(['super_admin', 'sub_admin']),
  requireOrgScope('orgId'),
  logAdminAction('remove_organization_member', 'organization', 'user'),
  async (req, res) => {
    const session = await mongoose.startSession();
    
    try {
      const result = await session.withTransaction(async () => {
        const { orgId, userId } = req.params;

        // Cannot remove organization owner
        const org = await Organization.findById(orgId).session(session);
        if (org.ownerId.toString() === userId) {
          throw new Error('Cannot remove organization owner');
        }

        // Store original data for logging
        req.originalData = await User.findById(userId).session(session);
        
        if (!req.originalData || req.originalData.orgId?.toString() !== orgId) {
          throw new Error('User not found in this organization');
        }

        // Remove user from organization
        await User.findByIdAndUpdate(userId, {
          role: 'user',
          $unset: { orgId: 1, invitedBy: 1 }
        }, { session });

        // Update organization member count
        await org.updateMemberCount();

        return { userId, orgId };
      });

      res.json({
        success: true,
        message: 'Member removed from organization successfully',
        result
      });
    } catch (error) {
      console.error('Remove organization member error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to remove member from organization' 
      });
    } finally {
      await session.endSession();
    }
  }
);

module.exports = router;