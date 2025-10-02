import React, { useState } from 'react'
import SpotTrading from './SpotTrading'
import FuturesTrading from './FuturesTrading'
import ForexTrading from './ForexTrading'
import AITrading from './AITrading'
import BotTrading from './BotTrading'
import TradingViewChart from './TradingViewChart'
import { useWallet } from '../contexts/WalletContext'

export default function TradingInterface({ quote, onOrderPlaced }) {
  const [tradingMode, setTradingMode] = useState('spot')
  const [selectedTimeframe, setSelectedTimeframe] = useState('1m')
  const [selectedForexPair, setSelectedForexPair] = useState('EUR/USD')
  const { getCurrentWallet } = useWallet()
  const wallet = getCurrentWallet()

  const timeframes = ['1m', '5m', '15m', '30m', '1h', '4h', '1d']

  // Get display symbol based on trading mode
  const getDisplaySymbol = () => {
    if (tradingMode === 'forex') return selectedForexPair
    return quote?.symbol || 'BTC/USDT'
  }

  // Handle forex pair changes from ForexTrading component
  const handleForexPairChange = (pair) => {
    setSelectedForexPair(pair)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Professional Chart Section */}
      <div className="bg-white rounded-lg shadow-lg p-4">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">{getDisplaySymbol()} Live Chart</h3>
          <div className="flex space-x-2">
            {timeframes.map(tf => (
              <button
                key={tf}
                onClick={() => setSelectedTimeframe(tf)}
                className={`px-3 py-1 text-sm rounded ${
                  selectedTimeframe === tf 
                    ? 'bg-blue-500 text-white' 
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
        
        {quote && (
          <TradingViewChart 
            quote={quote} 
            timeframe={selectedTimeframe}
            height={400}
            tradingMode={tradingMode}
          />
        )}
      </div>

      {/* Trading Panel Section */}
      <div className="bg-white rounded-lg shadow-lg p-4">
        <h2 className="text-xl font-bold mb-4">Trade {getDisplaySymbol()}</h2>

        <div className="flex space-x-2 mb-6">
          <button 
            onClick={() => setTradingMode('spot')}
            className={`px-4 py-2 rounded-md font-medium ${
              tradingMode === 'spot' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Spot
          </button>
          <button 
            onClick={() => setTradingMode('futures')}
            className={`px-4 py-2 rounded-md font-medium ${
              tradingMode === 'futures' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Futures
          </button>
          <button 
            onClick={() => setTradingMode('forex')}
            className={`px-4 py-2 rounded-md font-medium ${
              tradingMode === 'forex' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Forex
          </button>
          <button 
            onClick={() => setTradingMode('ai')}
            className={`px-4 py-2 rounded-md font-medium ${
              tradingMode === 'ai' 
                ? 'bg-gradient-to-r from-purple-600 to-purple-700 text-white shadow-lg' 
                : 'bg-gradient-to-r from-purple-50 to-purple-100 text-purple-700 hover:from-purple-100 hover:to-purple-200 border border-purple-200'
            }`}
          >
            🤖 AI Trading
          </button>
          <button 
            onClick={() => setTradingMode('bot')}
            className={`px-4 py-2 rounded-md font-medium ${
              tradingMode === 'bot' 
                ? 'bg-blue-500 text-white' 
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Simple Bot
          </button>
        </div>

        {tradingMode === 'spot' && <SpotTrading quote={quote} wallet={wallet} onOrderPlaced={onOrderPlaced} />}
        {tradingMode === 'futures' && <FuturesTrading quote={quote} wallet={wallet} onOrderPlaced={onOrderPlaced} />}
        {tradingMode === 'forex' && <ForexTrading quote={quote} wallet={wallet} onOrderPlaced={onOrderPlaced} onForexPairChange={handleForexPairChange} />}
        {tradingMode === 'ai' && <AITrading quote={quote} wallet={wallet} onOrderPlaced={onOrderPlaced} />}
        {tradingMode === 'bot' && <BotTrading />}
      </div>
    </div>
  )
}
