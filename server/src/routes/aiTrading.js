const express = require('express');
const mongoose = require('mongoose');
const { authenticate } = require('../middleware/auth');
const AITradingPlan = require('../models/AITradingPlan');
const AIInvestment = require('../models/AIInvestment');
const AITransaction = require('../models/AITransaction');
const Wallet = require('../models/Wallet');
const User = require('../models/User');

const router = express.Router();

// Get all AI trading plans
router.get('/plans', async (req, res) => {
  try {
    const plans = await AITradingPlan.find({ isActive: true })
      .sort({ duration: 1 });
    
    res.json({
      success: true,
      plans
    });
  } catch (error) {
    console.error('Get AI trading plans error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch AI trading plans' 
    });
  }
});

// Get specific AI trading plan
router.get('/plans/:planId', async (req, res) => {
  try {
    const plan = await AITradingPlan.findById(req.params.planId);
    
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'AI trading plan not found'
      });
    }
    
    res.json({
      success: true,
      plan
    });
  } catch (error) {
    console.error('Get AI trading plan error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch AI trading plan' 
    });
  }
});

// Create investment in AI trading plan
router.post('/invest', authenticate, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const result = await session.withTransaction(async () => {
      const { planId, amount, walletType = 'real' } = req.body;
      
      // Validate input
      if (!planId || !amount || amount <= 0) {
        throw new Error('Plan ID and valid amount are required');
      }
      
      // Get the AI trading plan
      const plan = await AITradingPlan.findById(planId).session(session);
      if (!plan || !plan.isActive) {
        throw new Error('AI trading plan not found or inactive');
      }
      
      // Validate investment amount
      if (amount < plan.minAmount || amount > plan.maxAmount) {
        throw new Error(`Investment amount must be between $${plan.minAmount} and $${plan.maxAmount}`);
      }
      
      if (amount < plan.hostingAmount.minimum) {
        throw new Error(`Minimum hosting amount is $${plan.hostingAmount.minimum}`);
      }
      
      // Get user wallet
      const wallet = await Wallet.findOne({
        userId: req.user.userId,
        type: walletType
      }).session(session);
      
      if (!wallet) {
        throw new Error(`${walletType} wallet not found`);
      }
      
      // Check balance
      if (!wallet.hasBalance('USD', amount)) {
        throw new Error('Insufficient balance for this investment');
      }
      
      // Calculate end date
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + plan.duration);
      
      // Create AI investment
      const investment = new AIInvestment({
        userId: req.user.userId,
        planId: planId,
        amount: amount,
        walletType: walletType,
        endDate: endDate,
        currentValue: amount
      });
      
      await investment.save({ session });
      
      // Deduct amount from wallet
      await wallet.subtractBalance('USD', amount);
      await wallet.save({ session });
      
      // Create initial transaction record
      const transaction = new AITransaction({
        userId: req.user.userId,
        investmentId: investment._id,
        planId: planId,
        type: 'deposit',
        amount: amount,
        asset: 'USD',
        walletType: walletType,
        description: `Initial investment in ${plan.name} AI trading plan`,
        balanceBefore: wallet.balances.USD + amount,
        balanceAfter: wallet.balances.USD
      });
      
      await transaction.save({ session });
      
      // Update plan statistics
      plan.totalInvestments += amount;
      plan.activeInvestors += 1;
      await plan.save({ session });
      
      return {
        investment,
        transaction,
        newBalance: {
          USD: wallet.balances.USD - (wallet.lockedBalances.USD || 0),
          BTC: wallet.balances.BTC - (wallet.lockedBalances.BTC || 0),
          ETH: wallet.balances.ETH - (wallet.lockedBalances.ETH || 0),
          USDT: wallet.balances.USDT - (wallet.lockedBalances.USDT || 0),
          USDC: wallet.balances.USDC - (wallet.lockedBalances.USDC || 0)
        }
      };
    });
    
    res.status(201).json({
      success: true,
      message: 'Investment created successfully',
      investment: result.investment,
      newBalance: result.newBalance
    });
    
  } catch (error) {
    console.error('AI investment error:', error);
    res.status(400).json({ 
      success: false, 
      message: error.message || 'Failed to create AI investment' 
    });
  } finally {
    await session.endSession();
  }
});

// Get user's AI investments
router.get('/investments', authenticate, async (req, res) => {
  try {
    const { status, walletType } = req.query;
    const query = { userId: req.user.userId };
    
    if (status) query.status = status;
    if (walletType) query.walletType = walletType;
    
    const investments = await AIInvestment.find(query)
      .populate('planId', 'name duration dailyIncomeMin dailyIncomeMax')
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      investments
    });
  } catch (error) {
    console.error('Get AI investments error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch AI investments' 
    });
  }
});

