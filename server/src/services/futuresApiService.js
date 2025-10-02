const axios = require('axios');

class FuturesApiService {
  constructor() {
    this.currentProvider = 'bybit';
    this.providers = ['bybit', 'okx', 'coingecko'];
    this.providerIndex = 0;
    this.lastSuccessfulCall = Date.now();
    this.failureCount = new Map();
    this.rateLimitResetTime = new Map();
    this.lastDataTime = new Map(); // Track last data received per symbol
    this.dataTimeoutMs = 10000; // 10 seconds timeout before switching
    this.priceBuffer = new Map(); // Buffer for handling out-of-order updates
    this.chartDataCache = new Map(); // Cache last known good chart data
    this.providerBackoff = new Map(); // Exponential backoff for failed providers
    
    // Comprehensive symbol mappings for different futures providers
    this.symbolMappings = {
      bybit: {
        'BTC/USDT': 'BTCUSDT',
        'ETH/USDT': 'ETHUSDT',
        'BNB/USDT': 'BNBUSDT',
        'SOL/USDT': 'SOLUSDT',
        'ADA/USDT': 'ADAUSDT',
        'XRP/USDT': 'XRPUSDT',
        'DOGE/USDT': 'DOGEUSDT',
        'AVAX/USDT': 'AVAXUSDT',
        'DOT/USDT': 'DOTUSDT',
        'MATIC/USDT': 'MATICUSDT'
      },
      okx: {
        'BTC/USDT': 'BTC-USDT-SWAP',
        'ETH/USDT': 'ETH-USDT-SWAP',
        'BNB/USDT': 'BNB-USDT-SWAP',
        'SOL/USDT': 'SOL-USDT-SWAP',
        'ADA/USDT': 'ADA-USDT-SWAP',
        'XRP/USDT': 'XRP-USDT-SWAP',
        'DOGE/USDT': 'DOGE-USDT-SWAP',
        'AVAX/USDT': 'AVAX-USDT-SWAP',
        'DOT/USDT': 'DOT-USDT-SWAP',
        'MATIC/USDT': 'MATIC-USDT-SWAP'
      },
      coingecko: {
        'BTC/USDT': 'bitcoin',
        'ETH/USDT': 'ethereum',
        'BNB/USDT': 'binancecoin',
        'SOL/USDT': 'solana', 
        'ADA/USDT': 'cardano',
        'XRP/USDT': 'ripple',
        'DOGE/USDT': 'dogecoin',
        'AVAX/USDT': 'avalanche-2',
        'DOT/USDT': 'polkadot',
        'MATIC/USDT': 'matic-network'
      }
    };

    // Initialize data timeout monitoring
    this.startDataTimeoutMonitoring();
    
    console.log('🚀 Futures API Service initialized with BYBIT-FIRST fallback + timing logic');
  }

  // Monitor data freshness and auto-switch providers on timeout
  startDataTimeoutMonitoring() {
    setInterval(() => {
      const now = Date.now();
      
      for (const [symbol, lastTime] of this.lastDataTime.entries()) {
        if (now - lastTime > this.dataTimeoutMs) {
          console.warn(`⏰ FUTURES: No data for ${symbol} in ${this.dataTimeoutMs}ms, switching provider`);
          this.switchProvider(`timeout_${symbol}`);
          this.lastDataTime.delete(symbol); // Reset timeout for this symbol
          break; // Only switch once per interval
        }
      }
    }, 1000); // Check every second
  }

  // Update data timestamp for timeout monitoring
  updateDataTimestamp(symbol) {
    this.lastDataTime.set(symbol, Date.now());
  }

  // Handle out-of-order updates with timestamp buffering
  bufferPriceUpdate(symbol, priceData) {
    const symbolBuffer = this.priceBuffer.get(symbol) || [];
    
    // Add new data with server timestamp for ordering
    symbolBuffer.push({
      ...priceData,
      serverTime: Date.now(),
      originalTime: priceData.lastUpdate
    });
    
    // Sort by timestamp (most recent first)
    symbolBuffer.sort((a, b) => b.serverTime - a.serverTime);
    
    // Keep only last 5 updates to prevent memory bloat
    if (symbolBuffer.length > 5) {
      symbolBuffer.splice(5);
    }
    
    this.priceBuffer.set(symbol, symbolBuffer);
    
    // Return the most recent (properly ordered) price
    return symbolBuffer[0];
  }

