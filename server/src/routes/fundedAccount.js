const express = require('express');
const router = express.Router();
const { authenticate, requireAdmin } = require('../middleware/auth');
const Wallet = require('../models/Wallet');
const User = require('../models/User');
const Notification = require('../models/Notification');

// === USER PAYMENT ENDPOINTS ===

// Get payment options for funded account activation
router.get('/payment-options', authenticate, async (req, res) => {
  try {
    const cryptoService = require('../services/cryptoService');
    const paymentOptions = cryptoService.getFundedAccountPaymentOptions();
    
    res.json({
      success: true,
      paymentOptions,
      fee: '$10 USD equivalent',
      description: 'One-time payment to activate your funded trading account with 10,000 USDT'
    });
  } catch (error) {
    console.error('Error getting payment options:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get payment options'
    });
  }
});

// Generate payment address for specific network
router.post('/generate-payment-address', authenticate, async (req, res) => {
  try {
    const cryptoService = require('../services/cryptoService');
    const { network = 'polygon' } = req.body;
    const userId = req.user.id;

    // Check if user already has an active funded account (exclude archived)
    const existingFundedWallet = await Wallet.findOne({ 
      userId, 
      type: 'funded',
      fundedAccountStatus: { $ne: 'rejected_archived' }
    }).sort({ createdAt: -1 });

    if (existingFundedWallet) {
      // Allow retry if previous request was rejected
      if (existingFundedWallet.fundedAccountStatus === 'rejected') {
        console.log(`🔄 User ${userId} retrying funded account activation after rejection`);
        // Archive the old rejected request by updating its status
        existingFundedWallet.fundedAccountStatus = 'rejected_archived';
        await existingFundedWallet.save();
      } else if (existingFundedWallet.fundedAccountStatus === 'approved') {
        return res.status(400).json({
          success: false,
          message: 'You already have an approved funded account',
          status: existingFundedWallet.fundedAccountStatus
        });
      } else if (existingFundedWallet.fundedAccountStatus === 'pending_approval') {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending funded account request. Please wait for admin approval or contact support.',
          status: existingFundedWallet.fundedAccountStatus,
          canRetry: false
        });
      }
    }

    // Generate deterministic payment address
    const paymentAddress = cryptoService.generateFundedAccountPaymentAddress(userId, network);
    const paymentOptions = cryptoService.getFundedAccountPaymentOptions();
    const networkOption = paymentOptions[network];

    if (!networkOption) {
      return res.status(400).json({
        success: false,
        message: 'Unsupported network'
      });
    }

    res.json({
      success: true,
      paymentDetails: {
        address: paymentAddress.address,
        network: network,
        amount: networkOption.amount,
        currency: networkOption.currency,
        fee: networkOption.fee,
        confirmationTime: networkOption.confirmationTime,
        supportedTokens: paymentAddress.supportedTokens,
        qrCode: `${network}:${paymentAddress.address}?amount=${networkOption.amount}`,
        instructions: {
          step1: `Send exactly ${networkOption.amount} ${networkOption.currency} to the address above`,
          step2: 'Wait for blockchain confirmation (usually 1-3 minutes)',
          step3: 'Submit transaction hash for verification',
          step4: 'Admin will review and approve your funded account'
        }
      }
    });

  } catch (error) {
    console.error('Error generating payment address:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate payment address'
    });
  }
});

