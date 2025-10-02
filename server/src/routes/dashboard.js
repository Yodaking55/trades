const express = require('express');
const { authenticate } = require('../middleware/auth');
const Order = require('../models/Order');
const Transaction = require('../models/Transaction');
const Wallet = require('../models/Wallet');

const router = express.Router();

// Get user dashboard statistics
router.get('/stats/:walletType', async (req, res) => {
  console.log(`🌟 DASHBOARD ROUTE HIT: ${req.method} ${req.originalUrl} - walletType=${req.params.walletType}`);
  
  // Apply authentication after logging
  try {
    await authenticate(req, res, () => {});
  } catch (authError) {
    console.log(`❌ DASHBOARD AUTH FAILED: ${authError.message}`);
    return res.status(401).json({ message: 'Unauthorized' });
  }
  
  try {
    const { walletType } = req.params;
    const userId = req.user.userId;
    
    console.log(`📊 DASHBOARD STATS REQUEST: userId=${userId}, walletType=${walletType}`);
    
    if (!['demo', 'real', 'funded'].includes(walletType)) {
      return res.status(400).json({ message: 'Invalid wallet type' });
    }

    // Get wallet
    console.log(`📊 Fetching wallet for userId=${userId}, type=${walletType}`);
    const wallet = await Wallet.findOne({ 
      userId, 
      type: walletType 
    });

    if (!wallet) {
      console.log(`❌ Wallet not found for userId=${userId}, type=${walletType}`);
      return res.status(404).json({ message: 'Wallet not found' });
    }
    
    console.log(`💰 Wallet found. totalBalanceUSD=${wallet.totalBalanceUSD}, spotBalances=${JSON.stringify(wallet.spotBalances)}`);
    

    // Get today's start time
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get active trades count
    const activeTrades = await Order.countDocuments({
      userId,
      walletType,
      status: { $in: ['pending', 'partially_filled'] }
    });

    // Get today's completed trades for P&L calculation
    const todayTrades = await Order.find({
      userId,
      walletType,
      status: 'filled',
      filledAt: { $gte: today }
    });

    // Calculate today's P&L
    let todaysPnL = 0;
    let winningTrades = 0;
    let totalTrades = todayTrades.length;

    for (const trade of todayTrades) {
      // Simple P&L calculation (this would be more complex in a real trading system)
      // For now, we'll simulate some P&L based on trade data
      const tradeValue = trade.quantity * trade.price;
      const simulatedPnL = tradeValue * (Math.random() * 0.1 - 0.05); // -5% to +5%
      
      todaysPnL += simulatedPnL;
      
      if (simulatedPnL > 0) {
        winningTrades++;
      }
    }

    // Calculate win rate
    const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;

    // Get yesterday's stats for comparison
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    const yesterdayTrades = await Order.find({
      userId,
      walletType,
      status: 'filled',
      filledAt: { 
        $gte: yesterday,
        $lt: today
      }
    });

    // Get yesterday's active trades count
    const yesterdayActiveTrades = await Order.countDocuments({
      userId,
      walletType,
      status: { $in: ['pending', 'partially_filled'] },
      createdAt: { 
        $gte: yesterday,
        $lt: today
      }
    });

    let yesterdaysPnL = 0;
    for (const trade of yesterdayTrades) {
      const tradeValue = trade.quantity * trade.price;
      const simulatedPnL = tradeValue * (Math.random() * 0.1 - 0.05);
      yesterdaysPnL += simulatedPnL;
    }

    // Calculate changes
    const portfolioChange = yesterdaysPnL !== 0 ? ((todaysPnL - yesterdaysPnL) / Math.abs(yesterdaysPnL)) * 100 : 0;
    const activeTradesChange = activeTrades - yesterdayActiveTrades;
    const pnlChange = yesterdaysPnL !== 0 ? ((todaysPnL - yesterdaysPnL) / Math.abs(yesterdaysPnL)) * 100 : 0;
    const winRateYesterday = yesterdayTrades.length > 0 ? (yesterdayTrades.filter(t => {
      const tradeValue = t.quantity * t.price;
      const simulatedPnL = tradeValue * (Math.random() * 0.1 - 0.05);
      return simulatedPnL > 0;
    }).length / yesterdayTrades.length) * 100 : 0;
    const winRateChange = winRateYesterday !== 0 ? winRate - winRateYesterday : 0;

    const stats = {
      portfolioValue: wallet.totalBalanceUSD || 0,
      portfolioChange: portfolioChange.toFixed(1),
      activeTrades,
      activeTradesChange,
      todaysPnL: todaysPnL.toFixed(2),
      pnlChange: pnlChange.toFixed(1),
      winRate: winRate.toFixed(0),
      winRateChange: winRateChange.toFixed(1)
    };

    console.log(`📊 DASHBOARD STATS RESPONSE: portfolioValue=${stats.portfolioValue}, totalBalanceUSD=${wallet.totalBalanceUSD}`);
    res.json(stats);
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;