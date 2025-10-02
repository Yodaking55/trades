const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireKycApproved } = require('../middleware/kyc');
const Wallet = require('../models/Wallet');
const WithdrawalRequest = require('../models/WithdrawalRequest');
const DepositMonitor = require('../models/DepositMonitor');
const conversionService = require('../services/conversionService');
const depositMonitorService = require('../services/depositMonitorService');
const cryptoService = require('../services/cryptoService');

const router = express.Router();

// ===== DEPOSIT SECTION =====

// Get auto-detected deposits
router.get('/deposits/auto', authenticate, async (req, res) => {
  try {
    const deposits = await DepositMonitor.find({ 
      userId: req.user.userId 
    })
    .sort({ detectedAt: -1 })
    .limit(20)
    .exec();

    res.json(deposits);
  } catch (error) {
    console.error('Get auto deposits error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get deposit status
router.get('/deposits/status', authenticate, async (req, res) => {
  try {
    const status = await depositMonitorService.getDepositStatus(req.user.userId);
    res.json(status);
  } catch (error) {
    console.error('Get deposit status error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// ===== CONVERSION SECTION =====

// Get supported conversion pairs
router.get('/conversions/pairs', authenticate, async (req, res) => {
  try {
    const pairs = conversionService.getSupportedPairs();
    res.json(pairs);
  } catch (error) {
    console.error('Get conversion pairs error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Calculate conversion preview
router.post('/conversions/calculate', authenticate, async (req, res) => {
  try {
    const { fromAsset, toAsset, fromAmount } = req.body;

    if (!fromAsset || !toAsset || !fromAmount || fromAmount <= 0) {
      return res.status(400).json({ message: 'Invalid conversion parameters' });
    }

    const calculation = conversionService.calculateConversion(fromAsset, toAsset, fromAmount);
    
    res.json({
      fromAsset,
      toAsset,
      fromAmount,
      ...calculation
    });
  } catch (error) {
    console.error('Calculate conversion error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Execute conversion
router.post('/conversions/execute', authenticate, async (req, res) => {
  try {
    const { fromAsset, toAsset, fromAmount } = req.body;

    if (!fromAsset || !toAsset || !fromAmount || fromAmount <= 0) {
      return res.status(400).json({ message: 'Invalid conversion parameters' });
    }

    const result = await conversionService.performConversion(
      req.user.userId, 
      fromAsset, 
      toAsset, 
      fromAmount
    );

    if (result.success) {
      res.json({
        message: 'Conversion completed successfully',
        conversion: result.conversion,
        wallet: result.wallet,
        calculation: result.calculation
      });
    } else {
      res.status(400).json({ message: result.message });
    }
  } catch (error) {
    console.error('Execute conversion error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get conversion history
router.get('/conversions/history', authenticate, async (req, res) => {
  try {
    const { limit = 20, skip = 0 } = req.query;
    const history = await conversionService.getConversionHistory(
      req.user.userId, 
      parseInt(limit), 
      parseInt(skip)
    );

    res.json(history);
  } catch (error) {
    console.error('Get conversion history error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// ===== WITHDRAWAL SECTION =====

// Create withdrawal request
router.post('/withdrawals/request', authenticate, requireKycApproved, async (req, res) => {
  try {
    const { asset, amount, network, toAddress, userNotes } = req.body;

    if (!asset || !amount || !network || !toAddress) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (amount <= 0) {
      return res.status(400).json({ message: 'Amount must be greater than 0' });
    }

    // Validate address format
    const isValidAddress = cryptoService.validateAddress(toAddress, network);
    if (!isValidAddress) {
      return res.status(400).json({ message: 'Invalid withdrawal address' });
    }

    // Get user's wallet
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: 'real'
    });

    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }

    // Check balance
    const availableBalance = wallet.balances[asset] || 0;
    if (amount > availableBalance) {
      return res.status(400).json({ message: `Insufficient ${asset} balance` });
    }

    // Calculate fees
    const networkFee = this.calculateNetworkFee(asset, network);
    const platformFee = amount * 0.001; // 0.1% platform fee
    const totalFee = networkFee + platformFee;
    const netAmount = amount - totalFee;

    if (netAmount <= 0) {
      return res.status(400).json({ message: 'Amount too small after fees' });
    }

    // Create withdrawal request
    const withdrawalRequest = new WithdrawalRequest({
      userId: req.user.userId,
      walletId: wallet._id,
      asset,
      amount,
      network,
      toAddress,
      networkFee,
      platformFee,
      totalFee,
      netAmount,
      userNotes,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
      balanceBefore: availableBalance
    });

    await withdrawalRequest.save();

    // Lock the funds in wallet
    await wallet.lockBalance(asset, amount);

    res.json({
      message: 'Withdrawal request submitted successfully',
      withdrawalId: withdrawalRequest._id,
      status: 'pending',
      estimatedReview: '1-24 hours'
    });

  } catch (error) {
    console.error('Create withdrawal request error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get withdrawal requests
router.get('/withdrawals', authenticate, async (req, res) => {
  try {
    const { status, limit = 20, skip = 0 } = req.query;
    
    const query = { userId: req.user.userId };
    if (status) query.status = status;

    const withdrawals = await WithdrawalRequest.find(query)
      .sort({ requestedAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .exec();

    res.json(withdrawals);
  } catch (error) {
    console.error('Get withdrawals error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get withdrawal request details
router.get('/withdrawals/:id', authenticate, async (req, res) => {
  try {
    const withdrawal = await WithdrawalRequest.findOne({
      _id: req.params.id,
      userId: req.user.userId
    });

    if (!withdrawal) {
      return res.status(404).json({ message: 'Withdrawal request not found' });
    }

    res.json(withdrawal);
  } catch (error) {
    console.error('Get withdrawal details error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Cancel withdrawal request (only if pending)
router.post('/withdrawals/:id/cancel', authenticate, async (req, res) => {
  try {
    const withdrawal = await WithdrawalRequest.findOne({
      _id: req.params.id,
      userId: req.user.userId,
      status: 'pending'
    });

    if (!withdrawal) {
      return res.status(404).json({ message: 'Withdrawal request not found or cannot be cancelled' });
    }

    // Update status
    withdrawal.status = 'cancelled';
    await withdrawal.save();

    // Unlock funds in wallet
    const wallet = await Wallet.findById(withdrawal.walletId);
    if (wallet) {
      await wallet.unlockBalance(withdrawal.asset, withdrawal.amount);
    }

    res.json({
      message: 'Withdrawal request cancelled successfully'
    });

  } catch (error) {
    console.error('Cancel withdrawal error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Helper function to calculate network fees
function calculateNetworkFee(asset, network) {
  const fees = {
    ethereum: { ETH: 0.005, USDT: 15, USDC: 15 },
    bsc: { BNB: 0.001, USDT: 1 },
    polygon: { POL: 0.01, USDT: 1 },
    tron: { TRX: 1, USDT: 1 },
    solana: { SOL: 0.001 }
  };

  return fees[network]?.[asset] || 0.001;
}

module.exports = router;