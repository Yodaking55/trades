import api from './api'

// Wallet API service functions
export const walletService = {
  // Get all wallets for user
  async getWallets() {
    try {
      const { data } = await api.get('/wallet')
      return data
    } catch (error) {
      console.error('Error fetching wallets:', error)
      throw error
    }
  },

  // Get specific wallet by type (demo/real)
  async getWallet(type) {
    try {
      const { data } = await api.get(`/wallet/${type}`)
      return data
    } catch (error) {
      console.error(`Error fetching ${type} wallet:`, error)
      throw error
    }
  },

  // Reset funded wallet to default balance (10k USDT)
  async resetFundedWallet() {
    try {
      const { data } = await api.post('/wallet/funded/reset')
      return data
    } catch (error) {
      console.error('Error resetting funded wallet:', error)
      throw error
    }
  },

  // Deposit funds to funded wallet (practice trading only)
  async depositFunded(amount, asset = 'USD') {
    try {
      const { data } = await api.post('/wallet/funded/deposit', {
        amount: parseFloat(amount),
        asset,
        walletType: 'funded'
      })
      return data
    } catch (error) {
      console.error('Error depositing to funded wallet:', error)
      throw error
    }
  },

  // Get wallet transactions
  async getTransactions(walletType, params = {}) {
    try {
      const { data } = await api.get(`/wallet/${walletType}/transactions`, {
        params
      })
      return data
    } catch (error) {
      console.error(`Error fetching ${walletType} transactions:`, error)
      throw error
    }
  },

  // Initiate deposit to real wallet
  async initiateDeposit(amount, currency, network = 'BSC') {
    try {
      const { data } = await api.post('/wallet/deposit', {
        amount: parseFloat(amount),
        currency,
        network,
        walletType: 'real'
      })
      return data
    } catch (error) {
      console.error('Error initiating deposit:', error)
      throw error
    }
  },

  // Request withdrawal from real wallet
  async requestWithdrawal(amount, currency, address, network = 'BSC') {
    try {
      const { data } = await api.post('/wallet/withdraw', {
        amount: parseFloat(amount),
        currency,
        address,
        network,
        walletType: 'real'
      })
      return data
    } catch (error) {
      console.error('Error requesting withdrawal:', error)
      throw error
    }
  },

  // Get deposit addresses for user
  async getDepositAddresses() {
    try {
      const { data } = await api.get('/wallet/deposit-addresses')
      return data
    } catch (error) {
      console.error('Error fetching deposit addresses:', error)
      throw error
    }
  },

  // Generate new deposit address
  async generateDepositAddress(currency, network = 'BSC') {
    try {
      const { data } = await api.post('/wallet/generate-address', {
        currency,
        network
      })
      return data
    } catch (error) {
      console.error('Error generating deposit address:', error)
      throw error
    }
  },

  // Get balance for specific asset
  async getBalance(walletType, asset = 'USD') {
    try {
      const wallet = await this.getWallet(walletType)
      return wallet.balances?.[asset] || 0
    } catch (error) {
      console.error(`Error getting ${walletType} balance:`, error)
      return 0
    }
  },

  // Transfer between demo and real (if allowed)
  async transferBetweenWallets(fromType, toType, amount, asset = 'USD') {
    try {
      const { data } = await api.post('/wallet/transfer', {
        fromType,
        toType,
        amount: parseFloat(amount),
        asset
      })
      return data
    } catch (error) {
      console.error('Error transferring between wallets:', error)
      throw error
    }
  },

  // Get trading statistics for wallet
  async getTradingStats(walletType, timeframe = '24h') {
    try {
      const { data } = await api.get(`/wallet/${walletType}/stats`, {
        params: { timeframe }
      })
      return data
    } catch (error) {
      console.error(`Error fetching ${walletType} trading stats:`, error)
      throw error
    }
  },

  // Lock balance for trading (for margin/futures)
  async lockBalance(walletType, amount, asset = 'USD', reason = 'trading') {
    try {
      const { data } = await api.post(`/wallet/${walletType}/lock`, {
        amount: parseFloat(amount),
        asset,
        reason
      })
      return data
    } catch (error) {
      console.error('Error locking balance:', error)
      throw error
    }
  },

  // Unlock balance after trading
  async unlockBalance(walletType, amount, asset = 'USD', reason = 'trading') {
    try {
      const { data } = await api.post(`/wallet/${walletType}/unlock`, {
        amount: parseFloat(amount),
        asset,
        reason
      })
      return data
    } catch (error) {
      console.error('Error unlocking balance:', error)
      throw error
    }
  },

  // Get locked balances
  async getLockedBalances(walletType) {
    try {
      const { data } = await api.get(`/wallet/${walletType}/locked`)
      return data
    } catch (error) {
      console.error('Error fetching locked balances:', error)
      throw error
    }
  },

  // Blockchain operations
  async getBlockchainWallets() {
    try {
      const { data } = await api.get('/wallet/blockchain')
      return data
    } catch (error) {
      console.error('Error fetching blockchain wallets:', error)
      throw error
    }
  },

  async createBlockchainWallet(currency, network) {
    try {
      const { data } = await api.post('/wallet/blockchain/create', {
        currency,
        network
      })
      return data
    } catch (error) {
      console.error('Error creating blockchain wallet:', error)
      throw error
    }
  },

  // Portfolio management
  async getPortfolioSummary(walletType) {
    try {
      const { data } = await api.get(`/wallet/${walletType}/portfolio`)
      return data
    } catch (error) {
      console.error('Error fetching portfolio summary:', error)
      throw error
    }
  },

  // Fee calculations
  async calculateFees(transactionType, amount, currency) {
    try {
      const { data } = await api.post('/wallet/calculate-fees', {
        transactionType,
        amount: parseFloat(amount),
        currency
      })
      return data
    } catch (error) {
      console.error('Error calculating fees:', error)
      throw error
    }
  },

  // Transfer between trading panels
  async transferBetweenPanels(fromPanel, toPanel, asset, amount, walletType = 'demo') {
    try {
      const { data } = await api.post('/wallet-transfers/execute', {
        fromPanel,
        toPanel,
        asset,
        amount: parseFloat(amount),
        walletType
      })
      return data
    } catch (error) {
      console.error('Error transferring between panels:', error)
      throw error
    }
  },

  // Get transfer history
  async getTransferHistory(walletType = 'demo', limit = 50, page = 1) {
    try {
      const { data } = await api.get('/wallet-transfers/history', {
        params: { walletType, limit, page }
      })
      return data
    } catch (error) {
      console.error('Error fetching transfer history:', error)
      throw error
    }
  }
}

export default walletService