import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useWallet } from '../contexts/WalletContext'
import { TrendingUp, TrendingDown, DollarSign, Activity } from 'lucide-react'
import api from '../services/api'

const DashboardPage = () => {
  const { user } = useAuth()
  const { getCurrentWallet, isFundedMode, activeWallet } = useWallet()
  const navigate = useNavigate()
  const [dashboardStats, setDashboardStats] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  
  const wallet = getCurrentWallet()

  // Fetch dashboard statistics based on active wallet
  useEffect(() => {
    const fetchDashboardStats = async () => {
      try {
        setIsLoading(true)
        const response = await api.get(`/dashboard/stats/${activeWallet}`)
        setDashboardStats(response.data)
      } catch (error) {
        console.error('Failed to fetch dashboard stats:', error)
        // Use fallback data if API fails
        setDashboardStats({
          portfolioValue: 0,
          portfolioChange: '0.0',
          activeTrades: 0,
          activeTradesChange: 0,
          todaysPnL: '0.00',
          pnlChange: '0.0',
          winRate: '0',
          winRateChange: '0.0'
        })
      } finally {
        setIsLoading(false)
      }
    }

    if (activeWallet) {
      fetchDashboardStats()
    }
  }, [activeWallet])

  const handleStartTrading = () => {
    navigate('/trading/spot')
  }

  const handleDepositFunds = () => {
    navigate('/wallet')
  }

  const handleEnableAIBot = () => {
    // TODO: Navigate to AI bot settings when implemented
    alert('AI Bot feature coming soon! This will allow you to enable automated trading with AI strategies.')
  }

  const formatChange = (value) => {
    const num = parseFloat(value)
    return num >= 0 ? `+${value}` : value
  }

  const formatPnL = (value) => {
    const num = parseFloat(value)
    return num >= 0 ? `+$${Math.abs(num).toFixed(2)}` : `-$${Math.abs(num).toFixed(2)}`
  }

  const stats = dashboardStats ? [
    {
      name: 'Portfolio Value',
      value: `$${dashboardStats.portfolioValue.toLocaleString()}`,
      icon: DollarSign,
      change: `${formatChange(dashboardStats.portfolioChange)}%`,
      changeType: parseFloat(dashboardStats.portfolioChange) >= 0 ? 'increase' : 'decrease'
    },
    {
      name: 'Active Trades',
      value: dashboardStats.activeTrades.toString(),
      icon: Activity,
      change: `${formatChange(dashboardStats.activeTradesChange)}`,
      changeType: dashboardStats.activeTradesChange >= 0 ? 'increase' : 'decrease'
    },
    {
      name: 'Today\'s P&L',
      value: formatPnL(dashboardStats.todaysPnL),
      icon: TrendingUp,
      change: `${formatChange(dashboardStats.pnlChange)}%`,
      changeType: parseFloat(dashboardStats.pnlChange) >= 0 ? 'increase' : 'decrease'
    },
    {
      name: 'Win Rate',
      value: `${dashboardStats.winRate}%`,
      icon: TrendingDown,
      change: `${formatChange(dashboardStats.winRateChange)}%`,
      changeType: parseFloat(dashboardStats.winRateChange) >= 0 ? 'increase' : 'decrease'
    }
  ] : []

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Welcome back, {user?.email}!
        </h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Here's what's happening with your {isFundedMode ? 'funded' : 'live'} portfolio today.
        </p>
      </div>

      {/* Demo Mode Banner */}
      {isFundedMode && (
        <div className="mb-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4 dark:bg-yellow-900/20 dark:border-yellow-800">
          <div className="flex">
            <div className="flex-shrink-0">
              <Activity className="h-5 w-5 text-yellow-400" />
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                Funded Mode Active
              </h3>
              <div className="mt-1 text-sm text-yellow-700 dark:text-yellow-300">
                <p>
                  You're currently using funded practice trading with 10k USDT. Switch to live trading when you're ready!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {isLoading ? (
          // Loading skeleton
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="animate-pulse">
                  <div className="flex items-center">
                    <div className="w-6 h-6 bg-gray-300 rounded"></div>
                    <div className="ml-5 w-0 flex-1">
                      <div className="h-4 bg-gray-300 rounded w-3/4 mb-2"></div>
                      <div className="h-6 bg-gray-300 rounded w-1/2"></div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                <div className="h-4 bg-gray-300 rounded w-1/3"></div>
              </div>
            </div>
          ))
        ) : (
          stats.map((stat) => (
            <div
              key={stat.name}
              className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg"
            >
              <div className="p-5">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <stat.icon className="h-6 w-6 text-gray-400" />
                </div>
                <div className="ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">
                      {stat.name}
                    </dt>
                    <dd className="text-lg font-medium text-gray-900 dark:text-white">
                      {stat.value}
                    </dd>
                  </dl>
                </div>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
              <div className="text-sm">
                <span
                  className={`font-medium ${
                    stat.changeType === 'increase'
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {stat.change}
                </span>
                <span className="text-gray-500 dark:text-gray-400"> from yesterday</span>
              </div>
            </div>
          </div>
          ))
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Activity */}
        <div className="bg-white dark:bg-gray-800 shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white">
              Quick Actions
            </h3>
            <div className="mt-5 space-y-3">
              <button 
                onClick={handleStartTrading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-3 rounded-lg font-medium transition-colors"
              >
                Start Trading
              </button>
              <button 
                onClick={handleDepositFunds}
                className="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-3 rounded-lg font-medium transition-colors"
              >
                Deposit Funds
              </button>
              <button 
                onClick={handleEnableAIBot}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white px-4 py-3 rounded-lg font-medium transition-colors"
              >
                Enable AI Bot
              </button>
            </div>
          </div>
        </div>

        {/* Top Performers */}
        <div className="bg-white dark:bg-gray-800 shadow rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white">
              Top Performers
            </h3>
            <div className="mt-5 space-y-3">
              {[
                { symbol: 'ELON001', price: '$123.45', change: '+12.3%', positive: true },
                { symbol: 'GATES001', price: '$98.76', change: '+8.7%', positive: true },
                { symbol: 'BTC/USDT', price: '$67,890', change: '+5.2%', positive: true }
              ].map((item) => (
                <div key={item.symbol} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-medium text-gray-900 dark:text-white">{item.symbol}</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400 ml-2">{item.price}</span>
                  </div>
                  <span className={`text-sm font-medium ${
                    item.positive ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {item.change}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default DashboardPage