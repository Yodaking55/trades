import React, { useState, useEffect } from 'react'
import { useWallet } from '../contexts/WalletContext'
import { toast } from 'sonner'
import { 
  RefreshCw, 
  DollarSign, 
  Plus, 
  Copy, 
  ArrowUpDown, 
  ArrowRight,
  Minus, 
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Eye,
  ToggleLeft,
  ToggleRight
} from 'lucide-react'
import WithdrawalGuard from '../components/WithdrawalGuard'
import api from '../services/api'

const WalletPageEnhanced = () => {
  const { 
    getCurrentWallet, 
    isFundedMode, 
    switchWallet,
    resetFundedWallet, 
    depositFunded,
    getDepositAddresses,
    isLoading 
  } = useWallet()
  
  const [activeSection, setActiveSection] = useState('deposit')
  const [depositAmount, setDepositAmount] = useState('')
  const [isDepositing, setIsDepositing] = useState(false)
  const [depositAddresses, setDepositAddresses] = useState([])
  const [autoDeposits, setAutoDeposits] = useState([])
  
  // Conversion states
  const [fromAsset, setFromAsset] = useState('BTC')
  const [toAsset, setToAsset] = useState('USDT')
  const [conversionAmount, setConversionAmount] = useState('')
  const [conversionPreview, setConversionPreview] = useState(null)
  const [isConverting, setIsConverting] = useState(false)
  const [conversionPairs, setConversionPairs] = useState([])
  const [conversionHistory, setConversionHistory] = useState([])
  
  // Withdrawal states
  const [withdrawalAsset, setWithdrawalAsset] = useState('ETH')
  const [withdrawalAmount, setWithdrawalAmount] = useState('')
  const [withdrawalAddress, setWithdrawalAddress] = useState('')
  const [withdrawalNetwork, setWithdrawalNetwork] = useState('ethereum')
  const [withdrawalRequests, setWithdrawalRequests] = useState([])
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  
  // Transfer states
  const [fromPanel, setFromPanel] = useState('spot')
  const [toPanel, setToPanel] = useState('futures')
  const [transferAsset, setTransferAsset] = useState('USDT')
  const [transferAmount, setTransferAmount] = useState('')
  const [isTransferring, setIsTransferring] = useState(false)
  
  const wallet = getCurrentWallet()

  const supportedAssets = ['BTC', 'ETH', 'BNB', 'POL', 'USDT', 'USDC']
  const supportedNetworks = [
    { value: 'ethereum', label: 'Ethereum' },
    { value: 'bsc', label: 'Binance Smart Chain' },
    { value: 'polygon', label: 'Polygon' },
    { value: 'tron', label: 'Tron' },
    { value: 'solana', label: 'Solana' }
  ]

  useEffect(() => {
    if (!isFundedMode) {
      fetchDepositAddresses()
      fetchAutoDeposits()
      fetchConversionPairs()
    }
  }, [isFundedMode])

  useEffect(() => {
    if (activeSection === 'convert' && !isFundedMode) {
      fetchConversionHistory()
    }
  }, [activeSection, isFundedMode])

  useEffect(() => {
    if (activeSection === 'withdraw' && !isFundedMode) {
      fetchWithdrawalRequests()
    }
  }, [activeSection, isFundedMode])

  // Fetch functions
  const fetchDepositAddresses = async () => {
    const result = await getDepositAddresses()
    if (result.success) {
      setDepositAddresses(result.addresses)
    }
  }

  const fetchAutoDeposits = async () => {
    try {
      const response = await api.get('/wallet-enhanced/deposits/auto')
      setAutoDeposits(response.data)
    } catch (error) {
      console.error('Failed to fetch auto deposits:', error)
    }
  }

  const fetchConversionPairs = async () => {
    try {
      const response = await api.get('/wallet-enhanced/conversions/pairs')
      setConversionPairs(response.data)
    } catch (error) {
      console.error('Failed to fetch conversion pairs:', error)
    }
  }

  const fetchConversionHistory = async () => {
    try {
      const response = await api.get('/wallet-enhanced/conversions/history')
      setConversionHistory(response.data)
    } catch (error) {
      console.error('Failed to fetch conversion history:', error)
    }
  }

  const fetchWithdrawalRequests = async () => {
    try {
      const response = await api.get('/wallet-enhanced/withdrawals')
      setWithdrawalRequests(response.data)
    } catch (error) {
      console.error('Failed to fetch withdrawal requests:', error)
    }
  }

  // Demo wallet handlers
  const handleResetDemo = async () => {
    const result = await resetFundedWallet()
    if (result.success) {
      toast.success('Demo wallet reset successfully!')
    } else {
      toast.error(result.message)
    }
  }

  const handleDepositDemo = async () => {
    if (!depositAmount || parseFloat(depositAmount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    setIsDepositing(true)
    const result = await depositFunded(depositAmount)
    
    if (result.success) {
      toast.success(`$${depositAmount} added to demo wallet!`)
      setDepositAmount('')
    } else {
      toast.error(result.message)
    }
    setIsDepositing(false)
  }

  // Conversion handlers
  const handleConversionPreview = async () => {
    if (!conversionAmount || parseFloat(conversionAmount) <= 0) {
      return
    }

    try {
      const response = await api.post('/wallet-enhanced/conversions/calculate', {
        fromAsset,
        toAsset,
        fromAmount: parseFloat(conversionAmount)
      })
      setConversionPreview(response.data)
    } catch (error) {
      console.error('Failed to get conversion preview:', error)
    }
  }

  const handleConversion = async () => {
    if (!conversionAmount || parseFloat(conversionAmount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    const availableBalance = wallet?.balances?.[fromAsset] || 0
    if (parseFloat(conversionAmount) > availableBalance) {
      toast.error(`Insufficient ${fromAsset} balance`)
      return
    }

    setIsConverting(true)
    try {
      const response = await api.post('/wallet-enhanced/conversions/execute', {
        fromAsset,
        toAsset,
        fromAmount: parseFloat(conversionAmount)
      })

      toast.success(`Successfully converted ${conversionAmount} ${fromAsset} to ${toAsset}`)
      setConversionAmount('')
      setConversionPreview(null)
      
      // Refresh wallet and history
      window.location.reload()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Conversion failed')
    } finally {
      setIsConverting(false)
    }
  }

  // Withdrawal handlers
  const handleTransfer = async () => {
    if (!transferAmount || parseFloat(transferAmount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    // Calculate total available balance across all panels for this asset
    const spotBalance = wallet?.spotBalances?.[transferAsset] || 0
    const futuresBalance = wallet?.futuresBalances?.[transferAsset] || 0
    const binaryBalance = wallet?.binaryBalances?.[transferAsset] || 0
    const forexBalance = wallet?.forexBalances?.[transferAsset] || 0
    const legacyBalance = wallet?.balances?.[transferAsset] || 0
    const availableBalance = spotBalance + futuresBalance + binaryBalance + forexBalance + legacyBalance
    if (parseFloat(transferAmount) > availableBalance) {
      toast.error(`Insufficient ${transferAsset} balance`)
      return
    }

    setIsTransferring(true)
    try {
      const response = await api.post('/wallet-transfers/execute', {
        fromPanel,
        toPanel,
        asset: transferAsset,
        amount: parseFloat(transferAmount)
      })

      toast.success(`Transfer completed! ${transferAmount} ${transferAsset} moved from ${fromPanel} to ${toPanel}`)
      setTransferAmount('')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Transfer failed')
    } finally {
      setIsTransferring(false)
    }
  }

  const handleWithdrawal = async () => {
    if (!withdrawalAmount || parseFloat(withdrawalAmount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    if (!withdrawalAddress || withdrawalAddress.length < 26) {
      toast.error('Please enter a valid withdrawal address')
      return
    }

    // Calculate total available balance across all panels for this asset
    const spotBalance = wallet?.spotBalances?.[withdrawalAsset] || 0
    const futuresBalance = wallet?.futuresBalances?.[withdrawalAsset] || 0
    const binaryBalance = wallet?.binaryBalances?.[withdrawalAsset] || 0
    const forexBalance = wallet?.forexBalances?.[withdrawalAsset] || 0
    const legacyBalance = wallet?.balances?.[withdrawalAsset] || 0
    const availableBalance = spotBalance + futuresBalance + binaryBalance + forexBalance + legacyBalance
    if (parseFloat(withdrawalAmount) > availableBalance) {
      toast.error(`Insufficient ${withdrawalAsset} balance`)
      return
    }

    setIsWithdrawing(true)
    try {
      const response = await api.post('/wallet-enhanced/withdrawals/request', {
        asset: withdrawalAsset,
        amount: parseFloat(withdrawalAmount),
        network: withdrawalNetwork,
        toAddress: withdrawalAddress
      })

      toast.success('Withdrawal request submitted successfully!')
      setWithdrawalAmount('')
      setWithdrawalAddress('')
      fetchWithdrawalRequests()
    } catch (error) {
      toast.error(error.response?.data?.message || 'Withdrawal failed')
    } finally {
      setIsWithdrawing(false)
    }
  }

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text)
    toast.success('Address copied to clipboard!')
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending':
      case 'detected':
      case 'processing':
        return <Clock className="h-4 w-4 text-yellow-500" />
      case 'completed':
      case 'approved':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'failed':
      case 'rejected':
        return <XCircle className="h-4 w-4 text-red-500" />
      default:
        return <AlertCircle className="h-4 w-4 text-gray-500" />
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
      case 'detected':
      case 'processing':
        return 'text-yellow-600 bg-yellow-100'
      case 'completed':
      case 'approved':
        return 'text-green-600 bg-green-100'
      case 'failed':
      case 'rejected':
        return 'text-red-600 bg-red-100'
      default:
        return 'text-gray-600 bg-gray-100'
    }
  }

  useEffect(() => {
    if (conversionAmount && fromAsset && toAsset) {
      const debounce = setTimeout(() => {
        handleConversionPreview()
      }, 500)
      return () => clearTimeout(debounce)
    }
  }, [conversionAmount, fromAsset, toAsset])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Enhanced Wallet
        </h1>
        <div className="flex items-center space-x-4">
          {/* Wallet Mode Toggle */}
          <div className="flex items-center space-x-3">
            <span className={`text-sm ${isFundedMode ? 'text-primary font-medium' : 'text-gray-500'}`}>
              Funded
            </span>
            <button
              onClick={() => switchWallet(isFundedMode ? 'real' : 'funded')}
              className="focus:outline-none"
            >
              {isFundedMode ? (
                <ToggleLeft className="h-8 w-8 text-gray-400 hover:text-primary transition-colors" />
              ) : (
                <ToggleRight className="h-8 w-8 text-primary hover:text-primary-dark transition-colors" />
              )}
            </button>
            <span className={`text-sm ${!isFundedMode ? 'text-primary font-medium' : 'text-gray-500'}`}>
              Real
            </span>
          </div>
          
          {isFundedMode && (
            <button
              onClick={handleResetDemo}
              className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Reset Funded
            </button>
          )}
        </div>
      </div>

      {/* Wallet Status Banner */}
      <div className={`mb-6 border rounded-lg p-4 ${
        isFundedMode 
          ? 'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/20 dark:border-yellow-800'
          : 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800'
      }`}>
        <div className="flex">
          <div className="flex-shrink-0">
            <DollarSign className={`h-5 w-5 ${
              isFundedMode ? 'text-yellow-400' : 'text-green-400'
            }`} />
          </div>
          <div className="ml-3">
            <h3 className={`text-sm font-medium ${
              isFundedMode 
                ? 'text-yellow-800 dark:text-yellow-200'
                : 'text-green-800 dark:text-green-200'
            }`}>
              {isFundedMode ? 'Funded Wallet Active' : 'Live Wallet Active'}
            </h3>
            <div className={`mt-1 text-sm ${
              isFundedMode 
                ? 'text-yellow-700 dark:text-yellow-300'
                : 'text-green-700 dark:text-green-300'
            }`}>
              <p>
                {isFundedMode 
                  ? 'You\'re using funded practice trading with 10k USDT. Pay $10 to activate or reset when depleted!'
                  : 'You\'re trading with real money'
                }
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Balance Cards */}
      {wallet && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 mb-8">
          {supportedAssets.map(asset => {
            // Calculate total balance across all panels for this asset
            const spotBalance = wallet.spotBalances?.[asset] || 0
            const futuresBalance = wallet.futuresBalances?.[asset] || 0
            const binaryBalance = wallet.binaryBalances?.[asset] || 0
            const forexBalance = wallet.forexBalances?.[asset] || 0
            const legacyBalance = wallet.balances?.[asset] || 0
            
            const totalBalance = spotBalance + futuresBalance + binaryBalance + forexBalance + legacyBalance
            
            return (
              <div key={asset} className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                        <span className="text-white text-sm font-bold">{asset[0]}</span>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">
                          {asset}
                          {totalBalance > 0 && (
                            <div className="text-xs text-gray-400 mt-1">
                              {spotBalance > 0 && `Spot: ${spotBalance.toFixed(8)} `}
                              {futuresBalance > 0 && `Futures: ${futuresBalance.toFixed(8)} `}
                              {binaryBalance > 0 && `Binary: ${binaryBalance.toFixed(8)} `}
                              {forexBalance > 0 && `Forex: ${forexBalance.toFixed(8)} `}
                            </div>
                          )}
                        </dt>
                        <dd className="text-lg font-medium text-gray-900 dark:text-white">
                          {asset === 'USD' ? '$' : ''}{totalBalance.toLocaleString()}
                          {asset !== 'USD' && ` ${asset}`}
                        </dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Section Navigation */}
      <div className="mb-6">
        <div className="border-b border-gray-200 dark:border-gray-700">
          <nav className="-mb-px flex space-x-8">
            {[
              { key: 'deposit', label: 'Deposit', icon: Plus },
              { key: 'convert', label: 'Convert', icon: ArrowUpDown },
              { key: 'withdraw', label: 'Withdraw', icon: Minus },
              { key: 'transfer', label: 'Transfer', icon: ArrowRight }
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setActiveSection(key)}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeSection === key
                    ? 'border-primary text-primary'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
                }`}
              >
                <div className="flex items-center">
                  <Icon className="h-4 w-4 mr-2" />
                  {label}
                </div>
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Section Content */}
      {activeSection === 'deposit' && (
        <div className="space-y-6">
          {isFundedMode ? (
            /* Demo Deposit Section */
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                Add Demo Funds
              </h3>
              <div className="flex space-x-4">
                <div className="flex-1">
                  <input
                    type="number"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="Enter amount"
                    max="10000"
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Maximum total balance: $10,000. Current: ${wallet?.balances?.USD?.toFixed(2) || '0.00'}
                  </p>
                </div>
                <button
                  onClick={handleDepositDemo}
                  disabled={isDepositing || !depositAmount}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isDepositing ? (
                    'Adding...'
                  ) : (
                    <>
                      <Plus className="h-4 w-4 mr-2" />
                      Add Funds
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            /* Real Deposit Section */
            <div className="space-y-6">
              {/* Deposit Addresses */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                  Your Deposit Addresses
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  Send cryptocurrency to these addresses. Deposits are automatically detected and credited to your account.
                </p>
                {depositAddresses.length > 0 ? (
                  <div className="space-y-4">
                    {depositAddresses.map((addr, index) => (
                      <div key={index} className="border border-gray-200 dark:border-gray-700 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-gray-900 dark:text-white">
                            {addr.networkName}
                          </span>
                          <div className="flex space-x-2">
                            {addr.currencies.map(currency => (
                              <span 
                                key={currency}
                                className="px-2 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 text-xs rounded font-medium"
                              >
                                {currency}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <code className="flex-1 p-2 bg-gray-100 dark:bg-gray-700 rounded text-sm break-all">
                            {addr.address}
                          </code>
                          <button
                            onClick={() => copyToClipboard(addr.address)}
                            className="p-2 text-gray-500 hover:text-primary transition-colors"
                            title="Copy address"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-gray-500 dark:text-gray-400">Generating deposit addresses...</p>
                  </div>
                )}
              </div>

              {/* Auto-Detected Deposits */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                  Recent Deposits
                </h3>
                {autoDeposits.length > 0 ? (
                  <div className="space-y-3">
                    {autoDeposits.map((deposit) => (
                      <div key={deposit._id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <div className="flex items-center space-x-3">
                          {getStatusIcon(deposit.status)}
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                              {deposit.amount} {deposit.asset}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {deposit.network.toUpperCase()} • {new Date(deposit.detectedAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(deposit.status)}`}>
                            {deposit.status}
                          </span>
                          {deposit.blockchain?.confirmations !== undefined && (
                            <p className="text-xs text-gray-500 mt-1">
                              {deposit.blockchain.confirmations}/{deposit.blockchain.requiredConfirmations} confirmations
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-gray-500 dark:text-gray-400">No deposits detected yet.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeSection === 'convert' && (
        <div className="space-y-6">
          {isFundedMode ? (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 dark:bg-yellow-900/20 dark:border-yellow-800">
              <p className="text-yellow-800 dark:text-yellow-200">
                Conversion is only available in live trading mode. Switch to your real wallet to convert cryptocurrencies.
              </p>
            </div>
          ) : (
            <>
              {/* Conversion Interface */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                  Convert Cryptocurrency
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      From
                    </label>
                    <div className="space-y-2">
                      <select
                        value={fromAsset}
                        onChange={(e) => setFromAsset(e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      >
                        {supportedAssets.map(asset => (
                          <option key={asset} value={asset}>{asset}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={conversionAmount}
                        onChange={(e) => setConversionAmount(e.target.value)}
                        placeholder="Amount"
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                      />
                      <p className="text-xs text-gray-500">
                        Available: {wallet?.balances?.[fromAsset]?.toLocaleString() || '0'} {fromAsset}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      To
                    </label>
                    <div className="space-y-2">
                      <select
                        value={toAsset}
                        onChange={(e) => setToAsset(e.target.value)}
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      >
                        {supportedAssets.map(asset => (
                          <option key={asset} value={asset}>{asset}</option>
                        ))}
                      </select>
                      
                      {conversionPreview && (
                        <div className="p-3 bg-gray-50 dark:bg-gray-700 rounded-md">
                          <p className="text-sm font-medium text-gray-900 dark:text-white">
                            ≈ {conversionPreview.toAmount.toFixed(8)} {toAsset}
                          </p>
                          <p className="text-xs text-gray-500">
                            Rate: 1 {fromAsset} = {conversionPreview.exchangeRate.toFixed(8)} {toAsset}
                          </p>
                          <p className="text-xs text-gray-500">
                            Fee: {conversionPreview.fee.toFixed(8)} {toAsset} ({conversionPreview.feePercentage}%)
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <button
                    onClick={handleConversion}
                    disabled={isConverting || !conversionAmount || !conversionPreview}
                    className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isConverting ? (
                      'Converting...'
                    ) : (
                      <>
                        <ArrowUpDown className="h-4 w-4 mr-2" />
                        Convert {fromAsset} to {toAsset}
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Conversion History */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                  Conversion History
                </h3>
                {conversionHistory.length > 0 ? (
                  <div className="space-y-3">
                    {conversionHistory.map((conversion) => (
                      <div key={conversion._id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <div className="flex items-center space-x-3">
                          {getStatusIcon(conversion.status)}
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                              {conversion.fromAmount} {conversion.fromAsset} → {conversion.toAmount.toFixed(8)} {conversion.toAsset}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              Rate: {conversion.exchangeRate.toFixed(8)} • {new Date(conversion.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(conversion.status)}`}>
                          {conversion.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-gray-500 dark:text-gray-400">No conversions yet.</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {activeSection === 'withdraw' && (
        <div className="space-y-6">
          {isFundedMode ? (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 dark:bg-yellow-900/20 dark:border-yellow-800">
              <p className="text-yellow-800 dark:text-yellow-200">
                Withdrawals are only available in live trading mode. Switch to your real wallet to withdraw funds.
              </p>
            </div>
          ) : (
            <>
              {/* Withdrawal Form */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <WithdrawalGuard>
                  <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                    Request Withdrawal
                  </h3>
                  
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Asset
                        </label>
                        <select
                          value={withdrawalAsset}
                          onChange={(e) => setWithdrawalAsset(e.target.value)}
                          className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                        >
                          {supportedAssets.map(asset => (
                            <option key={asset} value={asset}>{asset}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Network
                        </label>
                        <select
                          value={withdrawalNetwork}
                          onChange={(e) => setWithdrawalNetwork(e.target.value)}
                          className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                        >
                          {supportedNetworks.map(network => (
                            <option key={network.value} value={network.value}>{network.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Amount
                      </label>
                      <input
                        type="number"
                        value={withdrawalAmount}
                        onChange={(e) => setWithdrawalAmount(e.target.value)}
                        placeholder="0.00"
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        Available: {(() => {
                          const spotBalance = wallet?.spotBalances?.[withdrawalAsset] || 0
                          const futuresBalance = wallet?.futuresBalances?.[withdrawalAsset] || 0
                          const binaryBalance = wallet?.binaryBalances?.[withdrawalAsset] || 0
                          const forexBalance = wallet?.forexBalances?.[withdrawalAsset] || 0
                          const legacyBalance = wallet?.balances?.[withdrawalAsset] || 0
                          const total = spotBalance + futuresBalance + binaryBalance + forexBalance + legacyBalance
                          return total.toLocaleString()
                        })()} {withdrawalAsset}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Withdrawal Address
                      </label>
                      <input
                        type="text"
                        value={withdrawalAddress}
                        onChange={(e) => setWithdrawalAddress(e.target.value)}
                        placeholder="Enter destination address..."
                        className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                      />
                    </div>

                    <button
                      onClick={handleWithdrawal}
                      disabled={isWithdrawing || !withdrawalAmount || !withdrawalAddress}
                      className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isWithdrawing ? (
                        'Submitting...'
                      ) : (
                        <>
                          <Minus className="h-4 w-4 mr-2" />
                          Submit Withdrawal Request
                        </>
                      )}
                    </button>
                  </div>
                </WithdrawalGuard>
              </div>

              {/* Withdrawal Requests */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
                  Withdrawal Requests
                </h3>
                {withdrawalRequests.length > 0 ? (
                  <div className="space-y-3">
                    {withdrawalRequests.map((request) => (
                      <div key={request._id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                        <div className="flex items-center space-x-3">
                          {getStatusIcon(request.status)}
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                              {request.amount} {request.asset}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {request.network.toUpperCase()} • {new Date(request.requestedAt).toLocaleString()}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              To: {request.toAddress.slice(0, 10)}...{request.toAddress.slice(-8)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(request.status)}`}>
                            {request.status}
                          </span>
                          {request.status === 'pending' && (
                            <p className="text-xs text-gray-500 mt-1">
                              Awaiting admin approval
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-4">
                    <p className="text-gray-500 dark:text-gray-400">No withdrawal requests yet.</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {activeSection === 'transfer' && (
        <div className="space-y-6">
          {/* Transfer Form */}
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
              Transfer Between Trading Panels
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
              Transfer funds between your spot, futures, and binary trading accounts.
            </p>
            
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    From Panel
                  </label>
                  <select
                    value={fromPanel}
                    onChange={(e) => setFromPanel(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="spot">Spot Trading</option>
                    <option value="futures">Futures Trading</option>
                    <option value="binary">Binary Trading</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    To Panel
                  </label>
                  <select
                    value={toPanel}
                    onChange={(e) => setToPanel(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="spot">Spot Trading</option>
                    <option value="futures">Futures Trading</option>
                    <option value="binary">Binary Trading</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Asset
                  </label>
                  <select
                    value={transferAsset}
                    onChange={(e) => setTransferAsset(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    {supportedAssets.map(asset => (
                      <option key={asset} value={asset}>{asset}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Amount
                  </label>
                  <input
                    type="number"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0.00"
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Available: {(() => {
                      const spotBalance = wallet?.spotBalances?.[transferAsset] || 0
                      const futuresBalance = wallet?.futuresBalances?.[transferAsset] || 0
                      const binaryBalance = wallet?.binaryBalances?.[transferAsset] || 0
                      const forexBalance = wallet?.forexBalances?.[transferAsset] || 0
                      const legacyBalance = wallet?.balances?.[transferAsset] || 0
                      const total = spotBalance + futuresBalance + binaryBalance + forexBalance + legacyBalance
                      return total.toLocaleString()
                    })()} {transferAsset}
                  </p>
                </div>
              </div>

              {fromPanel === toPanel && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 dark:bg-yellow-900/20 dark:border-yellow-800">
                  <p className="text-yellow-800 dark:text-yellow-200 text-sm">
                    Please select different source and destination panels.
                  </p>
                </div>
              )}

              <button
                onClick={handleTransfer}
                disabled={isTransferring || !transferAmount || fromPanel === toPanel}
                className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isTransferring ? (
                  'Transferring...'
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4 mr-2" />
                    Transfer Funds
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default WalletPageEnhanced