const Quote = require('../models/Quote');
const Order = require('../models/Order');
const Trade = require('../models/Trade');
const Position = require('../models/Position');

// Store connected users and their rooms
const connectedUsers = new Map();
const priceSubscriptions = new Map();

// Global map to track intervals per symbol to prevent unbounded growth
const symbolIntervals = new Map();

// Real-time price simulation
let priceIntervals = new Map();

const jwt = require('jsonwebtoken');

// CUSTOM API SERVICE - Replaces all legacy exchange APIs
const customApiService = require('../services/customApiService');
const forexService = require('../services/forexService');

const socketHandlers = (io) => {
  // Add JWT authentication middleware for Socket.IO (optional for price data)
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (token) {
        // If token provided, verify it for trading operations
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.userId;
        socket.user = decoded;
        socket.authenticated = true;
        console.log(`✅ Authenticated socket connection: ${socket.id} (User: ${decoded.userId})`);
      } else {
        // Allow unauthenticated connections for public price data (like Binance)
        socket.userId = null;
        socket.user = null;
        socket.authenticated = false;
        console.log(`🌐 Unauthenticated socket connection for price data: ${socket.id}`);
      }
      
      next();
    } catch (error) {
      console.error('Socket authentication error:', error);
      // Still allow connection for price data, just mark as unauthenticated
      socket.userId = null;
      socket.user = null;
      socket.authenticated = false;
      console.log(`⚠️ Token verification failed, allowing price-only access: ${socket.id}`);
      next();
    }
  });

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.id} (Auth: ${socket.authenticated}, User: ${socket.userId})`);
    
    // Setup connection data
    const connectionData = { 
      userId: socket.userId, 
      rooms: [], 
      authenticated: socket.authenticated 
    };
    
    if (socket.authenticated) {
      // Auto-join authenticated user to their personal room
      const userRoom = `user_${socket.userId}`;
      socket.join(userRoom);
      connectionData.rooms.push(userRoom);
      console.log(`User ${socket.userId} auto-joined room: ${userRoom}`);
      
      // Auto-join admin users to admin rooms for live updates
      if (socket.user && (socket.user.role === 'super_admin' || socket.user.role === 'sub_admin')) {
        const adminRoom = 'admin_updates';
        socket.join(adminRoom);
        connectionData.rooms.push(adminRoom);
        console.log(`Admin ${socket.userId} joined admin updates room`);
        
        // Join organization-specific room for sub-admins
        if (socket.user.role === 'sub_admin' && socket.user.orgId) {
          const orgRoom = `org_${socket.user.orgId}`;
          socket.join(orgRoom);
          connectionData.rooms.push(orgRoom);
          console.log(`Sub-admin ${socket.userId} joined org room: ${orgRoom}`);
        }
      }
    }
    
    connectedUsers.set(socket.id, connectionData);

    // Handle trading room subscriptions
    socket.on('join_trading_room', (symbol) => {
      // Validate symbol against whitelist FIRST to prevent DoS attacks
      const validSymbols = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 'ADA/USDT', 'XRP/USDT', 'DOGE/USDT', 'AVAX/USDT'];
      if (!validSymbols.includes(symbol)) {
        console.log(`⚠️ Invalid symbol ${symbol} rejected before room join`);
        return;
      }
      
      const tradingRoom = `trading_${symbol}`;
      socket.join(tradingRoom);
      
      const userData = connectedUsers.get(socket.id) || { rooms: [] };
      userData.rooms = [...(userData.rooms || []), tradingRoom];
      connectedUsers.set(socket.id, userData);
      
      console.log(`Socket ${socket.id} joined trading room: ${tradingRoom}`);
      
      // Subscribe to alternative price service (CoinGecko/simulation) for SPOT prices
      const cryptoSymbol = symbol; // e.g., 'BTC/USDT'
      customApiService.subscribe(cryptoSymbol, 'spot', async (priceData) => {
        // Emit SPOT price update to trading room
        io.to(tradingRoom).emit('spot_price_update', {
          symbol: cryptoSymbol,
          price: priceData.price,
          change24h: priceData.change24h,
          timestamp: priceData.lastUpdate,
          source: priceData.source,
          market: 'spot'
        });
        
        // Calculate and emit real-time position PnL updates
        await streamPositionUpdates(io, cryptoSymbol, priceData.price, tradingRoom);
      });
      
      // Subscribe to futures prices using custom API service
      customApiService.subscribe(cryptoSymbol, 'futures', async (futuresData) => {
        if (futuresData) {
          io.to(tradingRoom).emit('futures_price_update', {
            symbol: cryptoSymbol,
            price: futuresData.price,
            spotPrice: futuresData.spotPrice || futuresData.price, // fallback if no separate spot price
            basis: futuresData.basis || 0,
            fundingRate: futuresData.fundingRate || 0,
            timestamp: futuresData.lastUpdate,
            market: 'futures'
          });
        }
      });
      
      // Subscribe to forex prices (every 15 seconds from forexService) 
      // ONLY emit forex prices for ACTUAL forex pairs, not crypto symbols
      const emitForexPrice = () => {
        // Convert crypto symbol to potential forex symbol
        const forexSymbol = cryptoSymbol.replace('/USDT', '/USD');
        
        // CRITICAL FIX: Only emit forex prices for REAL forex pairs
        // BTC/USD, ETH/USD are NOT forex pairs - they're crypto pairs!
        if (forexService.isValidPair(forexSymbol)) {
          const forexData = forexService.getRate(forexSymbol);
          if (forexData) {
            io.to(tradingRoom).emit('forex_price_update', {
              symbol: forexSymbol,
              price: forexData.rate,
              rate: forexData.rate,
              timestamp: forexData.timestamp,
              market: 'forex'
            });
            console.log(`💱 Forex price emitted for REAL forex pair ${forexSymbol}: $${forexData.rate}`);
          }
        } else {
          // Skip crypto symbols that aren't real forex pairs
          console.log(`⏭️ Skipping forex emission for crypto symbol ${forexSymbol} (not a real forex pair)`);
        }
      };
      
      // Track intervals per symbol to prevent unbounded growth (security fix)
      if (!symbolIntervals.has(cryptoSymbol)) {
        symbolIntervals.set(cryptoSymbol, []);
        
        // Emit forex prices immediately and set up managed interval
        emitForexPrice();
        
        // Note: Futures prices are now handled by customApiService subscription above
        const forexInterval = setInterval(emitForexPrice, 15000);
        
        symbolIntervals.get(cryptoSymbol).push(forexInterval);
        console.log(`✅ Started managed forex price interval for ${cryptoSymbol}`);
      }
      
      // Start Binance WebSocket stream for real-time candle updates
      // Using customApiService for real-time price streams
    });

    socket.on('leave_trading_room', (symbol) => {
      const tradingRoom = `trading_${symbol}`;
      socket.leave(tradingRoom);
      
      const userData = connectedUsers.get(socket.id);
      if (userData) {
        userData.rooms = userData.rooms.filter(room => room !== tradingRoom);
        connectedUsers.set(socket.id, userData);
      }
      
      console.log(`Socket ${socket.id} left trading room: ${tradingRoom}`);
      
      // Clean up resources if no one is subscribed
      const roomSize = io.sockets.adapter.rooms.get(tradingRoom)?.size || 0;
      if (roomSize === 0) {
        // Clear intervals for this symbol
        const intervals = symbolIntervals.get(symbol);
        if (intervals) {
          intervals.forEach(interval => clearInterval(interval));
          symbolIntervals.delete(symbol);
          console.log(`🧹 Cleaned up intervals for ${symbol}`);
        }
        
        // Unsubscribe from customApiService
        customApiService.unsubscribe(symbol, 'spot');
        console.log(`🧹 Unsubscribed from price service for ${symbol}`);
        
        // Legacy cleanup
        stopPriceUpdates(symbol);
      }
    });

    // Handle price subscriptions
    socket.on('subscribe_price', (symbol) => {
      const subscription = priceSubscriptions.get(symbol) || new Set();
      subscription.add(socket.id);
      priceSubscriptions.set(symbol, subscription);
      
      console.log(`Socket ${socket.id} subscribed to prices for: ${symbol}`);
      
      // Start price updates for this symbol
      // Price updates handled by customApiService WebSocket connections
      
      // Send current price if available
      sendCurrentPrice(socket, symbol);
    });

    socket.on('unsubscribe_price', (symbol) => {
      const subscription = priceSubscriptions.get(symbol);
      if (subscription) {
        subscription.delete(socket.id);
        if (subscription.size === 0) {
          priceSubscriptions.delete(symbol);
          stopPriceUpdates(symbol);
        }
      }
      
      console.log(`Socket ${socket.id} unsubscribed from prices for: ${symbol}`);
    });

    // === ORDER BOOK DEPTH SUBSCRIPTION ===
    
    // Handle order book depth subscription
    socket.on('subscribe', (data) => {
      const { symbol, market } = data;
      
      // Validate symbol and market
      const validSymbols = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 'ADA/USDT', 'XRP/USDT', 'DOGE/USDT', 'AVAX/USDT'];
      const validMarkets = ['spot', 'futures'];
      
      if (!validSymbols.includes(symbol) || !validMarkets.includes(market)) {
        console.log(`⚠️ Invalid subscription request: ${symbol}/${market}`);
        return;
      }
      
      const depthRoom = `depth_${symbol}_${market}`;
      socket.join(depthRoom);
      
      console.log(`📊 Socket ${socket.id} subscribed to depth: ${symbol} ${market}`);
      
      // Subscribe to depth updates from custom API
      const customApiService = require('../services/customApiService');
      customApiService.subscribe(symbol, market, (depthData) => {
        // Emit depth update to all subscribers in this room
        io.to(depthRoom).emit('depth_update', {
          symbol,
          market,
          depth: {
            bids: depthData.bids || [],
            asks: depthData.asks || [], 
            lastUpdateId: depthData.lastUpdateId || Date.now()
          },
          ts: Date.now()
        });
      });
      
      // Send initial depth data
      customApiService.getDepth(symbol, market, 50).then(depth => {
        socket.emit('depth_update', {
          symbol,
          market,
          depth,
          ts: Date.now()
        });
      }).catch(error => {
        console.error(`❌ Failed to get initial depth for ${symbol}/${market}:`, error.message);
      });
    });
    
    // Handle unsubscribe from order book depth
    socket.on('unsubscribe', (data) => {
      const { symbol, market } = data;
      const depthRoom = `depth_${symbol}_${market}`;
      socket.leave(depthRoom);
      // console.log(`📊 Socket ${socket.id} unsubscribed from depth: ${symbol} ${market}`);
    });

    // Handle order events
    socket.on('order_update', (orderData) => {
      const { userId, order } = orderData;
      io.to(`user_${userId}`).emit('order_created', order);
      io.to(`trading_${order.symbol}`).emit('order_book_update', {
        symbol: order.symbol,
        order
      });
    });

    // Handle trade execution events
    socket.on('trade_executed', (tradeData) => {
      const { buyerId, sellerId, trade } = tradeData;
      
      // Notify both parties
      io.to(`user_${buyerId}`).emit('trade_executed', trade);
      io.to(`user_${sellerId}`).emit('trade_executed', trade);
      
      // Notify trading room
      io.to(`trading_${trade.symbol}`).emit('trade_executed', trade);
    });

    // Handle portfolio updates
    socket.on('balance_update', (balanceData) => {
      const { userId, balance } = balanceData;
      io.to(`user_${userId}`).emit('balance_update', balance);
    });

    socket.on('position_update', (positionData) => {
      const { userId, positions } = positionData;
      io.to(`user_${userId}`).emit('position_update', positions);
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      // console.log(`❌ User disconnected: ${socket.id}`);
      
      // Clean up user data
      const userData = connectedUsers.get(socket.id);
      if (userData) {
        // Clean up price subscriptions
        priceSubscriptions.forEach((subscription, symbol) => {
          subscription.delete(socket.id);
          if (subscription.size === 0) {
            priceSubscriptions.delete(symbol);
            stopPriceUpdates(symbol);
          }
        });
      }
      
      connectedUsers.delete(socket.id);
    });
  });
};

// Price update simulation
function startPriceUpdates(symbol, io) {
  if (priceIntervals.has(symbol)) {
    return; // Already running
  }

  // console.log(`🔄 Starting price updates for: ${symbol}`);
  
  const interval = setInterval(async () => {
    try {
      // Generate realistic price updates
      const priceUpdate = await generatePriceUpdate(symbol);
      
      // Emit to trading room
      io.to(`trading_${symbol}`).emit('price_update', priceUpdate);
      
      // Emit to price subscribers
      const subscription = priceSubscriptions.get(symbol);
      if (subscription) {
        subscription.forEach(socketId => {
          io.to(socketId).emit('price_update', priceUpdate);
        });
      }
      
    } catch (error) {
      console.error(`Error updating price for ${symbol}:`, error);
    }
  }, 1000 + Math.random() * 2000); // Random interval between 1-3 seconds

  priceIntervals.set(symbol, interval);
}

function stopPriceUpdates(symbol) {
  const interval = priceIntervals.get(symbol);
  if (interval) {
    clearInterval(interval);
    priceIntervals.delete(symbol);
    // console.log(`⏹️ Stopped price updates for: ${symbol}`);
  }
}

async function generatePriceUpdate(symbol) {
  try {
    // Try to get current price from database
    const quote = await Quote.findOne({ symbol: symbol.toUpperCase() });
    
    if (quote) {
      // Generate realistic price movement (±0.5%)
      const changePercent = (Math.random() - 0.5) * 0.01; // ±0.5%
      const newPrice = quote.currentPrice * (1 + changePercent);
      
      // Update database
      quote.currentPrice = newPrice;
      quote.change24h = quote.change24h + changePercent;
      await quote.save();
      
      return {
        symbol: quote.symbol,
        price: newPrice,
        change24h: quote.change24h,
        volume24h: quote.volume24h,
        timestamp: Date.now()
      };
    } else {
      // Fallback to mock data
      return generateMockPriceUpdate(symbol);
    }
  } catch (error) {
    console.error(`Error generating price update for ${symbol}:`, error);
    return generateMockPriceUpdate(symbol);
  }
}

function generateMockPriceUpdate(symbol) {
  const basePrices = {
    'BTC/USDT': 65000,
    'ETH/USDT': 3500,
    'BNB/USDT': 400,
    'ADA/USDT': 0.5,
    'SOL/USDT': 150,
    'XRP/USDT': 0.6,
    'DOT/USDT': 8,
    'LINK/USDT': 15,
    'UNI/USDT': 8,
    'MATIC/USDT': 0.8
  };

  const basePrice = basePrices[symbol] || 100;
  const changePercent = (Math.random() - 0.5) * 0.02; // ±1%
  const price = basePrice * (1 + changePercent);

  return {
    symbol,
    price,
    change24h: changePercent * 100,
    volume24h: Math.floor(Math.random() * 10000000),
    timestamp: Date.now()
  };
}

async function sendCurrentPrice(socket, symbol) {
  try {
    const quote = await Quote.findOne({ symbol: symbol.toUpperCase() });
    if (quote) {
      socket.emit('price_update', {
        symbol: quote.symbol,
        price: quote.currentPrice,
        change24h: quote.change24h,
        volume24h: quote.volume24h,
        timestamp: Date.now()
      });
    }
  } catch (error) {
    console.error(`Error sending current price for ${symbol}:`, error);
  }
}

// Export handlers and utility functions
module.exports = {
  socketHandlers,
  connectedUsers,
  priceSubscriptions,
  // Helper functions for use in routes
  emitToUser: (io, userId, event, data) => {
    io.to(`user_${userId}`).emit(event, data);
  },
  emitToTradingRoom: (io, symbol, event, data) => {
    io.to(`trading_${symbol}`).emit(event, data);
  },
  emitPriceUpdate: (io, symbol, priceData) => {
    io.to(`trading_${symbol}`).emit('price_update', priceData);
    
    const subscription = priceSubscriptions.get(symbol);
    if (subscription) {
      subscription.forEach(socketId => {
        io.to(socketId).emit('price_update', priceData);
      });
    }
  },
  // Admin live update helpers
  emitToAdmins: (io, event, data) => {
    io.to('admin_updates').emit(event, data);
  },
  emitToOrgAdmins: (io, orgId, event, data) => {
    io.to(`org_${orgId}`).emit(event, data);
  },
  emitAdminAction: (io, action) => {
    // Emit to all admins
    io.to('admin_updates').emit('admin_action', action);
    
    // If action is org-specific, emit to org admins
    if (action.orgId) {
      io.to(`org_${action.orgId}`).emit('org_admin_action', action);
    }
  },
  emitUserActivity: (io, activity) => {
    // Emit user activities to admins for monitoring
    io.to('admin_updates').emit('user_activity', activity);
  },
  emitSystemAlert: (io, alert) => {
    // Emit system alerts to all admins
    io.to('admin_updates').emit('system_alert', alert);
  }
};

// Real-time position PnL streaming function
async function streamPositionUpdates(io, symbol, markPrice, tradingRoom) {
  try {
    // Find all open positions for this symbol across all users
    const positions = await Position.find({
      symbol: symbol,
      status: 'open'
    });

    // Calculate PnL updates for each position
    for (const position of positions) {
      try {
        // Calculate unrealized PnL with new mark price
        const previousUnrealized = position.unrealizedPnlUsd || 0;
        position.computeUnrealized(markPrice);
        const currentUnrealized = position.unrealizedPnlUsd;
        
        // Calculate liquidation price for futures positions
        let liquidationPrice = null;
        if (position.market === 'futures') {
          // Basic liquidation price calculation (simplified)
          const leverage = position.leverage || 1;
          const maintenanceMargin = 0.005; // 0.5% maintenance margin
          const entryPrice = position.avgEntryPrice;
          
          if (position.side === 'long') {
            // Long liquidation = entry * (1 - (1/leverage) + maintenanceMargin)
            liquidationPrice = entryPrice * (1 - (1/leverage) + maintenanceMargin);
          } else {
            // Short liquidation = entry * (1 + (1/leverage) - maintenanceMargin)
            liquidationPrice = entryPrice * (1 + (1/leverage) - maintenanceMargin);
          }
          
          liquidationPrice = Math.max(0, liquidationPrice);
        }
        
        // Create position update data
        const positionUpdate = {
          positionId: position._id,
          symbol: position.symbol,
          side: position.side,
          size: position.size,
          avgEntryPrice: position.avgEntryPrice,
          markPrice: markPrice,
          unrealizedPnl: currentUnrealized,
          unrealizedPnlChange: currentUnrealized - previousUnrealized,
          realizedPnl: position.realizedPnlUsd,
          totalFees: position.totalFees,
          liquidationPrice: liquidationPrice,
          market: position.market,
          timestamp: new Date().toISOString()
        };
        
        // Emit position PnL update to user's personal room (separate from client position_update)
        const userRoom = `user_${position.userId.toString()}`;
        io.to(userRoom).emit('position_pnl_update', positionUpdate);
        
      } catch (positionError) {
        console.warn(`Error updating position PnL for ${position._id}:`, positionError.message);
      }
    }
    
    // Log streaming activity with throttling to prevent memory overflow
    if (positions.length > 0) {
      // Only log every 100th update per symbol to prevent excessive logging
      if (!global.pnlLogCount) global.pnlLogCount = {};
      if (!global.pnlLogCount[symbol]) global.pnlLogCount[symbol] = 0;
      
      global.pnlLogCount[symbol]++;
      
      if (global.pnlLogCount[symbol] % 100 === 0) {
        // console.log(`📊 Streamed PnL updates for ${positions.length} ${symbol} positions at mark price $${markPrice.toFixed(2)} (${global.pnlLogCount[symbol]} total updates)`);
      }
    }
    
  } catch (error) {
    console.error(`Error streaming position updates for ${symbol}:`, error.message);
  }
}