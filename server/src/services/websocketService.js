const WebSocket = require('ws');
const customApiService = require('./customApiService'); // UNIFIED CUSTOM API

// DEPRECATED: Replaced with customApiService  
// const spotApiService = require('./spotApiService');
// const futuresApiService = require('./futuresApiService');

class WebSocketService {
  constructor() {
    this.subscribers = new Map();
    this.priceCache = new Map();
    this.isConnected = false;
    
    // Use unified custom API instead of multiple exchanges
    this.supportedSymbols = [
      'BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 
      'ADA/USDT', 'XRP/USDT', 'DOGE/USDT', 'AVAX/USDT', 
      'DOT/USDT', 'MATIC/USDT'
    ];

    console.log('🚀 Unified Custom API WebSocket service initialized');
  }

  // Initialize connection to Custom API WebSocket
  async initializeConnections() {
    console.log('🔌 Connecting to Custom Aggregated API WebSocket...');
    
    try {
      // Initialize the custom API service first
      await customApiService.initialize();
      
      // Subscribe to price updates from custom API
      this.supportedSymbols.forEach(symbol => {
        // Subscribe to both spot and futures prices
        customApiService.subscribe(symbol, 'spot', (priceData) => {
          this.handlePriceUpdate(symbol, 'spot', priceData);
        });
        
        customApiService.subscribe(symbol, 'futures', (priceData) => {
          this.handlePriceUpdate(symbol, 'futures', priceData);
        });
      });
      
      this.isConnected = true;
      console.log('✅ Custom API WebSocket connections established');
      
      // Start periodic price fetching as backup
      this.startPriceFallback();
      
    } catch (error) {
      console.error('❌ Failed to connect to Custom API WebSocket:', error.message);
      this.isConnected = false;
    }
  }

  // Handle price updates from Custom API
  handlePriceUpdate(symbol, market, priceData) {
    const cacheKey = `${symbol}_${market.toUpperCase()}`;
    this.priceCache.set(cacheKey, priceData);
    
    // Notify subscribers
    this.notifySubscribers(symbol, market, priceData);
    
    console.log(`💰 ${market.toUpperCase()}: ${symbol} = $${priceData.price}`);
  }

  // Start periodic price fetching as backup
  startPriceFallback() {
    console.log('🔄 Starting price fallback mechanism...');
    
    setInterval(async () => {
      if (!this.isConnected) {
        try {
          // Fetch latest prices as fallback
          await customApiService.fetchAllSpotPrices();
          await customApiService.fetchAllFuturesPrices();
        } catch (error) {
          console.error('❌ Price fallback failed:', error.message);
        }
      }
    }, 30000); // Every 30 seconds
  }

  // Subscribe to price updates for a symbol
  subscribe(symbol, callback) {
    if (!this.subscribers.has(symbol)) {
      this.subscribers.set(symbol, new Set());
    }
    this.subscribers.get(symbol).add(callback);
  }

  // Unsubscribe from price updates
  unsubscribe(symbol, callback) {
    const symbolSubscribers = this.subscribers.get(symbol);
    if (symbolSubscribers) {
      symbolSubscribers.delete(callback);
    }
  }

  // Notify subscribers of price changes
  notifySubscribers(symbol, market, priceData) {
    const symbolSubscribers = this.subscribers.get(symbol);
    if (symbolSubscribers) {
      symbolSubscribers.forEach(callback => {
        try {
          callback(symbol, market, priceData);
        } catch (error) {
          console.error('❌ Subscriber callback error:', error.message);
        }
      });
    }
  }

  // Get cached price
  getPrice(symbol, market = 'spot') {
    const cacheKey = `${symbol}_${market.toUpperCase()}`;
    return this.priceCache.get(cacheKey);
  }

  // Get all cached prices
  getAllPrices() {
    const prices = {};
    for (const [key, data] of this.priceCache.entries()) {
      if (!key.includes('_FUTURES')) {
        const symbol = key.replace('_SPOT', '');
        prices[symbol] = data;
      }
    }
    return prices;
  }

  // Get all cached futures prices
  getAllFuturesPrices() {
    const prices = {};
    for (const [key, data] of this.priceCache.entries()) {
      if (key.includes('_FUTURES')) {
        const symbol = key.replace('_FUTURES', '');
        prices[symbol] = data;
      }
    }
    return prices;
  }

  // LEGACY METHODS - Keeping for backward compatibility but routing to custom API
  
  // Connect to spot WebSocket - now routes to custom API
  connectSpotWebSocket(symbol, provider = 'custom_api') {
    console.log(`🔄 Legacy connectSpotWebSocket called for ${symbol} - routing to Custom API`);
    // Route to custom API subscription instead
    customApiService.subscribe(symbol, 'spot', (priceData) => {
      this.handlePriceUpdate(symbol, 'spot', priceData);
    });
  }