  // Get the symbol for current provider
  getProviderSymbol(symbol, provider = this.currentProvider) {
    return this.symbolMappings[provider]?.[symbol] || symbol;
  }

  // Switch to next provider when current one fails
  switchProvider(reason = 'unknown') {
    const oldProvider = this.currentProvider;
    this.providerIndex = (this.providerIndex + 1) % this.providers.length;
    this.currentProvider = this.providers[this.providerIndex];
    
    console.log(`🔄 FUTURES API: Switching from ${oldProvider} to ${this.currentProvider} (${reason})`);
    
    // Reset failure count for new provider
    if (!this.failureCount.has(this.currentProvider)) {
      this.failureCount.set(this.currentProvider, 0);
    }
  }

  // Check if provider should be skipped due to rate limits
  shouldSkipProvider(provider) {
    const resetTime = this.rateLimitResetTime.get(provider);
    if (resetTime && Date.now() < resetTime) {
      return true;
    }
    return false;
  }

  // Handle rate limit response
  handleRateLimit(provider, retryAfter = 60) {
    const resetTime = Date.now() + (retryAfter * 1000);
    this.rateLimitResetTime.set(provider, resetTime);
    console.log(`⏰ FUTURES API: ${provider} rate limited, retry after ${retryAfter}s`);
  }

  // Fetch futures prices with automatic fallback
  async fetchFuturesPrices() {
    const symbols = Object.keys(this.symbolMappings.bybit);
    const results = new Map();

    for (let attempt = 0; attempt < this.providers.length; attempt++) {
      // Skip if current provider is rate limited
      if (this.shouldSkipProvider(this.currentProvider)) {
        this.switchProvider('rate_limited');
        continue;
      }

      try {
        console.log(`📊 FUTURES: Fetching prices from ${this.currentProvider.toUpperCase()} API`);
        
        let prices;
        switch (this.currentProvider) {
          case 'bybit':
            prices = await this.fetchBybitFuturesPrices(symbols);
            break;
          case 'okx':
            prices = await this.fetchOkxFuturesPrices(symbols);
            break;
          case 'coingecko':
            prices = await this.fetchCoinGeckoFuturesPrices(symbols);
            break;
          case 'binance':
            throw new Error('Binance provider disabled - use custom API instead');
            break;
        }

        if (prices && prices.size > 0) {
          console.log(`✅ FUTURES: Successfully fetched ${prices.size} prices from ${this.currentProvider}`);
          this.lastSuccessfulCall = Date.now();
          this.failureCount.set(this.currentProvider, 0);
          
          // Update data timestamps and handle ordering
          const orderedPrices = new Map();
          for (const [symbol, priceData] of prices.entries()) {
            this.updateDataTimestamp(symbol);
            const bufferedPrice = this.bufferPriceUpdate(symbol, priceData);
            orderedPrices.set(symbol, bufferedPrice);
          }
          
          return orderedPrices;
        }

        throw new Error('No futures price data returned');
        
      } catch (error) {
        const failures = this.failureCount.get(this.currentProvider) || 0;
        this.failureCount.set(this.currentProvider, failures + 1);
        
        console.warn(`⚠️ FUTURES: ${this.currentProvider} failed (attempt ${failures + 1}):`, error.message);
        
        // Handle rate limiting
        if (error.response?.status === 429 || error.message.includes('rate limit')) {
          const retryAfter = error.response?.headers['retry-after'] || 60;
          this.handleRateLimit(this.currentProvider, retryAfter);
        }
        
        // Switch to next provider
        if (attempt < this.providers.length - 1) {
          this.switchProvider(error.response?.status || 'error');
        }
      }
    }

    console.error('❌ FUTURES: All providers failed, no price data available');
    return new Map();
  }

