import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSocket } from '../contexts/SocketContext'
import { useWallet } from '../contexts/WalletContext'
import TradingViewChart from '../components/TradingViewChart'
import ForexCountdown from '../components/ForexCountdown'
import AITrading from '../components/AITrading'
import { 
  DollarSign, TrendingUp, Clock, ChevronDown, Star, BarChart3, Zap, Bot, Cpu, Brain
} from 'lucide-react'
import api from '../services/api'
import { tradingService } from '../services/tradingService'
import { toast } from 'sonner'

const EnhancedTradingPage = () => {
  const { mode = 'spot' } = useParams()
  const navigate = useNavigate()
  const [quotes, setQuotes] = useState([])
  const [selectedQuote, setSelectedQuote] = useState(null)
  const [selectedTimeframe, setSelectedTimeframe] = useState('1m')
  const [isLoading, setIsLoading] = useState(true)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  // Trading form states
  const [amount, setAmount] = useState('')
  const [side] = useState('buy')
  const [orderType, setOrderType] = useState('market')
  const [price, setPrice] = useState('')
  const [leverage, setLeverage] = useState(1)
  const [duration, setDuration] = useState(60) // seconds for forex
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [orders, setOrders] = useState([])
  const [openOrders, setOpenOrders] = useState([])  // For pending limit orders
  const [activeOrders, setActiveOrders] = useState([])
  const [completedOrders, setCompletedOrders] = useState([])

  const { socket, getPrice, spotPrices, futuresPrices, forexPrices } = useSocket()
  const { getCurrentWallet, isFundedMode } = useWallet()
  const wallet = getCurrentWallet()

  const tradingModes = [
    { key: 'spot', label: 'Spot Trading', icon: DollarSign },
    { key: 'futures', label: 'Futures', icon: TrendingUp },
    { key: 'forex', label: 'Forex Trading', icon: Clock }
  ]

  const timeframes = ['1m', '5m', '15m', '30m', '1h', '4h', '1d']

  const getFeeRate = () => {
    switch (mode) {
      case 'spot': return 0.001
      case 'futures': return 0.0005
      case 'forex': return 0.006
      default: return 0.001
    }
  }

  // Real-time PnL calculation function
  const calculateRealTimePnL = (order) => {
    if (!order || order.status !== 'filled') return { pnlPercent: 0, pnlDollar: 0, leveragedPnl: 0 }
    
    // Get symbol - try multiple sources for reliability
    const symbol = order.quoteId?.symbol || order.symbol || 
                   (typeof order.quoteId === 'string' ? order.quoteId : null)
    
    // Safety check for entry price
    const entryPrice = order.price
    if (!entryPrice || entryPrice <= 0) {
      return { pnlPercent: 0, pnlDollar: 0, leveragedPnl: 0, currentPrice: entryPrice }
    }
    
    // Get current price with improved fallback priority
    let currentPrice = entryPrice // Safe fallback - no PnL if no current price
    
    // Get market-specific price based on trading mode
    const marketPrice = getPrice(symbol, mode)
    if (marketPrice) {
      currentPrice = marketPrice.price || marketPrice.rate || entryPrice
    } else if (symbol && selectedQuote && selectedQuote.symbol === symbol) {
      // Only use selectedQuote if it matches this order's symbol
      currentPrice = selectedQuote.currentPrice || entryPrice
    }
    
    const leverage = order.leverage || 1
    const direction = order.side
    
    // Calculate PnL percentage based on direction
    let pnlPercent = 0
    if (direction === 'buy') {
      pnlPercent = ((currentPrice - entryPrice) / entryPrice) * 100
    } else if (direction === 'sell') {
      pnlPercent = ((entryPrice - currentPrice) / entryPrice) * 100
    }
    
    // Apply leverage to PnL calculation
    const leveragedPnl = pnlPercent * leverage
    
    // Calculate dollar PnL - handle potential double leverage issue
    const notionalAmount = order.dollarAmount || (order.quantity * order.price)
    let dollarPnl
    
    if (mode === 'futures' && order.leverage > 1) {
      // For futures, dollarAmount might already include leverage, so use base PnL
      dollarPnl = notionalAmount * (pnlPercent / 100)
    } else {
      // For spot/forex, apply leverage to PnL
      dollarPnl = notionalAmount * (leveragedPnl / 100)
    }
    
    return {
      pnlPercent,
      leveragedPnl,
      pnlDollar: dollarPnl,
      currentPrice,
      symbol // For debugging
    }
  }

  // Force re-render when prices update for real-time PnL
  const [pnlTrigger, setPnlTrigger] = useState(0)
  
  useEffect(() => {
    // Re-trigger PnL calculation when any market prices update
    const allPrices = { ...spotPrices, ...futuresPrices, ...forexPrices }
    if (allPrices && Object.keys(allPrices).length > 0) {
      setPnlTrigger(prev => prev + 1)
    }
  }, [spotPrices, futuresPrices, forexPrices])

  // Mathematically correct liquidation price calculation based on current balance
  const calculateLiquidationPrice = (order, extraBalance = null) => {
    if (!order || order.status !== 'filled' || !order.leverage || order.leverage <= 1) {
      return null
    }

    const entryPrice = order.price
    const leverage = order.leverage
    const direction = order.side
    const qty = order.quantity || 1 // Position size in asset units
    const positionValue = qty * entryPrice
    
    // Extra balance beyond what was used for initial margin
    const extraBalance_USD = extraBalance || wallet?.balances?.USD || 0
    
    // Standard futures calculations
    const initialMargin = positionValue / leverage
    const maintenanceMarginRate = 0.01 // 1% - configurable per instrument
    const maintenanceMargin = positionValue * maintenanceMarginRate
    const feeRate = 0.0005 // 0.05% trading fee estimate
    const estimatedFees = positionValue * feeRate * 2 // Open + close fees
    
    // Calculate liquidation price using standard isolated margin formula
    // Liq occurs when: initialMargin + extraBalance - fees - unrealizedPnL = maintenanceMargin
    // Rearranging: unrealizedPnL = initialMargin + extraBalance - fees - maintenanceMargin
    
    const maxAllowableLoss = initialMargin + extraBalance_USD - estimatedFees - maintenanceMargin
    
    let liquidationPrice
    
    if (direction === 'buy' || direction === 'long') {
      // For long: unrealizedPnL = (currentPrice - entryPrice) * qty
      // At liquidation: (liqPrice - entryPrice) * qty = -maxAllowableLoss
      // Therefore: liqPrice = entryPrice - maxAllowableLoss/qty
      liquidationPrice = entryPrice - (maxAllowableLoss / qty)
    } else {
      // For short: unrealizedPnL = (entryPrice - currentPrice) * qty  
      // At liquidation: (entryPrice - liqPrice) * qty = -maxAllowableLoss
      // Therefore: liqPrice = entryPrice + maxAllowableLoss/qty
      liquidationPrice = entryPrice + (maxAllowableLoss / qty)
    }
    
    // Physical bounds check only - no arbitrary clamping
    if (direction === 'buy' || direction === 'long') {
      liquidationPrice = Math.max(0, liquidationPrice) // Can't be negative
    } else {
      // For shorts, no upper bound theoretically, but we can add reasonable limits if needed
      liquidationPrice = Math.max(0, liquidationPrice)
    }
    
    return liquidationPrice
  }

  // Fetch quotes based on trading mode
  useEffect(() => {
    let mounted = true
    async function load() {
      try {
        let quotesData = []
        
        if (mode === 'forex') {
          // Load forex pairs instead of crypto quotes
          const forexPairs = [
            { symbol: 'EUR/USD', currentPrice: 1.0847, _id: 'eur-usd' },
            { symbol: 'GBP/USD', currentPrice: 1.2642, _id: 'gbp-usd' },
            { symbol: 'USD/JPY', currentPrice: 150.23, _id: 'usd-jpy' },
            { symbol: 'USD/CHF', currentPrice: 0.8734, _id: 'usd-chf' },
            { symbol: 'AUD/USD', currentPrice: 0.6589, _id: 'aud-usd' },
            { symbol: 'USD/CAD', currentPrice: 1.3845, _id: 'usd-cad' },
            { symbol: 'NZD/USD', currentPrice: 0.5987, _id: 'nzd-usd' },
            { symbol: 'EUR/GBP', currentPrice: 0.8582, _id: 'eur-gbp' },
            { symbol: 'EUR/JPY', currentPrice: 162.95, _id: 'eur-jpy' },
            { symbol: 'GBP/JPY', currentPrice: 189.89, _id: 'gbp-jpy' }
          ]
          quotesData = forexPairs
        } else {
          // Load crypto quotes for spot/futures
          const { data } = await api.get('/trading/quotes')
          quotesData = Array.isArray(data) ? data : (data.quotes || [])
        }
        
        if (!mounted) return
        setQuotes(quotesData)
        if (quotesData.length) setSelectedQuote(quotesData[0])
      } catch (error) {
        console.error('Error loading quotes:', error)
      } finally {
        if (mounted) setIsLoading(false)
      }
    }
    load()
    return () => { mounted = false }
  }, [mode])

  // Load existing orders and positions
  useEffect(() => {
    let mounted = true
    
    const loadOrders = async () => {
      try {
        // Load orders and positions in parallel
        const [ordersPayload, positionsPayload] = await Promise.all([
          tradingService.getOrders({
            tradingMode: mode,
            walletType: isFundedMode ? 'funded' : 'real'
          }),
          mode === 'futures' ? tradingService.getPositions({
            walletType: isFundedMode ? 'funded' : 'real',
            market: 'futures'
          }) : Promise.resolve({ positions: [] })
        ])
        
        if (!mounted) return
        
        // Defensive parsing: handle both array and { orders: [...] } formats
        const orders = Array.isArray(ordersPayload) ? ordersPayload : (ordersPayload?.orders || [])
        const positions = Array.isArray(positionsPayload) ? positionsPayload : (positionsPayload?.positions || [])
        
        // Create a map of open positions by symbol for quick lookup
        const openPositions = new Map()
        positions.forEach(pos => {
          if (pos.status === 'open' && pos.size > 0.001) {
            openPositions.set(pos.symbol, pos)
          }
        })
        
        // Use centralized classification function to separate orders into different categories
        const open = []
        const active = []
        const completed = []
        
        orders.forEach(order => {
          const section = classifyOrder(mode, order, openPositions)
          if (section === 'open') {
            open.push(order)
          } else if (section === 'active') {
            active.push(order)
          } else {
            completed.push(order)
          }
        })
        
        setOrders(orders)
        setOpenOrders(open)
        setActiveOrders(active)  
        setCompletedOrders(completed)
        console.log('Orders loaded successfully:', { total: orders.length, open: open.length, active: active.length, completed: completed.length }) // Debug log
      } catch (error) {
        console.error('Error loading orders:', error)
        // Don't show error toast to avoid spam on page load
      }
    }
    
    loadOrders()
    return () => { mounted = false }
  }, [mode, isFundedMode])

  // Extracted classification function to avoid drift between initial load and sockets
  const classifyOrder = (currentMode, order, openPositions = null) => {
    if (order.status === 'pending' && order.type === 'limit') {
      return 'open'
    } else if (order.status === 'partially_filled') {
      return 'active'
    } else if (order.status === 'filled') {
      // Mode-aware classification for filled orders
      if (currentMode === 'futures') {
        // For futures, check if there's an actual open position for this symbol
        if (openPositions) {
          const orderSymbol = order.quoteId?.symbol || order.symbol
          const hasOpenPosition = openPositions.has(orderSymbol)
          return hasOpenPosition ? 'active' : 'completed'
        } else {
          // Fallback when positions data is not available
          const effectiveQuantity = order.filledQuantity || order.quantity || 0
          return effectiveQuantity > 0.001 ? 'active' : 'completed'
        }
      } else if (currentMode === 'forex') {
        return (!order.expiryTime || new Date(order.expiryTime) > new Date()) ? 'active' : 'completed'
      } else { // spot
        return order.type === 'market' ? 'active' : 'completed' // Spot limit orders complete when filled
      }
    } else if (['cancelled', 'rejected', 'expired'].includes(order.status)) {
      return 'completed'
    }
    return 'completed' // fallback
  }

  // Socket listeners with proper cleanup and duplicate prevention
  useEffect(() => {
    if (!socket) return

    const handleNewOrder = (order) => {
      // Filter orders by current mode and demo/live wallet type
      if (order.tradingMode !== mode || (order.walletType === 'funded') !== isFundedMode) {
        return // Ignore orders from other modes or wallet types
      }
      
      // Check if order already exists to prevent duplicates
      setOrders(prev => {
        const exists = prev.some(o => o._id === order._id)
        if (exists) return prev
        return [order, ...prev]
      })
      
      // Use centralized classification function
      const section = classifyOrder(mode, order)
      if (section === 'open') {
        setOpenOrders(prev => {
          const exists = prev.some(o => o._id === order._id)
          if (exists) return prev
          return [order, ...prev]
        })
      } else if (section === 'active') {
        setActiveOrders(prev => {
          const exists = prev.some(o => o._id === order._id)
          if (exists) return prev
          return [order, ...prev]
        })
      } else {
        setCompletedOrders(prev => {
          const exists = prev.some(o => o._id === order._id)
          if (exists) return prev
          return [order, ...prev]
        })
      }
    }

    const handleOrderUpdate = (order) => {
      // Filter orders by current mode and demo/live wallet type
      if (order.tradingMode !== mode || (order.walletType === 'funded') !== isFundedMode) {
        return // Ignore orders from other modes or wallet types
      }
      
      // Update in main orders array
      setOrders(prev => prev.map(o => o._id === order._id ? order : o))
      
      // Handle transitions between sections
      const orderId = order._id
      
      // Remove from all sections first
      setOpenOrders(prev => prev.filter(o => o._id !== orderId))
      setActiveOrders(prev => prev.filter(o => o._id !== orderId))
      setCompletedOrders(prev => prev.filter(o => o._id !== orderId))
      
      // Use centralized classification function
      const section = classifyOrder(mode, order)
      if (section === 'open') {
        setOpenOrders(prev => [...prev, order])
      } else if (section === 'active') {
        setActiveOrders(prev => [...prev, order])
      } else {
        setCompletedOrders(prev => [...prev, order])
      }
    }

    socket.on('newOrder', handleNewOrder)
    socket.on('orderUpdate', handleOrderUpdate)

    return () => {
      socket.off('newOrder', handleNewOrder)
      socket.off('orderUpdate', handleOrderUpdate)
    }
  }, [socket, mode, isFundedMode])

  const getCurrentPrice = () => selectedQuote?.currentPrice || 0

  // Sanitize payload to remove forbidden fields per trading mode
  const sanitizePayloadByMode = (payload, tradingMode) => {
    const sanitized = { ...payload }
    
    // Define allowed fields per trading mode based on backend validation schema
    const allowedFields = {
      spot: ['quoteId', 'symbol', 'type', 'side', 'quantity', 'price', 'tradingMode', 'walletType', 'isFundedMode', 'fee', 'expectedReturn'],
      futures: ['symbol', 'type', 'side', 'quantity', 'price', 'leverage', 'tradingMode', 'walletType', 'isFundedMode', 'fee', 'expectedReturn'],
      forex: ['forexPair', 'type', 'side', 'quantity', 'price', 'prediction', 'expiryTime', 'tradingMode', 'walletType', 'isFundedMode', 'fee', 'expectedReturn'],
      binary: ['type', 'side', 'quantity', 'price', 'direction', 'prediction', 'duration', 'expiryTime', 'tradingMode', 'walletType', 'isFundedMode', 'fee', 'expectedReturn']
    }
    
    const allowed = allowedFields[tradingMode] || allowedFields.spot
    
    // Remove any fields not in the allowed list
    Object.keys(sanitized).forEach(key => {
      if (!allowed.includes(key)) {
        console.log(`🧹 Sanitizer removing forbidden field '${key}' for ${tradingMode} mode`)
        delete sanitized[key]
      }
    })
    
    console.log(`🔍 Sanitized payload for ${tradingMode}:`, sanitized)
    return sanitized
  }

  const handleTrade = async (direction) => {
    if (!selectedQuote || !amount || parseFloat(amount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    setIsSubmitting(true)
    try {
      // Calculate quantity based on trading mode
      let quantity;
      const usdAmount = parseFloat(amount);
      const currentPrice = selectedQuote.currentPrice || prices[selectedQuote.symbol] || selectedQuote.price || 1;
      
      if (mode === 'spot' || mode === 'futures') {
        // For crypto trading: convert USD amount to crypto quantity
        quantity = usdAmount / currentPrice;
        console.log(`💰 Converting $${usdAmount} to ${quantity.toFixed(8)} ${selectedQuote.symbol} at price $${currentPrice}`);
      } else {
        // For forex/binary: use USD amount directly
        quantity = usdAmount;
      }

      const body = {
        quantity: quantity,
        type: orderType || 'market',
        tradingMode: mode,
        isFundedMode: isFundedMode,
        walletType: isFundedMode ? 'funded' : 'real'
      }

      // Add mode-specific fields based on backend validation schema
      if (mode === 'spot') {
        body.quoteId = selectedQuote._id // Required for spot trading
        body.symbol = selectedQuote.symbol // Required for spot trading
        body.side = direction // 'buy' or 'sell'
      } else if (mode === 'futures') {
        body.symbol = selectedQuote.symbol // Required for futures trading
        body.side = direction // 'buy' or 'sell'
        // DO NOT include quoteId for futures - validation forbids it
        if (leverage) body.leverage = parseInt(leverage)
      } else if (mode === 'binary') {
        body.side = direction === 'HIGHER' || direction === 'up' ? 'up' : 'down' // Required enum values
        body.direction = direction === 'HIGHER' || direction === 'up' ? 'up' : 'down' // Required for binary
        body.prediction = direction === 'HIGHER' || direction === 'up' ? 'HIGHER' : 'LOWER' // Required for binary
        body.duration = duration || 60 // Required for binary - default 60 seconds
        body.expiryTime = new Date(Date.now() + (duration || 60) * 1000).toISOString() // Required for binary
      } else if (mode === 'forex') {
        body.forexPair = selectedQuote.symbol // Required for forex trading
        body.side = direction === 'HIGHER' || direction === 'up' || direction === 'buy' ? 'buy' : 'sell' // Valid side values
        body.prediction = direction === 'HIGHER' || direction === 'up' || direction === 'buy' ? 'up' : 'down' // Optional for forex
        body.expiryTime = new Date(Date.now() + 60 * 1000).toISOString() // Fixed: 1 minute instead of 5 minutes
        // DO NOT include duration for forex - validation forbids it (only allowed for binary)
        // DO NOT include leverage for forex - validation forbids it
        // DO NOT include symbol for forex - use forexPair instead
      }

      // Add order type specific fields
      if (orderType === 'limit' && price) body.price = parseFloat(price)

      // Sanitize payload to remove forbidden fields per trading mode
      const sanitizedBody = sanitizePayloadByMode(body, mode)
      
      const { data } = await api.post('/trading/orders', sanitizedBody)
      toast.success('Order placed successfully')
      setAmount('')
      setPrice('')
    } catch (error) {
      console.error('Trade error:', error)
      toast.error(error.response?.data?.details || error.response?.data?.message || 'Failed to place order')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Mode Tabs */}
            <div className="flex space-x-8">
              {tradingModes.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => navigate(`/trading/${key}`)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    mode === key
                      ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                      : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Live Market Selector */}
            <div className="relative">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="flex items-center space-x-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <span>Live Market</span>
                <ChevronDown className="w-4 h-4" />
              </button>
              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-md shadow-lg border border-gray-200 dark:border-gray-700 z-50">
                  <div className="py-1 max-h-80 overflow-auto">
                    {quotes.map(q => (
                      <button
                        key={q._id || q.symbol}
                        onClick={() => { setSelectedQuote(q); setDropdownOpen(false) }}
                        className="w-full px-4 py-2 text-left hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-900 dark:text-gray-100">{q.symbol}</span>
                          <span className="text-sm text-gray-600 dark:text-gray-400">
                            {mode === 'forex' ? (q.currentPrice ?? 0).toFixed(5) : `$${(q.currentPrice ?? 0).toFixed(2)}`}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Chart Area */}
          <div className="lg:col-span-3">
            {selectedQuote && (
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg">
                {/* Price Header */}
                <div className="p-6 border-b border-gray-200 dark:border-gray-700">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <button className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                        <Star className="w-5 h-5 text-gray-400" />
                      </button>
                      <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{selectedQuote.symbol}</h2>
                    </div>
                    <div className="flex items-center space-x-2">
                      <BarChart3 className="w-5 h-5 text-gray-400" />
                      <span className="text-sm text-gray-500 dark:text-gray-400">TradingView</span>
                    </div>
                  </div>

                  {/* Quick timeframes */}
                  <div className="mt-4 flex items-center space-x-2">
                    {timeframes.map(tf => (
                      <button
                        key={tf}
                        onClick={() => setSelectedTimeframe(tf)}
                        className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                          selectedTimeframe === tf
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                            : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
                        }`}
                      >
                        {tf}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chart */}
                <div className="p-6">
                  <div style={{display: 'none'}}>Debug - selectedQuote: {JSON.stringify(selectedQuote)}</div>
                  <TradingViewChart
                    quote={selectedQuote}
                    timeframe={selectedTimeframe}
                    height={500}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Trading Panel */}
          <div className="lg:col-span-1">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                {tradingModes.find(m => m.key === mode)?.label}
              </h3>

              {/* Order Type for Spot & Futures */}
              {(mode === 'spot' || mode === 'futures') && (
                <>
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Order Type</label>
                    <select
                      value={orderType}
                      onChange={(e) => setOrderType(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="market">Market</option>
                      <option value="limit">Limit</option>
                    </select>
                  </div>

                  {orderType === 'limit' && (
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Limit Price</label>
                      <input
                        type="number"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                        placeholder={`Current: $${getCurrentPrice().toFixed(2)}`}
                      />
                    </div>
                  )}
                </>
              )}

              {/* Futures Leverage */}
              {mode === 'futures' && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Leverage</label>
                  <select
                    value={leverage}
                    onChange={(e) => setLeverage(parseInt(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  >
                    {[1, 2, 5, 10, 20, 50, 100, 125 , 150, 200].map(l => <option key={l} value={l}>{l}x</option>)}
                  </select>
                </div>
              )}

              {/* Forex Duration */}
              {mode === 'forex' && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Duration</label>
                  <select
                    value={duration}
                    onChange={(e) => setDuration(parseInt(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  >
                    <option value={60}>1 minute</option>
                    <option value={300}>5 minutes</option>
                    <option value={900}>15 minutes</option>
                    <option value={1800}>30 minutes</option>
                    <option value={3600}>1 hour</option>
                  </select>
                </div>
              )}

              {/* Amount */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Amount</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <span className="text-gray-500 sm:text-sm">$</span>
                  </div>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full pl-7 pr-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    placeholder="0"
                  />
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                  Fee: ${(parseFloat(amount || '0') * getFeeRate()).toFixed(2)} ({(getFeeRate()*100).toFixed(2)}%)
                </p>
              </div>

              {/* Trade Buttons */}
              <div className="space-y-3">
                {mode === 'binary' ? (
                  <>
                    <button onClick={() => handleTrade('down')} disabled={isSubmitting} className="w-full bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white py-3 rounded">Down 📉</button>
                    <button onClick={() => handleTrade('up')} disabled={isSubmitting} className="w-full bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white py-3 rounded">Up 📈</button>
                  </>
                ) : (
                  <>
                    <button onClick={() => handleTrade('buy')} disabled={isSubmitting} className="w-full bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white py-3 rounded">Buy {selectedQuote?.symbol}</button>
                    <button onClick={() => handleTrade('sell')} disabled={isSubmitting} className="w-full bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white py-3 rounded">Sell {selectedQuote?.symbol}</button>
                  </>
                )}
              </div>

              {/* Wallet */}
              {wallet && (
                <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600 dark:text-gray-300">{isFundedMode ? 'Funded' : 'Live'} Balance</span>
                    <span className="text-sm font-medium text-gray-900 dark:text-white">
                      ${(() => {
                        // Display panel-specific balance instead of total balance
                        const getPanelBalance = () => {
                          if (mode === 'spot') {
                            return wallet.spotBalances?.USD || 0
                          } else if (mode === 'futures') {
                            return wallet.futuresBalances?.USD || 0
                          } else if (mode === 'binary') {
                            return wallet.binaryBalances?.USD || 0
                          } else if (mode === 'forex') {
                            return wallet.forexBalances?.USD || 0
                          }
                          // Fallback to legacy balance for backward compatibility
                          return wallet.balances?.USD || 0
                        }
                        return getPanelBalance().toLocaleString()
                      })()}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Live Trading Section */}
        <div className="mt-6">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Live Trading</h3>
                <span className="text-sm text-gray-500 dark:text-gray-400">AI-Powered Investment</span>
              </div>
            </div>
            <div className="p-6">
              <AITrading wallet={wallet} />
            </div>
          </div>
        </div>

        {/* Orders */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 mt-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            {mode.charAt(0).toUpperCase() + mode.slice(1)} Orders
          </h3>

          {/* Active Orders */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Active Orders</h4>
            {activeOrders.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">No active orders</p>
            ) : (
              <div className="space-y-2">
                {activeOrders.map(order => (
                  <div key={order._id} data-order-id={order._id} className="flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <span className={`text-xs px-2 py-1 rounded ${
                        order.side === 'buy' || order.direction === 'up'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {(mode === 'binary' ? order.direction : order.side)?.toUpperCase()}
                      </span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {order.quoteId?.symbol || order.symbol || 'Unknown'}
                      </span>
                      <span className="text-xs text-gray-500">
                        ${order.dollarAmount || (order.quantity * order.price)?.toFixed(2)}
                        {order.leverage && order.leverage > 1 && ` (${order.leverage}x)`}
                      </span>
                      {order.leverage && order.leverage > 1 && (
                        <span className="text-xs px-2 py-1 bg-orange-100 text-orange-800 rounded">
                          {order.leverage}x
                        </span>
                      )}
                    </div>
                    <div className="flex items-center space-x-3">
                      <div className="text-right">
                        <div className="text-xs text-blue-600 dark:text-blue-400">{order.status}</div>
                        {(mode === 'futures' || mode === 'spot' || mode === 'forex') && order.status === 'filled' && (
                          <div className="text-xs">
                            {(() => {
                              const pnlData = calculateRealTimePnL(order)
                              pnlTrigger // Force dependency on price updates
                              
                              return (
                                <div className={pnlData.leveragedPnl >= 0 ? 'text-green-600' : 'text-red-600'}>
                                  {pnlData.leveragedPnl >= 0 ? '+' : ''}{pnlData.leveragedPnl.toFixed(2)}%
                                  <br />
                                  ${pnlData.pnlDollar >= 0 ? '+' : ''}{pnlData.pnlDollar.toFixed(2)}
                                </div>
                              )
                            })()}
                          </div>
                        )}
                        {mode === 'forex' && order.expiryTime && (
                          <ForexCountdown expiryTime={order.expiryTime} />
                        )}
                        {mode === 'futures' && order.leverage > 1 && order.status === 'filled' && (
                          <div className="text-xs text-gray-500 mt-1">
                            Liq: ${(() => {
                              const liquidationPrice = calculateLiquidationPrice(order, wallet?.balances?.USD)
                              pnlTrigger // Force dependency on price updates for real-time liquidation price
                              
                              if (liquidationPrice === null || liquidationPrice === 0) {
                                return 'N/A'
                              }
                              
                              return liquidationPrice.toFixed(2)
                            })()}
                          </div>
                        )}
                      </div>
                      {order.status === 'pending' && (
                        <button
                          onClick={async () => {
                            try {
                              await api.delete(`/trading/orders/${order._id}`)
                              toast.success('Order cancelled')
                              setActiveOrders(prev => prev.filter(o => o._id !== order._id))
                              setCompletedOrders(prev => [...prev, { ...order, status: 'cancelled' }])
                            } catch (e) {
                              toast.error('Failed to cancel order')
                            }
                          }}
                          className="text-xs text-red-600 hover:text-red-800"
                        >
                          Cancel
                        </button>
                      )}
                      {mode === 'futures' && order.status === 'filled' && (
                        <button
                          onClick={async () => {
                            try {
                              // Set loading state per order
                              const button = document.querySelector(`[data-order-id="${order._id}"] .close-btn`)
                              if (button) {
                                button.disabled = true
                                button.textContent = 'Closing...'
                              }
                              
                              const closeOrderData = {
                                quoteId: order.quoteId?._id || order.quoteId, // Handle both populated and unpopulated cases
                                symbol: order.quoteId?.symbol || order.symbol, // Required for futures validation
                                side: order.side === 'buy' ? 'sell' : 'buy', // Opposite side to close
                                type: 'market', // Always use market order to close immediately
                                quantity: order.filledQuantity || order.quantity, // Use filled quantity for accurate closing
                                price: order.quoteId?.currentPrice || getCurrentPrice(), // Use quote's current price
                                leverage: order.leverage || 1, // Use original leverage or default to 1
                                tradingMode: 'futures'
                              }
                              
                              const res = await api.post('/trading/orders', closeOrderData)
                              toast.success('Position closed successfully')
                              
                              // Optimistically remove from active orders (will be corrected by socket if needed)
                              setActiveOrders(prev => prev.filter(o => o._id !== order._id))
                            } catch (e) {
                              toast.error('Failed to close position: ' + (e.response?.data?.message || e.message))
                            } finally {
                              const button = document.querySelector(`[data-order-id="${order._id}"] .close-btn`)
                              if (button) {
                                button.disabled = false
                                button.textContent = 'Close'
                              }
                            }
                          }}
                          className="close-btn text-xs bg-orange-500 hover:bg-orange-600 text-white px-2 py-1 rounded disabled:opacity-50"
                        >
                          Close
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Open Orders (Pending Limit Orders) */}
          <div className="mb-6">
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Open Orders</h4>
            {openOrders.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">No open orders</p>
            ) : (
              <div className="space-y-2">
                {openOrders.map(order => (
                  <div key={order._id} className="flex items-center justify-between p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg border-l-4 border-orange-500">
                    <div className="flex items-center space-x-3">
                      <span className={`text-xs px-2 py-1 rounded ${
                        order.side === 'buy' || order.direction === 'up'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {(mode === 'binary' ? order.direction : order.side)?.toUpperCase()}
                      </span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {order.quoteId?.symbol || order.symbol || 'Unknown'}
                      </span>
                      <span className="text-xs text-gray-500">
                        ${order.dollarAmount || (order.quantity * order.price)?.toFixed(2)}
                        {order.leverage && order.leverage > 1 && ` (${order.leverage}x)`}
                      </span>
                      <span className="text-xs px-2 py-1 bg-orange-100 text-orange-800 rounded">
                        LIMIT @ ${order.price?.toFixed(3)}
                      </span>
                    </div>
                    <div className="flex items-center space-x-3">
                      <div className="text-right">
                        <div className="text-xs text-orange-600 dark:text-orange-400">Pending</div>
                        <div className="text-xs text-gray-500">
                          Waiting for ${order.price?.toFixed(3)}
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          try {
                            await api.delete(`/trading/orders/${order._id}`)
                            toast.success('Order cancelled')
                            setOpenOrders(prev => prev.filter(o => o._id !== order._id))
                            setCompletedOrders(prev => [...prev, { ...order, status: 'cancelled' }])
                          } catch (e) {
                            toast.error('Failed to cancel order')
                          }
                        }}
                        className="text-xs text-red-600 hover:text-red-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Completed Orders */}
          <div>
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Recent Completed</h4>
            {completedOrders.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">No completed orders</p>
            ) : (
              <div className="space-y-2">
                {completedOrders.slice(0, 5).map(order => (
                  <div key={order._id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/30 rounded-lg">
                    <div className="flex items-center space-x-3">
                      <span className={`text-xs px-2 py-1 rounded ${
                        order.side === 'buy' || order.direction === 'up'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {(mode === 'binary' ? order.direction : order.side)?.toUpperCase()}
                      </span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {order.quoteId?.symbol || order.symbol || 'Unknown'}
                      </span>
                      <span className="text-xs text-gray-500">
                        {order.quantity} @ ${order.price?.toFixed(3)}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className={`text-xs ${
                        order.status === 'filled' ? 'text-green-600' : 
                        order.status === 'cancelled' ? 'text-red-600' : 'text-gray-600'
                      }`}>
                        {order.status}
                      </div>
                      {(mode === 'futures' || mode === 'spot' || mode === 'forex') && order.status === 'filled' && (
                        <div className="text-xs">
                          {(() => {
                            const pnlData = calculateRealTimePnL(order)
                            pnlTrigger // Force dependency on price updates
                            
                            return (
                              <div className={pnlData.leveragedPnl >= 0 ? 'text-green-600' : 'text-red-600'}>
                                {pnlData.leveragedPnl >= 0 ? '+' : ''}{pnlData.leveragedPnl.toFixed(2)}%
                                <br />
                                ${pnlData.pnlDollar >= 0 ? '+' : ''}{pnlData.pnlDollar.toFixed(2)}
                              </div>
                            )
                          })()}
                        </div>
                      )}
                      {order.profit && (
                        <div className={`text-xs ${order.profit > 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {order.profit > 0 ? '+' : ''}${order.profit.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default EnhancedTradingPage