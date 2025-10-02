const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const router = express.Router();

// Execute transfer between trading panels
router.post('/execute', authenticate, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const result = await session.withTransaction(async () => {
      const { fromPanel, toPanel, asset, amount } = req.body;

      // Validation
      if (!fromPanel || !toPanel || !asset || !amount) {
        throw new Error('All fields are required');
      }

      if (amount <= 0) {
        throw new Error('Amount must be positive');
      }

      if (fromPanel === toPanel) {
        throw new Error('Source and destination panels must be different');
      }

      const validPanels = ['spot', 'futures', 'binary', 'forex'];
      if (!validPanels.includes(fromPanel) || !validPanels.includes(toPanel)) {
        throw new Error('Invalid trading panel specified');
      }
      
      // Asset validation - only allow supported assets
      const validAssets = ['USD', 'BTC', 'ETH', 'USDT', 'USDC'];
      if (!validAssets.includes(asset)) {
        throw new Error(`Invalid asset. Supported assets: ${validAssets.join(', ')}`);
      }

      // Get user's wallet - support both demo and real wallets
      const { walletType = 'demo' } = req.body; // Allow wallet type to be specified
      
      // Validate wallet type
      if (!['demo', 'real'].includes(walletType)) {
        throw new Error('Invalid wallet type. Must be "demo" or "real"');
      }
      const wallet = await Wallet.findOne({
        userId: req.user.userId,
        type: walletType
      }).session(session);

      if (!wallet) {
        throw new Error('Wallet not found');
      }

      // Migrate legacy balances if needed
      await wallet.migrateLegacyBalances();

      // Check if user has sufficient balance in the source panel
      if (!wallet.hasPanelBalance(fromPanel, asset, amount)) {
        throw new Error(`Insufficient ${asset} balance in ${fromPanel} panel`);
      }

      // Actually transfer funds between panels with session
      await wallet.transferBetweenPanels(fromPanel, toPanel, asset, amount, session);
      
      console.log(`💰 PANEL TRANSFER: Moved ${amount} ${asset} from ${fromPanel} to ${toPanel} for user ${req.user.userId}`);
      
      // Create transfer-out transaction
      const transferOut = new Transaction({
        userId: req.user.userId,
        walletId: wallet._id,
        type: 'transfer',
        subType: 'panel_transfer_out',
        asset,
        amount: -amount, // Negative for outgoing
        fee: 0,
        netAmount: -amount,
        status: 'completed',
        description: `Transfer from ${fromPanel} to ${toPanel}`,
        metadata: {
          fromPanel,
          toPanel,
          transferType: 'panel_transfer'
        }
      });

      // Create transfer-in transaction
      const transferIn = new Transaction({
        userId: req.user.userId,
        walletId: wallet._id,
        type: 'transfer',
        subType: 'panel_transfer_in',
        asset,
        amount: amount, // Positive for incoming
        fee: 0,
        netAmount: amount,
        status: 'completed',
        description: `Transfer from ${fromPanel} to ${toPanel}`,
        metadata: {
          fromPanel,
          toPanel,
          transferType: 'panel_transfer'
        }
      });

      // Save transactions
      await transferOut.save({ session });
      await transferIn.save({ session });

      return {
        fromPanel,
        toPanel,
        asset,
        amount,
        transferOut,
        transferIn,
        newBalances: wallet.getAllPanelBalances(),
        walletType
      };
    });

    console.log(`✅ TRANSFER: ${result.amount} ${result.asset} from ${result.fromPanel} to ${result.toPanel} for user ${req.user.userId}`);

    // Emit transfer event
    req.io.to(`user_${req.user.userId}`).emit('panel_transfer', {
      fromPanel: result.fromPanel,
      toPanel: result.toPanel,
      asset: result.asset,
      amount: result.amount,
      timestamp: new Date()
    });

    res.json({
      success: true,
      message: 'Transfer completed successfully',
      transfer: {
        fromPanel: result.fromPanel,
        toPanel: result.toPanel,
        asset: result.asset,
        amount: result.amount
      },
      newBalances: result.newBalances,
      walletType: result.walletType
    });
  } catch (error) {
    console.error('Transfer error:', error);
    res.status(400).json({ 
      success: false,
      message: error.message || 'Failed to process transfer' 
    });
  } finally {
    await session.endSession();
  }
});

// Get transfer history
router.get('/history', authenticate, async (req, res) => {
  try {
    const { limit = 50, page = 1, walletType = 'demo' } = req.query;
    
    // Validate wallet type
    if (!['demo', 'real'].includes(walletType)) {
      return res.status(400).json({ error: 'Invalid wallet type. Must be "demo" or "real"' });
    }
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: walletType
    });

    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }

    const transfers = await Transaction.find({
      walletId: wallet._id,
      type: 'transfer',
      subType: { $in: ['panel_transfer_out', 'panel_transfer_in'] }
    })
    .sort({ createdAt: -1 })
    .limit(parseInt(limit))
    .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Transaction.countDocuments({
      walletId: wallet._id,
      type: 'transfer',
      subType: { $in: ['panel_transfer_out', 'panel_transfer_in'] }
    });

    res.json({
      transfers,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get transfer history error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;