// Submit payment for verification
router.post('/submit-payment', authenticate, async (req, res) => {
  try {
    const cryptoService = require('../services/cryptoService');
    const { txHash, network, amount, currency } = req.body;
    const userId = req.user.id;

    if (!txHash || !network || !amount || !currency) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: txHash, network, amount, currency'
      });
    }

    // Check if user already has an active funded account (exclude archived)
    const existingFundedWallet = await Wallet.findOne({ 
      userId, 
      type: 'funded',
      fundedAccountStatus: { $ne: 'rejected_archived' }
    }).sort({ createdAt: -1 });

    if (existingFundedWallet) {
      // Allow retry if previous request was rejected
      if (existingFundedWallet.fundedAccountStatus === 'rejected') {
        console.log(`🔄 User ${userId} submitting payment after rejection - creating new request`);
        // Archive the old rejected request by updating its status
        existingFundedWallet.fundedAccountStatus = 'rejected_archived';
        await existingFundedWallet.save();
      } else if (existingFundedWallet.fundedAccountStatus === 'approved') {
        return res.status(400).json({
          success: false,
          message: 'You already have an approved funded account',
          status: existingFundedWallet.fundedAccountStatus
        });
      } else if (existingFundedWallet.fundedAccountStatus === 'pending_approval') {
        return res.status(400).json({
          success: false,
          message: 'You already have a pending funded account request. Please wait for admin approval.',
          status: existingFundedWallet.fundedAccountStatus,
          canRetry: false
        });
      }
    }

    // Verify payment on blockchain
    console.log(`🔍 Verifying payment for user ${userId}: ${txHash} on ${network}`);
    const verification = await cryptoService.verifyFundedAccountPayment(
      userId, 
      txHash, 
      network, 
      amount, 
      currency
    );

    if (!verification.verified) {
      return res.json({
        success: false,
        verified: false,
        message: verification.reason,
        tx: verification.tx
      });
    }

    // Create funded account wallet with payment details
    const fundedWallet = await Wallet.createFundedAccount(userId, {
      amount: verification.amount,
      currency: verification.currency,
      paidAt: verification.verifiedAt,
      paymentMethod: 'crypto',
      transactionId: txHash,
      paymentStatus: 'completed'
    });

    console.log(`✅ Funded account created for user ${userId}, pending admin approval`);

    // Notify super admins about new payment request
    try {
      // Get user information for notification
      const requestingUser = await User.findById(userId);
      
      // Find all super admin users
      const superAdmins = await User.find({ role: 'super_admin' });
      
      console.log(`📢 Notifying ${superAdmins.length} super admins about new payment request from ${requestingUser.username}`);
      
      // Create notifications for each super admin
      const notificationPromises = superAdmins.map(admin => 
        Notification.createAdminPaymentRequestNotification(admin._id, {
          username: requestingUser.username,
          amount: verification.amount,
          currency: verification.currency,
          transactionId: txHash,
          userId: userId,
          walletId: fundedWallet._id
        })
      );
      
      await Promise.all(notificationPromises);
      
      // Send real-time notifications via Socket.io to super admins
      superAdmins.forEach(admin => {
        if (req.io) {
          req.io.to(`admin_${admin._id}`).emit('admin_payment_request', {
            type: 'new_funded_account_request',
            title: 'New Funded Account Payment Request',
            message: `${requestingUser.username} has submitted a payment of ${verification.amount} ${verification.currency}`,
            userId: userId,
            username: requestingUser.username,
            amount: verification.amount,
            currency: verification.currency,
            transactionHash: txHash,
            walletId: fundedWallet._id,
            timestamp: new Date()
          });
        }
      });
      
    } catch (notificationError) {
      console.error('Error sending admin notifications:', notificationError);
      // Don't fail the payment process if notifications fail
    }

    res.json({
      success: true,
      verified: true,
      message: 'Payment verified successfully! Your funded account is pending admin approval.',
      wallet: {
        id: fundedWallet._id,
        status: fundedWallet.fundedAccountStatus,
        paymentAmount: verification.amount,
        paymentCurrency: verification.currency,
        transactionHash: txHash,
        network: verification.network
      }
    });

  } catch (error) {
    console.error('Error submitting payment:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process payment submission'
    });
  }
});

// Check funded account status
router.get('/status', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const fundedWallet = await Wallet.findOne({ 
      userId, 
      type: 'funded',
      fundedAccountStatus: { $ne: 'rejected_archived' }
    }).populate('fundedAccountApproval.approvedBy', 'username')
      .populate('fundedAccountApproval.rejectedBy', 'username')
      .sort({ createdAt: -1 });

    if (!fundedWallet) {
      return res.json({
        success: true,
        hasFundedAccount: false,
        status: null
      });
    }

    res.json({
      success: true,
      hasFundedAccount: true,
      status: fundedWallet.fundedAccountStatus,
      payment: fundedWallet.fundedAccountPayment,
      approval: fundedWallet.fundedAccountApproval,
      canWithdraw: fundedWallet.canWithdraw,
      balances: {
        spot: fundedWallet.spotBalances,
        futures: fundedWallet.futuresBalances,
        binary: fundedWallet.binaryBalances,
        forex: fundedWallet.forexBalances
      }
    });

  } catch (error) {
    console.error('Error checking funded account status:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check account status'
    });
  }
});

// === ADMIN APPROVAL ENDPOINTS ===

// Get all pending funded account requests (admin only)
router.get('/admin/pending', authenticate, requireAdmin, async (req, res) => {
  try {
    const pendingRequests = await Wallet.find({
      type: 'funded',
      fundedAccountStatus: 'pending_approval'
    }).populate('userId', 'username email firstName lastName')
      .sort({ createdAt: -1 });

    const requestsWithDetails = pendingRequests.map(wallet => ({
      id: wallet._id,
      user: {
        id: wallet.userId._id,
        username: wallet.userId.username,
        email: wallet.userId.email,
        name: `${wallet.userId.firstName} ${wallet.userId.lastName}`
      },
      payment: wallet.fundedAccountPayment,
      requestedAt: wallet.createdAt,
      status: wallet.fundedAccountStatus
    }));

    res.json({
      success: true,
      pendingRequests: requestsWithDetails,
      total: requestsWithDetails.length
    });

  } catch (error) {
    console.error('Error getting pending requests:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get pending requests'
    });
  }
});

