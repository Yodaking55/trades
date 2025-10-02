import React, { createContext, useContext, useState, useEffect } from 'react'
import { useAuth } from './AuthContext'
import api from '../services/api'
import PaymentModal from '../components/PaymentModal'

const WalletContext = createContext({})

export const useWallet = () => {
  const context = useContext(WalletContext)
  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider')
  }
  return context
}

export const WalletProvider = ({ children }) => {
  const [wallets, setWallets] = useState({ funded: null, real: null })
  const [activeWallet, setActiveWallet] = useState(() => {
    // Initialize from localStorage if available
    const stored = localStorage.getItem('activeWallet')
    // Migrate old demo to funded for backward compatibility
    if (stored === 'demo') {
      localStorage.setItem('activeWallet', 'funded')
      return 'funded'
    }
    return stored || 'real'
  })
  const [fundedAccountStatus, setFundedAccountStatus] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentData, setPaymentData] = useState(null)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState(null)
  const { isAuthenticated } = useAuth()

  useEffect(() => {
    if (isAuthenticated) {
      fetchWallets()
    }
  }, [isAuthenticated])

  // Auto-refresh payment status when modal is open and status is pending
  useEffect(() => {
    let interval
    if (showPaymentModal && paymentStatus && paymentStatus.status === 'pending') {
      // Refresh status every 10 seconds for pending payments
      interval = setInterval(async () => {
        console.log('Auto-refreshing payment status...')
        await fetchFundedAccountStatus()
        await fetchWallets() // Also refresh wallets in case status changed
      }, 10000)
    }
    
    return () => {
      if (interval) {
        clearInterval(interval)
      }
    }
  }, [showPaymentModal, paymentStatus])

  // Auto-activate wallet when payment status changes to approved
  useEffect(() => {
    if (showPaymentModal && paymentStatus && paymentStatus.status === 'approved') {
      console.log('Payment approved! Auto-activating funded wallet...')
      // Small delay to let user see the success message, then activate
      setTimeout(() => {
        activateFundedWallet()
      }, 2000)
    }
  }, [paymentStatus, showPaymentModal])

  // Listen for balance updates from socket
  useEffect(() => {
    const handleBalanceUpdate = (event) => {
      const { walletType, availableBalances } = event.detail
      console.log('Wallet balance update received:', event.detail)
      
      // Update the specific wallet's balance
      setWallets(prev => ({
        ...prev,
        [walletType]: prev[walletType] ? {
          ...prev[walletType],
          balances: availableBalances
        } : null
      }))
    }

    window.addEventListener('walletBalanceUpdate', handleBalanceUpdate)
    
    return () => {
      window.removeEventListener('walletBalanceUpdate', handleBalanceUpdate)
    }
  }, [])

  const fetchWallets = async () => {
    try {
      setIsLoading(true)
      const response = await api.get('/wallet')
      
      const walletData = {}
      response.data.forEach(wallet => {
        walletData[wallet.type] = wallet
      })
      
      // No more demo wallet compatibility needed
      
      setWallets(walletData)
    } catch (error) {
      console.error('Failed to fetch wallets:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const switchWallet = async (type) => {
    // Support backward compatibility: demo -> funded
    const targetType = type === 'demo' ? 'funded' : type
    
    if (targetType === 'funded') {
      // Always fetch latest payment status when user clicks funded
      const status = await fetchFundedAccountStatus()
      setPaymentStatus(status)
      
      // Check if user has a funded account (regardless of balance)
      const fundedWallet = wallets.funded
      
      if (status && status.hasFundedAccount) {
        if (status.status === 'approved') {
          // Approved - switch directly to funded account
          setActiveWallet(targetType)
          localStorage.setItem('activeWallet', targetType)
        } else {
          // Has account but pending/rejected - show status in payment modal
          showFundedAccountActivation(status)
        }
      } else {
        // No funded account - show payment modal for new activation
        showFundedAccountActivation(status)
      }
      return
    }
    
    if (targetType === 'real') {
      setActiveWallet(targetType)
      localStorage.setItem('activeWallet', targetType)
    }
  }

  // Function to switch to funded wallet after successful payment/activation
  const activateFundedWallet = () => {
    setActiveWallet('funded')
    localStorage.setItem('activeWallet', 'funded')
    closePaymentModal()
  }
  
  // Show funded account activation popup
  const showFundedAccountActivation = async (freshStatus = null) => {
    // Show payment modal first
    setShowPaymentModal(true)
    
    // Use fresh status if provided, otherwise fall back to paymentStatus
    const statusToCheck = freshStatus || paymentStatus
    
    // Only generate payment address if user doesn't have existing status
    // or if they need to make a new payment (no status or rejected)
    if (!statusToCheck || statusToCheck.status === 'rejected') {
      generatePaymentAddress('polygon') // Default to polygon network
    }
  }

  // Generate payment address for specific network
  const generatePaymentAddress = async (network = 'polygon') => {
    try {
      setPaymentLoading(true)
      const response = await requestFundedAccount(network)
      setPaymentData(response)
    } catch (error) {
      console.error('Payment generation error:', error)
      setPaymentData(null)
    } finally {
      setPaymentLoading(false)
    }
  }

  // Handle network change in payment modal
  const handlePaymentNetworkChange = (network) => {
    generatePaymentAddress(network)
  }

  // Close payment modal
  const closePaymentModal = () => {
    setShowPaymentModal(false)
    setPaymentData(null)
    setPaymentLoading(false)
  }

  // Fetch funded account status
  const fetchFundedAccountStatus = async () => {
    try {
      const response = await api.get('/funded-account/status')
      setFundedAccountStatus(response.data)
      // Also update paymentStatus so PaymentModal can reflect current state
      setPaymentStatus(response.data)
      return response.data
    } catch (error) {
      console.error('Failed to fetch funded account status:', error)
      return null
    }
  }

  // Check funded account status on wallet fetch
  useEffect(() => {
    if (isAuthenticated) {
      fetchFundedAccountStatus()
    }
  }, [isAuthenticated])

  // Request funded account (shows payment flow)
  const requestFundedAccount = async (network = 'polygon') => {
    try {
      setIsLoading(true)
      const response = await api.post('/funded-account/generate-payment-address', {
        network
      })
      return response.data
    } catch (error) {
      console.error('Failed to request funded account:', error)
      throw error
    } finally {
      setIsLoading(false)
    }
  }

  // Submit payment for verification
  const submitPayment = async (paymentData) => {
    try {
      setIsLoading(true)
      const response = await api.post('/funded-account/submit-payment', paymentData)
      
      // Refresh status after payment submission
      await fetchFundedAccountStatus()
      await fetchWallets()
      
      return response.data
    } catch (error) {
      console.error('Failed to submit payment:', error)
      throw error
    } finally {
      setIsLoading(false)
    }
  }

  const resetFundedWallet = async () => {
    try {
      setIsLoading(true)
      const response = await api.post('/wallet/funded/reset')
      
      // Update funded wallet in state
      setWallets(prev => ({
        ...prev,
        funded: response.data.wallet
      }))
      
      return { success: true }
    } catch (error) {
      console.error('Failed to reset funded wallet:', error)
      return { 
        success: false, 
        message: error.response?.data?.message || 'Failed to reset wallet' 
      }
    } finally {
      setIsLoading(false)
    }
  }

  const depositFunded = async (amount, asset = 'USD') => {
    try {
      setIsLoading(true)
      
      // Client-side validation for $10k limit
      const numAmount = parseFloat(amount)
      
      // Validate input is a positive finite number
      if (!isFinite(numAmount) || numAmount <= 0) {
        return {
          success: false,
          message: 'Please enter a valid positive amount'
        }
      }
      
      const currentBalance = wallets.funded?.balances?.[asset] || 0
      const newBalance = currentBalance + numAmount
      
      if (numAmount > 10000) {
        return {
          success: false,
          message: 'Maximum funded deposit is $10,000 per transaction'
        }
      }
      
      if (newBalance > 10000) {
        const maxAllowed = 10000 - currentBalance
        return {
          success: false,
          message: `Cannot exceed $10,000 total balance. Current balance: $${currentBalance.toFixed(2)}. Maximum you can add: $${maxAllowed.toFixed(2)}`
        }
      }
      
      const response = await api.post('/wallet/funded/deposit', {
        amount: numAmount,
        asset,
        walletType: 'funded'
      })
      
      // Update funded wallet balance
      setWallets(prev => ({
        ...prev,
        funded: response.data.wallet
      }))
      
      return { success: true }
    } catch (error) {
      console.error('Failed to deposit to funded wallet:', error)
      return { 
        success: false, 
        message: error.response?.data?.message || 'Failed to deposit' 
      }
    } finally {
      setIsLoading(false)
    }
  }

  const depositCrypto = async (txHash, network = 'ethereum', currency = 'ETH') => {
    try {
      setIsLoading(true)
      const response = await api.post('/wallet/real/deposit', {
        txHash,
        network,
        currency
      })
      
      // Update real wallet balance
      setWallets(prev => ({
        ...prev,
        real: response.data.wallet
      }))
      
      return { 
        success: true, 
        transaction: response.data.transaction,
        requiresConfirmations: response.data.requiresConfirmations
      }
    } catch (error) {
      console.error('Failed to deposit crypto:', error)
      return { 
        success: false, 
        message: error.response?.data?.message || 'Failed to process crypto deposit' 
      }
    } finally {
      setIsLoading(false)
    }
  }

  const getDepositAddresses = async () => {
    try {
      const response = await api.get('/wallet/deposit-addresses')
      return { success: true, addresses: response.data }
    } catch (error) {
      console.error('Failed to get deposit addresses:', error)
      return { 
        success: false, 
        message: error.response?.data?.message || 'Failed to get deposit addresses' 
      }
    }
  }

  const getBalance = (asset = 'USD') => {
    const wallet = wallets[activeWallet]
    return wallet?.balances?.[asset] || 0
  }

  const getAvailableBalance = (asset = 'USD') => {
    const wallet = wallets[activeWallet]
    if (!wallet) return 0
    
    const total = wallet.balances?.[asset] || 0
    const locked = wallet.lockedBalances?.[asset] || 0
    return total - locked
  }

  const hasBalance = (amount, asset = 'USD') => {
    return getAvailableBalance(asset) >= amount
  }

  const getCurrentWallet = () => {
    return wallets[activeWallet]
  }

  const value = {
    wallets,
    activeWallet,
    isLoading,
    fundedAccountStatus,
    switchWallet,
    fetchFundedAccountStatus,
    requestFundedAccount,
    submitPayment,
    resetFundedWallet,
    depositFunded,
    depositCrypto,
    getDepositAddresses,
    fetchWallets,
    getBalance,
    getAvailableBalance,
    hasBalance,
    getCurrentWallet,
    // Clean wallet mode flags
    isFundedMode: activeWallet === 'funded',
    isRealMode: activeWallet === 'real',
    // Payment modal functions
    showPaymentModal,
    paymentData,
    paymentLoading,
    paymentStatus,
    generatePaymentAddress,
    handlePaymentNetworkChange,
    closePaymentModal,
    activateFundedWallet
  }

  return (
    <WalletContext.Provider value={value}>
      {children}
      <PaymentModal
        isOpen={showPaymentModal}
        onClose={closePaymentModal}
        paymentData={paymentData}
        onNetworkChange={handlePaymentNetworkChange}
        isLoading={paymentLoading}
        wallets={wallets}
        paymentStatus={paymentStatus}
        activateFundedWallet={activateFundedWallet}
      />
    </WalletContext.Provider>
  )
}