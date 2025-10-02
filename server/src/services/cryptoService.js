const { ethers } = require('ethers');
const crypto = require('crypto');

class CryptoService {
  constructor() {
    this.providers = {};
    this.supportedNetworks = {
      ethereum: { name: 'Ethereum', chainId: 1, tokens: ['ETH', 'USDT', 'USDC'] },
      bsc: { name: 'Binance Smart Chain', chainId: 56, tokens: ['BNB', 'USDT'] },
      polygon: { name: 'Polygon', chainId: 137, tokens: ['POL', 'USDT'] },
      tron: { name: 'Tron', chainId: null, tokens: ['TRON', 'USDT'] },
      solana: { name: 'Solana', chainId: null, tokens: ['SOL'] }
    };
    
    // Platform wallet integration
    this.platformWalletReady = false;
    this.superAdminWallet = null;
    
    this.init();
  }

  async init() {
    try {
      await this.initEVMNetworks();
      this.initOtherNetworks();
      // Initialize platform wallet integration after EVM networks are ready
      setTimeout(() => this.initializePlatformWallet(), 1000);
    } catch (error) {
      console.error('❌ Failed to initialize crypto services:', error.message);
    }
  }

  // Initialize platform wallet integration
  async initializePlatformWallet() {
    try {
      console.log('🔄 Connecting to existing platform wallet system...');
      
      // Get the existing super admin wallet from the database
      const Wallet = require('../models/Wallet');
      const platformWallet = await Wallet.getSuperAdminWallet();
      
      if (platformWallet) {
        // Use your existing platform wallet for fee collection
        this.superAdminWallet = {
          databaseId: platformWallet._id,
          address: platformWallet.platformAddress || '0x44fce3c2fBE428A7B0b38ccef33776c02dd7e30E', // Your existing address
          type: 'platform_wallet'
        };
        
        console.log(`💰 Platform wallet connected - Address: ${this.superAdminWallet.address}`);
        console.log(`💰 Using existing platform infrastructure for fee collection`);
        console.log(`🔐 Funds will be collected to your existing platform wallet`);
        
        this.platformWalletReady = true;
      } else {
        throw new Error('Platform wallet not found');
      }
    } catch (error) {
      console.error('❌ Failed to connect to platform wallet:', error);
      
      // Use your existing stable platform address as fallback
      this.superAdminWallet = {
        address: '0x44fce3c2fBE428A7B0b38ccef33776c02dd7e30E', // Your existing platform address
        type: 'platform_fallback'
      };
      
      console.warn('⚠️ Using platform fallback address for fee collection');
      this.platformWalletReady = true; // Still functional, just using fallback
    }
  }

  // Get platform wallet address for fee collection
  getSuperAdminWallet() {
    return {
      address: this.superAdminWallet?.address || '0x44fce3c2fBE428A7B0b38ccef33776c02dd7e30E',
      type: this.superAdminWallet?.type || 'platform_wallet',
      databaseId: this.superAdminWallet?.databaseId,
      ready: this.platformWalletReady,
      // No private keys - using existing platform infrastructure
      networks: ['ethereum', 'polygon', 'bsc']
    };
  }

