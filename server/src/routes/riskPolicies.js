const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const { requireRole, requireOrgScope, logAdminAction, adminRateLimit } = require('../middleware/rbac');
const RiskPolicy = require('../models/RiskPolicy');
const Organization = require('../models/Organization');
const User = require('../models/User');

const router = express.Router();

// Apply authentication and rate limiting
router.use(authenticate);
router.use(adminRateLimit(40, 15 * 60 * 1000)); // 40 requests per 15 minutes

// Get risk policies
router.get('/',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('list_risk_policies', 'risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const { page = 1, limit = 20, scope, enabled, search } = req.query;
      const skip = (page - 1) * limit;

      let query = {};
      
      // Scope by role
      if (req.user.role === 'sub_admin') {
        // Sub-admins can see global policies and their own org policies
        const userOrgs = await Organization.find({ ownerId: req.user._id });
        const orgIds = userOrgs.map(org => org._id);
        
        query.$or = [
          { scope: 'global' },
          { scope: 'org', scopeRef: { $in: orgIds } },
          { scope: 'user', createdBy: req.user._id }
        ];
      }

      // Additional filters
      if (scope) query.scope = scope;
      if (enabled !== undefined) query.enabled = enabled === 'true';
      if (search) {
        query.$or = [
          { name: { $regex: search, $options: 'i' } },
          { description: { $regex: search, $options: 'i' } }
        ];
      }

      const [policies, total] = await Promise.all([
        RiskPolicy.find(query)
          .populate('createdBy', 'email role')
          .populate('updatedBy', 'email role')
          .populate('scopeRef', 'name email') // Org name or user email
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(parseInt(limit)),
        RiskPolicy.countDocuments(query)
      ]);

      res.json({
        success: true,
        policies,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      console.error('Get risk policies error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch risk policies' 
      });
    }
  }
);

// Get specific risk policy
router.get('/:policyId',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const policy = await RiskPolicy.findById(req.params.policyId)
        .populate('createdBy', 'email role')
        .populate('updatedBy', 'email role')
        .populate('scopeRef', 'name email');

      if (!policy) {
        return res.status(404).json({ 
          success: false, 
          message: 'Risk policy not found' 
        });
      }

      // Check access permissions
      if (req.user.role === 'sub_admin') {
        const canAccess = policy.scope === 'global' || 
                         (policy.scope === 'org' && await Organization.findOne({ _id: policy.scopeRef, ownerId: req.user._id })) ||
                         (policy.createdBy._id.toString() === req.user._id.toString());
        
        if (!canAccess) {
          return res.status(403).json({ 
            success: false, 
            message: 'You do not have access to this risk policy' 
          });
        }
      }

      res.json({
        success: true,
        policy
      });
    } catch (error) {
      console.error('Get risk policy error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch risk policy' 
      });
    }
  }
);

