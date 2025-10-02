import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { toast } from 'sonner'
import { useWallet } from '../contexts/WalletContext'
import { useSocket } from '../contexts/SocketContext'

export default function FuturesTrading({ quote, wallet, onOrderPlaced }) {
  const { activeWallet, isFundedMode } = useWallet()
  const { getFuturesPrice } = useSocket()
  
  // Debug: Check what getFuturesPrice returns
  const futuresPriceData = getFuturesPrice(quote?.symbol)
  console.log('🔍 getFuturesPrice result:', futuresPriceData)
  console.log('🔍 Current quote:', quote)
  
  const [side, setSide] = useState('buy')
  const [amount, setAmount] = useState('')
  const [leverage, setLeverage] = useState(1)
  const [orderType, setOrderType] = useState('market')
  const [price, setPrice] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  
  // State for API data
  const [futuresData, setFuturesData] = useState({
    price: 0,
    change24h: 0,
    volume24h: 0
  })
  const [candles, setCandles] = useState([])
  const [orderBook, setOrderBook] = useState({ bids: [], asks: [] })

  // 1. Fetch Futures Price Data - FIXED VERSION
  const fetchFuturesPrice = async () => {
    try {
      if (!quote?.symbol) {
        console.log('❌ No symbol available')
        return
      }
      
      // Convert "BTC/USDT" to "BTCUSDT" for the API
      const symbol = quote.symbol.replace('/', '')
      console.log(`📡 Fetching futures price for: ${symbol}`)
      
      const response = await fetch(`http://localhost:3001/fapi/v1/ticker/price?symbol=${symbol}`)
      
      console.log('📡 API Response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log('📡 Raw API data:', data)
        
        // 🔥 CRITICAL FIX: Handle different response formats
        let priceValue = 0
        
        if (Array.isArray(data)) {
          // Response is an array: [{"symbol":"BTC/USDT","price":"116253.7"}, ...]
          const symbolData = data.find(item => 
            item.symbol === quote.symbol || 
            item.symbol === symbol
          )
          priceValue = symbolData ? parseFloat(symbolData.price) : 0
          console.log(`✅ Found price in array: $${priceValue}`)
        } else if (data.price) {
          // Response is a single object: {"symbol":"BTCUSDT","price":"116253.7"}
          priceValue = parseFloat(data.price)
          console.log(`✅ Found price in object: $${priceValue}`)
        } else {
          console.log('❌ Unexpected data format:', data)
        }
        
        setFuturesData(prev => ({
          ...prev,
          price: priceValue || prev.price // Keep previous price if new one is invalid
        }))
        
      } else {
        console.error('❌ API response not OK:', response.status)
      }
    } catch (error) {
      console.error('❌ Error fetching futures price:', error)
    }
  }

  // Fetch all data on component mount
  useEffect(() => {
    if (!quote?.symbol) {
      console.log('⏳ Waiting for symbol...')
      return
    }
    
    console.log(`🚀 Initializing futures trading for: ${quote.symbol}`)
    fetchFuturesPrice()
    fetchFuturesCandles()
    fetchFuturesDepth()
    
    // Set up interval for real-time price updates
    const priceInterval = setInterval(fetchFuturesPrice, 5000)
    
    return () => {
      console.log('🧹 Cleaning up futures trading')
      clearInterval(priceInterval)
    }
  }, [quote?.symbol])

  // Rest of your existing functions (fetchFuturesCandles, fetchFuturesDepth, etc.)
  const fetchFuturesCandles = async () => {
    try {
      if (!quote?.symbol) return
      
      const symbol = quote.symbol.replace('/', '')
      const response = await fetch(`http://localhost:3001/fapi/v1/klines?symbol=${symbol}&interval=1h&limit=100`)
      
      if (response.ok) {
        const data = await response.json()
        setCandles(data || [])
        console.log('✅ Loaded futures candles:', data?.length || 0)
      }
    } catch (error) {
      console.error('Error fetching futures candles:', error)
    }
  }

  const fetchFuturesDepth = async () => {
    try {
      if (!quote?.symbol) return
      
      const symbol = quote.symbol.replace('/', '')
      const response = await fetch(`http://localhost:3001/fapi/v1/depth?symbol=${symbol}&limit=20`)
      
      if (response.ok) {
        const data = await response.json()
        setOrderBook({
          bids: data.bids || [],
          asks: data.asks || []
        })
        console.log('✅ Loaded futures depth')
      }
    } catch (error) {
      console.error('Error fetching futures depth:', error)
    }
  }

  // Update price input when futures data changes
  useEffect(() => {
    if (orderType === 'market' && futuresData.price > 0) {
      setPrice(futuresData.price.toString())
      console.log(`💰 Updated price field to: $${futuresData.price}`)
    }
  }, [futuresData.price, orderType])

  const placeOrder = async () => {
    if (!amount || (orderType === 'limit' && !price)) {
      toast.error('Please fill in required fields')
      return
    }

    console.log(`🎯 Placing ${side} order at $${price} with ${leverage}x leverage`)

    try {
      setIsLoading(true)
      const orderData = {
        symbol: quote.symbol,
        side,
        type: orderType,
        quantity: parseFloat(amount),
        price: orderType === 'limit' ? parseFloat(price) : futuresData.price,
        leverage,
        tradingMode: 'futures',
        walletType: activeWallet,
        isFundedMode: isFundedMode,
        markPrice: futuresData.price,
      }
      
      console.log('📦 Order data:', orderData)
      
      const res = await api.post('/trading/orders', orderData)
      toast.success(`Futures ${side.toUpperCase()} order placed successfully`)
      onOrderPlaced?.(res.data)
      setAmount('')
      if (orderType === 'limit') setPrice('')
    } catch (err) {
      console.error('❌ Order error:', err)
      toast.error(err.response?.data?.message || 'Futures order failed')
    } finally {
      setIsLoading(false)
    }
  }

  // Calculate liquidation price for futures
  const calculateLiquidationPrice = (entryPrice, side, leverage) => {
    const maintenanceMargin = 0.005
    if (side === 'long') {
      return entryPrice * (1 - (1/leverage) + maintenanceMargin)
    } else {
      return entryPrice * (1 + (1/leverage) - maintenanceMargin)
    }
  }

  // Calculate position size and margin
  const calculatePositionInfo = () => {
    if (!amount || !price) return null
    
    const quantity = parseFloat(amount)
    const entryPrice = parseFloat(price || futuresData.price)
    const positionValue = quantity * entryPrice
    const marginRequired = positionValue / leverage
    
    return {
      positionValue,
      marginRequired,
      liquidationPrice: calculateLiquidationPrice(entryPrice, side, leverage)
    }
  }

  const positionInfo = calculatePositionInfo()

  return (
    <div className="p-4 border rounded-lg bg-white dark:bg-gray-800">
      <h3 className="text-lg font-semibold mb-3">Futures Trading</h3>

      {/* Market Data Display */}
      <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-600 dark:text-gray-400">Futures Price:</span>
          <span className={`font-bold ${futuresData.change24h >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            ${futuresData.price > 0 ? futuresData.price.toLocaleString(undefined, { 
              minimumFractionDigits: 2, 
              maximumFractionDigits: 2 
            }) : 'Loading...'}
          </span>
        </div>
        <div className="flex justify-between items-center mt-1">
          <span className="text-sm text-gray-600 dark:text-gray-400">24h Change:</span>
          <span className={futuresData.change24h >= 0 ? 'text-green-600' : 'text-red-600'}>
            {futuresData.change24h >= 0 ? '+' : ''}{futuresData.change24h.toFixed(2)}%
          </span>
        </div>
        <div className="text-xs text-gray-500 mt-2">
          Symbol: {quote?.symbol} | API: {futuresData.price > 0 ? 'Connected' : 'Loading...'}
        </div>
      </div>

      {/* Order Type */}
      <div className="mb-3">
        <label className="block text-sm font-medium mb-1">Order Type</label>
        <select 
          value={orderType} 
          onChange={(e) => setOrderType(e.target.value)} 
          className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
        >
          <option value="market">Market</option>
          <option value="limit">Limit</option>
        </select>
      </div>

      {/* Price for Limit Orders */}
      {orderType === 'limit' && (
        <div className="mb-3">
          <label className="block text-sm font-medium mb-1">Limit Price (USDT)</label>
          <input
            type="number"
            placeholder={futuresData.price > 0 ? `Current: $${futuresData.price}` : "Enter limit price"}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
            step="0.01"
          />
        </div>
      )}

      {/* Amount */}
      <div className="mb-3">
        <label className="block text-sm font-medium mb-1">Amount ({quote?.symbol?.split('/')[0]})</label>
        <input
          type="number"
          placeholder="Enter amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
          step="0.001"
        />
      </div>

      {/* Leverage */}
      {/* <div className="mb-4">
        <label className="block text-sm font-medium mb-1">Leverage</label>
        <select 
          value={leverage} 
          onChange={(e) => setLeverage(Number(e.target.value))} 
          className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700"
        >
          {[1, 2, 5, 10, 20, 50, 100].map((x) => (
            <option key={x} value={x}>{x}x</option>
          ))}
        </select>
      </div> */}

      {/* Position Information */}
      {positionInfo && (
        <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
          <h4 className="font-medium mb-2">Position Summary</h4>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>Position Value:</div>
            <div className="text-right">${positionInfo.positionValue.toLocaleString()}</div>
            
            <div>Margin Required:</div>
            <div className="text-right">${positionInfo.marginRequired.toLocaleString()}</div>
            
            <div>Liquidation Price:</div>
            <div className="text-right">${positionInfo.liquidationPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
        </div>
      )}

      {/* Buy / Sell Buttons */}
      <div className="flex gap-2">
        <button 
          disabled={isLoading || futuresData.price === 0} 
          onClick={() => { setSide('buy'); placeOrder() }} 
          className="flex-1 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white py-2 px-4 rounded transition-colors"
        >
          {isLoading ? 'Placing...' : `LONG ${leverage}x`}
        </button>
        <button 
          disabled={isLoading || futuresData.price === 0} 
          onClick={() => { setSide('sell'); placeOrder() }} 
          className="flex-1 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white py-2 px-4 rounded transition-colors"
        >
          {isLoading ? 'Placing...' : `SHORT ${leverage}x`}
        </button>
      </div>

      {/* Debug Info (remove in production) */}
      <div className="mt-3 p-2 bg-gray-100 dark:bg-gray-900 rounded text-xs">
        <div>Debug: Price = ${futuresData.price}</div>
        <div>Symbol: {quote?.symbol}</div>
      </div>
    </div>
  )
}