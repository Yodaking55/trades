class CandleStore {
  constructor() {
    // Map structure: market_symbol_interval -> candles array
    this.candles = new Map();
    this.maxCandles = 1000; // Keep last 1000 candles per series

    // Interval mappings in milliseconds
    this.intervals = {
      "1m": 60000,
      "5m": 300000,
      "15m": 900000,
      "30m": 1800000,
      "1h": 3600000,
      "4h": 14400000,
      "1d": 86400000,
    };
  }

  // Clear ALL cached candle series (purge legacy high-volatility data)
  clearAllCaches() {
    console.log('🧹 PURGING all cached candle series (removing legacy high-volatility data)');
    this.candles.clear();
    console.log('✅ Cache cleared - will regenerate with tight professional constraints');
  }

  // Clear specific market/symbol cache
  clearCache(market, symbol) {
    const keysToRemove = [];
    for (const key of this.candles.keys()) {
      if (key.startsWith(`${market}_${symbol}_`)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => {
      this.candles.delete(key);
      console.log(`🧹 Cleared cache for ${key}`);
    });
  }

  // Generate a unique key for the candle series
  getKey(market, symbol, interval) {
    return `${market}_${symbol}_${interval}`;
  }

  // Align timestamp to interval boundary (critical for consistent charts)
  alignTimestamp(timestamp, interval) {
    const intervalMs = this.intervals[interval];
    if (!intervalMs) return timestamp;

    return Math.floor(timestamp / intervalMs) * intervalMs;
  }

  // Get or create candle series
  getSeries(market, symbol, interval) {
    const key = this.getKey(market, symbol, interval);
    if (!this.candles.has(key)) {
      this.candles.set(key, []);
    }
    return this.candles.get(key);
  }

  // Store authentic Binance kline data - no synthetic generation from ticks
  storeBinanceKline(market, symbol, klineData) {
    if (!klineData || !Array.isArray(klineData)) {
      console.warn(`Invalid Binance kline data for ${market}/${symbol}`);
      return;
    }
    
    // Store authentic Binance klines by interval
    klineData.forEach(candle => {
      if (candle.interval && candle.time && candle.open && candle.high && candle.low && candle.close) {
        const series = this.getSeries(market, symbol, candle.interval);
        
        // Replace or add authentic Binance candle
        const existingIndex = series.findIndex(c => c.time === candle.time);
        if (existingIndex >= 0) {
          series[existingIndex] = candle;
        } else {
          series.push(candle);
          series.sort((a, b) => a.time - b.time);
        }
        
        // Keep reasonable cache size
        if (series.length > this.maxCandles) {
          series.shift();
        }
      }
    });
    
    console.log(`✅ Stored ${klineData.length} authentic Binance klines for ${market}/${symbol}`);
  }

  // REMOVED: updateCandle function that generates synthetic candles from price ticks
  // Only authentic Binance kline data is now supported via storeBinanceKline()

  // Generate realistic volume based on market and timeframe
  generateVolume(market, symbol, interval) {
    let baseVolume;

    if (
      market === "crypto" ||
      market === "crypto_spot" ||
      market === "crypto_futures"
    ) {
      if (symbol.includes("BTC")) {
        baseVolume = 50000000;
      } else if (symbol.includes("ETH")) {
        baseVolume = 25000000;
      } else {
        baseVolume = 10000000;
      }
    } else if (market === "forex") {
      // Forex volumes are typically much higher
      baseVolume = 100000000;
    } else {
      baseVolume = 10000000;
    }

    // Scale by timeframe
    const timeframeMultipliers = {
      "1m": 0.5,
      "5m": 1.0,
      "15m": 1.5,
      "30m": 2.0,
      "1h": 2.5,
      "4h": 4.0,
      "1d": 8.0,
    };

    const multiplier = timeframeMultipliers[interval] || 1.0;
    const randomFactor = 0.5 + Math.random(); // 0.5x to 1.5x

    return Math.round(baseVolume * multiplier * randomFactor);
  }

  // Enhanced volume generation for realistic market behavior (Binance-style)
  generateRealisticVolume(market, symbol, interval, trendPhase, priceChange) {
    const baseVolume = this.generateVolume(market, symbol, interval);

    // Volume correlations with market psychology
    let volumeMultiplier = 1;

    if (trendPhase === "trending") {
      volumeMultiplier = 0.8 + Math.random() * 0.6; // Moderate volume in trends
    } else if (trendPhase === "consolidating") {
      volumeMultiplier = 0.4 + Math.random() * 0.4; // Lower volume in consolidation
    } else if (trendPhase === "breakout") {
      volumeMultiplier = 1.5 + Math.random() * 1.0; // High volume on breakouts
    }

    // Higher volume on larger price movements
    const priceChangeMultiplier = 1 + Math.abs(priceChange) * 0.001;

    return Math.floor(baseVolume * volumeMultiplier * priceChangeMultiplier);
  }

  // Get authentic Binance candles only - no synthetic data generation
  async getCandles(market, symbol, interval, limit = 100) {
    // Only serve authentic Binance data from live cache - no synthetic fallbacks
    const series = this.getSeries(market, symbol, interval);
    
    if (series.length >= limit) {
      console.log(`📈 Using authentic cached Binance data for ${market}/${symbol}/${interval} (${series.length} available)`);
      const startIndex = Math.max(0, series.length - limit);
      return series.slice(startIndex).sort((a, b) => a.time - b.time);
    }
    
    // No synthetic generation - only authentic Binance kline data allowed
    console.warn(`⚠️ Insufficient authentic Binance data for ${market}/${symbol}/${interval} (${series.length}/${limit})`);
    return series.slice(0).sort((a, b) => a.time - b.time);
  }

  // REMOVED: generateHistoricalCandles function - only authentic Binance kline data is now supported
  // Use storeBinanceKline() method to cache real market data instead

  // Get current price from appropriate service - AUTHENTIC DATA ONLY
  getCurrentPrice(market, symbol) {
    let price = null;

    if (market === "crypto_spot") {
      const alternativePriceService = require("./alternativePrice");
      price = alternativePriceService.getCurrentPrice(symbol)?.price;
      // NO FALLBACKS: Return null if Binance data unavailable to maintain authenticity
    } else if (market === "crypto_futures") {
      const cryptoFuturesService = require("./cryptoFuturesService");
      price = cryptoFuturesService.getPrice(symbol)?.price;
      // NO FALLBACKS: Return null if Binance futures data unavailable
    } else if (market === "forex") {
      const forexService = require("./forexService");
      price = forexService.getRate(symbol)?.rate;
      // NO FALLBACKS: Return null if forex data unavailable  
    }

    // AUTHENTIC DATA ONLY: Return null instead of synthetic fallbacks when data unavailable
    return (typeof price === "number" && !isNaN(price)) ? price : null;
  }

  // REMOVED: getVolatility method eliminated to prevent synthetic volatility generation
  // The system now relies only on authentic Binance market data for all volatility calculations

  // Clear all cached candle data (force regeneration with correct prices)
  clearAll() {
    console.log("🗑️ Clearing ALL candle data to fix price inconsistencies");
    this.candles.clear();
  }

  // Clear old data (maintenance)
  cleanup() {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000; // 7 days

    this.candles.forEach((series, key) => {
      const filtered = series.filter((candle) => candle.time > cutoff);
      this.candles.set(key, filtered);
    });

    console.log("🧹 Cleaned up old candle data");
  }

  // Get statistics
  getStats() {
    const stats = {
      totalSeries: this.candles.size,
      seriesList: [],
    };

    this.candles.forEach((series, key) => {
      stats.seriesList.push({
        key,
        candleCount: series.length,
        oldestTime:
          series.length > 0 ? new Date(series[0].time).toISOString() : null,
        latestTime:
          series.length > 0
            ? new Date(series[series.length - 1].time).toISOString()
            : null,
      });
    });

    return stats;
  }
}

// Singleton instance
const candleStore = new CandleStore();

// 🔥 IMMEDIATE CACHE PURGE: Clear all legacy high-volatility candles
// This ensures we start fresh with the new tight professional constraints
candleStore.clearAll();
console.log('🚀 Restarted with PROFESSIONAL KLine constraints - no more $100+ gaps!');

// Cleanup every hour
setInterval(() => {
  candleStore.cleanup();
}, 3600000);

module.exports = candleStore;
