const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/auth');
const WithdrawalRequest = require('../models/WithdrawalRequest');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const mongoose = require('mongoose');

const router = express.Router();

// Get all pending withdrawal requests
router.get('/withdrawals/pending', authenticate, requireAdmin, async (req, res) => {
  try {
    const pendingWithdrawals = await WithdrawalRequest.find({
      status: 'pending'
    })
    .populate('userId', 'email firstName lastName')
    .sort({ requestedAt: -1 })
    .exec();

    res.json(pendingWithdrawals);
  } catch (error) {
    console.error('Get pending withdrawals error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get all withdrawal requests with filters
router.get('/withdrawals', authenticate, requireAdmin, async (req, res) => {
  try {
    const { status, limit = 50, skip = 0 } = req.query;
    
    const query = {};
    if (status) query.status = status;

    const withdrawals = await WithdrawalRequest.find(query)
      .populate('userId', 'email firstName lastName')
      .populate('reviewedBy', 'email firstName lastName')
      .sort({ requestedAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .exec();

    const total = await WithdrawalRequest.countDocuments(query);

    res.json({
      withdrawals,
      total,
      hasMore: total > parseInt(skip) + withdrawals.length
    });
  } catch (error) {
    console.error('Get withdrawals error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Approve withdrawal request
router.post('/withdrawals/:id/approve', authenticate, requireAdmin, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    await session.withTransaction(async () => {
      const { notes } = req.body;
      const withdrawalId = req.params.id;
      const adminId = req.user.userId;

      // Get withdrawal request
      const withdrawal = await WithdrawalRequest.findOne({
        _id: withdrawalId,
        status: 'pending'
      }).session(session);

      if (!withdrawal) {
        throw new Error('Withdrawal request not found or already processed');
      }

      // Get user's wallet
      const wallet = await Wallet.findById(withdrawal.walletId).session(session);
      if (!wallet) {
        throw new Error('Wallet not found');
      }

      // Check if user still has sufficient balance (including locked funds)
      const lockedAmount = wallet.lockedBalances?.[withdrawal.asset] || 0;
      if (lockedAmount < withdrawal.amount) {
        throw new Error('Insufficient locked balance for withdrawal');
      }

      // Update withdrawal request
      await withdrawal.approve(adminId, notes);

      // Update wallet balances - remove from locked, don't change available (already deducted)
      if (!wallet.lockedBalances) wallet.lockedBalances = {};
      wallet.lockedBalances[withdrawal.asset] = lockedAmount - withdrawal.amount;

      await wallet.save({ session });

      // Create transaction record
      const transaction = new Transaction({
        userId: withdrawal.userId,
        walletId: withdrawal.walletId,
        type: 'withdrawal',
        subType: 'crypto_withdrawal',
        asset: withdrawal.asset,
        amount: -withdrawal.amount,
        fee: withdrawal.totalFee,
        netAmount: -withdrawal.netAmount,
        status: 'approved',
        description: `Withdrawal approved by admin`,
        balanceBefore: withdrawal.balanceBefore,
        balanceAfter: withdrawal.balanceAfter,
        metadata: {
          withdrawalId: withdrawal._id,
          network: withdrawal.network,
          toAddress: withdrawal.toAddress,
          approvedBy: adminId,
          adminNotes: notes
        }
      });

      await transaction.save({ session });

      res.json({
        message: 'Withdrawal approved successfully',
        withdrawal,
        transaction
      });
    });
  } catch (error) {
    console.error('Approve withdrawal error:', error);
    res.status(400).json({ message: error.message });
  } finally {
    await session.endSession();
  }
});

// Reject withdrawal request
router.post('/withdrawals/:id/reject', authenticate, requireAdmin, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    await session.withTransaction(async () => {
      const { reason } = req.body;
      const withdrawalId = req.params.id;
      const adminId = req.user.userId;

      // Get withdrawal request
      const withdrawal = await WithdrawalRequest.findOne({
        _id: withdrawalId,
        status: 'pending'
      }).session(session);

      if (!withdrawal) {
        throw new Error('Withdrawal request not found or already processed');
      }

      // Get user's wallet
      const wallet = await Wallet.findById(withdrawal.walletId).session(session);
      if (!wallet) {
        throw new Error('Wallet not found');
      }

      // Update withdrawal request
      await withdrawal.reject(adminId, reason);

      // Unlock funds in wallet - return locked balance to available balance
      const lockedAmount = wallet.lockedBalances?.[withdrawal.asset] || 0;
      if (lockedAmount >= withdrawal.amount) {
        wallet.balances[withdrawal.asset] = (wallet.balances[withdrawal.asset] || 0) + withdrawal.amount;
        if (!wallet.lockedBalances) wallet.lockedBalances = {};
        wallet.lockedBalances[withdrawal.asset] = lockedAmount - withdrawal.amount;
      }

      await wallet.save({ session });

      // Create transaction record
      const transaction = new Transaction({
        userId: withdrawal.userId,
        walletId: withdrawal.walletId,
        type: 'withdrawal',
        subType: 'crypto_withdrawal',
        asset: withdrawal.asset,
        amount: 0, // No actual movement since rejected
        fee: 0,
        netAmount: 0,
        status: 'rejected',
        description: `Withdrawal rejected by admin: ${reason}`,
        balanceBefore: withdrawal.balanceBefore,
        balanceAfter: wallet.balances[withdrawal.asset],
        metadata: {
          withdrawalId: withdrawal._id,
          network: withdrawal.network,
          toAddress: withdrawal.toAddress,
          rejectedBy: adminId,
          rejectionReason: reason
        }
      });

      await transaction.save({ session });

      res.json({
        message: 'Withdrawal rejected successfully',
        withdrawal,
        transaction
      });
    });
  } catch (error) {
    console.error('Reject withdrawal error:', error);
    res.status(400).json({ message: error.message });
  } finally {
    await session.endSession();
  }
});

// Get withdrawal request details
router.get('/withdrawals/:id', authenticate, requireAdmin, async (req, res) => {
  try {
    const withdrawal = await WithdrawalRequest.findById(req.params.id)
      .populate('userId', 'email firstName lastName')
      .populate('reviewedBy', 'email firstName lastName')
      .exec();

    if (!withdrawal) {
      return res.status(404).json({ message: 'Withdrawal request not found' });
    }

    res.json(withdrawal);
  } catch (error) {
    console.error('Get withdrawal details error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;