  // REMOVED: Binance Futures API - Using custom API only

  // Bybit Futures API (Linear/Derivatives)
  async fetchBybitFuturesPrices(symbols) {
    const prices = new Map();
    const now = Date.now();

    try {
      // Get all linear/derivatives tickers at once
      const response = await axios.get('https://api.bybit.com/v5/market/tickers', {
        params: { category: 'linear' },
        timeout: 10000
      });

      const tickers = response.data.result?.list || [];
      
      for (const symbol of symbols) {
        const bybitSymbol = this.getProviderSymbol(symbol, 'bybit');
        const ticker = tickers.find(t => t.symbol === bybitSymbol);
        
        if (ticker && ticker.lastPrice) {
          prices.set(symbol, {
            symbol,
            price: parseFloat(ticker.lastPrice),
            lastUpdate: now,
            source: 'bybit_futures',
            market: 'futures'
          });
        }
      }
    } catch (error) {
      throw new Error(`Bybit futures API failed: ${error.message}`);
    }

    return prices;
  }

  // OKX Futures API
  async fetchOkxFuturesPrices(symbols) {
    const prices = new Map();
    const now = Date.now();

    for (const symbol of symbols) {
      try {
        const okxSymbol = this.getProviderSymbol(symbol, 'okx');
        const response = await axios.get('https://www.okx.com/api/v5/market/ticker', {
          params: { instId: okxSymbol },
          timeout: 8000
        });

        const ticker = response.data.data?.[0];
        if (ticker && ticker.last) {
          prices.set(symbol, {
            symbol,
            price: parseFloat(ticker.last),
            lastUpdate: now,
            source: 'okx_futures',
            market: 'futures'
          });
        }
      } catch (error) {
        console.warn(`⚠️ FUTURES OKX: Failed for ${symbol}:`, error.message);
      }
    }

    return prices;
  }

  // CoinGecko API (futures price approximation using spot)
  async fetchCoinGeckoFuturesPrices(symbols) {
    const prices = new Map();
    const now = Date.now();

    try {
      const coinIds = symbols.map(s => this.getProviderSymbol(s, 'coingecko')).join(',');
      const response = await axios.get('https://api.coingecko.com/api/v3/simple/price', {
        params: {
          ids: coinIds,
          vs_currencies: 'usd'
        },
        timeout: 10000
      });

      for (const symbol of symbols) {
        const coinId = this.getProviderSymbol(symbol, 'coingecko');
        const priceData = response.data[coinId];
        
        if (priceData && priceData.usd) {
          // Approximate futures price (slightly different from spot)
          const futuresPrice = priceData.usd * (1 + (Math.random() - 0.5) * 0.002); // Small variance
          
          prices.set(symbol, {
            symbol,
            price: futuresPrice,
            lastUpdate: now,
            source: 'coingecko_futures_approx',
            market: 'futures'
          });
        }
      }
    } catch (error) {
      throw new Error(`CoinGecko futures API failed: ${error.message}`);
    }

    return prices;
  }

