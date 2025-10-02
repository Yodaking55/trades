const express = require('express');
const { requireRole, requirePermission, logAdminAction } = require('../middleware/rbac');
const { adminRateLimit } = require('../middleware/rbac');
const feeService = require('../services/feeService');
const SpecialAccessService = require('../services/specialAccessService');
const Transaction = require('../models/Transaction');
const Trade = require('../models/Trade');
const Wallet = require('../models/Wallet');
const User = require('../models/User');
const mongoose = require('mongoose');
const router = express.Router();

// Get fee configuration
router.get('/config',
  requireRole(['super_admin']),
  requirePermission('manage_wallet_fees'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const feeStructure = feeService.getFeeStructure();
        
        res.json({
          success: true,
          config: {
            feeRates: feeStructure,
            lastUpdated: new Date(),
            currency: 'USD'
          }
        });
      }, 'view', 'system', null, 'Retrieved fee configuration');
    } catch (error) {
      console.error('Error fetching fee config:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch fee configuration' });
    }
  }
);

// Update fee configuration
router.put('/config',
  requireRole(['super_admin']),
  requirePermission('manage_wallet_fees'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { feeRates } = req.body;
        
        if (!feeRates) {
          return res.status(400).json({ success: false, message: 'Fee rates are required' });
        }

        // Validate fee rates
        if (feeRates.spot && (feeRates.spot < 0 || feeRates.spot > 0.1)) {
          return res.status(400).json({ success: false, message: 'Spot fee rate must be between 0% and 10%' });
        }
        if (feeRates.futures && (feeRates.futures < 0 || feeRates.futures > 0.1)) {
          return res.status(400).json({ success: false, message: 'Futures fee rate must be between 0% and 10%' });
        }

        // Update fee service configuration
        feeService.updateFeeRates(feeRates);

        res.json({
          success: true,
          message: 'Fee configuration updated successfully',
          config: {
            feeRates: feeService.getFeeStructure(),
            lastUpdated: new Date()
          }
        });
      }, 'update', 'system', null, 'Updated fee configuration', req.body);
    } catch (error) {
      console.error('Error updating fee config:', error);
      res.status(500).json({ success: false, message: 'Failed to update fee configuration' });
    }
  }
);

// Get fee collection analytics
router.get('/analytics',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { 
          startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 days ago
          endDate = new Date(),
          groupBy = 'day' 
        } = req.query;

        const start = new Date(startDate);
        const end = new Date(endDate);

        // Get fee transactions
        const feeTransactions = await Transaction.find({
          type: 'trade',
          fee: { $gt: 0 },
          completedAt: { $gte: start, $lte: end }
        }).populate('userId', 'email role')
          .sort({ completedAt: -1 });

        // Calculate analytics
        const analytics = {
          totalFeesCollected: 0,
          transactionCount: 0,
          avgFeePerTransaction: 0,
          feesByTradingMode: {
            spot: 0,
            futures: 0,
            binary: 0
          },
          feesByTimeframe: {},
          topFeeGenerators: {},
          recentTransactions: []
        };

        feeTransactions.forEach(transaction => {
          analytics.totalFeesCollected += transaction.fee;
          analytics.transactionCount++;

          // Group by trading mode (extract from description)
          const description = transaction.description || '';
          if (description.includes('spot')) {
            analytics.feesByTradingMode.spot += transaction.fee;
          } else if (description.includes('futures')) {
            analytics.feesByTradingMode.futures += transaction.fee;
          } else if (description.includes('binary')) {
            analytics.feesByTradingMode.binary += transaction.fee;
          }

          // Group by time
          const timeKey = groupBy === 'day' 
            ? transaction.completedAt.toISOString().split('T')[0]
            : transaction.completedAt.toISOString().split('T')[0].substring(0, 7); // YYYY-MM

          analytics.feesByTimeframe[timeKey] = (analytics.feesByTimeframe[timeKey] || 0) + transaction.fee;

          // Track top fee generators
          if (transaction.userId) {
            const userKey = transaction.userId.email;
            analytics.topFeeGenerators[userKey] = (analytics.topFeeGenerators[userKey] || 0) + transaction.fee;
          }
        });

        analytics.avgFeePerTransaction = analytics.transactionCount > 0 
          ? analytics.totalFeesCollected / analytics.transactionCount 
          : 0;

        // Get recent transactions
        analytics.recentTransactions = feeTransactions.slice(0, 10).map(tx => ({
          id: tx._id,
          amount: tx.amount,
          fee: tx.fee,
          asset: tx.asset,
          user: tx.userId ? tx.userId.email : 'Unknown',
          description: tx.description,
          completedAt: tx.completedAt
        }));

        // Convert top fee generators to sorted array
        analytics.topFeeGenerators = Object.entries(analytics.topFeeGenerators)
          .sort(([,a], [,b]) => b - a)
          .slice(0, 10)
          .map(([email, total]) => ({ email, totalFees: total }));

        res.json({
          success: true,
          analytics,
          period: { startDate: start, endDate: end },
          groupBy
        });
      }, 'view', 'system', null, `Retrieved fee analytics for period ${req.query.startDate} to ${req.query.endDate}`);
    } catch (error) {
      console.error('Error fetching fee analytics:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch fee analytics' });
    }
  }
);

