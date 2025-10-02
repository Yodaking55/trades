const Joi = require('joi');

const validate = (schema) => {
  return (req, res, next) => {
    const { error } = schema.validate(req.body);
    
    if (error) {
      const errorMessage = error.details[0].message;
      console.log('❌ VALIDATION ERROR:', {
        endpoint: req.path,
        method: req.method,
        body: req.body,
        error: errorMessage,
        validationPath: error.details[0].path
      });
      return res.status(400).json({ 
        message: 'Validation error',
        details: errorMessage 
      });
    }
    
    next();
  };
};

// Common validation schemas
const schemas = {
  register: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required(),
    acceptTerms: Joi.boolean().valid(true).required()
  }),

  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }),

  forgotPassword: Joi.object({
    email: Joi.string().email().required()
  }),

  resetPassword: Joi.object({
    token: Joi.string().required(),
    password: Joi.string().min(6).required(),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required()
  }),

  updateProfile: Joi.object({
    displayName: Joi.string().optional(),
    firstName: Joi.string().optional(),
    lastName: Joi.string().optional(),
    phoneNumber: Joi.string().optional(),
    country: Joi.string().optional(),
    dateOfBirth: Joi.date().optional()
  }),

  createOrder: Joi.object({
    // QuoteId only required for spot trading
    quoteId: Joi.string().when('tradingMode', {
      is: 'spot',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    // Symbol required for spot and futures, optional for forex (uses forexPair instead)
    symbol: Joi.string().when('tradingMode', {
      is: Joi.string().valid('spot', 'futures'),
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    type: Joi.string().valid('market', 'limit', 'stop', 'stop_limit').required(),
    side: Joi.string().valid('buy', 'sell', 'up', 'down').required(),
    quantity: Joi.number().positive().required(),
    price: Joi.number().positive().when('type', {
      is: Joi.string().valid('limit', 'stop_limit'),
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    stopPrice: Joi.number().positive().when('type', {
      is: Joi.string().valid('stop', 'stop_limit'),
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    tradingMode: Joi.string().valid('spot', 'futures', 'binary', 'forex').default('spot'),
    walletType: Joi.string().valid('funded', 'real').optional(),
    isFundedMode: Joi.boolean().optional(),
    isDemoMode: Joi.boolean().optional(),
    fee: Joi.number().min(0).optional(),
    expectedReturn: Joi.number().optional(),
    leverage: Joi.number().min(1).max(500).when('tradingMode', {
      is: 'futures',
      then: Joi.optional(),
      otherwise: Joi.forbidden()
    }),
    duration: Joi.number().min(1).when('tradingMode', {
      is: 'binary',
      then: Joi.optional(),
      otherwise: Joi.forbidden()
    }),
    direction: Joi.string().valid('up', 'down').when('tradingMode', {
      is: 'binary',
      then: Joi.optional(),
      otherwise: Joi.forbidden()
    }),
    forexPair: Joi.string().when('tradingMode', {
      is: 'forex',
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    prediction: Joi.string().valid('HIGHER', 'LOWER', 'up', 'down').when('tradingMode', {
      is: Joi.string().valid('binary', 'forex'),
      then: Joi.optional(),
      otherwise: Joi.forbidden()
    }),
    expiryTime: Joi.string().when('tradingMode', {
      is: Joi.string().valid('binary', 'forex'),
      then: Joi.optional(),
      otherwise: Joi.forbidden()
    })
  }),

  deposit: Joi.object({
    amount: Joi.number().positive().required(),
    asset: Joi.string().valid('USD', 'BTC', 'ETH', 'USDT', 'USDC').required(),
    walletType: Joi.string().valid('funded', 'real').required()
  }),

  withdrawal: Joi.object({
    amount: Joi.number().positive().required(),
    asset: Joi.string().valid('USD', 'BTC', 'ETH', 'USDT', 'USDC').required(),
    address: Joi.string().required(),
    network: Joi.string().when('asset', {
      is: Joi.string().valid('BTC', 'ETH', 'USDT', 'USDC'),
      then: Joi.string().valid('ethereum', 'polygon', 'bsc').required(),
      otherwise: Joi.forbidden()
    })
  })
};

module.exports = {
  validate,
  schemas
};