import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { toast } from 'sonner'
import { TrendingUp, TrendingDown, DollarSign, Clock } from 'lucide-react'
import { useWallet } from '../contexts/WalletContext'

export default function ForexTrading({ quote, wallet, onOrderPlaced, onForexPairChange }) {
  const { activeWallet, isFundedMode } = useWallet()
  const [prediction, setPrediction] = useState('HIGHER')
  const [amount, setAmount] = useState('')
  const [expiryTime, setExpiryTime] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [forexPairs, setForexPairs] = useState([])
  const [selectedPair, setSelectedPair] = useState('EUR/USD')
  const [currentRate, setCurrentRate] = useState(null)

  useEffect(() => {
    // Initialize with popular forex pairs
    const popularPairs = [
      'EUR/USD', 'GBP/USD', 'USD/JPY', 'USD/CHF', 
      'AUD/USD', 'USD/CAD', 'NZD/USD', 'EUR/GBP',
      'EUR/JPY', 'GBP/JPY', 'USD/ZAR', 'USD/MXN'
    ]
    setForexPairs(popularPairs)
    fetchCurrentRate()
    // Notify parent component about pair change
    onForexPairChange?.(selectedPair)
  }, [selectedPair, onForexPairChange])

  const fetchCurrentRate = async () => {
    try {
      const response = await api.get(`/trading/forex/rate?pair=${selectedPair}`)
      if (response.data.success) {
        setCurrentRate(response.data.rate)
      }
    } catch (error) {
      console.error('Failed to fetch forex rate:', error)
      setCurrentRate(1.0) // fallback
    }
  }

  const placeOrder = async () => {
    if (!amount || !expiryTime || !currentRate) {
      toast.error('Please fill in all required fields')
      return
    }
    try {
      setIsLoading(true)
      const orderData = {
        forexPair: selectedPair, // Required for forex trading validation
        type: 'market',
        side: prediction === 'HIGHER' ? 'buy' : 'sell',
        quantity: parseFloat(amount),
        price: currentRate,
        tradingMode: 'forex',
        walletType: activeWallet, // Use current wallet type
        isFundedMode: isFundedMode // Use current mode
        // Note: expiryTime removed as it's forbidden for forex in validation
      }
      const res = await api.post('/trading/orders', orderData)
      toast.success('Forex order placed successfully')
      onOrderPlaced?.(res.data)
      setAmount('')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Forex order failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
      <div className="flex items-center gap-2 mb-4">
        <DollarSign className="w-5 h-5 text-blue-600" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Forex Trading</h3>
      </div>
      
      <div className="space-y-4">
        {/* Currency Pair Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Currency Pair
          </label>
          <select 
            value={selectedPair} 
            onChange={(e) => setSelectedPair(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          >
            {forexPairs.map(pair => (
              <option key={pair} value={pair}>{pair}</option>
            ))}
          </select>
        </div>

        {/* Current Rate Display */}
        {currentRate && (
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600 dark:text-gray-400">Current Rate</span>
              <span className="text-lg font-semibold text-gray-900 dark:text-white">
                {currentRate.toFixed(5)}
              </span>
            </div>
          </div>
        )}

        {/* Trade Direction */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Trade Direction
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setPrediction('HIGHER')}
              className={`flex items-center justify-center gap-2 px-4 py-2 rounded-md font-medium transition-colors ${
                prediction === 'HIGHER' 
                  ? 'bg-green-600 text-white' 
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-600 dark:text-white'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              Buy (Higher)
            </button>
            <button
              onClick={() => setPrediction('LOWER')}
              className={`flex items-center justify-center gap-2 px-4 py-2 rounded-md font-medium transition-colors ${
                prediction === 'LOWER' 
                  ? 'bg-red-600 text-white' 
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-600 dark:text-white'
              }`}
            >
              <TrendingDown className="w-4 h-4" />
              Sell (Lower)
            </button>
          </div>
        </div>

        {/* Position Size Info */}
        <div className="bg-blue-50 dark:bg-blue-900 rounded-lg p-3">
          <div className="flex justify-between items-center">
            <span className="text-sm text-blue-600 dark:text-blue-400">Position Type</span>
            <span className="text-sm font-semibold text-blue-900 dark:text-blue-100">
              {prediction === 'HIGHER' ? 'Buy Position' : 'Sell Position'}
            </span>
          </div>
        </div>

        {/* Trade Amount */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Trade Amount (USD)
          </label>
          <input
            type="number"
            placeholder="Enter amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          />
        </div>

        {/* Expiry Time */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            <Clock className="inline w-4 h-4 mr-1" />
            Expiry Time
          </label>
          <input
            type="datetime-local"
            value={expiryTime}
            onChange={(e) => setExpiryTime(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
          />
        </div>

        {/* Place Order Button */}
        <button 
          disabled={isLoading || !currentRate} 
          onClick={placeOrder}
          className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-3 px-4 rounded-md transition-colors"
        >
          {isLoading ? 'Placing Order...' : 'Place Forex Order'}
        </button>

        {/* Fee Information */}
        <div className="text-xs text-gray-500 dark:text-gray-400 text-center">
          Trading fee: 0.6% • Real-time forex rates • Professional trading
        </div>
      </div>
    </div>
  )
}