// Get super admin wallet status
router.get('/super-admin-wallet',
  requireRole(['super_admin']),
  requirePermission('manage_wallet_fees'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const superAdminWallet = await Wallet.getSuperAdminWallet();
        
        // Get fee collection summary
        const feeTransactions = await Transaction.find({
          type: 'trade',
          fee: { $gt: 0 },
          completedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } // Last 24 hours
        });

        const dailyFeesCollected = feeTransactions.reduce((sum, tx) => sum + tx.fee, 0);

        res.json({
          success: true,
          wallet: {
            id: superAdminWallet._id,
            balances: superAdminWallet.balances,
            type: superAdminWallet.type,
            isActive: superAdminWallet.isActive,
            createdAt: superAdminWallet.createdAt,
            updatedAt: superAdminWallet.updatedAt
          },
          statistics: {
            dailyFeesCollected,
            transactionCount: feeTransactions.length,
            lastCollection: feeTransactions.length > 0 
              ? feeTransactions[feeTransactions.length - 1].completedAt 
              : null
          }
        });
      }, 'view', 'wallet', null, 'Retrieved super admin wallet status');
    } catch (error) {
      console.error('Error fetching super admin wallet:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch super admin wallet' });
    }
  }
);

// Calculate fee for potential transaction
router.post('/calculate',
  async (req, res) => {
    try {
      const { tradingMode = 'spot', amount, binaryOutcome = null } = req.body;

      if (!amount || amount <= 0) {
        return res.status(400).json({ 
          success: false, 
          message: 'Valid amount is required' 
        });
      }

      // Calculate standard fees
      const standardFee = feeService.calculateTradingFee(tradingMode, parseFloat(amount), binaryOutcome);
      
      // Calculate adjusted fees with special access
      const adjustedFee = await SpecialAccessService.calculateAdjustedFees(
        req.user.userId, 
        tradingMode, 
        parseFloat(amount), 
        binaryOutcome
      );

      res.json({
        success: true,
        calculation: {
          amount: parseFloat(amount),
          tradingMode,
          binaryOutcome,
          standardFee,
          adjustedFee,
          savings: standardFee.feeAmount - adjustedFee.feeAmount
        }
      });
    } catch (error) {
      console.error('Error calculating fees:', error);
      res.status(500).json({ success: false, message: 'Failed to calculate fees' });
    }
  }
);

