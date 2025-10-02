const DepositMonitor = require('../models/DepositMonitor');
const Transaction = require('../models/Transaction');
const Wallet = require('../models/Wallet');
const cryptoService = require('./cryptoService');
const mongoose = require('mongoose');

class DepositMonitorService {
  constructor() {
    this.isRunning = false;
    this.monitorInterval = null;
    this.checkIntervalMs = 30000; // Check every 30 seconds
  }

  // Start the deposit monitoring service
  start() {
    if (this.isRunning) {
      console.log('🔍 Deposit monitor already running');
      return;
    }

    this.isRunning = true;
    console.log('🔍 Starting deposit monitor service...');
    
    // Check immediately on start
    this.checkAllDeposits();
    
    // Set up interval checking
    this.monitorInterval = setInterval(() => {
      this.checkAllDeposits();
    }, this.checkIntervalMs);
  }

  // Stop the monitoring service
  stop() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
    this.isRunning = false;
    console.log('🛑 Deposit monitor service stopped');
  }

  // Check all pending deposits
  async checkAllDeposits() {
    try {
      // Get all wallets that need monitoring
      const wallets = await Wallet.find({ 
        type: 'real',
        isActive: true,
        addresses: { $exists: true }
      });

      console.log(`🔍 Checking deposits for ${wallets.length} wallets...`);

      for (const wallet of wallets) {
        await this.checkWalletDeposits(wallet);
      }

      // Also check existing pending deposits for confirmation updates
      await this.updatePendingDeposits();

    } catch (error) {
      console.error('❌ Error in deposit monitoring:', error);
    }
  }

  // Check deposits for a specific wallet
  async checkWalletDeposits(wallet) {
    try {
      const supportedNetworks = cryptoService.getSupportedNetworks();
      
      for (const [networkName, networkInfo] of Object.entries(supportedNetworks)) {
        const address = wallet.addresses[networkName];
        if (!address) continue;

        // Check each supported token on this network
        for (const token of networkInfo.tokens) {
          await this.checkAddressForDeposits(wallet, networkName, address, token);
        }
      }
    } catch (error) {
      console.error(`❌ Error checking wallet ${wallet._id}:`, error);
    }
  }

  // Check a specific address for new deposits
  async checkAddressForDeposits(wallet, network, address, asset) {
    try {
      // Get transactions for this address
      const transactions = await cryptoService.getAddressTransactions(address, network);
      
      for (const tx of transactions) {
        // Skip if already processed
        const existingDeposit = await DepositMonitor.findOne({
          'blockchain.txHash': tx.hash
        });
        
        if (existingDeposit) continue;

        // Check if this is a deposit to our address
        if (tx.to && tx.to.toLowerCase() === address.toLowerCase() && tx.value > 0) {
          await this.processNewDeposit(wallet, network, address, asset, tx);
        }
      }
    } catch (error) {
      console.error(`❌ Error checking address ${address} on ${network}:`, error);
    }
  }

  // Process a newly detected deposit
  async processNewDeposit(wallet, network, address, asset, txData) {
    try {
      console.log(`💰 New deposit detected: ${txData.value} ${asset} to ${address}`);

      // Create deposit monitor record
      const depositMonitor = new DepositMonitor({
        userId: wallet.userId,
        walletId: wallet._id,
        network,
        address,
        asset,
        amount: txData.value,
        blockchain: {
          txHash: txData.hash,
          blockNumber: txData.blockNumber,
          confirmations: txData.confirmations || 0,
          requiredConfirmations: this.getRequiredConfirmations(network),
          fromAddress: txData.from,
          gasUsed: txData.gasUsed,
          gasPrice: txData.gasPrice
        },
        status: 'detected'
      });

      await depositMonitor.save();

      // If enough confirmations, process immediately
      if (depositMonitor.isConfirmed) {
        await this.creditDepositToWallet(depositMonitor);
      } else {
        // Set to processing status
        depositMonitor.status = 'processing';
        await depositMonitor.save();
      }

      // Emit real-time notification to user
      if (global.io) {
        global.io.to(`user_${wallet.userId}`).emit('deposit_detected', {
          amount: txData.value,
          asset,
          network,
          txHash: txData.hash,
          confirmations: txData.confirmations,
          requiredConfirmations: depositMonitor.blockchain.requiredConfirmations,
          status: depositMonitor.status
        });
      }

    } catch (error) {
      console.error('❌ Error processing new deposit:', error);
    }
  }

  // Update confirmations for pending deposits
  async updatePendingDeposits() {
    try {
      const pendingDeposits = await DepositMonitor.find({
        status: { $in: ['detected', 'processing'] },
        creditedToWallet: false
      });

      for (const deposit of pendingDeposits) {
        await this.updateDepositConfirmations(deposit);
      }
    } catch (error) {
      console.error('❌ Error updating pending deposits:', error);
    }
  }

  // Update confirmations for a specific deposit
  async updateDepositConfirmations(deposit) {
    try {
      // Get updated transaction data
      const txData = await cryptoService.getTransaction(
        deposit.blockchain.txHash, 
        deposit.network
      );

      if (txData && txData.confirmations !== undefined) {
        const oldConfirmations = deposit.blockchain.confirmations;
        await deposit.updateConfirmations(txData.confirmations, txData.blockNumber);

        // If newly confirmed, credit to wallet
        if (!deposit.creditedToWallet && deposit.isConfirmed) {
          await this.creditDepositToWallet(deposit);
        }

        // Emit confirmation update
        if (global.io && txData.confirmations !== oldConfirmations) {
          global.io.to(`user_${deposit.userId}`).emit('deposit_confirmation_update', {
            txHash: deposit.blockchain.txHash,
            confirmations: txData.confirmations,
            requiredConfirmations: deposit.blockchain.requiredConfirmations,
            isConfirmed: deposit.isConfirmed
          });
        }
      }
    } catch (error) {
      console.error(`❌ Error updating deposit ${deposit._id}:`, error);
    }
  }

  // Credit confirmed deposit to user's wallet
  async creditDepositToWallet(depositMonitor) {
    const session = await mongoose.startSession();
    
    try {
      await session.withTransaction(async () => {
        // Get wallet
        const wallet = await Wallet.findById(depositMonitor.walletId).session(session);
        if (!wallet) {
          throw new Error('Wallet not found');
        }

        // Update wallet balance
        const balanceBefore = wallet.balances[depositMonitor.asset] || 0;
        wallet.balances[depositMonitor.asset] = balanceBefore + depositMonitor.amount;
        wallet.totalDeposited += depositMonitor.amount; // Assuming USD equivalent

        // Save wallet
        await wallet.save({ session });

        // Create transaction record
        const transaction = new Transaction({
          userId: depositMonitor.userId,
          walletId: depositMonitor.walletId,
          type: 'deposit',
          subType: 'crypto_deposit',
          asset: depositMonitor.asset,
          amount: depositMonitor.amount,
          fee: 0,
          netAmount: depositMonitor.amount,
          status: 'completed',
          blockchain: depositMonitor.blockchain,
          description: `Auto-detected ${depositMonitor.asset} deposit`,
          balanceBefore,
          balanceAfter: wallet.balances[depositMonitor.asset]
        });

        await transaction.save({ session });

        // Update deposit monitor
        depositMonitor.balanceBefore = balanceBefore;
        depositMonitor.balanceAfter = wallet.balances[depositMonitor.asset];
        depositMonitor.transactionId = transaction._id;
        await depositMonitor.complete(transaction._id);

        console.log(`✅ Credited ${depositMonitor.amount} ${depositMonitor.asset} to wallet ${wallet._id}`);

        // Emit real-time notification
        if (global.io) {
          global.io.to(`user_${depositMonitor.userId}`).emit('deposit_credited', {
            amount: depositMonitor.amount,
            asset: depositMonitor.asset,
            newBalance: wallet.balances[depositMonitor.asset],
            txHash: depositMonitor.blockchain.txHash,
            transactionId: transaction._id
          });
        }
      });
    } catch (error) {
      console.error('❌ Error crediting deposit to wallet:', error);
      await depositMonitor.fail(error.message);
    } finally {
      await session.endSession();
    }
  }

  // Get required confirmations for network
  getRequiredConfirmations(network) {
    const confirmations = {
      ethereum: 12,
      bsc: 15,
      polygon: 20,
      tron: 20,
      solana: 32
    };
    return confirmations[network] || 12;
  }

  // Get deposit status for user
  async getDepositStatus(userId) {
    return await DepositMonitor.find({ userId })
      .sort({ detectedAt: -1 })
      .limit(10)
      .exec();
  }
}

module.exports = new DepositMonitorService();