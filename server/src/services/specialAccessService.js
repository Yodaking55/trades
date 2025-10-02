const Whitelist = require('../models/Whitelist');
const User = require('../models/User');
const feeService = require('./feeService');

class SpecialAccessService {
  
  // Check if user has special access privileges
  static async checkUserPrivileges(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return { hasAccess: false, privileges: {} };
      }

      // Check user-specific whitelist
      const userWhitelist = await Whitelist.findOne({
        subjectType: 'user',
        subjectId: userId,
        isActive: true,
        validFrom: { $lte: new Date() },
        $or: [
          { validUntil: null },
          { validUntil: { $gte: new Date() } }
        ]
      });

      // Check organization whitelist if user belongs to one
      let orgWhitelist = null;
      if (user.orgId) {
        orgWhitelist = await Whitelist.findOne({
          subjectType: 'org',
          subjectId: user.orgId,
          isActive: true,
          validFrom: { $lte: new Date() },
          $or: [
            { validUntil: null },
            { validUntil: { $gte: new Date() } }
          ]
        });
      }

      // Merge privileges (user whitelist takes precedence)
      const privileges = this.mergePrivileges(userWhitelist, orgWhitelist);
      
      return {
        hasAccess: Object.values(privileges).some(flag => flag === true),
        privileges,
        userWhitelist: userWhitelist ? {
          id: userWhitelist._id,
          reason: userWhitelist.reason,
          validUntil: userWhitelist.validUntil
        } : null,
        orgWhitelist: orgWhitelist ? {
          id: orgWhitelist._id,
          reason: orgWhitelist.reason,
          validUntil: orgWhitelist.validUntil
        } : null
      };
    } catch (error) {
      console.error('Error checking user privileges:', error);
      return { hasAccess: false, privileges: {}, error: error.message };
    }
  }

  // Merge privileges from user and organization whitelists
  static mergePrivileges(userWhitelist, orgWhitelist) {
    const privileges = {
      feeWaiver: false,
      higherLimits: false,
      riskExemption: false,
      withdrawalFastTrack: false,
      tradingVip: false,
      kyc_bypass: false
    };

    // Apply organization privileges first
    if (orgWhitelist && orgWhitelist.flags) {
      Object.assign(privileges, orgWhitelist.flags);
    }

    // Apply user privileges (override organization)
    if (userWhitelist && userWhitelist.flags) {
      Object.assign(privileges, userWhitelist.flags);
    }

    return privileges;
  }

  // Calculate adjusted trading fees with special access
  static async calculateAdjustedFees(userId, tradingMode, amount, binaryOutcome = null) {
    try {
      const { privileges } = await this.checkUserPrivileges(userId);
      
      // Get base fee calculation
      const baseFeeInfo = feeService.calculateTradingFee(tradingMode, amount, binaryOutcome);
      
      if (privileges.feeWaiver) {
        // Complete fee waiver for VIP users
        return {
          ...baseFeeInfo,
          feeAmount: 0,
          originalFee: baseFeeInfo.feeAmount,
          discount: 100,
          description: `${baseFeeInfo.description} - VIP Fee Waiver (100% discount)`
        };
      }

      if (privileges.tradingVip) {
        // 50% discount for VIP trading users
        const discountedFee = baseFeeInfo.feeAmount * 0.5;
        return {
          ...baseFeeInfo,
          feeAmount: discountedFee,
          originalFee: baseFeeInfo.feeAmount,
          discount: 50,
          description: `${baseFeeInfo.description} - VIP Discount (50% off)`
        };
      }

      return baseFeeInfo;
    } catch (error) {
      console.error('Error calculating adjusted fees:', error);
      // Return base fees if there's an error
      return feeService.calculateTradingFee(tradingMode, amount, binaryOutcome);
    }
  }

  // Check if user can bypass KYC requirements
  static async canBypassKYC(userId) {
    try {
      const { privileges } = await this.checkUserPrivileges(userId);
      return privileges.kyc_bypass === true;
    } catch (error) {
      console.error('Error checking KYC bypass:', error);
      return false;
    }
  }

  // Check if user qualifies for fast track withdrawals
  static async canFastTrackWithdrawal(userId) {
    try {
      const { privileges } = await this.checkUserPrivileges(userId);
      return privileges.withdrawalFastTrack === true;
    } catch (error) {
      console.error('Error checking withdrawal fast track:', error);
      return false;
    }
  }

  // Check if user is exempt from risk controls
  static async isRiskExempt(userId) {
    try {
      const { privileges } = await this.checkUserPrivileges(userId);
      return privileges.riskExemption === true;
    } catch (error) {
      console.error('Error checking risk exemption:', error);
      return false;
    }
  }

  // Get enhanced limits for whitelisted users
  static async getEnhancedLimits(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return {};
      }

      // Check user whitelist first
      const userWhitelist = await Whitelist.findOne({
        subjectType: 'user',
        subjectId: userId,
        isActive: true,
        'flags.higherLimits': true,
        validFrom: { $lte: new Date() },
        $or: [
          { validUntil: null },
          { validUntil: { $gte: new Date() } }
        ]
      });

      if (userWhitelist && userWhitelist.enhancedLimits) {
        return userWhitelist.enhancedLimits;
      }

      // Check organization whitelist
      if (user.orgId) {
        const orgWhitelist = await Whitelist.findOne({
          subjectType: 'org',
          subjectId: user.orgId,
          isActive: true,
          'flags.higherLimits': true,
          validFrom: { $lte: new Date() },
          $or: [
            { validUntil: null },
            { validUntil: { $gte: new Date() } }
          ]
        });

        if (orgWhitelist && orgWhitelist.enhancedLimits) {
          return orgWhitelist.enhancedLimits;
        }
      }

      return {};
    } catch (error) {
      console.error('Error getting enhanced limits:', error);
      return {};
    }
  }

  // Record usage of special access privilege
  static async recordPrivilegeUsage(userId, privilegeType, benefitAmountUSD = 0) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return false;
      }

      // Find the active whitelist entry
      const userWhitelist = await Whitelist.findOne({
        subjectType: 'user',
        subjectId: userId,
        isActive: true,
        validFrom: { $lte: new Date() },
        $or: [
          { validUntil: null },
          { validUntil: { $gte: new Date() } }
        ]
      });

      if (userWhitelist) {
        await userWhitelist.recordUsage(benefitAmountUSD);
        return true;
      }

      // Check organization whitelist
      if (user.orgId) {
        const orgWhitelist = await Whitelist.findOne({
          subjectType: 'org',
          subjectId: user.orgId,
          isActive: true,
          validFrom: { $lte: new Date() },
          $or: [
            { validUntil: null },
            { validUntil: { $gte: new Date() } }
          ]
        });

        if (orgWhitelist) {
          await orgWhitelist.recordUsage(benefitAmountUSD);
          return true;
        }
      }

      return false;
    } catch (error) {
      console.error('Error recording privilege usage:', error);
      return false;
    }
  }

  // Get special access status for user
  static async getAccessStatus(userId) {
    try {
      const accessInfo = await this.checkUserPrivileges(userId);
      const enhancedLimits = await this.getEnhancedLimits(userId);

      return {
        ...accessInfo,
        enhancedLimits,
        description: this.getAccessDescription(accessInfo.privileges)
      };
    } catch (error) {
      console.error('Error getting access status:', error);
      return {
        hasAccess: false,
        privileges: {},
        enhancedLimits: {},
        error: error.message
      };
    }
  }

  // Get human-readable description of access privileges
  static getAccessDescription(privileges) {
    const descriptions = [];
    
    if (privileges.feeWaiver) {
      descriptions.push('Complete trading fee waiver');
    } else if (privileges.tradingVip) {
      descriptions.push('VIP trading discounts (50% off fees)');
    }
    
    if (privileges.higherLimits) {
      descriptions.push('Enhanced trading limits');
    }
    
    if (privileges.riskExemption) {
      descriptions.push('Risk control exemptions');
    }
    
    if (privileges.withdrawalFastTrack) {
      descriptions.push('Fast-track withdrawal processing');
    }
    
    if (privileges.kyc_bypass) {
      descriptions.push('KYC requirement bypass');
    }

    return descriptions.length > 0 ? descriptions.join(', ') : 'Standard access';
  }

  // Check if order qualifies for special processing
  static async shouldApplySpecialProcessing(userId, orderParams) {
    try {
      const { privileges } = await this.checkUserPrivileges(userId);
      const { quantity, price, tradingMode } = orderParams;
      const orderValue = quantity * price;

      const specialProcessing = {
        feeDiscount: false,
        riskExemption: false,
        priorityExecution: false,
        enhancedLimits: false
      };

      if (privileges.feeWaiver || privileges.tradingVip) {
        specialProcessing.feeDiscount = true;
      }

      if (privileges.riskExemption) {
        specialProcessing.riskExemption = true;
      }

      if (privileges.tradingVip) {
        specialProcessing.priorityExecution = true;
      }

      if (privileges.higherLimits) {
        specialProcessing.enhancedLimits = true;
      }

      return {
        ...specialProcessing,
        hasAnySpecialProcessing: Object.values(specialProcessing).some(flag => flag === true)
      };
    } catch (error) {
      console.error('Error checking special processing:', error);
      return {
        feeDiscount: false,
        riskExemption: false,
        priorityExecution: false,
        enhancedLimits: false,
        hasAnySpecialProcessing: false
      };
    }
  }
}

module.exports = SpecialAccessService;