// Get specific AI investment details
router.get('/investments/:investmentId', authenticate, async (req, res) => {
  try {
    const investment = await AIInvestment.findOne({
      _id: req.params.investmentId,
      userId: req.user.userId
    }).populate('planId');
    
    if (!investment) {
      return res.status(404).json({
        success: false,
        message: 'AI investment not found'
      });
    }
    
    // Get related transactions
    const transactions = await AITransaction.find({
      investmentId: investment._id
    }).sort({ createdAt: -1 });
    
    res.json({
      success: true,
      investment,
      transactions
    });
  } catch (error) {
    console.error('Get AI investment details error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch AI investment details' 
    });
  }
});

// Get AI transaction history
router.get('/transactions', authenticate, async (req, res) => {
  try {
    const { type, investmentId, limit = 50 } = req.query;
    
    const transactions = await AITransaction.getUserTransactions(
      req.user.userId,
      { type, investmentId, limit: parseInt(limit) }
    );
    
    res.json({
      success: true,
      transactions
    });
  } catch (error) {
    console.error('Get AI transactions error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch AI transactions' 
    });
  }
});

// Get AI profit summary
router.get('/profit-summary', authenticate, async (req, res) => {
  try {
    const { walletType = 'real' } = req.query;
    
    const profitSummary = await AITransaction.getUserProfitSummary(
      req.user.userId,
      walletType
    );
    
    // Get total investments
    const investments = await AIInvestment.find({
      userId: req.user.userId,
      walletType: walletType
    });
    
    const totalInvested = investments.reduce((sum, inv) => sum + inv.amount, 0);
    const totalCurrentValue = investments.reduce((sum, inv) => sum + inv.currentValue, 0);
    const activeInvestments = investments.filter(inv => inv.status === 'active').length;
    
    res.json({
      success: true,
      summary: {
        totalInvested,
        totalCurrentValue,
        totalProfit: profitSummary[0]?.totalProfit || 0,
        totalProfitTransactions: profitSummary[0]?.totalTransactions || 0,
        averageProfit: profitSummary[0]?.averageProfit || 0,
        lastProfitDate: profitSummary[0]?.lastProfitDate,
        activeInvestments,
        totalInvestments: investments.length
      }
    });
  } catch (error) {
    console.error('Get AI profit summary error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch AI profit summary' 
    });
  }
});

// Cancel AI investment (if allowed)
router.post('/investments/:investmentId/cancel', authenticate, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const result = await session.withTransaction(async () => {
      const investment = await AIInvestment.findOne({
        _id: req.params.investmentId,
        userId: req.user.userId,
        status: 'active'
      }).session(session);
      
      if (!investment) {
        throw new Error('Active AI investment not found');
      }
      
      // Check if cancellation is allowed (e.g., within first 24 hours)
      const hoursElapsed = (Date.now() - investment.startDate) / (1000 * 60 * 60);
      if (hoursElapsed > 24) {
        throw new Error('Investment can only be cancelled within 24 hours of creation');
      }
      
      // Get user wallet
      const wallet = await Wallet.findOne({
        userId: req.user.userId,
        type: investment.walletType
      }).session(session);
      
      if (!wallet) {
        throw new Error('Wallet not found');
      }
      
      // Calculate refund amount (minus any profits already earned)
      const refundAmount = investment.amount - Math.max(0, investment.totalProfit);
      
      // Update investment status
      investment.status = 'cancelled';
      await investment.save({ session });
      
      // Refund to wallet
      await wallet.addBalance('USD', refundAmount);
      await wallet.save({ session });
      
      // Create refund transaction
      const transaction = new AITransaction({
        userId: req.user.userId,
        investmentId: investment._id,
        planId: investment.planId,
        type: 'withdrawal',
        amount: refundAmount,
        asset: 'USD',
        walletType: investment.walletType,
        description: `Investment cancellation refund`,
        balanceBefore: wallet.balances.USD - refundAmount,
        balanceAfter: wallet.balances.USD
      });
      
      await transaction.save({ session });
      
      // Update plan statistics
      const plan = await AITradingPlan.findById(investment.planId).session(session);
      if (plan) {
        plan.totalInvestments -= investment.amount;
        plan.activeInvestors = Math.max(0, plan.activeInvestors - 1);
        await plan.save({ session });
      }
      
      return {
        investment,
        refundAmount,
        newBalance: {
          USD: wallet.balances.USD - (wallet.lockedBalances.USD || 0),
          BTC: wallet.balances.BTC - (wallet.lockedBalances.BTC || 0),
          ETH: wallet.balances.ETH - (wallet.lockedBalances.ETH || 0),
          USDT: wallet.balances.USDT - (wallet.lockedBalances.USDT || 0),
          USDC: wallet.balances.USDC - (wallet.lockedBalances.USDC || 0)
        }
      };
    });
    
    res.json({
      success: true,
      message: 'Investment cancelled successfully',
      refundAmount: result.refundAmount,
      newBalance: result.newBalance
    });
    
  } catch (error) {
    console.error('Cancel AI investment error:', error);
    res.status(400).json({ 
      success: false, 
      message: error.message || 'Failed to cancel AI investment' 
    });
  } finally {
    await session.endSession();
  }
});

module.exports = router;