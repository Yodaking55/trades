const RiskPolicy = require('../models/RiskPolicy');
const Whitelist = require('../models/Whitelist');
const Order = require('../models/Order');
const Trade = require('../models/Trade');
const User = require('../models/User');
const AdminActionLog = require('../models/AdminActionLog');

class TradeLimitsService {
  
  // Check if user can place an order based on risk policies and trade limits
  static async checkTradeLimit(userId, orderParams, session = null) {
    try {
      const user = await User.findById(userId).session(session);
      if (!user) {
        throw new Error('User not found');
      }

      const { quantity, price, side, tradingMode = 'spot', leverage = 1 } = orderParams;
      const orderValue = quantity * price;
      const leveragedValue = orderValue * leverage;

      // Get applicable risk policies
      const applicablePolicies = await this.getApplicablePolicies(user, session);
      
      // Check whitelist privileges first
      const whitelistLimits = await this.getWhitelistLimits(user, session);
      
      // Apply most restrictive limits
      const effectiveLimits = this.mergeControlLimits(applicablePolicies, whitelistLimits);
      
      // Perform all limit checks
      await this.validateOrderAgainstLimits(user, orderParams, effectiveLimits, session);
      
      return {
        allowed: true,
        limits: effectiveLimits,
        message: 'Order allowed'
      };
      
    } catch (error) {
      console.error('Trade limit check failed:', error);
      
      // Log the rejected trade attempt
      try {
        await AdminActionLog.logAction({
          actorId: userId,
          actorRole: 'user',
          action: 'trade_limit_violation',
          category: 'risk_management',
          description: `Trade blocked: ${error.message}`,
          targetType: 'user',
          targetId: userId,
          metadata: {
            orderParams,
            reason: error.message
          },
          impact: { severity: 'medium' },
          status: 'failure'
        });
      } catch (logError) {
        console.error('Failed to log trade limit violation:', logError);
      }
      
      return {
        allowed: false,
        reason: error.message,
        limits: null
      };
    }
  }

  // Get all applicable risk policies for a user
  static async getApplicablePolicies(user, session = null) {
    const policies = [];
    
    // Global policies (apply to everyone)
    const globalPolicies = await RiskPolicy.find({
      scope: 'global',
      isActive: true
    }).session(session);
    policies.push(...globalPolicies);
    
    // Organization-specific policies
    if (user.orgId) {
      const orgPolicies = await RiskPolicy.find({
        scope: 'organization',
        targetId: user.orgId,
        isActive: true
      }).session(session);
      policies.push(...orgPolicies);
    }
    
    // User-specific policies
    const userPolicies = await RiskPolicy.find({
      scope: 'user',
      targetId: user._id,
      isActive: true
    }).session(session);
    policies.push(...userPolicies);
    
    return policies;
  }

  // Get whitelist enhanced limits for user
  static async getWhitelistLimits(user, session = null) {
    // Check user whitelist
    const userWhitelist = await Whitelist.findOne({
      subjectType: 'user',
      subjectId: user._id,
      isActive: true,
      validFrom: { $lte: new Date() },
      $or: [
        { validUntil: null },
        { validUntil: { $gte: new Date() } }
      ]
    }).session(session);
    
    if (userWhitelist && userWhitelist.flags.higherLimits) {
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
      }).session(session);
      