// Approve funded account request (admin only)
router.post('/admin/approve/:walletId', authenticate, requireAdmin, async (req, res) => {
  try {
    const { walletId } = req.params;
    const { notes } = req.body;
    const adminId = req.user.id;

    const wallet = await Wallet.findById(walletId).populate('userId', 'username');
    
    if (!wallet || wallet.type !== 'funded') {
      return res.status(404).json({
        success: false,
        message: 'Funded account not found'
      });
    }

    if (wallet.fundedAccountStatus !== 'pending_approval') {
      return res.status(400).json({
        success: false,
        message: 'Account is not pending approval'
      });
    }

    // Update approval status
    wallet.fundedAccountStatus = 'approved';
    wallet.fundedAccountApproval = {
      approvedBy: adminId,
      approvedAt: new Date(),
      notes: notes || ''
    };

    await wallet.save();

    // Initialize funded account with 10k USDT
    await wallet.initializeFundedAccount();

    console.log(`✅ Funded account approved for user ${wallet.userId.username} by admin ${req.user.username}`);

    res.json({
      success: true,
      message: `Funded account approved for ${wallet.userId.username}`,
      wallet: {
        id: wallet._id,
        status: wallet.fundedAccountStatus,
        approvedBy: req.user.username,
        approvedAt: wallet.fundedAccountApproval.approvedAt
      }
    });

  } catch (error) {
    console.error('Error approving funded account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to approve funded account'
    });
  }
});

// Reject funded account request (admin only)
router.post('/admin/reject/:walletId', authenticate, requireAdmin, async (req, res) => {
  try {
    const { walletId } = req.params;
    const { reason, notes } = req.body;
    const adminId = req.user.id;

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required'
      });
    }

    const wallet = await Wallet.findById(walletId).populate('userId', 'username');
    
    if (!wallet || wallet.type !== 'funded') {
      return res.status(404).json({
        success: false,
        message: 'Funded account not found'
      });
    }

    if (wallet.fundedAccountStatus !== 'pending_approval') {
      return res.status(400).json({
        success: false,
        message: 'Account is not pending approval'
      });
    }

    // Update rejection status
    wallet.fundedAccountStatus = 'rejected';
    wallet.fundedAccountApproval = {
      rejectedBy: adminId,
      rejectedAt: new Date(),
      rejectionReason: reason,
      notes: notes || ''
    };

    await wallet.save();

    console.log(`❌ Funded account rejected for user ${wallet.userId.username} by admin ${req.user.username}: ${reason}`);

    res.json({
      success: true,
      message: `Funded account rejected for ${wallet.userId.username}`,
      wallet: {
        id: wallet._id,
        status: wallet.fundedAccountStatus,
        rejectedBy: req.user.username,
        rejectedAt: wallet.fundedAccountApproval.rejectedAt,
        reason: reason
      }
    });

  } catch (error) {
    console.error('Error rejecting funded account:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reject funded account'
    });
  }
});

// Get funded account statistics (admin only)
router.get('/admin/stats', authenticate, requireAdmin, async (req, res) => {
  try {
    const stats = await Wallet.aggregate([
      { $match: { type: 'funded' } },
      {
        $group: {
          _id: '$fundedAccountStatus',
          count: { $sum: 1 },
          totalAmount: { 
            $sum: '$fundedAccountPayment.amount' 
          }
        }
      }
    ]);

    const formattedStats = {
      pending_approval: { count: 0, totalAmount: 0 },
      approved: { count: 0, totalAmount: 0 },
      rejected: { count: 0, totalAmount: 0 }
    };

    stats.forEach(stat => {
      if (formattedStats[stat._id]) {
        formattedStats[stat._id] = {
          count: stat.count,
          totalAmount: stat.totalAmount || 0
        };
      }
    });

    const totalRevenue = Object.values(formattedStats)
      .reduce((sum, stat) => sum + stat.totalAmount, 0);

    res.json({
      success: true,
      stats: formattedStats,
      summary: {
        totalRequests: Object.values(formattedStats).reduce((sum, stat) => sum + stat.count, 0),
        totalRevenue: totalRevenue,
        conversionRate: formattedStats.approved.count > 0 ? 
          (formattedStats.approved.count / (formattedStats.approved.count + formattedStats.rejected.count) * 100).toFixed(1) + '%' : 
          '0%'
      }
    });

  } catch (error) {
    console.error('Error getting funded account stats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get statistics'
    });
  }
});

module.exports = router;