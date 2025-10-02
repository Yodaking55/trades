const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireOrgScope, logAdminAction, adminRateLimit } = require('../middleware/rbac');
const Whitelist = require('../models/Whitelist');
const Organization = require('../models/Organization');
const User = require('../models/User');

const router = express.Router();

// Apply authentication and rate limiting
router.use(authenticate);
router.use(adminRateLimit(30, 15 * 60 * 1000)); // 30 requests per 15 minutes

// Get whitelist entries
router.get('/',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('list_whitelist_entries', 'whitelist', 'whitelist'),
  async (req, res) => {
    try {
      const { page = 1, limit = 20, subjectType, isActive, search } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      
      // Scope by role
      if (req.user.role === 'sub_admin') {
        // Sub-admins can only see whitelist entries for their organizations and their users
        const userOrgs = await Organization.find({ ownerId: req.user._id });
        const orgIds = userOrgs.map(org => org._id);
        
        // Get users in their organizations
        const orgUsers = await User.find({ orgId: { $in: orgIds } }).select('_id');
        const userIds = orgUsers.map(user => user._id);
        
        query.$or = [
          { subjectType: 'org', subjectId: { $in: orgIds } },
          { subjectType: 'user', subjectId: { $in: userIds } }
        ];
      }

      // Additional filters
      if (subjectType) query.subjectType = subjectType;
      if (isActive !== undefined) query.isActive = isActive === 'true';
      if (search) {
        // We'll need to do a more complex search including populated fields
        query.reason = { $regex: search, $options: 'i' };
      }

      const [entries, total] = await Promise.all([
        Whitelist.find(query)
          .populate('subjectId', 'name email')
          .populate('createdBy', 'email role')
          .populate('updatedBy', 'email role')
          .populate('approvedBy', 'email role')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        Whitelist.countDocuments(query)
      ]);

      res.json({
        success: true,
        entries,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get whitelist entries error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch whitelist entries' 
      });
    }
  }
);

// Get specific whitelist entry
router.get('/:entryId',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const entry = await Whitelist.findById(req.params.entryId)
        .populate('subjectId', 'name email')
        .populate('createdBy', 'email role')
        .populate('updatedBy', 'email role')
        .populate('approvedBy', 'email role');

      if (!entry) {
        return res.status(404).json({ 
          success: false, 
          message: 'Whitelist entry not found' 
        });
      }

      // Check access permissions for sub-admins
      if (req.user.role === 'sub_admin') {
        let hasAccess = false;
        
        if (entry.subjectType === 'org') {
          const org = await Organization.findOne({ _id: entry.subjectId, ownerId: req.user._id });
          hasAccess = !!org;
        } else if (entry.subjectType === 'user') {
          const userOrgs = await Organization.find({ ownerId: req.user._id });
          const orgIds = userOrgs.map(org => org._id);
          const user = await User.findOne({ _id: entry.subjectId, orgId: { $in: orgIds } });
          hasAccess = !!user;
        }
        
        if (!hasAccess) {
          return res.status(403).json({ 
            success: false, 
            message: 'You do not have access to this whitelist entry' 
          });
        }
      }

      res.json({
        success: true,
        entry
      });
    } catch (error) {
      console.error('Get whitelist entry error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch whitelist entry' 
      });
    }
  }
);

