import React, { useState, useEffect } from 'react'
import api from '../services/api'
import { toast } from 'sonner'
import { 
  ChevronUp, ChevronDown, Home, BarChart3, Zap, DollarSign, Wallet,
  Eye, EyeOff, X, TrendingUp, TrendingDown
} from 'lucide-react'
import { useWallet } from '../contexts/WalletContext'

export default function MobileFuturesTrading({ quote, wallet, onOrderPlaced, isMobile = true }) {
  const [cost, setCost] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [activeTab, setActiveTab] = useState('positions')
  const [hideOtherPairs, setHideOtherPairs] = useState(false)
  const [chartExpanded, setChartExpanded] = useState(false)
  const [positions, setPositions] = useState([])
  const [orders, setOrders] = useState([])
  const { getCurrentWallet, isFundedMode } = useWallet()

  // Sample position data matching the screenshot
  useEffect(() => {
    // Sample data for demo - in real app this would come from API
    setPositions([
      {
        id: 1,
        symbol: 'BELUSDT',
        type: 'Perpetual',
        side: 'long',
        size: 19,
        pnl: 0.40,
        pnlPercent: 7.84,
        margin: 5.00,
        risk: 2.86,
        entryPrice: 0.79060,
        markPrice: 0.81077,
        liqPrice: 0.53273,
        leverage: '3x',
        unrealizedPnl: 0.40,
        roe: 7.84
      }
    ])

    setOrders([
      { id: 1, symbol: 'BELUSDT', side: 'buy', amount: 100, price: 0.8110, status: 'pending' },
      { id: 2, symbol: 'ETHUSDT', side: 'sell', amount: 50, price: 3850, status: 'pending' },
    ])
  }, [])

  const handleTrade = async (side) => {
    if (!cost || parseFloat(cost) <= 0) {
      toast.error('Please enter a valid cost amount')
      return
    }

    setIsLoading(true)
    try {
      const orderData = {
        quoteId: quote._id,
        symbol: quote.symbol, // Required for futures validation
        quantity: parseFloat(cost),
        side,
        type: 'market',
        tradingMode: 'futures',
        isFundedMode: isFundedMode,
        walletType: isFundedMode ? 'funded' : 'real',
        leverage: 3 // Default leverage for mobile
      }

      const { data } = await api.post('/trading/orders', orderData)
      toast.success(`${side === 'buy' ? 'Long' : 'Short'} position opened successfully`)
      onOrderPlaced?.(data)
      setCost('')
    } catch (error) {
      console.error('Trade error:', error)
      toast.error(error.response?.data?.message || 'Failed to open position')
    } finally {
      setIsLoading(false)
    }
  }

  const closePosition = async (positionId) => {
    try {
      // In real app, call API to close position
      toast.success('Position closed successfully')
      setPositions(prev => prev.filter(p => p.id !== positionId))
    } catch (error) {
      toast.error('Failed to close position')
    }
  }

  const formatPrice = (price) => {
    return typeof price === 'number' ? price.toFixed(5) : '0.00000'
  }

  const formatPnl = (pnl) => {
    return typeof pnl === 'number' ? (pnl >= 0 ? '+' : '') + pnl.toFixed(2) : '0.00'
  }

  if (!isMobile) {
    // Desktop/tablet responsive version
    return (
      <div className="max-w-4xl mx-auto p-4 space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
          <MobileFuturesUI 
            quote={quote}
            cost={cost}
            setCost={setCost}
            handleTrade={handleTrade}
            isLoading={isLoading}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            hideOtherPairs={hideOtherPairs}
            setHideOtherPairs={setHideOtherPairs}
            positions={positions}
            orders={orders}
            closePosition={closePosition}
            formatPrice={formatPrice}
            formatPnl={formatPnl}
            isMobile={false}
          />
        </div>
      </div>
    )
  }

  // Mobile version (matches screenshot exactly)
  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      <MobileFuturesUI 
        quote={quote}
        cost={cost}
        setCost={setCost}
        handleTrade={handleTrade}
        isLoading={isLoading}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        hideOtherPairs={hideOtherPairs}
        setHideOtherPairs={setHideOtherPairs}
        positions={positions}
        orders={orders}
        closePosition={closePosition}
        formatPrice={formatPrice}
        formatPnl={formatPnl}
        isMobile={true}
        chartExpanded={chartExpanded}
        setChartExpanded={setChartExpanded}
      />
    </div>
  )
}

