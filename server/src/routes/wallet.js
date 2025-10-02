const express = require('express');
const mongoose = require('mongoose');
const { authenticate, requireVerified } = require('../middleware/auth');
const { requireKycApproved } = require('../middleware/kyc');
const { validate, schemas } = require('../middleware/validation');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const cryptoService = require('../services/cryptoService');

const router = express.Router();

// Get wallets
router.get('/', authenticate, async (req, res) => {
  console.log(`🌟 WALLET ROUTE HIT: ${req.method} ${req.originalUrl}`);
  
  try {
    console.log(`📊 FETCHING WALLETS for userId=${req.user.userId}`);
    const wallets = await Wallet.find({ userId: req.user.userId });
    console.log(`📊 FOUND ${wallets.length} WALLETS for user:`, wallets.map(w => ({ type: w.type, balances: w.balances })));
    
    res.json(wallets);
  } catch (error) {
    console.error('Get wallets error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get deposit addresses - MUST come before /:type route
router.get('/deposit-addresses', authenticate, async (req, res) => {
  try {
    let wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: 'real'
    });
    
    if (!wallet) {
      // Create real wallet if it doesn't exist
      wallet = new Wallet({
        userId: req.user.userId,
        type: 'real',
        balances: { USD: 0 },
        lockedBalances: { USD: 0 }
      });
      await wallet.save();
      console.log(`Created new real wallet for user ${req.user.userId}`);
    }
    
    // Generate addresses for all supported networks
    const supportedNetworks = cryptoService.getSupportedNetworks();
    
    if (!wallet.addresses) {
      wallet.addresses = {};
    }
    
    for (const [networkName, networkInfo] of Object.entries(supportedNetworks)) {
      if (!wallet.addresses[networkName]) {
        try {
          const addressInfo = cryptoService.generateDepositAddress(networkName);
          wallet.addresses[networkName] = addressInfo.address;
          console.log(`Generated ${networkInfo.name} address for user ${req.user.userId}: ${addressInfo.address}`);
        } catch (error) {
          console.error(`Error generating ${networkInfo.name} address:`, error);
          // Continue with other networks even if one fails
        }
      }
    }
    
    await wallet.save();
    
    const addresses = [];
    
    if (wallet.addresses) {
      Object.entries(wallet.addresses).forEach(([network, address]) => {
        if (address && supportedNetworks[network]) {
          const networkInfo = supportedNetworks[network];
          
          addresses.push({
            network,
            networkName: networkInfo.name,
            address,
            currencies: networkInfo.tokens,
            qrCode: `${network}:${address}` // For QR code generation
          });
        }
      });
    }
    
    res.json(addresses);
  } catch (error) {
    console.error('Get deposit addresses error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get wallet by type
router.get('/:type', authenticate, async (req, res) => {
  try {
    const { type } = req.params;
    
    if (!['funded', 'real'].includes(type)) {
      return res.status(400).json({ message: 'Invalid wallet type' });
    }
    
    const wallet = await Wallet.findOne({ 
      userId: req.user.userId,
      type 
    });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }
    
    res.json(wallet);
  } catch (error) {
    console.error('Get wallet error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Reset funded wallet
router.post('/funded/reset', authenticate, async (req, res) => {
  try {
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: 'funded'
    });

    if (!wallet) {
      return res.status(404).json({ message: 'Funded wallet not found' });
    }

    await wallet.resetFunded();

    res.json({ 
      message: 'Funded wallet reset successfully',
      wallet 
    });
  } catch (error) {
    console.error('Reset funded wallet error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get transactions
router.get('/:type/transactions', authenticate, async (req, res) => {
  try {
    const { type } = req.params;
    const { status, transactionType, limit = 50, page = 1 } = req.query;
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type
    });

    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }

    const filter = { walletId: wallet._id };
    
    if (status) filter.status = status;
    if (transactionType) filter.type = transactionType;

    const transactions = await Transaction.find(filter)
      .sort({ initiatedAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Transaction.countDocuments(filter);

    res.json({
      transactions,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// REMOVED: Duplicate non-atomic demo deposit route
// The atomic version is implemented below

// Withdraw (placeholder for real implementation)
router.post('/:type/withdraw', authenticate, requireKycApproved, validate(schemas.withdrawal), async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const { type } = req.params;
    const { amount, asset, address, network } = req.body;

    if (type === 'demo') {
      return res.status(400).json({ message: 'Cannot withdraw from demo wallet' });
    }

    const result = await session.withTransaction(async () => {
      const wallet = await Wallet.findOne({
        userId: req.user.userId,
        type
      }).session(session);

      if (!wallet) {
        throw new Error('Wallet not found');
      }

      if (!wallet.hasBalance(asset, amount)) {
        throw new Error(`Insufficient ${asset} balance`);
      }

      // Create withdrawal transaction
      const transaction = new Transaction({
        userId: req.user.userId,
        walletId: wallet._id,
        type: 'withdrawal',
        subType: 'crypto_withdrawal',
        asset,
        amount,
        netAmount: amount * 0.995, // 0.5% fee example
        fee: amount * 0.005,
        status: 'pending',
        description: `Withdrawal to ${address}`,
        blockchain: {
          network,
          toAddress: address,
          requiredConfirmations: 12
        },
        balanceBefore: wallet.balances[asset],
        balanceAfter: wallet.balances[asset] - amount
      });

      const savedTransaction = await transaction.save({ session });

      // Lock the balance atomically
      await wallet.lockBalance(asset, amount);
      const savedWallet = await wallet.save({ session });

      return { transaction: savedTransaction, wallet: savedWallet };
    });

    // I/O operations after transaction commit
    req.io.to(`user_${req.user.userId}`).emit('withdrawal_initiated', result.transaction);
    res.json({
      message: 'Withdrawal request submitted',
      transaction: result.transaction
    });
  } catch (error) {
    console.error('Withdrawal error:', error);
    res.status(400).json({ message: error.message || 'Failed to process withdrawal' });
  } finally {
    await session.endSession();
  }
});

// Deposit to funded wallet  
router.post('/funded/deposit', authenticate, async (req, res) => {
  try {
    const { amount, asset = 'USD' } = req.body;
    
    if (!amount || !isFinite(amount) || amount <= 0) {
      return res.status(400).json({ message: 'Amount must be a positive number' });
    }

    if (amount > 10000) {
      return res.status(400).json({ message: 'Maximum funded account deposit is $10,000 per transaction' });
    }
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: 'funded'
    });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Funded wallet not found' });
    }

    const currentBalance = wallet.balances[asset] || 0;
    const newBalance = currentBalance + amount;
    
    if (newBalance > 10000) {
      const maxAllowed = 10000 - currentBalance;
      return res.status(400).json({ 
        message: `Cannot exceed $10,000 total balance. Current balance: $${currentBalance.toFixed(2)}. Maximum you can add: $${maxAllowed.toFixed(2)}` 
      });
    }
    
    // Use Mongoose transaction for true atomicity
    const session = await mongoose.startSession();
    let savedWallet;
    let savedTransaction;
    
    try {
      await session.withTransaction(async () => {
        // Update wallet balance and statistics within transaction
        wallet.balances[asset] = (wallet.balances[asset] || 0) + amount;
        wallet.totalDeposited += amount;
        
        // Save wallet first
        savedWallet = await wallet.save({ session });
        
        // Create and save transaction record within same transaction
        const transaction = new Transaction({
          walletId: wallet._id,
          userId: req.user.userId,
          type: 'deposit',
          amount,
          asset,
          fee: 0, // No fee for funded account deposits
          netAmount: amount, // Full amount for funded account deposits
          status: 'completed',
          method: 'funded_credit',
          description: `Funded wallet ${asset} deposit`,
          metadata: {
            walletType: 'funded',
            autoCredit: true
          }
        });
        
        savedTransaction = await transaction.save({ session });
      });
    } finally {
      await session.endSession();
    }
    
    // Emit balance update event
    req.io.to(`user_${req.user.userId}`).emit('balance_update', {
      wallet: savedWallet,
      transaction: savedTransaction,
      asset,
      newBalance: savedWallet.balances[asset]
    });
    
    res.json({ 
      message: 'Funded account deposit successful',
      wallet: savedWallet,
      transaction: savedTransaction
    });
  } catch (error) {
    console.error('Demo deposit error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get deposit addresses
router.get('/deposit-addresses', authenticate, async (req, res) => {
  try {
    let wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: 'real'
    });
    
    if (!wallet) {
      // Create real wallet if it doesn't exist
      wallet = new Wallet({
        userId: req.user.userId,
        type: 'real',
        balances: { USD: 0 },
        lockedBalances: { USD: 0 }
      });
      await wallet.save();
      console.log(`Created new real wallet for user ${req.user.userId}`);
    }
    
    // Generate addresses for all supported networks
    const supportedNetworks = cryptoService.getSupportedNetworks();
    
    if (!wallet.addresses) {
      wallet.addresses = {};
    }
    
    for (const [networkName, networkInfo] of Object.entries(supportedNetworks)) {
      if (!wallet.addresses[networkName]) {
        try {
          const addressInfo = cryptoService.generateDepositAddress(networkName);
          wallet.addresses[networkName] = addressInfo.address;
          console.log(`Generated ${networkInfo.name} address for user ${req.user.userId}: ${addressInfo.address}`);
        } catch (error) {
          console.error(`Error generating ${networkInfo.name} address:`, error);
          // Continue with other networks even if one fails
        }
      }
    }
    
    await wallet.save();
    
    const addresses = [];
    
    if (wallet.addresses) {
      Object.entries(wallet.addresses).forEach(([network, address]) => {
        if (address && supportedNetworks[network]) {
          const networkInfo = supportedNetworks[network];
          
          addresses.push({
            network,
            networkName: networkInfo.name,
            address,
            currencies: networkInfo.tokens,
            qrCode: `${network}:${address}` // For QR code generation
          });
        }
      });
    }
    
    res.json(addresses);
  } catch (error) {
    console.error('Get deposit addresses error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Lock balance for trading
router.post('/:type/lock', authenticate, async (req, res) => {
  try {
    const { type } = req.params;
    const { amount, asset = 'USD', reason = 'trading' } = req.body;
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type
    });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }
    
    await wallet.lockBalance(asset, amount);
    
    res.json({ 
      message: 'Balance locked successfully',
      wallet 
    });
  } catch (error) {
    console.error('Lock balance error:', error);
    res.status(400).json({ message: error.message });
  }
});

// Unlock balance
router.post('/:type/unlock', authenticate, async (req, res) => {
  try {
    const { type } = req.params;
    const { amount, asset = 'USD' } = req.body;
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type
    });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }
    
    await wallet.unlockBalance(asset, amount);
    
    res.json({ 
      message: 'Balance unlocked successfully',
      wallet 
    });
  } catch (error) {
    console.error('Unlock balance error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Real crypto deposit endpoint (Multi-network support)
router.post('/real/deposit', authenticate, async (req, res) => {
  try {
    const { txHash, network = 'ethereum', currency } = req.body;
    
    const supportedNetworks = cryptoService.getSupportedNetworks();
    
    if (!supportedNetworks[network]) {
      return res.status(400).json({ 
        message: `Unsupported network: ${network}` 
      });
    }
    
    if (!supportedNetworks[network].tokens.includes(currency)) {
      return res.status(400).json({ 
        message: `Currency ${currency} not supported on ${supportedNetworks[network].name}` 
      });
    }
    
    if (!txHash) {
      return res.status(400).json({ message: 'Transaction hash is required' });
    }
    
    // Validate transaction hash format
    if (!cryptoService.isValidAddress(txHash) && txHash.length !== 66) {
      return res.status(400).json({ message: 'Invalid transaction hash' });
    }
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type: 'real'
    });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Real wallet not found' });
    }
    
    // Check if transaction already processed
    const existingTx = await Transaction.findOne({
      'blockchain.txHash': txHash,
      walletId: wallet._id
    });
    
    if (existingTx) {
      return res.status(400).json({ message: 'Transaction already processed' });
    }
    
    try {
      // Get transaction details from blockchain
      const txDetails = await cryptoService.getTransaction(txHash);
      
      if (!txDetails) {
        return res.status(400).json({ message: 'Transaction not found on blockchain' });
      }
      
      if (txDetails.status === 'failed') {
        return res.status(400).json({ message: 'Transaction failed on blockchain' });
      }
      
      // Verify transaction is to our address
      const depositAddress = wallet.addresses?.[network];
      if (!depositAddress || txDetails.to.toLowerCase() !== depositAddress.toLowerCase()) {
        return res.status(400).json({ message: 'Transaction not sent to your deposit address' });
      }
      
      const amount = parseFloat(txDetails.value);
      if (amount <= 0) {
        return res.status(400).json({ message: 'Invalid deposit amount' });
      }
      
      // Use atomic transaction for deposit
      const session = await mongoose.startSession();
      let savedWallet, savedTransaction;
      
      try {
        await session.withTransaction(async () => {
          // Update wallet balance
          const asset = currency.toUpperCase();
          wallet.balances[asset] = (wallet.balances[asset] || 0) + amount;
          wallet.totalDeposited += amount;
          
          savedWallet = await wallet.save({ session });
          
          // Create transaction record
          const transaction = new Transaction({
            walletId: wallet._id,
            userId: req.user.userId,
            type: 'deposit',
            subType: 'crypto_deposit',
            amount,
            asset,
            status: txDetails.confirmations >= 12 ? 'completed' : 'pending',
            method: 'blockchain',
            description: `${asset} deposit via ${network}`,
            blockchain: {
              network,
              txHash: txHash,
              fromAddress: txDetails.from,
              toAddress: txDetails.to,
              blockNumber: txDetails.blockNumber,
              confirmations: txDetails.confirmations,
              requiredConfirmations: 12
            },
            metadata: {
              walletType: 'real',
              gasUsed: txDetails.gasUsed
            }
          });
          
          savedTransaction = await transaction.save({ session });
        });
      } finally {
        await session.endSession();
      }
      
      // Emit balance update event
      req.io.to(`user_${req.user.userId}`).emit('crypto_deposit', {
        wallet: savedWallet,
        transaction: savedTransaction,
        asset: currency.toUpperCase(),
        amount,
        txHash
      });
      
      res.json({
        message: 'Crypto deposit processed successfully',
        transaction: savedTransaction,
        wallet: savedWallet,
        requiresConfirmations: txDetails.confirmations < 12
      });
      
    } catch (blockchainError) {
      console.error('Blockchain verification error:', blockchainError);
      res.status(400).json({ 
        message: 'Unable to verify transaction on blockchain',
        details: blockchainError.message 
      });
    }
    
  } catch (error) {
    console.error('Real crypto deposit error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get portfolio summary
router.get('/:type/portfolio', authenticate, async (req, res) => {
  try {
    const { type } = req.params;
    
    const wallet = await Wallet.findOne({
      userId: req.user.userId,
      type
    });
    
    if (!wallet) {
      return res.status(404).json({ message: 'Wallet not found' });
    }
    
    const portfolio = {
      totalBalanceUSD: wallet.totalBalanceUSD,
      balances: wallet.balances,
      lockedBalances: wallet.lockedBalances,
      availableBalances: wallet.availableBalances,
      statistics: {
        totalDeposited: wallet.totalDeposited,
        totalWithdrawn: wallet.totalWithdrawn,
        totalTradingVolume: wallet.totalTradingVolume
      }
    };
    
    res.json(portfolio);
  } catch (error) {
    console.error('Get portfolio error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;