// Create whitelist entry
router.post('/',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('create_whitelist_entry', 'whitelist', 'whitelist'),
  async (req, res) => {
    try {
      const { 
        subjectType, 
        subjectId, 
        flags, 
        enhancedLimits, 
        feeSettings, 
        validUntil, 
        reason, 
        notes 
      } = req.body;

      // Validate required fields
      if (!subjectType || !subjectId || !reason) {
        return res.status(400).json({ 
          success: false, 
          message: 'Subject type, subject ID, and reason are required' 
        });
      }

      // Validate subject type
      if (!['user', 'org'].includes(subjectType)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Subject type must be either "user" or "org"' 
        });
      }

      // Check if subject exists and user has permission
      if (subjectType === 'user') {
        const user = await User.findById(subjectId);
        if (!user) {
          return res.status(404).json({ 
            success: false, 
            message: 'User not found' 
          });
        }

        // Sub-admins can only create whitelist entries for users in their organizations
        if (req.user.role === 'sub_admin') {
          const userOrgs = await Organization.find({ ownerId: req.user._id });
          const orgIds = userOrgs.map(org => org._id);
          
          if (!user.orgId || !orgIds.some(id => id.toString() === user.orgId.toString())) {
            return res.status(403).json({ 
              success: false, 
              message: 'You can only create whitelist entries for users in your organizations' 
            });
          }
        }
      } else if (subjectType === 'org') {
        const org = await Organization.findById(subjectId);
        if (!org) {
          return res.status(404).json({ 
            success: false, 
            message: 'Organization not found' 
          });
        }

        // Sub-admins can only create whitelist entries for their own organizations
        if (req.user.role === 'sub_admin' && org.ownerId.toString() !== req.user._id.toString()) {
          return res.status(403).json({ 
            success: false, 
            message: 'You can only create whitelist entries for your own organization' 
          });
        }
      }

      // Check for existing whitelist entry
      const existingEntry = await Whitelist.findOne({ subjectType, subjectId, isActive: true });
      if (existingEntry) {
        return res.status(400).json({ 
          success: false, 
          message: 'An active whitelist entry already exists for this subject' 
        });
      }

      const entry = new Whitelist({
        subjectType,
        subjectId,
        flags: flags || {},
        enhancedLimits: enhancedLimits || {},
        feeSettings: feeSettings || {},
        validUntil: validUntil ? new Date(validUntil) : null,
        reason: reason.trim(),
        notes: notes?.trim(),
        createdBy: req.user._id
      });

      // Super admins can auto-approve
      if (req.user.role === 'super_admin') {
        entry.approvedBy = req.user._id;
        entry.approvedAt = new Date();
      }

      await entry.save();

      // Populate for response
      await entry.populate([
        { path: 'subjectId', select: 'name email' },
        { path: 'createdBy', select: 'email role' },
        { path: 'approvedBy', select: 'email role' }
      ]);

      res.status(201).json({
        success: true,
        entry,
        message: 'Whitelist entry created successfully'
      });
    } catch (error) {
      console.error('Create whitelist entry error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to create whitelist entry' 
      });
    }
  }
);

// Update whitelist entry
router.put('/:entryId',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('update_whitelist_entry', 'whitelist', 'whitelist'),
  async (req, res) => {
    try {
      const entry = await Whitelist.findById(req.params.entryId);
      
      if (!entry) {
        return res.status(404).json({ 
          success: false, 
          message: 'Whitelist entry not found' 
        });
      }

      // Check access permissions for sub-admins
      if (req.user.role === 'sub_admin') {
        let hasAccess = false;
        
        if (entry.subjectType === 'org') {
          const org = await Organization.findOne({ _id: entry.subjectId, ownerId: req.user._id });
          hasAccess = !!org;
        } else if (entry.subjectType === 'user') {
          const userOrgs = await Organization.find({ ownerId: req.user._id });
          const orgIds = userOrgs.map(org => org._id);
          const user = await User.findOne({ _id: entry.subjectId, orgId: { $in: orgIds } });
          hasAccess = !!user;
        }
        
        if (!hasAccess) {
          return res.status(403).json({ 
            success: false, 
            message: 'You do not have permission to update this whitelist entry' 
          });
        }
      }

      // Store original data for logging
      req.originalData = entry.toObject();

      // Update fields
      const { flags, enhancedLimits, feeSettings, validUntil, reason, notes, isActive } = req.body;
      
      if (flags) entry.flags = { ...entry.flags, ...flags };
      if (enhancedLimits) entry.enhancedLimits = { ...entry.enhancedLimits, ...enhancedLimits };
      if (feeSettings) entry.feeSettings = { ...entry.feeSettings, ...feeSettings };
      if (validUntil !== undefined) entry.validUntil = validUntil ? new Date(validUntil) : null;
      if (reason) entry.reason = reason.trim();
      if (notes !== undefined) entry.notes = notes?.trim();
      if (isActive !== undefined) entry.isActive = isActive;
      
      entry.updatedBy = req.user._id;

      await entry.save();

      res.json({
        success: true,
        entry,
        message: 'Whitelist entry updated successfully'
      });
    } catch (error) {
      console.error('Update whitelist entry error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to update whitelist entry' 
      });
    }
  }
);

// Delete whitelist entry
router.delete('/:entryId',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('delete_whitelist_entry', 'whitelist', 'whitelist'),
  async (req, res) => {
    try {
      const entry = await Whitelist.findById(req.params.entryId);
      
      if (!entry) {
        return res.status(404).json({ 
          success: false, 
          message: 'Whitelist entry not found' 
        });
      }

      // Check access permissions for sub-admins (same as update)
      if (req.user.role === 'sub_admin') {
        let hasAccess = false;
        
        if (entry.subjectType === 'org') {
          const org = await Organization.findOne({ _id: entry.subjectId, ownerId: req.user._id });
          hasAccess = !!org;
        } else if (entry.subjectType === 'user') {
          const userOrgs = await Organization.find({ ownerId: req.user._id });
          const orgIds = userOrgs.map(org => org._id);
          const user = await User.findOne({ _id: entry.subjectId, orgId: { $in: orgIds } });
          hasAccess = !!user;
        }
        
        if (!hasAccess) {
          return res.status(403).json({ 
            success: false, 
            message: 'You do not have permission to delete this whitelist entry' 
          });
        }
      }

      // Store original data for logging
      req.originalData = entry.toObject();

      await Whitelist.findByIdAndDelete(req.params.entryId);

      res.json({
        success: true,
        message: 'Whitelist entry deleted successfully'
      });
    } catch (error) {
      console.error('Delete whitelist entry error:', error);
      res.status(400).json({ 
        success: false, 
        message: 'Failed to delete whitelist entry' 
      });
    }
  }
);

