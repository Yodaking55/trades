import React, { useState, useEffect } from 'react'
import { useWallet } from '../contexts/WalletContext'
import { toast } from 'sonner'
import { RefreshCw, DollarSign, Plus, Copy, ExternalLink, ToggleLeft, ToggleRight, Minus } from 'lucide-react'
import WithdrawalGuard from '../components/WithdrawalGuard'

const WalletPage = () => {
  const { 
    getCurrentWallet, 
    isFundedMode, 
    switchWallet,
    resetFundedWallet, 
    depositFunded,
    depositCrypto,
    getDepositAddresses,
    isLoading 
  } = useWallet()
  const [depositAmount, setDepositAmount] = useState('')
  const [isDepositing, setIsDepositing] = useState(false)
  const [depositAddresses, setDepositAddresses] = useState([])
  const [txHash, setTxHash] = useState('')
  const [selectedCurrency, setSelectedCurrency] = useState('ETH')
  const [selectedNetwork, setSelectedNetwork] = useState('ethereum')
  const [isProcessingCrypto, setIsProcessingCrypto] = useState(false)
  const [showWithdrawModal, setShowWithdrawModal] = useState(false)
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawAsset, setWithdrawAsset] = useState('ETH')
  const [withdrawAddress, setWithdrawAddress] = useState('')
  const [withdrawNetwork, setWithdrawNetwork] = useState('ethereum')
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  
  const wallet = getCurrentWallet()

  const getNetworkCurrencies = (network) => {
    const networkCurrencies = {
      ethereum: ['ETH', 'USDT', 'USDC'],
      bsc: ['BNB', 'USDT'],
      polygon: ['POL', 'USDT'],
      tron: ['TRON', 'USDT'],
      solana: ['SOL']
    }
    return networkCurrencies[network] || ['ETH']
  }

  useEffect(() => {
    if (!isFundedMode) {
      fetchDepositAddresses()
    }
  }, [isFundedMode])

  const fetchDepositAddresses = async () => {
    const result = await getDepositAddresses()
    if (result.success) {
      setDepositAddresses(result.addresses)
    } else {
      toast.error(result.message)
    }
  }

  const handleResetFunded = async () => {
    const result = await resetFundedWallet()
    if (result.success) {
      toast.success('Funded wallet reset successfully!')
    } else {
      toast.error(result.message)
    }
  }

  const handleDepositFunded = async () => {
    if (!depositAmount || parseFloat(depositAmount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    setIsDepositing(true)
    const result = await depositFunded(depositAmount)
    
    if (result.success) {
      toast.success(`$${depositAmount} added to funded wallet!`)
      setDepositAmount('')
    } else {
      toast.error(result.message)
    }
    setIsDepositing(false)
  }

  const handleCryptoDeposit = async () => {
    if (!txHash || txHash.length < 40) {
      toast.error('Please enter a valid transaction hash')
      return
    }

    setIsProcessingCrypto(true)
    const result = await depositCrypto(txHash, selectedNetwork, selectedCurrency)
    
    if (result.success) {
      if (result.requiresConfirmations) {
        toast.success(`Crypto deposit detected! Waiting for ${12} confirmations...`, {
          duration: 10000
        })
      } else {
        toast.success(`${selectedCurrency} deposit completed successfully!`)
      }
      setTxHash('')
    } else {
      toast.error(result.message)
    }
    setIsProcessingCrypto(false)
  }

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text)
    toast.success('Address copied to clipboard!')
  }

  const handleWithdraw = async () => {
    if (!withdrawAmount || parseFloat(withdrawAmount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    if (!withdrawAddress || withdrawAddress.length < 26) {
      toast.error('Please enter a valid withdrawal address')
      return
    }

    const amount = parseFloat(withdrawAmount)
    const availableBalance = wallet?.balances?.[withdrawAsset] || 0

    if (amount > availableBalance) {
      toast.error(`Insufficient ${withdrawAsset} balance`)
      return
    }

    setIsWithdrawing(true)
    try {
      const response = await fetch(`/api/wallet/${isFundedMode ? 'funded' : 'real'}/withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
        },
        body: JSON.stringify({
          amount,
          asset: withdrawAsset,
          address: withdrawAddress,
          network: withdrawNetwork
        })
      })

      const result = await response.json()

      if (response.ok) {
        toast.success('Withdrawal request submitted successfully!')
        setShowWithdrawModal(false)
        setWithdrawAmount('')
        setWithdrawAddress('')
        // Refresh wallet data
        window.location.reload()
      } else {
        toast.error(result.message || 'Withdrawal failed')
      }
    } catch (error) {
      console.error('Withdrawal error:', error)
      toast.error('Network error occurred')
    } finally {
      setIsWithdrawing(false)
    }
  }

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
          Wallet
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
              onClick={handleResetFunded}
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
          ? 'bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800'
          : 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800'
      }`}>
        <div className="flex">
          <div className="flex-shrink-0">
            <DollarSign className={`h-5 w-5 ${
              isFundedMode ? 'text-blue-400' : 'text-green-400'
            }`} />
          </div>
          <div className="ml-3">
            <h3 className={`text-sm font-medium ${
              isFundedMode 
                ? 'text-blue-800 dark:text-blue-200'
                : 'text-green-800 dark:text-green-200'
            }`}>
              {isFundedMode ? 'Funded Account Active' : 'Live Wallet Active'}
            </h3>
            <div className={`mt-1 text-sm ${
              isFundedMode 
                ? 'text-blue-700 dark:text-blue-300'
                : 'text-green-700 dark:text-green-300'
            }`}>
              <p>
                {isFundedMode 
                  ? 'You\'re using your funded account for practice trading'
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
          {Object.entries(wallet.balances).map(([asset, balance]) => (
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
                      </dt>
                      <dd className="text-lg font-medium text-gray-900 dark:text-white">
                        {asset === 'USD' ? '$' : ''}{balance.toLocaleString()}
                        {asset !== 'USD' && ` ${asset}`}
                      </dd>
                    </dl>
                  </div>
                  {!isFundedMode && balance > 0 && (
                    <div className="ml-3">
                      <button
                        onClick={() => {
                          setWithdrawAsset(asset)
                          setShowWithdrawModal(true)
                        }}
                        className="inline-flex items-center px-2 py-1 border border-gray-300 rounded text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-600"
                      >
                        <Minus className="h-3 w-3 mr-1" />
                        Withdraw
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Funded Account Deposit Section */}
      {isFundedMode && (
        <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6 mb-6">
          <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
            Add Funded Account Funds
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
              onClick={handleDepositFunded}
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
      )}

      {/* Real Crypto Deposit Section */}
      {!isFundedMode && (
        <div className="space-y-6 mb-8">
          {/* Deposit Addresses */}
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
              Deposit Addresses
            </h3>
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

          {/* Submit Transaction Hash */}
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mb-4">
              Submit Crypto Deposit
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              After sending cryptocurrency to your deposit address, enter the transaction hash below to process your deposit.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Network
                </label>
                <select
                  value={selectedNetwork}
                  onChange={(e) => {
                    setSelectedNetwork(e.target.value)
                    // Reset currency when network changes
                    const networkCurrencies = getNetworkCurrencies(e.target.value)
                    if (networkCurrencies.length > 0) {
                      setSelectedCurrency(networkCurrencies[0])
                    }
                  }}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                >
                  <option value="ethereum">Ethereum</option>
                  <option value="bsc">Binance Smart Chain</option>
                  <option value="polygon">Polygon</option>
                  <option value="tron">Tron</option>
                  <option value="solana">Solana</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Currency
                </label>
                <select
                  value={selectedCurrency}
                  onChange={(e) => setSelectedCurrency(e.target.value)}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                >
                  {getNetworkCurrencies(selectedNetwork).map(currency => (
                    <option key={currency} value={currency}>{currency}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Transaction Hash
                </label>
                <input
                  type="text"
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  placeholder="0x..."
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                />
              </div>
              <button
                onClick={handleCryptoDeposit}
                disabled={isProcessingCrypto || !txHash}
                className="w-full inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isProcessingCrypto ? (
                  'Processing...'
                ) : (
                  <>
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Process Deposit
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction History */}
      <div className="bg-white dark:bg-gray-800 shadow rounded-lg">
        <div className="px-4 py-5 sm:p-6">
          <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white">
            Transaction History
          </h3>
          <div className="mt-5">
            <div className="text-sm text-gray-500 dark:text-gray-400">
              No transactions yet. Start trading to see your transaction history.
            </div>
          </div>
        </div>
      </div>

      {/* Withdrawal Modal */}
      {showWithdrawModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
              Withdraw {withdrawAsset}
            </h3>
            
            <WithdrawalGuard onKycRequired={() => setShowWithdrawModal(false)}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Amount
                  </label>
                  <input
                    type="number"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="0.00"
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Available: {wallet?.balances?.[withdrawAsset]?.toLocaleString() || '0'} {withdrawAsset}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Network
                  </label>
                  <select
                    value={withdrawNetwork}
                    onChange={(e) => setWithdrawNetwork(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="ethereum">Ethereum</option>
                    <option value="bsc">Binance Smart Chain</option>
                    <option value="polygon">Polygon</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Withdrawal Address
                  </label>
                  <input
                    type="text"
                    value={withdrawAddress}
                    onChange={(e) => setWithdrawAddress(e.target.value)}
                    placeholder="0x..."
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                  />
                </div>

                <div className="flex space-x-3 pt-4">
                  <button
                    onClick={() => setShowWithdrawModal(false)}
                    className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleWithdraw}
                    disabled={isWithdrawing || !withdrawAmount || !withdrawAddress}
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isWithdrawing ? 'Processing...' : 'Withdraw'}
                  </button>
                </div>
              </div>
            </WithdrawalGuard>
          </div>
        </div>
      )}
    </div>
  )
}

export default WalletPage