const axios = require('axios');

class BybitService {
  constructor() {
    this.baseUrl = 'https://api.bybit.com/v5';
    this.priceCache = new Map();
    this.subscribers = new Map();
    
    // Symbol mapping from our format to Bybit format
    this.symbolMapping = {
      'BTC/USDT': 'BTCUSDT',
      'ETH/USDT': 'ETHUSDT', 
      'BNB/USDT': 'BNBUSDT',
      'SOL/USDT': 'SOLUSDT',
      'ADA/USDT': 'ADAUSDT',
      'XRP/USDT': 'XRPUSDT',
      'DOGE/USDT': 'DOGEUSDT'
    };
    
    // Interval mapping
    this.intervalMapping = {
      '1m': '1',
      '5m': '5', 
      '15m': '15',
      '30m': '30',
      '1h': '60',
      '4h': '240',
      '1d': 'D'
    };
    
    console.log('🚀 Bybit kline service initialized');
  }

  // Fetch kline data for candlestick charts
  async fetchKlineData(symbol, interval = '1m', limit = 100) {
    try {
      const bybitSymbol = this.symbolMapping[symbol];
      if (!bybitSymbol) {
        throw new Error(`Unsupported symbol: ${symbol}`);
      }
      
      const bybitInterval = this.intervalMapping[interval] || '1';
      
      console.log(`📊 Fetching Bybit klines: ${bybitSymbol} ${interval} (${limit} candles)`);
      
      const response = await axios.get(`${this.baseUrl}/market/kline`, {
        params: {
          category: 'linear', // futures
          symbol: bybitSymbol,
          interval: bybitInterval,
          limit: limit
        },
        timeout: 15000
      });

      if (response.data && response.data.result && response.data.result.list) {
        const klines = response.data.result.list;
        
        // Convert Bybit format to our standard format
        // Bybit returns: [timestamp, open, high, low, close, volume, turnover]
        const candles = klines.map(kline => ({
          time: parseInt(kline[0]), // timestamp in ms
          open: parseFloat(kline[1]),
          high: parseFloat(kline[2]), 
          low: parseFloat(kline[3]),
          close: parseFloat(kline[4]),
          volume: parseFloat(kline[5])
        })).reverse(); // Bybit returns newest first, we need oldest first
        
        console.log(`✅ Bybit: Fetched ${candles.length} ${interval} candles for ${symbol}`);
        return candles;
      } else {
        console.warn(`⚠️ Bybit: Unexpected response format for ${symbol}`);
        return [];
      }
      
    } catch (error) {
      console.error(`❌ Bybit: Failed to fetch klines for ${symbol}:`, error.message);
      return [];
    }
  }

  // Fetch spot kline data 
  async fetchSpotKlineData(symbol, interval = '1m', limit = 100) {
    try {
      const bybitSymbol = this.symbolMapping[symbol];
      if (!bybitSymbol) {
        throw new Error(`Unsupported symbol: ${symbol}`);
      }
      
      const bybitInterval = this.intervalMapping[interval] || '1';
      
      console.log(`📊 Fetching Bybit spot klines: ${bybitSymbol} ${interval} (${limit} candles)`);
      
      const response = await axios.get(`${this.baseUrl}/market/kline`, {
        params: {
          category: 'spot',
          symbol: bybitSymbol,
          interval: bybitInterval,
          limit: limit
        },
        timeout: 15000
      });

      if (response.data && response.data.result && response.data.result.list) {
        const klines = response.data.result.list;
        
        // Convert Bybit format to our standard format
        const candles = klines.map(kline => ({
          time: parseInt(kline[0]), // timestamp in ms
          open: parseFloat(kline[1]),
          high: parseFloat(kline[2]), 
          low: parseFloat(kline[3]),
          close: parseFloat(kline[4]),
          volume: parseFloat(kline[5])
        })).reverse(); // Bybit returns newest first, we need oldest first
        
        console.log(`✅ Bybit Spot: Fetched ${candles.length} ${interval} candles for ${symbol}`);
        return candles;
      } else {
        console.warn(`⚠️ Bybit Spot: Unexpected response format for ${symbol}`);
        return [];
      }
      
    } catch (error) {
      console.error(`❌ Bybit Spot: Failed to fetch klines for ${symbol}:`, error.message);
      return [];
    }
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
          source: 'bybit'
        };
      }
      return null;
    } catch (error) {
      console.error(`❌ Bybit: Failed to get current price for ${symbol}:`, error.message);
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
      
      console.log(`🦎 Bybit: Updated ${Object.keys(prices).length} prices`);
      return prices;
    } catch (error) {
      console.error('❌ Bybit: Failed to fetch all prices:', error.message);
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
          console.error('Error notifying Bybit subscriber:', error);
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
const bybitService = new BybitService();
module.exports = bybitService;