  // Connect to futures WebSocket - now routes to custom API  
  connectFuturesWebSocket(symbol, provider = 'custom_api') {
    console.log(`🔄 Legacy connectFuturesWebSocket called for ${symbol} - routing to Custom API`);
    // Route to custom API subscription instead
    customApiService.subscribe(symbol, 'futures', (priceData) => {
      this.handlePriceUpdate(symbol, 'futures', priceData);
    });
  }

  // Legacy method kept for compatibility
  _legacyConnectSpotWebSocket(symbol, provider = 'custom_api') {
    const connectionKey = `spot_${symbol}_${provider}`;
    
    // Clean up existing connection
    if (this.spotConnections && this.spotConnections.has(connectionKey)) {
      const existingWs = this.spotConnections.get(connectionKey);
      if (existingWs.readyState === WebSocket.OPEN) {
        existingWs.close();
      }
    }

    try {
      let ws;
      
      // All providers now use Custom API - no legacy exchange connections
      console.log(`✅ Using Custom API for ${symbol} spot prices`);
      return customApiService.subscribe(symbol, 'spot', (priceData) => {
        this.handlePriceUpdate(symbol, 'spot', priceData);
      });
      
      if (ws) {
        this.spotConnections.set(connectionKey, ws);
        console.log(`🔌 SPOT: Connected to ${provider} WebSocket for ${symbol}`);
      }
      
    } catch (error) {
      console.error(`❌ SPOT: Failed to connect to ${provider} WebSocket for ${symbol}:`, error.message);
      this.handleSpotConnectionFailure(symbol, provider);
    }
  }

  // Connect to futures WebSocket with fallback
  connectFuturesWebSocket(symbol, provider = this.currentFuturesProvider) {
    const connectionKey = `futures_${symbol}_${provider}`;
    
    // Clean up existing connection
    if (this.futuresConnections.has(connectionKey)) {
      const existingWs = this.futuresConnections.get(connectionKey);
      if (existingWs.readyState === WebSocket.OPEN) {
        existingWs.close();
      }
    }

    try {
      let ws;
      
      // All providers now use Custom API - no legacy exchange connections
      console.log(`✅ Using Custom API for ${symbol} futures prices`);
      return customApiService.subscribe(symbol, 'futures', (priceData) => {
        this.handlePriceUpdate(symbol, 'futures', priceData);
      });
      
      if (ws) {
        this.futuresConnections.set(connectionKey, ws);
        console.log(`⚡ FUTURES: Connected to ${provider} WebSocket for ${symbol}`);
      }
      
    } catch (error) {
      console.error(`❌ FUTURES: Failed to connect to ${provider} WebSocket for ${symbol}:`, error.message);
      this.handleFuturesConnectionFailure(symbol, provider);
    }
  }

  // REMOVED: All legacy exchange WebSocket connections - Using custom API only