// Create risk policy
router.post('/',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('create_risk_policy', 'risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const { 
        name, 
        description, 
        scope, 
        scopeRef, 
        enabled = true, 
        caps, 
        switches, 
        riskParams, 
        timeRestrictions 
      } = req.body;

      // Validate required fields
      if (!name || !scope) {
        return res.status(400).json({ 
          success: false, 
          message: 'Name and scope are required' 
        });
      }

      // Validate scope permissions
      if (scope === 'global' && req.user.role !== 'super_admin') {
        return res.status(403).json({ 
          success: false, 
          message: 'Only super admins can create global policies' 
        });
      }

      // Prevent sub-admins from escalating scope beyond their permissions
      if (req.user.role === 'sub_admin' && scope === 'global') {
        return res.status(403).json({ 
          success: false, 
          message: 'Sub-admins cannot create global policies' 
        });
      }

      if (scope === 'org') {
        if (!scopeRef) {
          return res.status(400).json({ 
            success: false, 
            message: 'Organization ID required for org scope' 
          });
        }

        // Sub-admins can only create policies for their own organizations
        if (req.user.role === 'sub_admin') {
          const org = await Organization.findOne({ _id: scopeRef, ownerId: req.user._id });
          if (!org) {
            return res.status(403).json({ 
              success: false, 
              message: 'You can only create policies for your own organization' 
            });
          }
        }
      }

      if (scope === 'user') {
        if (!scopeRef) {
          return res.status(400).json({ 
            success: false, 
            message: 'User ID required for user scope' 
          });
        }

        // Sub-admins can only create user policies for users in their organizations
        if (req.user.role === 'sub_admin') {
          const userOrgs = await Organization.find({ ownerId: req.user._id });
          const orgIds = userOrgs.map(org => org._id);
          
          const targetUser = await User.findById(scopeRef);
          if (!targetUser || !orgIds.some(id => id.toString() === targetUser.orgId?.toString())) {
            return res.status(403).json({ 
              success: false, 
              message: 'You can only create user policies for users in your organizations' 
            });
          }
        }
      }

      const policy = new RiskPolicy({
        name: name.trim(),
        description: description?.trim(),
        scope,
        scopeRef: scope !== 'global' ? scopeRef : undefined,
        enabled,
        caps: caps || {},
        switches: switches || {},
        riskParams: riskParams || {},
        timeRestrictions: timeRestrictions || {},
        createdBy: req.user._id
      });

      await policy.save();

      // Populate for response
      await policy.populate([
        { path: 'createdBy', select: 'email role' },
        { path: 'scopeRef', select: 'name email' }
      ]);

      res.status(201).json({
        success: true,
        policy,
        message: 'Risk policy created successfully'
      });
    } catch (error) {
      console.error('Create risk policy error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to create risk policy' 
      });
    }
  }
);

// Update risk policy
router.put('/:policyId',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('update_risk_policy', 'risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const policy = await RiskPolicy.findById(req.params.policyId);
      
      if (!policy) {
        return res.status(404).json({ 
          success: false, 
          message: 'Risk policy not found' 
        });
      }

      // Check permissions
      let canUpdate = false;
      if (req.user.role === 'super_admin') {
        canUpdate = true;
      } else if (req.user.role === 'sub_admin') {
        if (policy.scope === 'global') {
          canUpdate = false; // Sub-admins cannot update global policies
        } else if (policy.scope === 'org') {
          const org = await Organization.findOne({ _id: policy.scopeRef, ownerId: req.user._id });
          canUpdate = !!org;
        } else if (policy.scope === 'user') {
          canUpdate = policy.createdBy.toString() === req.user._id.toString();
        }
      }

      if (!canUpdate) {
        return res.status(403).json({ 
          success: false, 
          message: 'You do not have permission to update this policy' 
        });
      }

      // Store original data for logging
      req.originalData = policy.toObject();

      // Update fields
      const { name, description, enabled, caps, switches, riskParams, timeRestrictions } = req.body;
      
      if (name) policy.name = name.trim();
      if (description !== undefined) policy.description = description?.trim();
      if (enabled !== undefined) policy.enabled = enabled;
      if (caps) policy.caps = { ...policy.caps, ...caps };
      if (switches) policy.switches = { ...policy.switches, ...switches };
      if (riskParams) policy.riskParams = { ...policy.riskParams, ...riskParams };
      if (timeRestrictions) policy.timeRestrictions = { ...policy.timeRestrictions, ...timeRestrictions };
      
      policy.updatedBy = req.user._id;

      await policy.save();

      res.json({
        success: true,
        policy,
        message: 'Risk policy updated successfully'
      });
    } catch (error) {
      console.error('Update risk policy error:', error);
      res.status(400).json({ 
        success: false, 
        message: error.message || 'Failed to update risk policy' 
      });
    }
  }
);