      if (orgWhitelist) {
        return orgWhitelist.enhancedLimits;
      }
    }
    
    return {};
  }

  // Merge control limits from policies and whitelist
  static mergeControlLimits(policies, whitelistLimits) {
    const limits = {
      maxOrderValueUSD: Infinity,
      maxDailyVolumeUSD: Infinity,
      maxLeverage: 100,
      maxPositionUSD: Infinity,
      maxOpenOrders: Infinity,
      restrictedTradingModes: [],
      minOrderValueUSD: 0,
      dailyOrderLimit: Infinity
    };

    // Apply policy limits (most restrictive wins)
    policies.forEach(policy => {
      if (policy.controls.orderLimits) {
        const orderLimits = policy.controls.orderLimits;
        if (orderLimits.maxValueUSD < limits.maxOrderValueUSD) {
          limits.maxOrderValueUSD = orderLimits.maxValueUSD;
        }
        if (orderLimits.minValueUSD > limits.minOrderValueUSD) {
          limits.minOrderValueUSD = orderLimits.minValueUSD;
        }
        if (orderLimits.maxLeverage < limits.maxLeverage) {
          limits.maxLeverage = orderLimits.maxLeverage;
        }
        if (orderLimits.maxOpenOrders < limits.maxOpenOrders) {
          limits.maxOpenOrders = orderLimits.maxOpenOrders;
        }
      }
      
      if (policy.controls.dailyLimits) {
        const dailyLimits = policy.controls.dailyLimits;
        if (dailyLimits.maxVolumeUSD < limits.maxDailyVolumeUSD) {
          limits.maxDailyVolumeUSD = dailyLimits.maxVolumeUSD;
        }
        if (dailyLimits.maxOrderCount < limits.dailyOrderLimit) {
          limits.dailyOrderLimit = dailyLimits.maxOrderCount;
        }
      }
      
      if (policy.controls.positionLimits) {
        const positionLimits = policy.controls.positionLimits;
        if (positionLimits.maxValueUSD < limits.maxPositionUSD) {
          limits.maxPositionUSD = positionLimits.maxValueUSD;
        }
      }
      
      if (policy.controls.restrictions && policy.controls.restrictions.length > 0) {
        limits.restrictedTradingModes = [
          ...limits.restrictedTradingModes, 
          ...policy.controls.restrictions
        ];
      }
    });

    // Apply whitelist enhancements (less restrictive limits)
    if (whitelistLimits.maxLeverage && whitelistLimits.maxLeverage > limits.maxLeverage) {
      limits.maxLeverage = whitelistLimits.maxLeverage;
    }
    if (whitelistLimits.maxPositionUSD && whitelistLimits.maxPositionUSD > limits.maxPositionUSD) {
      limits.maxPositionUSD = whitelistLimits.maxPositionUSD;
    }
    if (whitelistLimits.maxDailyVolumeUSD && whitelistLimits.maxDailyVolumeUSD > limits.maxDailyVolumeUSD) {
      limits.maxDailyVolumeUSD = whitelistLimits.maxDailyVolumeUSD;
    }
    if (whitelistLimits.maxOpenOrders && whitelistLimits.maxOpenOrders > limits.maxOpenOrders) {
      limits.maxOpenOrders = whitelistLimits.maxOpenOrders;
    }

    return limits;
  }

  // Validate order against all limits
  static async validateOrderAgainstLimits(user, orderParams, limits, session = null) {
    const { quantity, price, side, tradingMode, leverage = 1 } = orderParams;
    const orderValue = quantity * price;
    const leveragedValue = orderValue * leverage;

    // Check trading mode restrictions
    if (limits.restrictedTradingModes.includes(tradingMode)) {
      throw new Error(`Trading mode '${tradingMode}' is restricted for your account`);
    }

    // Check minimum order value
    if (orderValue < limits.minOrderValueUSD) {
      throw new Error(`Order value $${orderValue.toFixed(2)} is below minimum $${limits.minOrderValueUSD.toFixed(2)}`);
    }

    // Check maximum order value
    if (orderValue > limits.maxOrderValueUSD) {
      throw new Error(`Order value $${orderValue.toFixed(2)} exceeds maximum $${limits.maxOrderValueUSD.toFixed(2)}`);
    }

    // Check leverage limits
    if (leverage > limits.maxLeverage) {
      throw new Error(`Leverage ${leverage}x exceeds maximum ${limits.maxLeverage}x`);
    }

    // Check maximum position value
    if (leveragedValue > limits.maxPositionUSD) {
      throw new Error(`Position value $${leveragedValue.toFixed(2)} exceeds maximum $${limits.maxPositionUSD.toFixed(2)}`);
    }

    // Check open orders limit
    const openOrdersCount = await Order.countDocuments({
      userId: user._id,
      status: { $in: ['pending', 'partially_filled'] }
    }).session(session);

    if (openOrdersCount >= limits.maxOpenOrders) {
      throw new Error(`You have reached the maximum of ${limits.maxOpenOrders} open orders`);
    }

    // Check daily volume limit
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    
    const dailyTrades = await Trade.find({
      $or: [{ buyerId: user._id }, { sellerId: user._id }],
      executedAt: { $gte: startOfDay }
    }).session(session);

    const dailyVolume = dailyTrades.reduce((sum, trade) => sum + trade.totalValue, 0);
    
    if (dailyVolume + orderValue > limits.maxDailyVolumeUSD) {
      throw new Error(`Adding this order would exceed daily volume limit of $${limits.maxDailyVolumeUSD.toFixed(2)}`);
    }

    // Check daily order count limit
    const dailyOrdersCount = await Order.countDocuments({
      userId: user._id,
      placedAt: { $gte: startOfDay }
    }).session(session);

    if (dailyOrdersCount >= limits.dailyOrderLimit) {
      throw new Error(`You have reached the daily limit of ${limits.dailyOrderLimit} orders`);
    }
  }

  // Get user's current trade limits (for display purposes)
  static async getUserTradeLimits(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      const applicablePolicies = await this.getApplicablePolicies(user);
      const whitelistLimits = await this.getWhitelistLimits(user);
      const effectiveLimits = this.mergeControlLimits(applicablePolicies, whitelistLimits);

      // Get current usage
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [openOrdersCount, dailyOrdersCount, dailyTrades] = await Promise.all([
        Order.countDocuments({
          userId: user._id,
          status: { $in: ['pending', 'partially_filled'] }
        }),
        Order.countDocuments({
          userId: user._id,
          placedAt: { $gte: startOfDay }
        }),
        Trade.find({
          $or: [{ buyerId: user._id }, { sellerId: user._id }],
          executedAt: { $gte: startOfDay }
        })
      ]);

      const dailyVolume = dailyTrades.reduce((sum, trade) => sum + trade.totalValue, 0);

      return {
        limits: effectiveLimits,
        usage: {
          openOrders: openOrdersCount,
          dailyOrders: dailyOrdersCount,
          dailyVolume: dailyVolume
        },
        policies: applicablePolicies.map(p => ({
          id: p._id,
          name: p.name,
          scope: p.scope
        })),
        whitelistActive: Object.keys(whitelistLimits).length > 0
      };
    } catch (error) {
      console.error('Error getting user trade limits:', error);
      throw error;
    }
  }
}