  // Bybit spot WebSocket connection
  connectBybitSpot(symbol) {
    const ws = new WebSocket(this.spotWebSocketUrls.bybit);
    const bybitSymbol = this.symbolMappings.bybit[symbol];
    
    ws.on('open', () => {
      console.log(`🔌 Bybit spot WebSocket opened for ${symbol}`);
      
      // Subscribe to high-frequency trade stream AND ticker for maximum real-time data
      const subscribeMsg = {
        op: 'subscribe',
        args: [`publicTrade.${bybitSymbol}`, `tickers.${bybitSymbol}`]
      };
      
      ws.send(JSON.stringify(subscribeMsg));
    });
    
    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        
        // Handle high-frequency trade data for 100% real-time movement
        if (message.topic && message.topic.includes('publicTrade') && message.data) {
          const trades = Array.isArray(message.data) ? message.data : [message.data];
          trades.forEach(trade => {
            if (trade.s === bybitSymbol && trade.p) {
              const priceData = {
                symbol,
                price: parseFloat(trade.p),
                volume: parseFloat(trade.v || 0),
                timestamp: parseInt(trade.T || Date.now()),
                lastUpdate: Date.now(),
                source: 'bybit_websocket_spot_trade',
                market: 'spot',
                tradeId: trade.i,
                side: trade.S // Buy/Sell side
              };
              
              this.updatePrice(symbol, priceData);
            }
          });
        }
        
        // Fallback to ticker data if no trade data
        else if (message.topic && message.topic.includes('tickers') && message.data) {
          const ticker = message.data;
          if (ticker.symbol === bybitSymbol && ticker.lastPrice) {
            const priceData = {
              symbol,
              price: parseFloat(ticker.lastPrice),
              volume: parseFloat(ticker.volume24h || 0),
              lastUpdate: Date.now(),
              source: 'bybit_websocket_spot_ticker',
              market: 'spot'
            };
            
            this.updatePrice(symbol, priceData);
          }
        }
      } catch (error) {
        console.error(`❌ Bybit spot WebSocket message error for ${symbol}:`, error.message);
      }
    });
    
    ws.on('error', (error) => {
      console.error(`❌ Bybit spot WebSocket error for ${symbol}:`, error.message);
      this.handleSpotConnectionFailure(symbol, 'bybit');
    });
    
    ws.on('close', () => {
      console.log(`🔌 Bybit spot WebSocket closed for ${symbol}`);
      this.scheduleSpotReconnect(symbol, 'bybit', 5000);
    });
    
    return ws;
  }

  // Bybit futures WebSocket connection
  connectBybitFutures(symbol) {
    const ws = new WebSocket(this.futuresWebSocketUrls.bybit);
    const bybitSymbol = this.symbolMappings.bybit[symbol];
    
    ws.on('open', () => {
      console.log(`⚡ Bybit futures WebSocket opened for ${symbol}`);
      
      // Subscribe to high-frequency trade stream AND ticker for maximum real-time data
      const subscribeMsg = {
        op: 'subscribe',
        args: [`publicTrade.${bybitSymbol}`, `tickers.${bybitSymbol}`]
      };
      
      ws.send(JSON.stringify(subscribeMsg));
    });
    
    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        
        // Handle high-frequency trade data for 100% real-time movement
        if (message.topic && message.topic.includes('publicTrade') && message.data) {
          const trades = Array.isArray(message.data) ? message.data : [message.data];
          trades.forEach(trade => {
            if (trade.s === bybitSymbol && trade.p) {
              const priceData = {
                symbol,
                price: parseFloat(trade.p),
                volume: parseFloat(trade.v || 0),
                timestamp: parseInt(trade.T || Date.now()),
                lastUpdate: Date.now(),
                source: 'bybit_websocket_futures_trade',
                market: 'futures',
                tradeId: trade.i,
                side: trade.S // Buy/Sell side
              };
              
              this.updatePrice(`${symbol}_FUTURES`, priceData);
            }
          });
        }
        
        // Fallback to ticker data if no trade data
        else if (message.topic && message.topic.includes('tickers') && message.data) {
          const ticker = message.data;
          if (ticker.symbol === bybitSymbol && ticker.lastPrice) {
            const priceData = {
              symbol,
              price: parseFloat(ticker.lastPrice),
              volume: parseFloat(ticker.volume24h || 0),
              lastUpdate: Date.now(),
              source: 'bybit_websocket_futures_ticker',
              market: 'futures'
            };
            
            this.updatePrice(`${symbol}_FUTURES`, priceData);
          }
        }
      } catch (error) {
        console.error(`❌ Bybit futures WebSocket message error for ${symbol}:`, error.message);
      }
    });
    
    ws.on('error', (error) => {
      console.error(`❌ Bybit futures WebSocket error for ${symbol}:`, error.message);
      this.handleFuturesConnectionFailure(symbol, 'bybit');
    });
    
    ws.on('close', () => {
      console.log(`⚡ Bybit futures WebSocket closed for ${symbol}`);
      this.scheduleFuturesReconnect(symbol, 'bybit', 5000);
    });
    
    return ws;
  }

  // Handle spot connection failure and try next provider
  handleSpotConnectionFailure(symbol, failedProvider) {
    console.warn(`⚠️ SPOT: ${failedProvider} WebSocket failed for ${symbol}, trying fallback...`);
    
    // All providers now use Custom API - no exchange-specific fallbacks needed
    console.log(`🔄 Using Custom API fallback for ${symbol} spot prices`);
    this.startRestApiFallback(symbol, 'spot');
  }

  // Handle futures connection failure and try next provider
  handleFuturesConnectionFailure(symbol, failedProvider) {
    console.warn(`⚠️ FUTURES: ${failedProvider} WebSocket failed for ${symbol}, trying fallback...`);
    
    // All providers now use Custom API - no exchange-specific fallbacks needed
    console.log(`🔄 Using Custom API fallback for ${symbol} futures prices`);
    this.startRestApiFallback(symbol, 'futures');
  }

  // Start REST API fallback when WebSockets fail
  startRestApiFallback(symbol, market) {
    const fallbackKey = `${market}_${symbol}`;
    
    // Clear existing fallback
    if (this.fallbackIntervals.has(fallbackKey)) {
      clearInterval(this.fallbackIntervals.get(fallbackKey));
    }
    
    console.log(`🔄 Starting REST API fallback for ${market} ${symbol}`);
    
    const fallbackInterval = setInterval(async () => {
      try {
        if (market === 'spot') {
          const prices = await spotApiService.fetchSpotPrices();
          const priceData = prices.get(symbol);
          
          if (priceData) {
            priceData.source = 'rest_api_fallback_spot';
            this.updatePrice(symbol, priceData);
          }
        } else if (market === 'futures') {
          const prices = await futuresApiService.fetchFuturesPrices();
          const priceData = prices.get(symbol);
          
          if (priceData) {
            priceData.source = 'rest_api_fallback_futures';
            this.updatePrice(`${symbol}_FUTURES`, priceData);
          }
        }
      } catch (error) {
        console.error(`❌ REST API fallback failed for ${market} ${symbol}:`, error.message);
      }
    }, 5000); // Update every 5 seconds via REST API
    
    this.fallbackIntervals.set(fallbackKey, fallbackInterval);
  }

  // Schedule reconnection attempt
  scheduleSpotReconnect(symbol, provider, delay) {
    const timeoutKey = `spot_${symbol}_${provider}`;
    
    if (this.reconnectTimeouts.has(timeoutKey)) {
      clearTimeout(this.reconnectTimeouts.get(timeoutKey));
    }
    
    const timeout = setTimeout(() => {
      console.log(`🔄 Attempting to reconnect spot WebSocket for ${symbol} (${provider})`);
      this.connectSpotWebSocket(symbol, provider);
    }, delay);
    
    this.reconnectTimeouts.set(timeoutKey, timeout);
  }

  scheduleFuturesReconnect(symbol, provider, delay) {
    const timeoutKey = `futures_${symbol}_${provider}`;
    
    if (this.reconnectTimeouts.has(timeoutKey)) {
      clearTimeout(this.reconnectTimeouts.get(timeoutKey));
    }
    
    const timeout = setTimeout(() => {
      console.log(`🔄 Attempting to reconnect futures WebSocket for ${symbol} (${provider})`);
      this.connectFuturesWebSocket(symbol, provider);
    }, delay);
    
    this.reconnectTimeouts.set(timeoutKey, timeout);
  }

  // Update price and notify subscribers
  updatePrice(key, priceData) {
    this.priceCache.set(key, priceData);
    this.notifySubscribers(key, priceData);
  }

  // Subscribe to price updates
  subscribe(symbol, callback) {
    if (!this.subscribers.has(symbol)) {
      this.subscribers.set(symbol, new Set());
    }
    this.subscribers.get(symbol).add(callback);
    console.log(`📊 Added WebSocket subscriber for ${symbol}. Total: ${this.subscribers.get(symbol).size}`);
  }

  // Unsubscribe from price updates
  unsubscribe(symbol, callback) {
    const subscribers = this.subscribers.get(symbol);
    if (subscribers) {
      subscribers.delete(callback);
      if (subscribers.size === 0) {
        this.subscribers.delete(symbol);
      }
    }
  }

  // Notify subscribers of price updates
  notifySubscribers(symbol, priceData) {
    const subscribers = this.subscribers.get(symbol);
    if (subscribers && subscribers.size > 0) {
      subscribers.forEach(callback => {
        try {
          callback(priceData);
        } catch (error) {
          console.error(`Error notifying WebSocket subscriber for ${symbol}:`, error);
        }
      });
    }
  }

  // Get current price
  getCurrentPrice(symbol) {
    return this.priceCache.get(symbol);
  }

  // Get current futures price
  getFuturesPrice(symbol) {
    return this.priceCache.get(`${symbol}_FUTURES`);
  }

  // Get all current prices
  getAllPrices() {
    const prices = {};
    for (const [key, data] of this.priceCache.entries()) {
      if (!key.includes('_FUTURES')) {
        prices[key] = data;
      }
    }
    return prices;
  }

  // Get all futures prices
  getAllFuturesPrices() {
    const prices = {};
    for (const [key, data] of this.priceCache.entries()) {
      if (key.includes('_FUTURES')) {
        const symbol = key.replace('_FUTURES', '');
        prices[symbol] = data;
      }
    }
    return prices;
  }

  // Clean shutdown
  shutdown() {
    console.log('🛑 Shutting down WebSocket service...');
    
    // Close all spot connections
    for (const ws of this.spotConnections.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    }
    
    // Close all futures connections
    for (const ws of this.futuresConnections.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    }
    
    // Clear all timeouts
    for (const timeout of this.reconnectTimeouts.values()) {
      clearTimeout(timeout);
    }
    
    // Clear all intervals
    for (const interval of this.fallbackIntervals.values()) {
      clearInterval(interval);
    }
    
    console.log('✅ WebSocket service shutdown complete');
  }
}

module.exports = new WebSocketService();