// Delete risk policy
router.delete('/:policyId',
  requireRole(['super_admin', 'sub_admin']),
  logAdminAction('delete_risk_policy', 'risk_policy', 'risk_policy'),
  async (req, res) => {
    try {
      const policy = await RiskPolicy.findById(req.params.policyId);
      
      if (!policy) {
        return res.status(404).json({ 
          success: false, 
          message: 'Risk policy not found' 
        });
      }

      // Check permissions (same as update)
      let canDelete = false;
      if (req.user.role === 'super_admin') {
        canDelete = true;
      } else if (req.user.role === 'sub_admin') {
        if (policy.scope === 'global') {
          canDelete = false;
        } else if (policy.scope === 'org') {
          const org = await Organization.findOne({ _id: policy.scopeRef, ownerId: req.user._id });
          canDelete = !!org;
        } else if (policy.scope === 'user') {
          canDelete = policy.createdBy.toString() === req.user._id.toString();
        }
      }

      if (!canDelete) {
        return res.status(403).json({ 
          success: false, 
          message: 'You do not have permission to delete this policy' 
        });
      }

      // Store original data for logging
      req.originalData = policy.toObject();

      await RiskPolicy.findByIdAndDelete(req.params.policyId);

      res.json({
        success: true,
        message: 'Risk policy deleted successfully'
      });
    } catch (error) {
      console.error('Delete risk policy error:', error);
      res.status(400).json({ 
        success: false, 
        message: 'Failed to delete risk policy' 
      });
    }
  }
);

// Evaluate risk policies for a user (utility endpoint)
router.post('/evaluate',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      const { userId, action, context } = req.body;

      if (!userId || !action) {
        return res.status(400).json({ 
          success: false, 
          message: 'User ID and action are required' 
        });
      }

      // Get user
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ 
          success: false, 
          message: 'User not found' 
        });
      }

      // Get applicable policies
      let query = {
        enabled: true,
        $or: [
          { scope: 'global' },
          { scope: 'user', scopeRef: userId }
        ]
      };

      if (user.orgId) {
        query.$or.push({ scope: 'org', scopeRef: user.orgId });
      }

      const policies = await RiskPolicy.find(query);

      // Evaluate each policy
      const evaluations = [];
      for (const policy of policies) {
        if (policy.appliesTo(user)) {
          const evaluation = policy.evaluate(action, context);
          evaluations.push({
            policyId: policy._id,
            policyName: policy.name,
            scope: policy.scope,
            ...evaluation
          });
        }
      }

      // Determine overall result
      const violations = evaluations.flatMap(e => e.violations || []);
      const allowed = violations.length === 0;

      res.json({
        success: true,
        evaluation: {
          userId,
          action,
          allowed,
          violations,
          policies: evaluations
        }
      });
    } catch (error) {
      console.error('Evaluate risk policies error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to evaluate risk policies' 
      });
    }
  }
);

// Get risk policy statistics
router.get('/stats/overview',
  requireRole(['super_admin', 'sub_admin']),
  async (req, res) => {
    try {
      let query = {};
      
      // Scope by role
      if (req.user.role === 'sub_admin') {
        const userOrgs = await Organization.find({ ownerId: req.user._id });
        const orgIds = userOrgs.map(org => org._id);
        
        query.$or = [
          { scope: 'global' },
          { scope: 'org', scopeRef: { $in: orgIds } },
          { scope: 'user', createdBy: req.user._id }
        ];
      }

      const [stats] = await RiskPolicy.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            enabled: { $sum: { $cond: ['$enabled', 1, 0] } },
            disabled: { $sum: { $cond: ['$enabled', 0, 1] } },
            globalPolicies: { $sum: { $cond: [{ $eq: ['$scope', 'global'] }, 1, 0] } },
            orgPolicies: { $sum: { $cond: [{ $eq: ['$scope', 'org'] }, 1, 0] } },
            userPolicies: { $sum: { $cond: [{ $eq: ['$scope', 'user'] }, 1, 0] } },
            totalTriggers: { $sum: '$triggerCount' }
          }
        }
      ]);

      res.json({
        success: true,
        stats: stats || { 
          total: 0, enabled: 0, disabled: 0, 
          globalPolicies: 0, orgPolicies: 0, userPolicies: 0, 
          totalTriggers: 0 
        }
      });
    } catch (error) {
      console.error('Get risk policy stats error:', error);
      res.status(500).json({ 
        success: false, 
        message: 'Failed to fetch risk policy statistics' 
      });
    }
  }
);

module.exports = router;