// Middleware function to check trade limits before order placement
const checkTradeLimits = async (req, res, next) => {
  try {
    const { quoteId, side, quantity, price, type = 'market', tradingMode = 'spot', leverage = 1 } = req.body;
    
    // Early input validation
    if (type === 'market' && !quoteId) {
      return res.status(400).json({ message: 'Quote ID is required for market orders' });
    }
    
    // Validate numeric inputs
    if (isNaN(parseFloat(quantity)) || parseFloat(quantity) <= 0) {
      return res.status(400).json({ message: 'Invalid quantity' });
    }
    if (isNaN(parseFloat(leverage)) || parseFloat(leverage) <= 0) {
      return res.status(400).json({ message: 'Invalid leverage' });
    }
    
    // For limit orders, validate price is provided and valid
    if (type !== 'market') {
      if (!price || isNaN(parseFloat(price)) || parseFloat(price) <= 0) {
        return res.status(400).json({ message: 'Valid price is required for limit orders' });
      }
    }

    // For market orders, we need to get the current price from the quote
    let effectivePrice = price;
    if (type === 'market') {
      const Quote = require('../models/Quote');
      
      // Normalize and validate quoteId
      const id = (quoteId || '').trim();
      if (!id) {
        return res.status(400).json({ message: 'Quote ID cannot be empty' });
      }
      
      // Check if this is a forex trade first
      const forexPair = req.body.forexPair;
      if (tradingMode === 'forex' || forexPair) {
        // For forex trades, use forex service instead of database lookup
        const forexService = require('../services/forexService');
        if (!forexService.isValidPair(forexPair)) {
          return res.status(400).json({ message: `Invalid forex pair: ${forexPair}` });
        }
        
        const rateData = forexService.getRate(forexPair);
        effectivePrice = rateData.rate;
        console.log(`💰 Trade limits check using forex rate: ${forexPair} = ${effectivePrice}`);
      } else {
        // Standard crypto quote lookup
        let quote;
        if (id.match(/^[0-9a-fA-F]{24}$/)) {
          // It's a valid ObjectId - find by ID (for crypto pairs)
          quote = await Quote.findById(id);
        } else {
          // It's likely a symbol - normalize format
          const symbol = id.replace(/-/g, '/').toUpperCase();
          quote = await Quote.findOne({ symbol });
          
          // If not found with normalized format, try original format
          if (!quote && symbol !== id.toUpperCase()) {
            quote = await Quote.findOne({ symbol: id.toUpperCase() });
          }
        }
        
        if (!quote) {
          console.warn(`Quote lookup failed for: "${id}"`);
          return res.status(404).json({ message: 'Quote not found' });
        }
        effectivePrice = quote.currentPrice;
      }
    }

    const orderParams = {
      quantity: parseFloat(quantity),
      price: effectivePrice,
      side,
      tradingMode,
      leverage: parseFloat(leverage)
    };

    const limitCheck = await TradeLimitsService.checkTradeLimit(req.user.userId, orderParams);
    
    if (!limitCheck.allowed) {
      return res.status(403).json({
        message: 'Trade limit exceeded',
        reason: limitCheck.reason,
        type: 'TRADE_LIMIT_VIOLATION'
      });
    }

    // Attach limits info to request for potential use downstream
    req.tradeLimits = limitCheck.limits;
    next();
    
  } catch (error) {
    console.error('Trade limits middleware error:', error);
    res.status(500).json({ message: 'Failed to check trade limits' });
  }
};

module.exports = {
  TradeLimitsService,
  checkTradeLimits
};