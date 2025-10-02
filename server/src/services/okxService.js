const axios = require('axios');

class OKXService {
  constructor() {
    this.baseUrl = 'https://www.okx.com/api/v5';
    this.priceCache = new Map();
    this.subscribers = new Map();
    
    // Symbol mapping from our format to OKX format
    this.symbolMapping = {
      'BTC/USDT': 'BTC-USDT',
      'ETH/USDT': 'ETH-USDT', 
      'BNB/USDT': 'BNB-USDT',
      'SOL/USDT': 'SOL-USDT',
      'ADA/USDT': 'ADA-USDT',
      'XRP/USDT': 'XRP-USDT',
      'DOGE/USDT': 'DOGE-USDT'
    };
    
    // Interval mapping
    this.intervalMapping = {
      '1m': '1m',
      '5m': '5m', 
      '15m': '15m',
      '30m': '30m',
      '1h': '1H',
      '4h': '4H',
      '1d': '1D'
    };
    
    console.log('🚀 OKX kline service initialized');
  }

  // Fetch kline data for candlestick charts
  async fetchKlineData(symbol, interval = '1m', limit = 100) {
    try {
      const okxSymbol = this.symbolMapping[symbol];
      if (!okxSymbol) {
        throw new Error(`Unsupported symbol: ${symbol}`);
      }
      
      const okxInterval = this.intervalMapping[interval] || '1m';
      
      console.log(`📊 Fetching OKX klines: ${okxSymbol} ${interval} (${limit} candles)`);
      
      const response = await axios.get(`${this.baseUrl}/market/candles`, {
        params: {
          instId: okxSymbol,
          bar: okxInterval,
          limit: limit
        },
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      if (response.data && response.data.data && Array.isArray(response.data.data)) {
        const klines = response.data.data;
        
        // Convert OKX format to our standard format
        // OKX returns: [timestamp, open, high, low, close, volume, volCcy]
        const candles = klines.map(kline => ({
          time: parseInt(kline[0]), // timestamp in ms
          open: parseFloat(kline[1]),
          high: parseFloat(kline[2]), 
          low: parseFloat(kline[3]),
          close: parseFloat(kline[4]),
          volume: parseFloat(kline[5])
        })).reverse(); // OKX returns newest first, we need oldest first
        
        console.log(`✅ OKX: Fetched ${candles.length} ${interval} candles for ${symbol}`);
        return candles;
      } else {
        console.warn(`⚠️ OKX: Unexpected response format for ${symbol}`);
        return [];
      }
      
    } catch (error) {
      console.error(`❌ OKX: Failed to fetch klines for ${symbol}:`, error.message);
      return [];
    }
  }

  // Fetch spot kline data (same as regular since OKX spot market)
  async fetchSpotKlineData(symbol, interval = '1m', limit = 100) {
    return this.fetchKlineData(symbol, interval, limit);
  }

  // Get current price from latest kline
  async getCurrentPrice(symbol) {
    try {
      const candles = await this.fetchKlineData(symbol, '1m', 1);
      if (candles && candles.length > 0) {
        const latestCandle = candles[0];
        return {
          symbol: symbol,
          price: latestCandle.close,
          timestamp: latestCandle.time,
          source: 'okx'
        };
      }
      return null;
    } catch (error) {
      console.error(`❌ OKX: Failed to get current price for ${symbol}:`, error.message);
      return null;
    }
  }

  // Fetch ticker data for multiple symbols
  async fetchAllPrices() {
    try {
      const symbols = Object.keys(this.symbolMapping);
      const pricePromises = symbols.map(symbol => this.getCurrentPrice(symbol));
      const results = await Promise.all(pricePromises);
      
      const prices = {};
      results.forEach(result => {
        if (result) {
          prices[result.symbol] = result;
        }
      });
      
      console.log(`🦎 OKX: Updated ${Object.keys(prices).length} prices`);
      return prices;
    } catch (error) {
      console.error('❌ OKX: Failed to fetch all prices:', error.message);
      return {};
    }
  }

  // Subscribe method for compatibility with existing price services
  subscribe(symbol, callback) {
    if (!this.subscribers.has(symbol)) {
      this.subscribers.set(symbol, new Set());
    }
    this.subscribers.get(symbol).add(callback);
    
    // Send current price immediately
    this.getCurrentPrice(symbol).then(price => {
      if (price) {
        callback(price);
      }
    });
  }

  unsubscribe(symbol, callback) {
    if (this.subscribers.has(symbol)) {
      this.subscribers.get(symbol).delete(callback);
    }
  }

  notifySubscribers(symbol, priceData) {
    if (this.subscribers.has(symbol)) {
      this.subscribers.get(symbol).forEach(callback => {
        try {
          callback(priceData);
        } catch (error) {
          console.error('Error notifying OKX subscriber:', error);
        }
      });
    }
  }

  getAllPrices() {
    const prices = {};
    for (const [symbol, data] of this.priceCache.entries()) {
      prices[symbol] = data;
    }
    return prices;
  }
}

// Export singleton instance
const okxService = new OKXService();
module.exports = okxService;