  // Fetch futures kline/candlestick data with fallback
  async fetchKlineData(symbol, interval = '1m', limit = 100) {
    for (let attempt = 0; attempt < this.providers.length; attempt++) {
      if (this.shouldSkipProvider(this.currentProvider)) {
        this.switchProvider('rate_limited');
        continue;
      }

      try {
        console.log(`📊 FUTURES KLINES: Fetching ${symbol} from ${this.currentProvider.toUpperCase()}`);
        
        let candles;
        switch (this.currentProvider) {
          case 'bybit':
            candles = await this.fetchBybitFuturesKlines(symbol, interval, limit);
            break;
          case 'okx':
            candles = await this.fetchOkxFuturesKlines(symbol, interval, limit);
            break;
          case 'coingecko':
            // CoinGecko doesn't have real futures klines, skip
            throw new Error('CoinGecko does not support futures kline data');
          case 'binance':
            throw new Error('Binance provider disabled - use custom API instead');
            break;
        }

        if (candles && candles.length > 0) {
          console.log(`✅ FUTURES KLINES: Got ${candles.length} candles from ${this.currentProvider}`);
          this.updateDataTimestamp(symbol);
          
          // Ensure candles are properly timestamped and ordered
          const orderedCandles = candles.sort((a, b) => a.time - b.time);
          
          // Cache successful chart data for fallback with stable key
          const cacheKey = `futures_${symbol}_${interval}_${limit}`;
          this.chartDataCache.set(cacheKey, {
            data: orderedCandles,
            timestamp: Date.now(),
            provider: this.currentProvider,
            symbol: symbol,
            interval: interval
          });
          
          return orderedCandles;
        }

        throw new Error('No futures kline data returned');
        
      } catch (error) {
        console.warn(`⚠️ FUTURES KLINES: ${this.currentProvider} failed:`, error.message);
        
        if (error.response?.status === 429) {
          this.handleRateLimit(this.currentProvider);
        }
        
        if (attempt < this.providers.length - 1) {
          this.switchProvider('futures_kline_error');
        }
      }
    }

    // All providers failed - try cached data or generate synthetic fallback
    const cacheKey = `futures_${symbol}_${interval}_${limit}`;
    const cached = this.chartDataCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < 300000) { // 5 minutes cache validity
      console.log(`🔄 FUTURES KLINES: Using cached data for ${symbol} (${interval}) from ${cached.provider}`);
      return this.updateCachedCandles(cached.data, symbol);
    }
    
    // Generate deterministic synthetic fallback data
    console.log(`🔧 FUTURES KLINES: Generating deterministic fallback data for ${symbol} (${interval})`);
    const syntheticData = this.generateSyntheticCandles(symbol, interval, limit);
    
    // Cache the synthetic data too for consistency
    this.chartDataCache.set(cacheKey, {
      data: syntheticData,
      timestamp: Date.now(),
      provider: 'synthetic',
      symbol: symbol,
      interval: interval
    });
    
