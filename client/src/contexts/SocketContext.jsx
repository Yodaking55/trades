import React, { createContext, useContext, useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from './AuthContext'
import { toast } from 'sonner'

const SocketContext = createContext({})

export const useSocket = () => {
  const context = useContext(SocketContext)
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider')
  }
  return context
}

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [spotPrices, setSpotPrices] = useState({})
  const [futuresPrices, setFuturesPrices] = useState({})
  const [forexPrices, setForexPrices] = useState({})
  const { user, isAuthenticated } = useAuth()

  useEffect(() => {
    // Create socket connection for all users (authenticated for trading, unauthenticated for price data)
    const token = isAuthenticated ? localStorage.getItem('accessToken') : null;
    const newSocket = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      path: '/socket.io',
      auth: {
        token: token // Will be null for unauthenticated users, which backend handles
      }
    })

    newSocket.on('connect', () => {
      console.log('✅ Socket connected:', newSocket.id, isAuthenticated ? '(Authenticated)' : '(Price Data Only)')
      setIsConnected(true)
      
      // Join popular crypto trading pairs for price updates  
      newSocket.emit('join_trading_room', 'BTC/USDT')
      newSocket.emit('join_trading_room', 'ETH/USDT')
      newSocket.emit('join_trading_room', 'BNB/USDT')
      newSocket.emit('join_trading_room', 'SOL/USDT')
      
      // Join forex pairs for forex market data
      newSocket.emit('join_forex_room', 'EUR/USD')
      newSocket.emit('join_forex_room', 'GBP/USD')
      newSocket.emit('join_forex_room', 'JPY/USD')
      
      console.log('🚀 Joined trading rooms for major pairs', isAuthenticated ? '(Full Access)' : '(Price Updates Only)')
    })

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected')
      setIsConnected(false)
    })

    // Listen for SPOT price updates
    newSocket.on('spot_price_update', (priceData) => {
      console.log(`📊 SPOT Price update: ${priceData.symbol} = $${priceData.price}`)
      setSpotPrices(prev => ({
        ...prev,
        [priceData.symbol]: priceData
      }))
    })

    // Listen for FUTURES price updates
    newSocket.on('futures_price_update', (priceData) => {
      console.log(`⚡ FUTURES Price update: ${priceData.symbol} = $${priceData.price} (spot: $${priceData.spotPrice})`)
      setFuturesPrices(prev => ({
        ...prev,
        [priceData.symbol]: priceData
      }))
    })

    // Listen for FOREX price updates (if needed in future)
    newSocket.on('forex_price_update', (priceData) => {
      console.log(`🏦 FOREX Price update: ${priceData.symbol} = ${priceData.rate}`)
      setForexPrices(prev => ({
        ...prev,
        [priceData.symbol]: priceData
      }))
    })

    // Only listen to trading events for authenticated users
    if (isAuthenticated) {
      // Listen for order updates
      newSocket.on('order_created', (order) => {
        console.log('Order created:', order)
      })

      newSocket.on('order_filled', (order) => {
        console.log('Order filled:', order)
      })

      newSocket.on('order_cancelled', (order) => {
        console.log('Order cancelled:', order)
      })

      // Listen for balance updates
      newSocket.on('balance_update', (balanceData) => {
        console.log('Balance update received:', balanceData)
        window.dispatchEvent(new CustomEvent('walletBalanceUpdate', { 
          detail: balanceData 
        }))
      })

      // Listen for trade notifications
      newSocket.on('trade_executed', (trade) => {
        console.log('Trade executed:', trade)
      })

      // Listen for real-time position PnL updates
      newSocket.on('position_pnl_update', (positionUpdate) => {
        console.log('📊 Real-time position PnL update:', positionUpdate)
        window.dispatchEvent(new CustomEvent('positionPnLUpdate', { 
          detail: positionUpdate 
        }))
      })

      // Listen for funded account approval notifications
      newSocket.on('accountApproved', (notification) => {
        console.log('✅ Funded account approved:', notification)
        toast.success(notification.title, {
          description: notification.message,
          duration: 6000,
          action: {
            label: 'View Dashboard',
            onClick: () => {
              window.location.href = '/dashboard'
            }
          }
        })
        
        window.dispatchEvent(new CustomEvent('walletBalanceUpdate', { 
          detail: { balance: notification.balance }
        }))
      })

      // Listen for funded account rejection notifications  
      newSocket.on('accountRejected', (notification) => {
        console.log('❌ Funded account rejected:', notification)
        toast.error(notification.title, {
          description: notification.message,
          duration: 8000,
          action: {
            label: 'Contact Support',
            onClick: () => {
              window.location.href = '/support'
            }
          }
        })
      })
    }

    setSocket(newSocket)

    return () => {
      console.log('🔌 Cleaning up socket connection')
      newSocket.close()
      setIsConnected(false)
    }
  }, [isAuthenticated])

  const joinTradingRoom = (symbol) => {
    if (socket && isConnected) {
      socket.emit('join_trading_room', symbol)
    }
  }

  const leaveTradingRoom = (symbol) => {
    if (socket && isConnected) {
      socket.emit('leave_trading_room', symbol)
    }
  }

  const getSpotPrice = (symbol) => {
    return spotPrices[symbol] || null
  }

  const getFuturesPrice = (symbol) => {
    return futuresPrices[symbol] || null
  }

  const getForexPrice = (symbol) => {
    return forexPrices[symbol] || null
  }

  const getPrice = (symbol, market = 'spot') => {
    switch (market) {
      case 'spot':
        return spotPrices[symbol] || null
      case 'futures':
        return futuresPrices[symbol] || null
      case 'forex':
        return forexPrices[symbol] || null
      default:
        return spotPrices[symbol] || null
    }
  }

  const getAllPrices = (market = 'all') => {
    switch (market) {
      case 'spot':
        return spotPrices
      case 'futures':
        return futuresPrices
      case 'forex':
        return forexPrices
      case 'all':
      default:
        return { spot: spotPrices, futures: futuresPrices, forex: forexPrices }
    }
  }

  const subscribeToPrice = (symbol, callback) => {
    if (socket) {
      socket.on(`price_${symbol}`, callback)
      
      return () => {
        socket.off(`price_${symbol}`, callback)
      }
    }
  }

  const value = {
    socket,
    isConnected,
    spotPrices,
    futuresPrices,
    forexPrices,
    joinTradingRoom,
    leaveTradingRoom,
    getPrice,
    getSpotPrice,
    getFuturesPrice,
    getForexPrice,
    getAllPrices,
    subscribeToPrice
  }

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  )
}