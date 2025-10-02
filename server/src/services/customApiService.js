const axios = require('axios');
const WebSocket = require('ws');

class CustomApiService {
  constructor() {
    // Configure your custom API base URL - Self-hosted aggregator endpoints
    this.baseURL = process.env.CUSTOM_API_URL || 'http://localhost:3000';
    this.wsURL = process.env.CUSTOM_WS_URL || 'http://localhost:3000';
    
    //console.log(`🔗 Using Custom API: ${this.baseURL}`);
    //console.log(`🔌 Using Custom WebSocket: ${this.wsURL}`);
    
    this.priceCache = new Map();
    this.subscribers = new Map();
    this.wsConnections = new Map();
    this.isInitialized = false;
    this.reconnectTimeouts = new Map();
    
    // Symbol mappings (your API uses Binance format)
    this.supportedSymbols = [
      'BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 
      'ADAUSDT', 'XRPUSDT', 'DOGEUSDT', 'AVAXUSDT', 
      'DOTUSDT', 'MATICUSDT'
    ];
    
    //console.log('🚀 Custom API Service initialized - Aggregating Bybit, OKX, MEXC data');
  }

  // Convert QuoteTrader format to your API format
  convertSymbol(symbol) {
    return symbol.replace('/', ''); // BTC/USDT -> BTCUSDT
  }

  // Convert your API format back to QuoteTrader format
  parseSymbol(apiSymbol) {
    if (apiSymbol.endsWith('USDT')) {
      const base = apiSymbol.slice(0, -4);
      return `${base}/USDT`;
    }
    return apiSymbol;
  }

  async initialize() {
    if (this.isInitialized) return;
    
    //console.log('🔗 Initializing real-time data sources...');
    
    try {
      // Initialize price cache with current prices from real sources
      await this.fetchAllSpotPrices();
      await this.fetchAllFuturesPrices();
      
      // Start real-time order book streaming
      this.startOrderBookStreaming();
      
      this.isInitialized = true;
      //console.log('✅ Real-time data sources fully initialized');
    } catch (error) {
      console.error('❌ Failed to initialize data sources:', error.message);
      //console.log('⚠️ Falling back to simulated data mode');
    }
  }

  // Fetch all spot prices from your custom API
  async fetchAllSpotPrices() {
    try {
      // Use YOUR bulk endpoint: GET /api/v3/ticker/price
      const response = await axios.get(`${this.baseURL}/api/v3/ticker/price`, {
        timeout: 10000
      });

      const prices = response.data;
      const now = Date.now();
      
      prices.forEach(ticker => {
        const symbol = this.parseSymbol(ticker.symbol);
        const priceData = {
          symbol,
          price: parseFloat(ticker.price),
          timestamp: now,
          market: 'spot'
        };
        
        this.priceCache.set(`${symbol}_SPOT`, priceData);
        this.notifySubscribers(symbol, 'spot', priceData);
      });
      
      //console.log(`📊 SPOT: Updated ${prices.length} prices from Custom API`);
      return prices;
    } catch (error) {
      console.error('❌ Custom API spot prices failed:', error.message);
      return [];
    }
  }

  // Fetch all futures prices using YOUR bulk endpoint
  async fetchAllFuturesPrices() {
    try {
      // Use YOUR bulk endpoint: GET /fapi/v1/ticker/price
      const response = await axios.get(`${this.baseURL}/fapi/v1/ticker/price`, {
        timeout: 10000
      });

      const prices = response.data;
      const now = Date.now();
      
      prices.forEach(ticker => {
        const symbol = this.parseSymbol(ticker.symbol);
        const priceData = {
          symbol,
          price: parseFloat(ticker.price),
          timestamp: now,
          market: 'futures'
        };
        
        this.priceCache.set(`${symbol}_FUTURES`, priceData);
        this.notifySubscribers(symbol, 'futures', priceData);
      });
      
      //console.log(`⚡ FUTURES: Updated ${prices.length} prices from Custom API`);
      return prices;
    } catch (error) {
      console.error('❌ Custom API futures prices failed:', error.message);
      return [];
    }
  }

  // Get spot price for a specific symbol using YOUR API format
  async getSpotPrice(symbol) {
    const cacheKey = `${symbol}_SPOT`;
    const cached = this.priceCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < 30000) {
      return cached.price;
    }
    