// Approve whitelist entry (super admin only)
router.post('/:entryId/approve',
  requireRole(['super_admin']),
  logAdminAction('approve_whitelist_entry', 'whitelist', 'whitelist'),
  async (req, res) => {
    try {
      const entry = await Whitelist.findById(req.params.entryId);
      
      if (!entry) {
        return res.status(404).json({ 
          success: false, 
          message: 'Whitelist entry not found' 
        });
      }

      if (entry.approvedBy) {
        return res.status(400).json({ 
          success: false, 
          message: 'Whitelist entry is already approved' 
        });
      }

      // Store original data for logging
      req.originalData = entry.toObject();

      entry.approvedBy = req.user._id;
      entry.approvedAt = new Date();
      entry.isActive = true;

      await entry.save();

      res.json({
        success: true,
        entry,
        message: 'Whitelist entry approved successfully'
      });
    } catch (error) {
      console.error('Approve whitelist entry error:', error);
      res.status(400).json({ 
        success: false, 
        message: 'Failed to approve whitelist entry' 
      });
    }
  }
);

// Check if subject has privilege (utility endpoint)
router.get('/check/:subjectType/:subjectId/:privilege',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { subjectType, subjectId, privilege } = req.params;

      if (!['user', 'org'].includes(subjectType)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Invalid subject type' 
        });
      }

      const hasPrivilege = await Whitelist.hasPrivilege(subjectType, subjectId, privilege);
      
      // Get the whitelist entry details if privilege exists
      let entry = null;
      if (hasPrivilege) {
        entry = await Whitelist.findOne({
          subjectType,
          subjectId,
          isActive: true,
          [`flags.${privilege}`]: true,
          validFrom: { $lte: new Date() },
          $or: [
            { validUntil: null },
            { validUntil: { $gte: new Date() } }
          ]
        }).populate('createdBy', 'email');
      }

      res.json({
        success: true,
        hasPrivilege,
        entry,
        subjectType,
        subjectId,
        privilege
      });
    } catch (error) {
      console.error('Check whitelist privilege error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to check whitelist privilege' 
      });
    }
  }
);

// Get enhanced limits for subject
router.get('/limits/:subjectType/:subjectId',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { subjectType, subjectId } = req.params;

      if (!['user', 'org'].includes(subjectType)) {
        return res.status(400).json({ 
          success: false, 
          message: 'Invalid subject type' 
        });
      }

      const enhancedLimits = await Whitelist.getEnhancedLimits(subjectType, subjectId);

      res.json({
        success: true,
        enhancedLimits,
        subjectType,
        subjectId
      });
    } catch (error) {
      console.error('Get enhanced limits error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to get enhanced limits' 
      });
    }
  }
);

// Get whitelist statistics
router.get('/stats/overview',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      let query = {};
      
      // Scope by role
      if (req.user.role === 'sub_admin') {
        const userOrgs = await Organization.find({ ownerId: req.user._id });
        const orgIds = userOrgs.map(org => org._id);
        
        const orgUsers = await User.find({ orgId: { $in: orgIds } }).select('_id');
        const userIds = orgUsers.map(user => user._id);
        
        query.$or = [
          { subjectType: 'org', subjectId: { $in: orgIds } },
          { subjectType: 'user', subjectId: { $in: userIds } }
        ];
      }

      const [stats] = await Whitelist.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            active: { $sum: { $cond: ['$isActive', 1, 0] } },
            inactive: { $sum: { $cond: ['$isActive', 0, 1] } },
            users: { $sum: { $cond: [{ $eq: ['$subjectType', 'user'] }, 1, 0] } },
            orgs: { $sum: { $cond: [{ $eq: ['$subjectType', 'org'] }, 1, 0] } },
            approved: { $sum: { $cond: [{ $ne: ['$approvedBy', null] }, 1, 0] } },
            totalBenefitAmount: { $sum: '$usageStats.benefitAmountUSD' }
          }
        }
      ]);

      res.json({
        success: true,
        stats: stats || { 
          total: 0, active: 0, inactive: 0, 
          users: 0, orgs: 0, approved: 0,
          totalBenefitAmount: 0 
        }
      });
    } catch (error) {
      console.error('Get whitelist stats error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch whitelist statistics' 
      });
    }
  }
);

module.exports = router;