// Extracted UI component for reuse
function MobileFuturesUI({ 
  quote, cost, setCost, handleTrade, isLoading, activeTab, setActiveTab, 
  hideOtherPairs, setHideOtherPairs, positions, orders, closePosition, 
  formatPrice, formatPnl, isMobile, chartExpanded, setChartExpanded 
}) {
  const containerClass = isMobile 
    ? "flex-1 flex flex-col" 
    : "space-y-6"

  const bgClass = isMobile 
    ? "bg-gray-900 text-white" 
    : "bg-white dark:bg-gray-800 dark:text-white"

  return (
    <div className={containerClass}>
      {/* Header */}
      <div className={`${bgClass} p-4 ${isMobile ? 'border-b border-gray-700' : 'border-b border-gray-200 dark:border-gray-700'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <h1 className="text-lg font-bold">
              {quote?.symbol || 'BELUSDT'}
            </h1>
            <span className="text-red-500 text-sm">-0.81%</span>
          </div>
          <div className="text-sm opacity-70">Perpetual</div>
        </div>
      </div>

      {/* Trading Form */}
      <div className={`${bgClass} p-4`}>
        <div className="space-y-4">
          {/* Cost Input */}
          <div>
            <label className="block text-sm mb-2">Cost</label>
            <div className="relative">
              <input
                type="number"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0.00"
                className={`w-full p-3 rounded ${
                  isMobile 
                    ? 'bg-gray-800 border border-gray-600 text-white' 
                    : 'border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white'
                } focus:ring-2 focus:ring-blue-500 focus:border-transparent`}
              />
              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-sm opacity-70">
                USDT
              </span>
            </div>
          </div>

          {/* Open Long/Short Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => handleTrade('buy')}
              disabled={isLoading || !cost}
              className="bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white py-4 px-6 rounded font-semibold text-lg transition-colors"
            >
              Open Long
              <div className="text-xs opacity-80">Buy</div>
            </button>
            <button
              onClick={() => handleTrade('sell')}
              disabled={isLoading || !cost}
              className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white py-4 px-6 rounded font-semibold text-lg transition-colors"
            >
              Open Short
              <div className="text-xs opacity-80">Sell</div>
            </button>
          </div>

          {/* Max Open / Cost Info */}
          <div className="flex justify-between text-sm opacity-70">
            <div>Max Open</div>
            <div>207 BEL</div>
          </div>
          <div className="flex justify-between text-sm opacity-70">
            <div>Cost</div>
            <div>0.00 USDT</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className={`${bgClass} ${isMobile ? 'border-t border-gray-700' : 'border-t border-gray-200 dark:border-gray-700'}`}>
        <div className="flex items-center justify-between p-4">
          <div className="flex space-x-6">
            <button
              onClick={() => setActiveTab('orders')}
              className={`pb-2 ${
                activeTab === 'orders'
                  ? `border-b-2 ${isMobile ? 'border-yellow-500 text-yellow-500' : 'border-blue-500 text-blue-500'}`
                  : 'opacity-70'
              }`}
            >
              Open Orders ({orders.length})
            </button>
            <button
              onClick={() => setActiveTab('positions')}
              className={`pb-2 ${
                activeTab === 'positions'
                  ? `border-b-2 ${isMobile ? 'border-yellow-500 text-yellow-500' : 'border-blue-500 text-blue-500'}`
                  : 'opacity-70'
              }`}
            >
              Positions ({positions.length})
            </button>
          </div>
          <div className="flex items-center space-x-4">
            <button
              onClick={() => setHideOtherPairs(!hideOtherPairs)}
              className="flex items-center space-x-1 text-sm opacity-70"
            >
              {hideOtherPairs ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>Hide Other Pairs</span>
            </button>
            <button className="text-sm opacity-70">Close All</button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-4">
          {activeTab === 'positions' && (
            <div className="space-y-4">
              {positions.map((position) => (
                <PositionCard
                  key={position.id}
                  position={position}
                  onClose={closePosition}
                  formatPrice={formatPrice}
                  formatPnl={formatPnl}
                  isMobile={isMobile}
                />
              ))}
            </div>
          )}
          
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {orders.map((order) => (
                <OrderCard key={order.id} order={order} isMobile={isMobile} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chart Section */}
      <div className={`${bgClass} ${isMobile ? 'border-t border-gray-700' : 'border-t border-gray-200 dark:border-gray-700'}`}>
        <button
          onClick={() => setChartExpanded?.(!chartExpanded)}
          className="w-full flex items-center justify-between p-4"
        >
          <span className="font-semibold">
            {quote?.symbol || 'BELUSDT'} Perpetual Chart
          </span>
          {chartExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
        </button>
        {chartExpanded && (
          <div className="p-4 h-64 flex items-center justify-center opacity-70">
            Chart would be rendered here
          </div>
        )}
      </div>

      {/* Bottom Navigation (Mobile Only) */}
      {isMobile && (
        <div className="bg-gray-800 border-t border-gray-700 py-2">
          <div className="flex justify-around">
            <NavItem icon={Home} label="Home" />
            <NavItem icon={BarChart3} label="Markets" />
            <NavItem icon={Zap} label="Trades" />
            <NavItem icon={TrendingUp} label="Futures" active />
            <NavItem icon={Wallet} label="Wallets" />
          </div>
        </div>
      )}
    </div>
  )
}

// Position Card Component
function PositionCard({ position, onClose, formatPrice, formatPnl, isMobile }) {
  const bgClass = isMobile 
    ? "bg-gray-800 border border-gray-600" 
    : "bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600"

  return (
    <div className={`${bgClass} rounded p-4 space-y-3`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 bg-green-500 rounded-full"></span>
          <span className="font-semibold">{position.symbol} {position.type}</span>
          <span className="text-xs opacity-70">Isolated {position.leverage}</span>
        </div>
        <button className="text-lg opacity-70">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center space-x-2">
          <span className="text-sm opacity-70">Unrealized PNL (USDT)</span>
          <span className="text-xs opacity-50">ROE</span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-green-500 font-bold">{formatPnl(position.pnl)}</span>
          <span className="text-green-500 font-bold">+ {position.pnlPercent}%</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <div className="opacity-70">Size(BEL)</div>
          <div className="font-medium">{position.size}</div>
        </div>
        <div>
          <div className="opacity-70">Margin (USDT)</div>
          <div className="font-medium">{position.margin}</div>
        </div>
        <div>
          <div className="opacity-70">Risk</div>
          <div className="text-green-500 font-medium">{position.risk}%</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <div className="opacity-70">Entry Price</div>
          <div className="font-medium">{formatPrice(position.entryPrice)}</div>
        </div>
        <div>
          <div className="opacity-70">Mark Price</div>
          <div className="font-medium">{formatPrice(position.markPrice)}</div>
        </div>
        <div>
          <div className="opacity-70">Liq. Price</div>
          <div className="font-medium">{formatPrice(position.liqPrice)}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-2">
        <button className={`py-2 px-3 rounded text-sm ${isMobile ? 'bg-gray-700 text-white' : 'bg-gray-200 dark:bg-gray-600'}`}>
          Adjust Leverage
        </button>
        <button className={`py-2 px-3 rounded text-sm ${isMobile ? 'bg-gray-700 text-white' : 'bg-gray-200 dark:bg-gray-600'}`}>
          Stop Profit & Loss
        </button>
        <button 
          onClick={() => onClose(position.id)}
          className="py-2 px-3 rounded text-sm bg-green-600 text-white"
        >
          Close Position
        </button>
      </div>
    </div>
  )
}

// Order Card Component
function OrderCard({ order, isMobile }) {
  const bgClass = isMobile 
    ? "bg-gray-800 border border-gray-600" 
    : "bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600"

  return (
    <div className={`${bgClass} rounded p-4 space-y-2`}>
      <div className="flex justify-between items-center">
        <span className="font-semibold">{order.symbol}</span>
        <span className={`text-sm px-2 py-1 rounded ${
          order.side === 'buy' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
        }`}>
          {order.side.toUpperCase()}
        </span>
      </div>
      <div className="flex justify-between text-sm opacity-70">
        <span>Amount: ${order.amount}</span>
        <span>Price: ${order.price}</span>
      </div>
    </div>
  )
}

// Navigation Item Component
function NavItem({ icon: Icon, label, active = false }) {
  return (
    <div className={`flex flex-col items-center py-2 px-4 ${active ? 'text-yellow-500' : 'text-gray-400'}`}>
      <Icon className="w-5 h-5 mb-1" />
      <span className="text-xs">{label}</span>
    </div>
  )
}