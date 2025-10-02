import React, { useState, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import QuoteCard from '../components/QuoteCard'
import TradingViewChart from '../components/TradingViewChart'
import TradingInterface from '../components/TradingInterface'
import { useSocket } from '../contexts/SocketContext'
import api from '../services/api'
import { toast } from 'sonner'

const TradingPage = () => {
  const [quotes, setQuotes] = useState([])
  const [selectedQuote, setSelectedQuote] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const { socket } = useSocket()

  // Fetch quotes
  useEffect(() => {
    const fetchQuotes = async () => {
      try {
        const response = await api.get('/trading/quotes')
        const quotesData = Array.isArray(response.data) ? response.data : response.data?.quotes || []
        setQuotes(quotesData)
        if (quotesData.length > 0) {
          setSelectedQuote(quotesData[0])
        }
      } catch (error) {
        console.error('Failed to fetch quotes:', error)
        toast.error('Failed to load quotes')
        // Set empty array as fallback
        setQuotes([])
      } finally {
        setIsLoading(false)
      }
    }

    fetchQuotes()
  }, [])

  // Socket listeners for real-time updates
  useEffect(() => {
    if (socket) {
      socket.on('priceUpdate', (data) => {
        setQuotes(prev => prev.map(quote => 
          quote.symbol === data.symbol 
            ? { ...quote, currentPrice: data.price }
            : quote
        ))
      })

      return () => {
        socket.off('priceUpdate')
      }
    }
  }, [socket])

  const handleTradeClick = (quote, action) => {
    setSelectedQuote(quote)
    toast.info(`${action.toUpperCase()} ${quote.symbol} - Use the trading panel on the right`)
  }

  const handleOrderPlaced = (order) => {
    toast.success('Order placed successfully!')
    // Refresh quotes or update UI as needed
  }

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="bg-gray-200 rounded-lg h-48"></div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Live Trading
        </h1>
        <div className="flex items-center space-x-2">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          <span className="text-sm text-gray-600 dark:text-gray-400">Live Market</span>
        </div>
      </div>
      
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Quotes Grid */}
        <div className="xl:col-span-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            {quotes.map(quote => (
              <QuoteCard
                key={quote._id}
                quote={quote}
                onTrade={handleTradeClick}
              />
            ))}
          </div>

          {/* Trading Chart */}
          {selectedQuote && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-4">
              <TradingViewChart quote={selectedQuote} timeframe="1h" height={400} />
            </div>
          )}
        </div>

        {/* Trading Interface */}
        <div className="xl:col-span-1">
          {selectedQuote ? (
            <TradingInterface
              quote={selectedQuote}
              onOrderPlaced={handleOrderPlaced}
            />
          ) : (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Select a Quote to Trade
              </h3>
              <p className="text-gray-600 dark:text-gray-400">
                Click on any quote card to start trading
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default TradingPage