    try {
      const apiSymbol = this.convertSymbol(symbol);
      // Use YOUR exact endpoint format: /api/v3/ticker/price/BTCUSDT
      const response = await axios.get(`${this.baseURL}/api/v3/ticker/price/${apiSymbol}`, {
        timeout: 5000
      });
      
      const price = parseFloat(response.data.price);
      const priceData = {
        symbol,
        price,
        timestamp: Date.now(),
        market: 'spot'
      };
      
      this.priceCache.set(cacheKey, priceData);
      return price;
    } catch (error) {
      console.error(`❌ Failed to get spot price for ${symbol}:`, error.message);
      return cached?.price || null;
    }
  }

  // Get futures price for a specific symbol using YOUR API format
  async getFuturesPrice(symbol) {
    const cacheKey = `${symbol}_FUTURES`;
    const cached = this.priceCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < 30000) {
      return cached.price;
    }
    
    try {
      const apiSymbol = this.convertSymbol(symbol);
      // Use YOUR exact endpoint format: /fapi/v1/ticker/price/ETHUSDT
      const response = await axios.get(`${this.baseURL}/fapi/v1/ticker/price/${apiSymbol}`, {
        timeout: 5000
      });
      
      const price = parseFloat(response.data.price);
      const priceData = {
        symbol,
        price,
        timestamp: Date.now(),
        market: 'futures'
      };
      
      this.priceCache.set(cacheKey, priceData);
      return price;
    } catch (error) {
      console.error(`❌ Failed to get futures price for ${symbol}:`, error.message);
      return cached?.price || null;
    }
  }

  // Fetch candlestick data (Klines) from your custom API
  async fetchKlineData(symbol, interval, market = 'spot', limit = 1000) {
    try {
      const apiSymbol = this.convertSymbol(symbol);
      const endpoint = market === 'futures' ? '/fapi/v1/klines' : '/api/v3/klines';
      
      const response = await axios.get(`${this.baseURL}${endpoint}`, {
        params: {
          symbol: apiSymbol,
          interval,
          limit: Math.min(limit, 1000) // Your API supports max 1000
        },
        timeout: 15000
      });
      
      // Convert Binance format to QuoteTrader format
      const candles = response.data.map(kline => ({
        time: kline[0], // Open time
        open: parseFloat(kline[1]),
        high: parseFloat(kline[2]),
        low: parseFloat(kline[3]),
        close: parseFloat(kline[4]),
        volume: parseFloat(kline[5])
      }));
      
      //console.log(`📊 ${market.toUpperCase()}: Fetched ${candles.length} candles for ${symbol} (${interval}) from Custom API`);
      return candles;
    } catch (error) {
      console.error(`❌ Custom API ${market} klines failed for ${symbol}:`, error.message);
      return [];
    }
  }

  // Get order book depth from your custom API
  async getDepth(symbol, market = 'spot', limit = 50) {
    try {
      const apiSymbol = this.convertSymbol(symbol);
      const endpoint = market === 'futures' ? '/fapi/v1/depth' : '/api/v3/depth';
      
      const response = await axios.get(`${this.baseURL}${endpoint}`, {
        params: {
          symbol: apiSymbol,
          limit: Math.min(limit, 5000) // Your API supports max 5000
        },
        timeout: 5000
      });
      
      return response.data; // Already in Binance format
    } catch (error) {
      console.error(`❌ Failed to get ${market} depth for ${symbol}:`, error.message);
      return { bids: [], asks: [], lastUpdateId: 0 };
    }
  }

  // Initialize WebSocket connections using YOUR subscribeSpot/subscribeFutures methods
  initializeWebSocketConnections() {
    if (!this.wsURL) {
      //console.log('⚠️ WebSocket URL not configured, skipping real-time connections');
      return;
    }

    try {
      //console.log('🔌 Connecting to Custom API WebSocket...');
      const ws = new WebSocket(this.wsURL);
      
      ws.on('open', () => {
        //console.log('✅ Custom API WebSocket connected');
        
        // Subscribe to ALL symbol updates using YOUR API methods
        this.supportedSymbols.forEach(symbol => {
          const qtSymbol = this.parseSymbol(symbol); // Convert to BTC/USDT format
          
          // Use YOUR subscribeSpot method
          ws.send(JSON.stringify({
            method: 'subscribeSpot',
            symbol: qtSymbol
          }));
          
          // Use YOUR subscribeFutures method
          ws.send(JSON.stringify({
            method: 'subscribeFutures',
            symbol: qtSymbol
          }));
        });
        
        //console.log(`📡 Subscribed to ${this.supportedSymbols.length} symbols (spot + futures)`);
      });
      
      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleWebSocketMessage(message);
        } catch (error) {
          console.error('❌ WebSocket message parse error:', error.message);
        }
      });
      
      ws.on('close', () => {
        //console.log('🔌 Custom API WebSocket disconnected, reconnecting...');
        setTimeout(() => this.initializeWebSocketConnections(), 5000);
      });
      
      ws.on('error', (error) => {
        console.error('❌ Custom API WebSocket error:', error.message);
      });
      
      this.wsConnections.set('main', ws);
    } catch (error) {
      console.error('❌ Failed to initialize WebSocket:', error.message);
    }
  }

  // Handle Socket.io hub messages with multiple event types
  handleWebSocketMessage(message) {
    switch (message.e) {
      case 'trade':
        this.handleTradeEvent(message);
        break;
      case 'price':
        this.handlePriceEvent(message);
        break;
      case 'depth':
        this.handleDepthEvent(message);
        break;
      case 'kline':
        this.handleKlineEvent(message);
        break;
      case 'manipulation':
        this.handleManipulationEvent(message);
        break;
      default:
        //console.log(`📡 Unknown event type: ${message.e}`);
    }
  }

  // Handle trade events: { e: "trade", s: "BTCUSDT", p: "67123.50", T: 169999999 }
  handleTradeEvent(message) {
    if (message.s && message.p) {
      const symbol = this.parseSymbol(message.s);
      const price = parseFloat(message.p);
      const timestamp = message.T || Date.now();
      
      const priceData = {
        symbol,
        price,
        timestamp,
        market: message.market || 'spot' // Your API can specify market type
      };
      
      this.priceCache.set(`${symbol}_${priceData.market.toUpperCase()}`, priceData);
      this.notifySubscribers(symbol, priceData.market, priceData);
      
      //console.log(`📈 ${priceData.market}: ${symbol} = $${price}`);
    }
  }

  // Handle price broadcast events
  handlePriceEvent(message) {
    if (message.s && message.p) {
      const symbol = this.parseSymbol(message.s);
      const price = parseFloat(message.p);
      const market = message.market || 'spot';
      
      const priceData = {
        symbol,
        price,
        timestamp: Date.now(),
        market
      };
      
      this.priceCache.set(`${symbol}_${market.toUpperCase()}`, priceData);
      this.notifySubscribers(symbol, market, priceData);
    }
  }

  // Handle order book depth updates
  handleDepthEvent(message) {
    if (message.s) {
      const symbol = this.parseSymbol(message.s);
      const market = message.market || 'spot';
      const depthData = {
        symbol,
        market,
        bids: message.bids || [],
        asks: message.asks || [],
        lastUpdateId: message.u || Date.now()
      };
      
      // Notify depth subscribers
      this.notifySubscribers(symbol, market, depthData);
      //console.log(`📊 Depth update emitted for ${symbol} ${market}`);
    }
  }

  // Handle kline (candlestick) updates
  handleKlineEvent(message) {
    if (message.s && message.k) {
      const symbol = this.parseSymbol(message.s);
      //console.log(`🕯️ Kline update for ${symbol}`);
      // Handle real-time candlestick updates
    }
  }

  // Handle price manipulation events
  handleManipulationEvent(message) {
    //console.log(`🎛️ Manipulation event:`, message);
    // Notify about price manipulation changes for testing scenarios
  }

  // Subscribe to price updates
  subscribe(symbol, market = 'spot', callback) {
    const key = `${symbol}_${market}`;
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set());
    }
    this.subscribers.get(key).add(callback);
  }

  // Unsubscribe from price updates
  unsubscribe(symbol, market = 'spot', callback) {
    const key = `${symbol}_${market}`;
    const symbolSubscribers = this.subscribers.get(key);
    if (symbolSubscribers) {
      symbolSubscribers.delete(callback);
    }
  }

  // Notify subscribers of price changes
  notifySubscribers(symbol, market, priceData) {
    const key = `${symbol}_${market}`;
    const symbolSubscribers = this.subscribers.get(key);
    if (symbolSubscribers) {
      symbolSubscribers.forEach(callback => {
        try {
          callback(priceData);
        } catch (error) {
          console.error('❌ Subscriber callback error:', error.message);
        }
      });
    }
  }

  // Get all cached prices
  getAllPrices() {
    const prices = {};
    for (const [key, data] of this.priceCache.entries()) {
      if (key.endsWith('_SPOT')) {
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
      if (key.endsWith('_FUTURES')) {
        const symbol = key.replace('_FUTURES', '');
        prices[symbol] = data;
      }
    }
    return prices;
  }

  // Health check
  isHealthy() {
    return this.isInitialized && this.priceCache.size > 0;
  }

  // === SUPER ADMIN PRICE MANIPULATION FEATURES ===
  
  // Get current manipulation settings
  async getManipulationSettings() {
    try {
      const response = await axios.get(`${this.baseURL}/admin/manipulation`, {
        timeout: 5000
      });
      return response.data;
    } catch (error) {
      console.error('❌ Failed to get manipulation settings:', error.message);
      return null;
    }
  }

  // Configure price manipulation
  async setManipulation(settings) {
    try {
      const response = await axios.post(`${this.baseURL}/admin/manipulation`, settings, {
        timeout: 5000
      });
      //console.log(`🎛️ Price manipulation configured:`, settings);
      return response.data;
    } catch (error) {
      console.error('❌ Failed to set manipulation:', error.message);
      return null;
    }
  }

  // Trigger a quick price spike for testing
  async triggerSpike(spikePercent, durationSec) {
    try {
      const response = await axios.post(`${this.baseURL}/admin/spike`, {
        percent: spikePercent,
        durationSec: durationSec
      }, {
        timeout: 5000
      });
      //console.log(`⚡ Price spike triggered: ${spikePercent}% for ${durationSec}s`);
      return response.data;
    } catch (error) {
      console.error('❌ Failed to trigger spike:', error.message);
      return null;
    }
  }

  // Start real-time order book streaming
  startOrderBookStreaming() {
    const symbols = this.supportedSymbols;
    const markets = ['spot', 'futures'];
    
    symbols.forEach(apiSymbol => {
      const qtSymbol = this.parseSymbol(apiSymbol);
      
      markets.forEach(market => {
        const streamKey = `${qtSymbol}_${market}_depth`;
        
        // Poll every 500ms for real-time updates
        const interval = setInterval(async () => {
          try {
            const depth = await this.getDepth(qtSymbol, market, 20);
            
            if (depth && depth.bids && depth.asks) {
              // Notify subscribers with fresh order book data
              this.notifySubscribers(qtSymbol, market, {
                ...depth,
                symbol: qtSymbol,
                market
              });
            }
          } catch (error) {
            console.error(`❌ Order book streaming error for ${qtSymbol} ${market}:`, error.message);
          }
        }, 500);
        
        this.reconnectTimeouts.set(streamKey, interval);
      });
    });
    
    //console.log(`📊 Started real-time order book streaming for ${symbols.length} symbols`);
  }

  // Get service status
  getStatus() {
    return {
      initialized: this.isInitialized,
      baseURL: this.baseURL,
      cachedPrices: this.priceCache.size,
      wsConnections: this.wsConnections.size,
      lastUpdate: Math.max(...Array.from(this.priceCache.values()).map(p => p.timestamp)) || 0,
      features: ['spot_prices', 'futures_prices', 'klines', 'depth', 'price_manipulation', 'spike_testing']
    };
  }

  // Cleanup method
  cleanup() {
    //console.log('🧹 Cleaning up Custom API Service...');
    
    // Close WebSocket connections
    for (const [key, ws] of this.wsConnections.entries()) {
      ws.close();
    }
    this.wsConnections.clear();
    
    // Clear caches and subscribers
    this.priceCache.clear();
    this.subscribers.clear();
    
    this.isInitialized = false;
  }
}

// Singleton instance
const customApiService = new CustomApiService();

module.exports = customApiService;