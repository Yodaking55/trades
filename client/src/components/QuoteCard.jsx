import React, { useState, useEffect } from 'react'
import { TrendingUp, TrendingDown, DollarSign, Activity } from 'lucide-react'
import { useSocket } from '../contexts/SocketContext'

const QuoteCard = ({ quote, onTrade }) => {
  const [currentPrice, setCurrentPrice] = useState(quote?.currentPrice || 100)
  const [priceChange, setPriceChange] = useState(0)
  const [isIncreasing, setIsIncreasing] = useState(true)
  const { socket } = useSocket()

  useEffect(() => {
    if (socket && quote) {
      socket.on('priceUpdate', (data) => {
        if (data.symbol === quote.symbol) {
          const oldPrice = currentPrice
          setCurrentPrice(data.price)
          setPriceChange(((data.price - oldPrice) / oldPrice) * 100)
          setIsIncreasing(data.price > oldPrice)
        }
      })

      return () => {
        socket.off('priceUpdate')
      }
    }
  }, [socket, quote, currentPrice])

  if (!quote) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-3/4 mb-4"></div>
        <div className="h-8 bg-gray-200 rounded w-1/2 mb-2"></div>
        <div className="h-4 bg-gray-200 rounded w-1/4"></div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 hover:shadow-xl transition-shadow duration-200">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {quote.symbol}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {quote.description || quote.content?.substring(0, 50) + '...'}
          </p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold text-gray-900 dark:text-white">
            ${currentPrice.toFixed(2)}
          </div>
          <div className={`flex items-center text-sm ${
            isIncreasing ? 'text-green-600' : 'text-red-600'
          }`}>
            {isIncreasing ? (
              <TrendingUp className="w-4 h-4 mr-1" />
            ) : (
              <TrendingDown className="w-4 h-4 mr-1" />
            )}
            {Math.abs(priceChange).toFixed(2)}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => onTrade(quote, 'buy')}
          className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
        >
          Buy
        </button>
        <button
          onClick={() => onTrade(quote, 'sell')}
          className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
        >
          Sell
        </button>
      </div>

      <div className="mt-4 flex justify-between text-xs text-gray-500 dark:text-gray-400">
        <span>Vol: {Math.floor(Math.random() * 1000 + 100)}K</span>
        <span>24h: {(Math.random() * 10 - 5).toFixed(2)}%</span>
      </div>
    </div>
  )
}

export default QuoteCard