    return syntheticData;
  }

  // REMOVED: Binance futures klines - Using custom API only

  // Bybit futures klines
  async fetchBybitFuturesKlines(symbol, interval, limit) {
    const bybitSymbol = this.getProviderSymbol(symbol, 'bybit');
    const bybitInterval = this.convertIntervalToBybit(interval);
    
    const response = await axios.get('https://api.bybit.com/v5/market/kline', {
      params: {
        category: 'linear',
        symbol: bybitSymbol,
        interval: bybitInterval,
        limit: limit
      },
      timeout: 15000
    });

    const klines = response.data.result?.list || [];
    return klines.map(kline => ({
      time: Math.floor(parseInt(kline[0]) / 1000),
      open: parseFloat(kline[1]),
      high: parseFloat(kline[2]),
      low: parseFloat(kline[3]),
      close: parseFloat(kline[4]),
      volume: parseFloat(kline[5])
    })).reverse(); // Bybit returns newest first, we want oldest first
  }

  // OKX futures klines
  async fetchOkxFuturesKlines(symbol, interval, limit) {
    const okxSymbol = this.getProviderSymbol(symbol, 'okx');
    const okxInterval = this.convertIntervalToOkx(interval);
    
    const response = await axios.get('https://www.okx.com/api/v5/market/history-candles', {
      params: {
        instId: okxSymbol,
        bar: okxInterval,
        limit: limit
      },
      timeout: 15000
    });

    const klines = response.data.data || [];
    return klines.map(kline => ({
      time: Math.floor(parseInt(kline[0]) / 1000),
      open: parseFloat(kline[1]),
      high: parseFloat(kline[2]),
      low: parseFloat(kline[3]),
      close: parseFloat(kline[4]),
      volume: parseFloat(kline[5])
    })).reverse(); // OKX returns newest first, we want oldest first
  }

  // Convert interval format for Bybit
  convertIntervalToBybit(interval) {
    const mapping = {
      '1m': '1',
      '5m': '5', 
      '15m': '15',
      '30m': '30',
      '1h': '60',
      '4h': '240',
      '1d': 'D'
    };
    return mapping[interval] || '1';
  }

  // Convert interval format for OKX
  convertIntervalToOkx(interval) {
    const mapping = {
      '1m': '1m',
      '5m': '5m', 
      '15m': '15m',
      '30m': '30m',
      '1h': '1H',
      '4h': '4H',
      '1d': '1D'
    };
    return mapping[interval] || '1m';
  }

  // Update cached candles with current price data
  updateCachedCandles(cachedData, symbol) {
    // Get latest price for this symbol
    const latestPrice = this.priceBuffer.get(symbol);
    if (latestPrice && cachedData.length > 0) {
      // Update the last candle with current price
      const lastCandle = cachedData[cachedData.length - 1];
      const now = Math.floor(Date.now() / 1000);
      
      // Create a new updated candle
      const updatedCandle = {
        ...lastCandle,
        close: latestPrice,
        high: Math.max(lastCandle.high, latestPrice),
        low: Math.min(lastCandle.low, latestPrice),
        time: now
      };
      
      // Return updated data with the new candle
      return [...cachedData.slice(0, -1), updatedCandle];
    }
    
    return cachedData;
  }

  // Seeded random number generator for consistent data
  seededRandom(seed) {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
  }

  // Generate deterministic synthetic candles based on symbol and time
  generateSyntheticCandles(symbol, interval, limit) {
    const basePrice = this.getSyntheticBasePrice(symbol);
    const intervalMs = this.getIntervalMs(interval);
    const now = Date.now();
    
    // Round to nearest hour for consistency across reloads
    const baseTime = Math.floor(now / 3600000) * 3600000;
    const candles = [];
    
    console.log(`🔧 Generating ${limit} deterministic candles for ${symbol} at $${basePrice.toFixed(2)}`);
    
    for (let i = limit - 1; i >= 0; i--) {
      const time = Math.floor((baseTime - (i * intervalMs)) / 1000);
      
      // Create deterministic seed from symbol + time + interval
      const seed = this.hashString(symbol + interval + time.toString());
      
      const volatility = (this.seededRandom(seed) * 0.02) - 0.01; // ±1% movement
      const price = basePrice * (1 + volatility);
      
      const open = price;
      const close = price * (1 + ((this.seededRandom(seed + 1) * 0.01) - 0.005)); // ±0.5% for close
      const high = Math.max(open, close) * (1 + (this.seededRandom(seed + 2) * 0.005)); // +0.5% for high
      const low = Math.min(open, close) * (1 - (this.seededRandom(seed + 3) * 0.005)); // -0.5% for low
      const volume = this.seededRandom(seed + 4) * 1000000; // Deterministic volume
      
      candles.push({ time, open, high, low, close, volume });
    }
    
    return candles.sort((a, b) => a.time - b.time);
  }

  // Simple hash function for consistent seeds
  hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  // Get synthetic base price for a symbol
  getSyntheticBasePrice(symbol) {
    const basePrices = {
      'BTC/USDT': 112000, // Slightly higher for futures
      'ETH/USDT': 4100,
      'BNB/USDT': 1005,
      'SOL/USDT': 205,
      'ADA/USDT': 0.8,
      'XRP/USDT': 2.85,
      'DOGE/USDT': 0.23,
      'AVAX/USDT': 30,
      'DOT/USDT': 4,
      'MATIC/USDT': 0.25
    };
    return basePrices[symbol] || 100;
  }

  // Get interval in milliseconds
  getIntervalMs(interval) {
    const intervals = {
      '1m': 60000,
      '5m': 300000,
      '15m': 900000,
      '30m': 1800000,
      '1h': 3600000,
      '4h': 14400000,
      '1d': 86400000
    };
    return intervals[interval] || 60000;
  }

  // Get current provider status
  getStatus() {
    return {
      currentProvider: this.currentProvider,
      lastSuccessfulCall: this.lastSuccessfulCall,
      failures: Object.fromEntries(this.failureCount),
      rateLimits: Object.fromEntries(this.rateLimitResetTime)
    };
  }
}

module.exports = new FuturesApiService();