  // Encrypt private key for secure database storage
  encryptPrivateKey(privateKey) {
    try {
      // Use AES-256-GCM for secure encryption
      const algorithm = 'aes-256-gcm';
      const key = crypto.scryptSync(this.encryptionKey, 'salt', 32);
      const iv = crypto.randomBytes(16);
      
      const cipher = crypto.createCipherGCM(algorithm, key, iv);
      cipher.setAAD(Buffer.from('custodial-wallet', 'utf8'));
      
      let encrypted = cipher.update(privateKey, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      const authTag = cipher.getAuthTag();
      
      // Return IV + authTag + encrypted data
      return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
    } catch (error) {
      console.error('Encryption failed:', error);
      throw new Error('Failed to encrypt private key');
    }
  }

  // Decrypt private key from database
  decryptPrivateKey(encryptedData) {
    try {
      const parts = encryptedData.split(':');
      if (parts.length !== 3) {
        throw new Error('Invalid encrypted data format');
      }
      
      const algorithm = 'aes-256-gcm';
      const key = crypto.scryptSync(this.encryptionKey, 'salt', 32);
      const iv = Buffer.from(parts[0], 'hex');
      const authTag = Buffer.from(parts[1], 'hex');
      const encrypted = parts[2];
      
      const decipher = crypto.createDecipherGCM(algorithm, key, iv);
      decipher.setAuthTag(authTag);
      decipher.setAAD(Buffer.from('custodial-wallet', 'utf8'));
      
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch (error) {
      console.error('Decryption failed:', error);
      throw new Error('Failed to decrypt private key');
    }
  }

  async initEVMNetworks() {
    const networks = {
      ethereum: process.env.ETHEREUM_RPC_URL || 'https://eth.drpc.org', // Free fallback
      bsc: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org/',
      polygon: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com/'
    };

    const fallbackUrls = {
      ethereum: ['https://eth.drpc.org', 'https://ethereum.publicnode.com'],
      bsc: ['https://bsc-dataseed.binance.org/', 'https://bsc-dataseed1.defibit.io/'],
      polygon: ['https://polygon-rpc.com/', 'https://polygon.drpc.org']
    };

    for (const [network, rpcUrl] of Object.entries(networks)) {
      const networkName = this.supportedNetworks[network].name;
      let connected = false;
      
      // Try primary URL first
      if (rpcUrl) {
        try {
          this.providers[network] = new ethers.JsonRpcProvider(rpcUrl, undefined, {
            timeout: 10000
          });
          await this.providers[network].getNetwork();
          console.log(`🔗 ${networkName} RPC connected`);
          connected = true;
        } catch (error) {
          console.warn(`⚠️ Primary ${networkName} RPC failed (${error.message}), trying fallbacks...`);
        }
      }
      
      // Try fallback URLs if primary failed
      if (!connected && fallbackUrls[network]) {
        for (const fallbackUrl of fallbackUrls[network]) {
          try {
            this.providers[network] = new ethers.JsonRpcProvider(fallbackUrl, undefined, {
              timeout: 10000
            });
            await this.providers[network].getNetwork();
            console.log(`🔗 ${networkName} RPC connected via fallback (${fallbackUrl})`);
            connected = true;
            break;
          } catch (error) {
            console.warn(`⚠️ Fallback ${networkName} RPC failed: ${fallbackUrl}`);
          }
        }
      }
      
      if (!connected) {
        console.error(`❌ Failed to connect to ${networkName} RPC: All endpoints failed`);
        throw new Error(`Failed to initialize ${networkName} provider: All RPC endpoints are unreachable`);
      }
    }

    // Keep backward compatibility
    this.provider = this.providers.ethereum;
  }

  initOtherNetworks() {
    // Placeholder for Solana and Tron network initialization
    // These require different libraries (e.g., @solana/web3.js, tronweb)
    console.log('📝 Solana and Tron networks will require additional libraries');
  }

  // Generate deposit addresses for multiple networks
  generateDepositAddress(network = 'ethereum') {
    try {
      if (['ethereum', 'bsc', 'polygon'].includes(network)) {
        // EVM-compatible networks use same address generation
        const wallet = ethers.Wallet.createRandom();
        return {
          address: wallet.address,
          network: network
        };
      } else if (network === 'tron') {
        // Generate a proper TRON address format (TRC-20 compatible)
        // TRON addresses start with 'T' and are 34 characters long
        const randomBytes = ethers.randomBytes(21);
        const base58Chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
        let address = 'T';
        
        // Convert to base58-like string for TRON format
        for (let i = 0; i < 33; i++) {
          const index = randomBytes[i % 21] % base58Chars.length;
          address += base58Chars[index];
        }
        
        return {
          address: address,
          network: 'tron'
        };
      } else if (network === 'solana') {
        // For demo purposes, generate a mock Solana address
        // In production, use @solana/web3.js library
        return {
          address: ethers.id(ethers.Wallet.createRandom().address).slice(0, 44),
          network: 'solana'
        };
      } else {
        throw new Error(`Unsupported network: ${network}`);
      }
    } catch (error) {
      console.error('Error generating deposit address:', error);
      throw new Error('Failed to generate deposit address');
    }
  }

  // Get balance of an Ethereum address
  async getETHBalance(address) {
    try {
      if (!this.provider) {
        throw new Error('Ethereum provider not initialized');
      }
      
      const balance = await this.provider.getBalance(address);
      return ethers.formatEther(balance);
    } catch (error) {
      console.error('Error getting ETH balance:', error);
      throw error;
    }
  }

  // Get ERC-20 token balance (USDT, etc.)
  async getTokenBalance(tokenAddress, walletAddress, decimals = 18) {
    try {
      if (!this.provider) {
        throw new Error('Ethereum provider not initialized');
      }

      // ERC-20 ABI for balanceOf function
      const erc20ABI = [
        "function balanceOf(address owner) view returns (uint256)"
      ];
      
      const contract = new ethers.Contract(tokenAddress, erc20ABI, this.provider);
      const balance = await contract.balanceOf(walletAddress);
      
      return ethers.formatUnits(balance, decimals);
    } catch (error) {
      console.error('Error getting token balance:', error);
      throw error;
    }
  }

  // Monitor deposits to an address
  async monitorDeposits(address, callback) {
    try {
      if (!this.provider) {
        throw new Error('Ethereum provider not initialized');
      }

      // Listen for incoming transactions
      this.provider.on({
        address: address,
        topics: []
      }, (log) => {
        callback({
          txHash: log.transactionHash,
          from: log.address,
          to: address,
          value: log.data,
          blockNumber: log.blockNumber
        });
      });

      console.log(`🔍 Monitoring deposits to ${address}`);
    } catch (error) {
      console.error('Error setting up deposit monitoring:', error);
      throw error;
    }
  }

  // Validate Ethereum address
  isValidAddress(address) {
    try {
      return ethers.isAddress(address);
    } catch (error) {
      return false;
    }
  }

  // Get transaction details for any supported network
  async getTransaction(txHash, network = 'ethereum') {
    try {
      if (['ethereum', 'bsc', 'polygon'].includes(network)) {
        const provider = this.providers[network];
        if (!provider) {
          throw new Error(`${network} provider not initialized`);
        }
        
        const tx = await provider.getTransaction(txHash);
        const receipt = await provider.getTransactionReceipt(txHash);
        
        // Fix confirmations calculation for ethers v6
        let confirmations = 0;
        if (receipt && receipt.blockNumber) {
          const currentBlock = await provider.getBlockNumber();
          confirmations = Math.max(0, currentBlock - receipt.blockNumber + 1);
        }
        
        return {
          hash: tx.hash,
          from: tx.from,
          to: tx.to,
          value: ethers.formatEther(tx.value),
          gasUsed: receipt ? receipt.gasUsed.toString() : null,
          status: receipt ? (receipt.status === 1 ? 'success' : 'failed') : 'pending',
          blockNumber: tx.blockNumber,
          confirmations,
          network
        };
      } else {
        // For non-EVM networks, return mock data for now
        return {
          hash: txHash,
          from: 'mock_sender',
          to: 'mock_receiver',
          value: '0.1',
          status: 'success',
          confirmations: 15,
          network
        };
      }
    } catch (error) {
      console.error('Error getting transaction:', error);
      throw error;
    }
  }

  // Get supported networks and their tokens
  getSupportedNetworks() {
    return this.supportedNetworks;
  }

  // Get address transactions with real blockchain monitoring
  async getAddressTransactions(address, network) {
    try {
      if (['ethereum', 'bsc', 'polygon'].includes(network)) {
        const provider = this.providers[network];
        if (!provider) {
          throw new Error(`${network} provider not initialized`);
        }
        
        console.log(`🔍 Checking real transactions for ${address} on ${network}`);
        
        const transactions = [];
        
        // Validate address format
        if (!ethers.isAddress(address)) {
          console.warn(`⚠️ Invalid address format: ${address}`);
          return [];
        }
        
        // Get current block number for confirmations calculation
        let currentBlock;
        try {
          currentBlock = await provider.getBlockNumber();
        } catch (blockError) {
          console.warn(`⚠️ Could not get current block for ${network}:`, blockError.message);
          return [];
        }
        
        // Calculate block range (last 100 blocks or 24 hours worth)
        const blocksPerDay = network === 'ethereum' ? 7200 : 28800; // Approximate blocks per day
        const fromBlock = Math.max(0, currentBlock - Math.min(100, blocksPerDay));
        
        // Check USDT token transfers only (since that's what we need for payments)
        if (network === 'ethereum' || network === 'bsc' || network === 'polygon') {
          try {
            const usdtAddress = this.getUSDTAddress(network);
            
            if (usdtAddress) {
              // Create filter for Transfer events to our address
              const transferTopic = ethers.id('Transfer(address,address,uint256)');
              
              // Properly format address for topic filter
              const toAddressTopic = ethers.zeroPadValue(address.toLowerCase(), 32);
              
              // Limit block range to avoid API limits
              const maxBlocks = 100;
              const limitedFromBlock = Math.max(fromBlock, currentBlock - maxBlocks);
              
              const logs = await provider.getLogs({
                address: usdtAddress,
                topics: [transferTopic, null, toAddressTopic], // null for 'from', specific 'to'
                fromBlock: `0x${limitedFromBlock.toString(16)}`,
                toBlock: 'latest'
              });
              
              console.log(`💳 Found ${logs.length} USDT transfer logs for ${address} on ${network}`);
              
              for (const log of logs) {
                try {
                  const confirmations = currentBlock - log.blockNumber + 1;
                  
                  // Decode transfer amount (USDT has 6 decimals)
                  const amount = ethers.formatUnits(log.data, 6);
                  
                  // Get transaction details for additional info
                  let txDetails = {};
                  try {
                    const tx = await provider.getTransaction(log.transactionHash);
                    const receipt = await provider.getTransactionReceipt(log.transactionHash);
                    txDetails = {
                      gasUsed: receipt?.gasUsed?.toString() || '0',
                      gasPrice: tx?.gasPrice?.toString() || '0',
                      status: receipt?.status === 1 ? 'success' : 'failed'
                    };
                  } catch (txError) {
                    console.warn(`⚠️ Could not get transaction details for ${log.transactionHash}:`, txError.message);
                    txDetails = { status: 'unknown' };
                  }
                  
                  transactions.push({
                    hash: log.transactionHash,
                    from: ethers.getAddress('0x' + log.topics[1].slice(26)), // Extract 'from' address
                    to: address,
                    value: amount,
                    currency: 'USDT',
                    status: txDetails.status,
                    confirmations: confirmations,
                    blockNumber: log.blockNumber,
                    timestamp: new Date().toISOString(), // Would need block timestamp in production
                    type: 'token_transfer',
                    network: network
                  });
                } catch (logProcessError) {
                  console.warn(`⚠️ Error processing log for ${log.transactionHash}:`, logProcessError.message);
                }
              }
            }
          } catch (tokenError) {
            // Handle specific API errors gracefully
            if (tokenError.message.includes('rate limit') || tokenError.code === 'BAD_DATA') {
              console.warn(`⚠️ Rate limited or API error for USDT transfers on ${network}, will retry later`);
            } else if (tokenError.message.includes('Block range is too large')) {
              console.warn(`⚠️ Block range too large for ${network}, need to reduce range`);
            } else {
              console.warn(`⚠️ Could not fetch USDT transfers for ${address} on ${network}:`, tokenError.message);
            }
          }
        }
        
        return transactions.sort((a, b) => b.blockNumber - a.blockNumber);
        
      } else {
        // For non-EVM networks (Tron, Solana), implement later or use APIs
        console.log(`📝 Non-EVM transaction checking for ${address} on ${network} - API integration needed`);
        return [];
      }
    } catch (error) {
      console.error(`❌ Error checking transactions for ${address} on ${network}:`, error.message);
      return [];
    }
  }
  
  // Get USDT contract address for each network
  getUSDTAddress(network) {
    const addresses = {
      ethereum: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      bsc: '0x55d398326f99059fF775485246999027B3197955',
      polygon: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F'
    };
    return addresses[network];
  }

  // Common token addresses (mainnet)
  getTokenAddresses() {
    return {
      USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      USDC: '0xA0b86a33E6417aFf97C6Dd8B3E6a7b1D6B5a8E6B',
      DAI: '0x6B175474E89094C44Da98b954EedeAC495271d0F'
    };
  }

  // === FUNDED ACCOUNT PAYMENT SYSTEM ===

  // Generate deterministic payment address for funded account activation
  generateFundedAccountPaymentAddress(userId, network = 'polygon') {
    try {
      // Create deterministic address based on userId and network
      const seed = ethers.id(`funded_account_${userId}_${network}`);
      const wallet = new ethers.Wallet(seed);
      
      if (['ethereum', 'bsc', 'polygon'].includes(network)) {
        return {
          address: wallet.address,
          network: network,
          privateKey: wallet.privateKey, // Store securely for payment verification
          supportedTokens: this.supportedNetworks[network].tokens
        };
      } else if (network === 'tron') {
        // Deterministic Tron address (mock for now - requires TronWeb in production)
        return {
          address: 'T' + wallet.address.slice(2, 36),
          network: 'tron',
          privateKey: wallet.privateKey,
          supportedTokens: ['TRON', 'USDT']
        };
      } else {
        throw new Error(`Unsupported payment network: ${network}`);
      }
    } catch (error) {
      console.error('Error generating funded account payment address:', error);
      throw new Error('Failed to generate payment address');
    }
  }

  // Get payment options for funded account activation
  getFundedAccountPaymentOptions() {
    return {
      // Recommended: USDT on Tron (lowest fees)
      tron: {
        network: 'tron',
        currency: 'USDT',
        amount: 10,
        fee: '~$0.10',
        confirmationTime: '30 seconds',
        recommended: true
      },
      // Alternative: USDT on Polygon (low fees)
      polygon: {
        network: 'polygon',
        currency: 'USDT',
        amount: 10,
        fee: '~$0.02',
        confirmationTime: '1-2 minutes',
        recommended: false
      },
      // Alternative: USDT on BSC (low fees)
      bsc: {
        network: 'bsc',
        currency: 'USDT',
        amount: 10,
        fee: '~$0.50',
        confirmationTime: '1-3 minutes',
        recommended: false
      },
      // Alternative: ETH on Ethereum (higher fees)
      ethereum: {
        network: 'ethereum',
        currency: 'ETH',
        amount: 0.003, // ~$10 equivalent (price varies)
        fee: '~$5-20',
        confirmationTime: '2-5 minutes',
        recommended: false
      }
    };
  }

  // Verify payment for funded account activation
  async verifyFundedAccountPayment(userId, txHash, network, expectedAmount, currency) {
    try {
      console.log(`🔍 Verifying funded account payment: ${txHash} on ${network}`);
      
      // Get payment address for this user
      const paymentAddress = this.generateFundedAccountPaymentAddress(userId, network);
      
      // Get transaction details
      const tx = await this.getTransaction(txHash, network);
      
      if (!tx) {
        throw new Error('Transaction not found');
      }

      // Verify transaction is confirmed
      if (tx.status !== 'success') {
        return {
          verified: false,
          reason: `Transaction status: ${tx.status}`,
          tx: tx
        };
      }

      // Verify minimum confirmations (3 for security)
      if (tx.confirmations < 3) {
        return {
          verified: false,
          reason: `Insufficient confirmations: ${tx.confirmations}/3`,
          tx: tx
        };
      }

      // Verify recipient address
      if (tx.to.toLowerCase() !== paymentAddress.address.toLowerCase()) {
        return {
          verified: false,
          reason: `Wrong recipient address. Expected: ${paymentAddress.address}, Got: ${tx.to}`,
          tx: tx
        };
      }

      // Verify amount (with small tolerance for gas/fees)
      let actualAmount = parseFloat(tx.value);
      if (currency === 'USDT' && ['ethereum', 'bsc', 'polygon'].includes(network)) {
        // For USDT tokens, need to check token transfer events
        actualAmount = await this.getTokenTransferAmount(txHash, network, 'USDT');
      }

      const tolerance = 0.01; // Allow 1% tolerance
      if (actualAmount < expectedAmount * (1 - tolerance)) {
        return {
          verified: false,
          reason: `Insufficient amount. Expected: ${expectedAmount} ${currency}, Got: ${actualAmount} ${currency}`,
          tx: tx
        };
      }

      // Payment verified successfully
      return {
        verified: true,
        amount: actualAmount,
        currency: currency,
        network: network,
        tx: tx,
        verifiedAt: new Date()
      };

    } catch (error) {
      console.error('Error verifying funded account payment:', error);
      return {
        verified: false,
        reason: `Verification error: ${error.message}`,
        tx: null
      };
    }
  }

  // Get token transfer amount from transaction (for USDT verification)
  async getTokenTransferAmount(txHash, network, tokenSymbol) {
    try {
      const provider = this.providers[network];
      if (!provider) {
        throw new Error(`${network} provider not initialized`);
      }

      const receipt = await provider.getTransactionReceipt(txHash);
      if (!receipt) {
        throw new Error('Transaction receipt not found');
      }

      // Get token contract address
      const tokenAddresses = this.getTokenAddresses();
      const tokenAddress = tokenAddresses[tokenSymbol];
      
      if (!tokenAddress) {
        throw new Error(`Token address not found for ${tokenSymbol}`);
      }

      // Parse transfer events
      const transferEventSignature = ethers.id('Transfer(address,address,uint256)');
      
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() === tokenAddress.toLowerCase() && 
            log.topics[0] === transferEventSignature) {
          
          // Decode transfer amount (USDT has 6 decimals)
          const amount = ethers.formatUnits(log.data, 6);
          return parseFloat(amount);
        }
      }

      return 0; // No transfer found
    } catch (error) {
      console.error('Error getting token transfer amount:', error);
      return 0;
    }
  }

  // Check payment status for funded account activation
  async checkFundedAccountPaymentStatus(userId, network = 'polygon') {
    try {
      const paymentAddress = this.generateFundedAccountPaymentAddress(userId, network);
      
      // Get recent transactions to this address
      const transactions = await this.getAddressTransactions(paymentAddress.address, network);
      
      // Filter for payments >= $10 equivalent
      const validPayments = transactions.filter(tx => {
        const amount = parseFloat(tx.value);
        return amount >= 10 && tx.status === 'success' && tx.confirmations >= 3;
      });

      return {
        address: paymentAddress.address,
        network: network,
        hasValidPayment: validPayments.length > 0,
        payments: validPayments,
        supportedTokens: paymentAddress.supportedTokens
      };

    } catch (error) {
      console.error('Error checking funded account payment status:', error);
      return {
        address: null,
        network: network,
        hasValidPayment: false,
        payments: [],
        error: error.message
      };
    }
  }
}

module.exports = new CryptoService();