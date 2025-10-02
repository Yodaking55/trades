import React, { useState, useEffect } from 'react'
import { TrendingUp, TrendingDown, DollarSign, AlertTriangle, Eye, X, XCircle } from 'lucide-react'
import api from '../services/api'
import { toast } from 'sonner'

export default function PositionsDisplay({ market = 'all', onClose }) {
  const [positions, setPositions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Fetch positions from API
  const fetchPositions = async () => {
    try {
      setLoading(true)
      const params = market !== 'all' ? { market } : {}
      const response = await api.get('/trading/positions', { params })
      
      if (response.data.success) {
        setPositions(response.data.positions || [])
      }
    } catch (err) {
      console.error('Error fetching positions:', err)
      setError(err.response?.data?.message || 'Failed to fetch positions')
    } finally {
      setLoading(false)
    }
  }

  // Close position function
  const closePosition = async (positionId, symbol) => {
    try {
      setLoading(true)
      console.log(`🔄 Closing position: ${positionId} (${symbol})`)
      const response = await api.post(`/trading/positions/${positionId}/close`)
      
      if (response.data.success) {
        // Handle backend field name safely (realizedPnlUsd vs realizedPnl)
        const pnl = Number(response.data.realizedPnlUsd ?? response.data.realizedPnl ?? 0)
        toast.success(`Position ${symbol} closed successfully! Realized P&L: $${pnl.toFixed(2)}`)
        // Remove closed position from state immediately using MongoDB _id
        setPositions(prev => prev.filter(p => p.id !== positionId && p._id !== positionId))
      } else {
        toast.error(response.data.message || 'Failed to close position')
      }
    } catch (err) {
      console.error('❌ Error closing position:', err)
      console.error('❌ Response:', err.response?.data)
      toast.error(err.response?.data?.message || 'Failed to close position')
    } finally {
      setLoading(false)
    }
  }

  // Listen for real-time position PnL updates
  useEffect(() => {
    const handlePositionUpdate = (event) => {
      const positionUpdate = event.detail
      console.log('📊 Position PnL update received:', positionUpdate)
      
      // Update the specific position with new PnL data
      setPositions(prev => prev.map(position => {
        if (position.id === positionUpdate.positionId || 
            (position.symbol === positionUpdate.symbol && position.market === positionUpdate.market)) {
          return {
            ...position,
            unrealizedPnlUsd: positionUpdate.unrealizedPnl,
            liquidationPrice: positionUpdate.liquidationPrice,
            currentPrice: positionUpdate.currentPrice
          }
        }
        return position
      }))
    }

    // Listen for position PnL updates
    window.addEventListener('positionPnLUpdate', handlePositionUpdate)
    
    // Initial fetch
    fetchPositions()
    
    // Auto-refresh positions every 30 seconds
    const interval = setInterval(fetchPositions, 30000)
    
    return () => {
      window.removeEventListener('positionPnLUpdate', handlePositionUpdate)
      clearInterval(interval)
    }
  }, [market])

  if (loading) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
        <div className="text-center text-red-500">
          <AlertTriangle className="w-8 h-8 mx-auto mb-2" />
          <p>{error}</p>
          <button 
            onClick={fetchPositions}
            className="mt-2 text-blue-600 hover:text-blue-800 text-sm"
          >
            Try Again
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Eye className="w-5 h-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            Open Positions ({positions.length})
          </h3>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Positions List */}
      <div className="p-4">
        {positions.length === 0 ? (
          <div className="text-center text-gray-500 dark:text-gray-400 py-8">
            <DollarSign className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No open positions</p>
            <p className="text-sm mt-1">Start trading to see your positions here</p>
          </div>
        ) : (
          <div className="space-y-4">
            {positions.map((position, index) => {
              const pnl = position.unrealizedPnlUsd || 0
              const pnlPercent = position.size && position.avgEntryPrice ? 
                ((pnl / (Math.abs(position.size) * position.avgEntryPrice)) * 100) : 0
              const isProfit = pnl >= 0

              return (
                <div key={position.id || index} className="border dark:border-gray-700 rounded-lg p-4">
                  {/* Position Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-gray-900 dark:text-white">
                          {position.symbol || position.forexPair}
                        </span>
                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                          position.side === 'long' || position.side === 'buy' 
                            ? 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400'
                            : 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400'
                        }`}>
                          {position.side?.toUpperCase() || 'UNKNOWN'}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400 uppercase">
                          {position.market}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className={`flex items-center gap-1 ${isProfit ? 'text-green-600' : 'text-red-600'}`}>
                          {isProfit ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                          <span className="font-semibold">
                            ${Math.abs(pnl).toFixed(2)} ({pnlPercent.toFixed(2)}%)
                          </span>
                        </div>
                      </div>
                      {/* Close Position Button */}
                      <button
                        onClick={() => closePosition(position.id || position._id, position.symbol || position.forexPair)}
                        disabled={loading}
                        className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                        title="Close Position"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Position Details */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="text-gray-500 dark:text-gray-400 block">Size</span>
                      <span className="font-medium text-gray-900 dark:text-white">
                        {Math.abs(position.size || 0).toFixed(6)}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 dark:text-gray-400 block">Entry Price</span>
                      <span className="font-medium text-gray-900 dark:text-white">
                        ${(position.avgEntryPrice || 0).toFixed(4)}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 dark:text-gray-400 block">Mark Price</span>
                      <span className="font-medium text-gray-900 dark:text-white">
                        ${(position.currentPrice || 0).toFixed(4)}
                      </span>
                    </div>
                    {position.market === 'futures' && (
                      <div>
                        <span className="text-gray-500 dark:text-gray-400 block">Liquidation</span>
                        <span className="font-medium text-red-600">
                          ${(position.liquidationPrice || 0).toFixed(4)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Leverage for futures */}
                  {position.market === 'futures' && position.leverage && (
                    <div className="mt-3 inline-block">
                      <span className="text-xs bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400 px-2 py-1 rounded">
                        {position.leverage}x Leverage
                      </span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Auto-refresh indicator */}
      <div className="px-4 pb-4">
        <div className="text-xs text-gray-500 dark:text-gray-400 text-center">
          <span className="inline-block w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></span>
          Live updates enabled
        </div>
      </div>
    </div>
  )
}