// Manual fee collection (for adjustments)
router.post('/collect',
  requireRole(['super_admin']),
  requirePermission('manage_wallet_fees'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { asset = 'USD', amount, description, reason } = req.body;

        if (!amount || amount <= 0) {
          return res.status(400).json({ 
            success: false, 
            message: 'Valid amount is required' 
          });
        }

        if (!description) {
          return res.status(400).json({ 
            success: false, 
            message: 'Description is required' 
          });
        }

        const session = await mongoose.startSession();
        
        try {
          const result = await session.withTransaction(async () => {
            const collectionResult = await feeService.collectFee(
              asset, 
              parseFloat(amount), 
              `Manual collection: ${description}`,
              session
            );

            // Create transaction record
            const transaction = new Transaction({
              userId: req.user._id,
              walletId: collectionResult.superAdminWalletId,
              type: 'fee',
              subType: 'trading_fee',
              asset: asset.toUpperCase(),
              amount: parseFloat(amount),
              netAmount: parseFloat(amount),
              fee: 0,
              status: 'completed',
              description: `Manual fee collection: ${description}`,
              notes: reason || 'Manual adjustment by admin',
              processedBy: req.user._id,
              completedAt: new Date()
            });

            await transaction.save({ session });

            return {
              ...collectionResult,
              transactionId: transaction._id
            };
          });

          res.json({
            success: true,
            message: 'Fee collected successfully',
            collection: result
          });
        } finally {
          await session.endSession();
        }
      }, 'collect_fee', 'system', null, `Manually collected ${req.body.amount} ${req.body.asset} fee`, req.body);
    } catch (error) {
      console.error('Error collecting fee:', error);
      res.status(500).json({ success: false, message: 'Failed to collect fee' });
    }
  }
);

// Get fee waivers and discounts report
router.get('/waivers-report',
  requireRole(['super_admin', 'sub_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { 
          startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          endDate = new Date() 
        } = req.query;

        // This would require integration with the special access service
        // to track waivers and discounts applied
        
        const report = {
          totalWaivers: 0,
          totalDiscounts: 0,
          waiversByUser: [],
          discountsByUser: [],
          estimatedRevenueLoss: 0
        };

        // For now, return placeholder data
        // In a real implementation, this would query actual waiver usage

        res.json({
          success: true,
          report,
          period: { startDate, endDate }
        });
      }, 'view', 'system', null, 'Retrieved fee waivers report');
    } catch (error) {
      console.error('Error fetching waivers report:', error);
      res.status(500).json({ success: false, message: 'Failed to fetch waivers report' });
    }
  }
);

// Export fee data
router.get('/export',
  requireRole(['super_admin']),
  requirePermission('view_analytics'),
  adminRateLimit,
  async (req, res) => {
    try {
      await logAdminAction(req, res, async () => {
        const { 
          format = 'json',
          startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          endDate = new Date() 
        } = req.query;

        const feeTransactions = await Transaction.find({
          type: 'trade',
          fee: { $gt: 0 },
          completedAt: { $gte: new Date(startDate), $lte: new Date(endDate) }
        }).populate('userId', 'email')
          .sort({ completedAt: -1 });

        const exportData = feeTransactions.map(tx => ({
          transactionId: tx._id,
          userId: tx.userId ? tx.userId._id : null,
          userEmail: tx.userId ? tx.userId.email : 'Unknown',
          amount: tx.amount,
          fee: tx.fee,
          asset: tx.asset,
          description: tx.description,
          completedAt: tx.completedAt,
          balanceBefore: tx.balanceBefore,
          balanceAfter: tx.balanceAfter
        }));

        if (format === 'csv') {
          // Convert to CSV format
          const csv = [
            'Transaction ID,User ID,User Email,Amount,Fee,Asset,Description,Completed At,Balance Before,Balance After',
            ...exportData.map(row => 
              `${row.transactionId},${row.userId || ''},${row.userEmail},${row.amount},${row.fee},${row.asset},"${row.description}",${row.completedAt},${row.balanceBefore || ''},${row.balanceAfter || ''}`
            )
          ].join('\n');

          res.setHeader('Content-Type', 'text/csv');
          res.setHeader('Content-Disposition', `attachment; filename="fee-export-${new Date().toISOString().split('T')[0]}.csv"`);
          return res.send(csv);
        }

        res.json({
          success: true,
          data: exportData,
          metadata: {
            totalRecords: exportData.length,
            period: { startDate, endDate },
            exportedAt: new Date()
          }
        });
      }, 'export', 'system', null, `Exported fee data (${req.query.format || 'json'})`);
    } catch (error) {
      console.error('Error exporting fee data:', error);
      res.status(500).json({ success: false, message: 'Failed to export fee data' });
    }
  }
);

module.exports = router;