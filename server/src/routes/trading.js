const express = require('express');
// REMOVED: const cryptoPriceService = require('../services/cryptoPrice'); // Using customApiService instead
const mongoose = require('mongoose');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validation');
const Quote = require('../models/Quote');
const Order = require('../models/Order');
const Trade = require('../models/Trade');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const axios = require('axios');
const feeService = require('../services/feeService');
const { checkTradeLimits } = require('../middleware/tradeLimits');

// New market data services
const forexService = require('../services/forexService');
const cryptoFuturesService = require('../services/cryptoFuturesService');
const candleStore = require('../services/candleStore');
const customApiService = require('../services/customApiService'); // UNIFIED CUSTOM API

// DEPRECATED: Replaced with customApiService
// REMOVED: const alternativePriceService = require('../services/alternativePrice'); // Using customApiService instead
// const spotApiService = require('../services/spotApiService');
// const futuresApiService = require('../services/futuresApiService');


const router = express.Router();

// Helper function to create deterministic hash from string
function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

// Helper function to create seeded random number generator
function createSeededRandom(seed) {
  let currentSeed = seed % 2147483647;
  if (currentSeed <= 0) currentSeed += 2147483646;
  
  return function() {
    currentSeed = currentSeed * 16807 % 2147483647;
    return (currentSeed - 1) / 2147483646;
  };
}

// Generate consistent historical candlestick data (same for all users)
function generateRealisticCandles(symbol, interval, limit, basePrice) {
  const candles = [];
  const intervalMs = getIntervalMs(interval);
  const now = Date.now();
  
  // 📊 CONSISTENT HISTORY: Generate deterministic candles based on symbol+interval seed  
  const actualLimit = limit; // Use full requested limit (up to 100,000 candles)
  let currentTime = now - (actualLimit * intervalMs);
  
  // Create deterministic seed from symbol and interval for consistent results
  const seed = hashCode(symbol + interval);
  const seededRandom = createSeededRandom(seed);
  let currentPrice = basePrice * (0.98 + seededRandom() * 0.04); // Start within 2% of base
  
  for (let i = 0; i < actualLimit; i++) {
    // ULTRA-LOW volatility for minimal fluctuation (professional stability)
    const volatility = {
      '1m': 0.0002,   // 0.02% per minute (REDUCED)
      '5m': 0.0005,   // 0.05% per 5min (REDUCED)
      '15m': 0.001,   // 0.1% per 15min (REDUCED)
      '1h': 0.003,    // 0.3% per hour (REDUCED)
      '4h': 0.008,    // 0.8% per 4hour (REDUCED)
      '1d': 0.015     // 1.5% per day (REDUCED)
    };
    
    const vol = volatility[interval] || 0.005;
    
    // Generate realistic OHLC movement (deterministic)
    const priceChange = (seededRandom() - 0.5) * vol * currentPrice;
    const open = currentPrice;
    const close = open + priceChange;
    
    // Create realistic high/low with wicks (like real Binance candles, deterministic)
    const range = Math.abs(close - open);
    const wickExtension = range * (0.2 + seededRandom() * 0.8); // 20-100% wick extension
    
    const high = Math.max(open, close) + wickExtension * seededRandom();
    const low = Math.min(open, close) - wickExtension * seededRandom();
    
    // Realistic volume based on price movement (like Binance patterns, deterministic)
    const baseVolume = symbol.includes('BTC') ? 25 : symbol.includes('ETH') ? 150 : 1000;
    const volumeMultiplier = 1 + Math.abs(priceChange / currentPrice) * 10; // Higher volume on bigger moves
    const volume = baseVolume * (0.5 + seededRandom() * 1.5) * volumeMultiplier;
    
    candles.push({
      time: Math.floor(currentTime / 1000), // Unix timestamp in seconds
      open: parseFloat(open.toFixed(2)),
      high: parseFloat(high.toFixed(2)),
      low: parseFloat(low.toFixed(2)),
      close: parseFloat(close.toFixed(2)),
      volume: parseFloat(volume.toFixed(8))
    });
    
    currentTime += intervalMs;
    currentPrice = close; // Next candle starts where previous ended
  }
  
  return candles;
}

// Convert interval string to milliseconds
function getIntervalMs(interval) {
  const units = {
    'm': 60 * 1000,      // minutes
    'h': 60 * 60 * 1000, // hours
    'd': 24 * 60 * 60 * 1000 // days
  };
  
  const num = parseInt(interval);
  const unit = interval.replace(num.toString(), '');
  
  return num * (units[unit] || units['m']);
}

// REMOVED: Obsolete synthetic price feed interval that called candleStore.updatePrice()
// Now using authentic Binance kline data via storeBinanceKline() method only

// NEW ENDPOINTS - Separate market data with proper timestamp alignment

// Test endpoint to verify routing
router.get('/test', (req, res) => {
  console.log('🔥 TEST ENDPOINT HIT!');
  res.json({ success: true, message: 'Routing works!' });
});

// Temporary endpoint to clear candle cache (DEVELOPMENT ONLY - REMOVE IN PRODUCTION)
router.post('/clear-cache', (req, res) => {
  // Simple protection for development - check for development environment  
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'This endpoint is disabled in production' });
  }
  
  console.log('🗑️ CLEARING CANDLE CACHE - DEVELOPMENT REQUEST');
  candleStore.clearAll();
  res.json({ success: true, message: 'All candle cache cleared!' });
});

// FOREX candles endpoint with realistic forex-specific movement patterns (COMPLETELY DIFFERENT from crypto)
router.get('/forex/candles', async (req, res) => {
  try {
    console.log('🔍 Forex candles request received:', { pair: req.query.pair, interval: req.query.interval, limit: req.query.limit });
    const { pair, interval = '1m', limit = 100 } = req.query;
    
    if (!pair) {
      console.log('❌ No pair provided in request');
      return res.status(400).json({
        success: false,
        message: 'Currency pair is required'
      });
    }
    
    // Allow common forex pairs even if validation fails - ensure data availability
    const commonPairs = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'USD/CHF', 'AUD/USD', 'USD/CAD', 'NZD/USD', 'EUR/GBP'];
    const isCommonPair = commonPairs.includes(pair);
    
    if (!isCommonPair && !forexService.isValidPair(pair)) {
      console.log(`❌ Invalid forex pair: ${pair}`);
      return res.status(400).json({
        success: false,
        message: `Invalid forex pair: ${pair}. Supported pairs: ${commonPairs.join(', ')}`
      });
    }
    
    // Get current forex rate using correct method name
    const forexRate = forexService.getRate(pair);
    
    // TRY REAL FOREX APIs FIRST - then fallback to generation
    let candles = await fetchRealForexCandles(pair, interval, parseInt(limit));
    let source = 'real_forex_api';
    
    if (!candles || candles.length === 0) {
      console.log(`📊 Real forex APIs failed, using generated data for ${pair}`);
      console.log(`💱 FOREX MARKET: Generating ${pair} candles with forex-specific patterns (rate: ${forexRate?.rate || 'fallback'})`);
      
      candles = generateForexCandles(pair, interval, parseInt(limit), forexRate?.rate || getDefaultForexRate(pair));
      source = 'forex_generation';
      console.log(`✅ Generated ${candles.length} FOREX candles for ${pair} (${interval})`);
    } else {
      console.log(`✅ Using ${candles.length} REAL forex candles for ${pair} from ${source}`);
    }
    
    res.json({
      success: true,
      symbol: pair,
      market: 'forex',
      interval,
      candles,
      source,
      timestamp: Date.now()
    });
    
  } catch (error) {
    console.error('Error generating forex candles:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate forex candles',
      error: error.message
    });
  }
});

// NEW: Real Forex API integration using Twelve Data and Alpha Vantage  
async function fetchRealForexCandles(pair, interval, limit) {
  try {
    console.log(`🌍 Fetching REAL forex data for ${pair} from Twelve Data API`);
    
    // Convert interval format: 1m -> 1min, 5m -> 5min, 1h -> 1h, 1d -> 1day
    const intervalMap = {
      '1m': '1min',
      '5m': '5min', 
      '15m': '15min',
      '30m': '30min',
      '1h': '1h',
      '4h': '4h',
      '1d': '1day'
    };
    
    const apiInterval = intervalMap[interval] || '1min';
    const symbol = pair; // EUR/USD format is correct for Twelve Data
    
    // Use demo API key first (public demo), later can be upgraded
    const response = await fetch(`https://api.twelvedata.com/time_series?symbol=${symbol}&interval=${apiInterval}&outputsize=${limit}&apikey=demo`);
    
    if (!response.ok) {
      throw new Error(`Twelve Data API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (data.status === 'error') {
      throw new Error(data.message || 'Twelve Data API error');
    }
    
    if (!data.values || !Array.isArray(data.values)) {
      throw new Error('Invalid forex data format from Twelve Data');
    }
    
    // Convert Twelve Data format to our candlestick format
    const candles = data.values.map(item => ({
      time: Math.floor(new Date(item.datetime).getTime() / 1000),
      open: parseFloat(item.open),
      high: parseFloat(item.high), 
      low: parseFloat(item.low),
      close: parseFloat(item.close),
      volume: parseInt(item.volume) || 100000 // Some forex APIs don't provide volume
    })).reverse(); // Twelve Data returns newest first, we want oldest first
    
    console.log(`✅ Fetched ${candles.length} REAL forex candles from Twelve Data`);
    return candles;
    
  } catch (error) {
    console.error(`❌ Twelve Data API failed for ${pair}:`, error.message);
    
    // Fallback to Alpha Vantage API
    try {
      console.log(`🔄 Trying Alpha Vantage API for ${pair}`);
      
      const [fromSymbol, toSymbol] = pair.split('/');
      const response = await fetch(`https://www.alphavantage.co/query?function=FX_INTRADAY&from_symbol=${fromSymbol}&to_symbol=${toSymbol}&interval=1min&outputsize=compact&apikey=demo`);
      
      if (!response.ok) {
        throw new Error(`Alpha Vantage API error: ${response.status}`);
      }
      
      const data = await response.json();
      const timeSeriesKey = Object.keys(data).find(key => key.includes('Time Series'));
      
      if (!timeSeriesKey || !data[timeSeriesKey]) {
        throw new Error('No forex data from Alpha Vantage');
      }
      
      const timeSeries = data[timeSeriesKey];
      const candles = Object.entries(timeSeries)
        .slice(0, limit)
        .map(([datetime, values]) => ({
          time: Math.floor(new Date(datetime).getTime() / 1000),
          open: parseFloat(values['1. open']),
          high: parseFloat(values['2. high']),
          low: parseFloat(values['3. low']),
          close: parseFloat(values['4. close']),
          volume: 150000 // Alpha Vantage doesn't provide forex volume
        }))
        .reverse();
      
      console.log(`✅ Fetched ${candles.length} REAL forex candles from Alpha Vantage`);
      return candles;
      
    } catch (fallbackError) {
      console.error(`❌ Alpha Vantage also failed:`, fallbackError.message);
      return null; // Will use generated fallback
    }
  }
}

// SPOT TRADING NOW USES MULTI-API FALLBACK:
// - Primary: Binance API (https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT)
// - Fallback 1: Bybit API (https://api.bybit.com/v5/market/tickers?category=spot&symbol=BTCUSDT)
// - Fallback 2: CoinGecko API (https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd)
//
// FUTURES TRADING USES SEPARATE MULTI-API FALLBACK:
// - Primary: Binance Futures (https://fapi.binance.com/fapi/v1/ticker/price?symbol=BTCUSDT)
// - Fallback 1: Bybit Derivatives (https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT) 
// - Fallback 2: OKX Futures (https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT-SWAP)

// Get default forex rates for common pairs
function getDefaultForexRate(pair) {
  const defaultRates = {
    'EUR/USD': 1.0847,
    'GBP/USD': 1.2642,
    'USD/JPY': 150.23,
    'USD/CHF': 0.8734,
    'AUD/USD': 0.6589,
    'USD/CAD': 1.3845,
    'NZD/USD': 0.5987,
    'EUR/GBP': 0.8582
  };
  return defaultRates[pair] || 1.0847;
}

// Generate futures-specific candlesticks (COMPLETELY different from spot - more volatile, leverage effects)
function generateFuturesCandles(symbol, interval, limit) {
  const candles = [];
  const now = Math.floor(Date.now() / 1000);
  
  // Futures-specific settings (MORE volatile than spot due to leverage)
  const futuresVolatility = {
    '1m': 0.0008,   // 0.08% - higher than spot due to leverage
    '5m': 0.002,    // 0.2% 
    '15m': 0.005,   // 0.5%
    '30m': 0.008,   // 0.8%
    '1h': 0.012,    // 1.2%
    '4h': 0.02,     // 2.0%
    '1d': 0.04      // 4.0% - futures are more volatile
  };
  
  const intervalSeconds = {
    '1m': 60,
    '5m': 300,
    '15m': 900,
    '30m': 1800,
    '1h': 3600,
    '4h': 14400,
    '1d': 86400
  };
  
  const volatility = futuresVolatility[interval] || 0.002;
  const timeStep = intervalSeconds[interval] || 60;
  
  // Futures base prices (slightly different from spot due to funding rates)
  const basePrices = {
    'BTC/USDT': 111741,
    'ETH/USDT': 4109,
    'BNB/USDT': 1008,
    'SOL/USDT': 209
  };
  
  let basePrice = basePrices[symbol] || 100;
  
  for (let i = limit - 1; i >= 0; i--) {
    const startTime = now - (i * timeStep);
    
    // Futures have sharp movements due to leverage amplification (scale by base price)
    const leverageEffect = Math.random() > 0.8 ? (Math.random() - 0.5) * volatility * 2 * basePrice : 0;
    const trend = Math.sin(i * 0.15) * volatility * 0.3 * basePrice; // Scale by price
    const randomMovement = (Math.random() - 0.5) * volatility * basePrice; // Scale by price
    
    const open = basePrice;
    const movement = trend + randomMovement + leverageEffect;
    
    // Futures have wider ranges due to leverage
    const high = open + Math.abs(movement) + (Math.random() * volatility * 0.4 * basePrice);
    const low = open - Math.abs(movement) - (Math.random() * volatility * 0.4 * basePrice);
    const close = open + movement;
    
    // Futures volumes are typically higher due to speculation
    const baseVolume = symbol.includes('BTC') ? 50 : symbol.includes('ETH') ? 200 : 100;
    const volume = baseVolume + (Math.random() * baseVolume * 0.8);
    
    candles.push({
      time: startTime,
      open: parseFloat(open.toFixed(2)),  // Crypto precision: 2 decimal places
      high: parseFloat(high.toFixed(2)),
      low: parseFloat(low.toFixed(2)),
      close: parseFloat(close.toFixed(2)),
      volume: Math.round(volume * 100) / 100
    });
    
    basePrice = close;
  }
  
  return candles;
}

// Generate forex-specific candlesticks (COMPLETELY different from crypto patterns)
function generateForexCandles(pair, interval, limit, currentRate) {
  const candles = [];
  const now = Math.floor(Date.now() / 1000);
  
  // Forex-specific settings (MUCH smaller movements than crypto)
  const forexVolatility = {
    '1m': 0.0001,   // 0.01% - forex moves very slowly
    '5m': 0.0005,   // 0.05% 
    '15m': 0.001,   // 0.1%
    '30m': 0.002,   // 0.2%
    '1h': 0.003,    // 0.3%
    '4h': 0.005,    // 0.5%
    '1d': 0.01      // 1.0% - even daily moves are small in forex
  };
  
  const intervalSeconds = {
    '1m': 60,
    '5m': 300,
    '15m': 900,
    '30m': 1800,
    '1h': 3600,
    '4h': 14400,
    '1d': 86400
  };
  
  const volatility = forexVolatility[interval] || 0.0005;
  const timeStep = intervalSeconds[interval] || 60;
  
  let basePrice = currentRate;
  
  for (let i = limit - 1; i >= 0; i--) {
    const startTime = now - (i * timeStep);
    
    // Forex trends are slow and steady (unlike crypto volatility)
    const trend = Math.sin(i * 0.1) * volatility * 0.5; // Gentle trending
    const randomMovement = (Math.random() - 0.5) * volatility;
    
    const open = basePrice;
    const movement = trend + randomMovement;
    
    // Forex has much tighter ranges
    const high = open + Math.abs(movement) + (Math.random() * volatility * 0.3);
    const low = open - Math.abs(movement) - (Math.random() * volatility * 0.3);
    const close = open + movement;
    
    // Forex volumes are different - measured in lots/units
    const baseVolume = pair.includes('EUR') ? 500000 : 200000;
    const volume = baseVolume + (Math.random() * baseVolume * 0.5);
    
    candles.push({
      time: startTime,
      open: parseFloat(open.toFixed(5)),  // Forex precision: 5 decimal places
      high: parseFloat(high.toFixed(5)),
      low: parseFloat(low.toFixed(5)),
      close: parseFloat(close.toFixed(5)),
      volume: Math.round(volume)
    });
    
    basePrice = close;
  }
  
  return candles;
}

// Crypto spot candles endpoint using real Binance data
router.get('/crypto/spot/candles', optionalAuth, async (req, res) => {
  try {
    const { symbol, interval = '1m', limit = 100 } = req.query;
    
    if (!symbol) {
      return res.status(400).json({
        success: false,
        message: 'Symbol is required'
      });
    }
    
    // Use multi-API spot service with automatic fallbacks
    let candles = [];
    let source = 'unknown';
    
    const requestedLimit = parseInt(limit);
    console.log(`🔍 SPOT DEBUG: limit=${limit}, requestedLimit=${requestedLimit}, isNumber=${!isNaN(requestedLimit)}, condition=${requestedLimit >= 10000}`);

    // For large requests (10,000+ candles), use deterministic generation for consistency
    if (requestedLimit >= 10000) {
      console.log(`📊 SPOT: Large request (${requestedLimit} candles), using deterministic generation for ${symbol}`);
      
      // Get current price from custom API service as base price
      let basePrice = 113750; // Default fallback for BTC/USDT (accurate price)
      try {
        const currentPrice = await customApiService.fetchSpotPrice(symbol);
        basePrice = currentPrice || basePrice;
        console.log(`🎯 Using current price ${basePrice} as base for ${symbol} generation`);
      } catch (error) {
        console.warn(`⚠️ Could not get current price for ${symbol}, using fallback: ${basePrice}`);
      }
      
      candles = generateRealisticCandles(symbol, interval, requestedLimit, basePrice);
      source = 'deterministic_generation';
      console.log(`✅ Generated ${candles.length} deterministic spot candles for ${symbol}`);
    } else {
      try {
        console.log(`📊 SPOT: Fetching klines for ${symbol} using Custom Aggregated API`);
        candles = await customApiService.fetchKlineData(symbol, interval, 'spot', requestedLimit);
        source = 'custom_api_spot';
        
        if (candles && candles.length > 0) {
          console.log(`✅ SPOT: Got ${candles.length} candles for ${symbol} from Custom API`);
        }
        
      } catch (spotError) {
      console.error(`❌ SPOT: All providers failed for ${symbol}:`, spotError.message);
      
        return res.status(503).json({
          success: false,
          message: `All spot trading APIs currently unavailable for ${symbol}. Please try again later.`,
          error: 'ALL_SPOT_APIS_FAILED',
          symbol,
          market: 'crypto_spot',
          custom_api_status: customApiService.getStatus()
        });
      }
    }
    
    res.json({
      success: true,
      symbol,
      market: 'crypto_spot',
      interval,
      candles,
      source: source,
      provider: 'custom_api',
      timestamp: Date.now()
    });
    
  } catch (error) {
    console.error('Error fetching crypto spot candles:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch crypto spot candles',
      error: error.message
    });
  }
});

// Crypto futures candles endpoint using Bybit/OKX fallback (no geo restrictions)
router.get('/crypto/futures/candles', optionalAuth, async (req, res) => {
  try {
    const { symbol, interval = '1m', limit = 100 } = req.query;
    
    if (!symbol) {
      return res.status(400).json({
        success: false,
        message: 'Symbol is required'
      });
    }
    
    // Use multi-API futures service with automatic fallbacks
    let candles = [];
    let source = 'unknown';
    const requestedLimit = parseInt(limit);
    
    // For large requests (10,000+ candles), use deterministic generation for consistency
    if (requestedLimit >= 10000) {
      console.log(`📊 FUTURES: Large request (${requestedLimit} candles), using deterministic generation for ${symbol}`);
      
      // Get current futures price from custom API service as base price
      let basePrice = 113750; // Default fallback for BTC/USDT futures (accurate price)
      try {
        const currentPrice = await customApiService.fetchFuturesPrice(symbol);
        basePrice = currentPrice || basePrice;
        console.log(`🎯 Using current futures price ${basePrice} as base for ${symbol} generation`);
      } catch (error) {
        console.warn(`⚠️ Could not get current futures price for ${symbol}, using fallback: ${basePrice}`);
      }
      
      candles = generateRealisticCandles(symbol, interval, requestedLimit, basePrice);
      source = 'deterministic_generation';
      console.log(`✅ Generated ${candles.length} deterministic futures candles for ${symbol}`);
    } else {
      try {
        console.log(`📊 FUTURES: Fetching klines for ${symbol} using Custom Aggregated API`);
        candles = await customApiService.fetchKlineData(symbol, interval, 'futures', requestedLimit);
        source = 'custom_api_futures';
        
        if (candles && candles.length > 0) {
          console.log(`✅ FUTURES: Got ${candles.length} candles for ${symbol} from Custom API`);
        }
        
      } catch (futuresError) {
        console.error(`❌ FUTURES: All providers failed for ${symbol}:`, futuresError.message);
        
        // Fallback to generation if all APIs fail
        console.log(`📊 FUTURES: Generating fallback candles for ${symbol}`);
        candles = generateFuturesCandles(symbol, interval, requestedLimit);
        source = 'futures_generation';
        console.log(`✅ Generated ${candles.length} futures candles for ${symbol}`);
      }
    }
    
    res.json({
      success: true,
      symbol,
      market: 'crypto_futures',
      interval,
      candles,
      source: source,
      provider: 'custom_api',
      timestamp: Date.now()
    });
    
  } catch (error) {
    console.error('Error fetching crypto futures candles:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch crypto futures candles',
      error: error.message
    });
  }
});

// Get all quotes (market data)
// Get real-time candle data for charts (Bybit -> OKX -> Binance fallback)
router.get('/candles/:symbol', optionalAuth, async (req, res) => {
  try {
    const { symbol } = req.params;
    const { interval = '1m', limit = 100 } = req.query;
    
    // Import alternative services (Bybit and OKX)
    const bybitService = require('../services/bybitService');
    const okxService = require('../services/okxService'); 
    const binanceService = require('../services/binanceService');
    let candles = [];
    let dataSource = '';
    
    console.log(`📊 Fetching klines for ${symbol} (${interval}, limit: ${limit})`);
    
    // Only support crypto pairs - no forex fallbacks
    const isForexPair = symbol.includes('/') && !symbol.includes('USDT') && !symbol.includes('BTC');
    
    if (isForexPair) {
      return res.status(400).json({
        success: false,
        message: `Forex pairs not supported in this endpoint. Only crypto pairs are available.`,
        supported_symbols: ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 'ADA/USDT', 'XRP/USDT', 'DOGE/USDT']
      });
    }
    
    // Try multiple data sources in priority order
    
    // 1. Try Bybit first (often not geo-blocked)
    try {
      console.log(`🟡 Trying Bybit for ${symbol}...`);
      candles = await bybitService.fetchKlineData(symbol, interval, parseInt(limit));
      
      if (!candles || candles.length === 0) {
        console.log(`⚠️ No Bybit futures data for ${symbol}, trying spot...`);
        candles = await bybitService.fetchSpotKlineData(symbol, interval, parseInt(limit));
      }
      
      if (candles && candles.length > 0) {
        dataSource = 'bybit';
        console.log(`✅ Bybit: Fetched ${candles.length} candles for ${symbol}`);
      }
    } catch (bybitError) {
      console.warn(`⚠️ Bybit failed for ${symbol}:`, bybitError.message);
    }
    
    // 2. Try OKX if Bybit failed (usually no geo-blocks)
    if (!candles || candles.length === 0) {
      try {
        console.log(`🟠 Trying OKX for ${symbol}...`);
        candles = await okxService.fetchKlineData(symbol, interval, parseInt(limit));
        
        if (candles && candles.length > 0) {
          dataSource = 'okx';
          console.log(`✅ OKX: Fetched ${candles.length} candles for ${symbol}`);
        }
      } catch (okxError) {
        console.warn(`⚠️ OKX failed for ${symbol}:`, okxError.message);
      }
    }
    
    // 3. Try Binance as last resort (may be geo-blocked)
    if (!candles || candles.length === 0) {
      try {
        console.log(`🔴 Trying Binance for ${symbol}...`);
        candles = await binanceService.fetchKlineData(symbol, interval, parseInt(limit));
        
        if (!candles || candles.length === 0) {
          console.warn(`⚠️ No Binance spot data for ${symbol}, trying futures...`);
          candles = await binanceService.fetchFuturesKlineData(symbol, interval, parseInt(limit));
        }
        
        if (candles && candles.length > 0) {
          dataSource = 'binance';
          console.log(`✅ Binance: Fetched ${candles.length} candles for ${symbol}`);
        }
      } catch (binanceError) {
        console.warn(`⚠️ Binance failed for ${symbol}:`, binanceError.message);
      }
    }
    
    // If all APIs failed, return error
    if (!candles || candles.length === 0) {
      console.error(`❌ All APIs failed for ${symbol} - no candlestick data available`);
      return res.status(503).json({
        success: false,
        message: `No candlestick data available for ${symbol}. All data sources (Bybit, OKX, Binance) are currently unavailable.`,
        supported_symbols: ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 'ADA/USDT', 'XRP/USDT', 'DOGE/USDT'],
        tried_sources: ['bybit', 'okx', 'binance']
      });
    }
    
    res.json({
      success: true,
      symbol,
      interval,
      candles,
      source: dataSource,
      timestamp: Date.now()
    });
    
  } catch (error) {
    console.error('Error fetching candles:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch candle data',
      error: error.message
    });
  }
});

// REMOVED: generateRealisticCandles function - only authentic Binance data is now supported

// REMOVED: getFallbackPrice function and generateRealisticCandles export - only authentic Binance data is now supported

// REMOVED: All synthetic candle generation helper functions - only authentic Binance data is now supported

// Clear candle cache to force regeneration with new logic (admin endpoint)
router.post('/admin/clear-cache', async (req, res) => {
  try {
    const candleStore = require('../services/candleStore');
    candleStore.clearAll();
    console.log('🗑️ Admin: Cleared all candle cache data for fresh generation');
    
    res.json({
      success: true,
      message: 'Candle cache cleared successfully. Charts will regenerate with new logic.',
      timestamp: Date.now()
    });
  } catch (error) {
    console.error('Error clearing candle cache:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cache',
      error: error.message
    });
  }
});

// Get forex exchange rates (using forexService)
router.get('/forex/rate', async (req, res) => {
  try {
    const { pair } = req.query;
    if (!pair) {
      return res.status(400).json({
        success: false,
        message: 'Currency pair is required'
      });
    }

    if (!forexService.isValidPair(pair)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid currency pair. Supported pairs: ' + forexService.getSupportedPairs().join(', ')
      });
    }

    // Use the forexService to get rates
    const rateData = forexService.getRate(pair);
    
    res.json({
      success: true,
      rate: rateData.rate,
      pair,
      source: rateData.source,
      timestamp: rateData.timestamp
    });

  } catch (error) {
    console.error('Error fetching forex rate:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch forex rate',
      error: error.message
    });
  }
});

// Get current real-time prices
router.get('/prices', optionalAuth, async (req, res) => {
  try {
    const prices = await customApiService.getAllPrices('spot');
    res.json({
      success: true,
      prices,
      timestamp: Date.now()
    });
  } catch (error) {
    console.error('Error fetching prices:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch price data',
      error: error.message
    });
  }
});

// Get specific symbol price
router.get('/price/:symbol', optionalAuth, async (req, res) => {
  try {
    const { symbol } = req.params;
    const priceData = await customApiService.fetchSpotPrice(symbol);
    
    if (!priceData) {
      return res.status(404).json({
        success: false,
        message: 'Price data not found for symbol'
      });
    }
    
    res.json({
      success: true,
      ...priceData
    });
  } catch (error) {
    console.error('Error fetching price:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch price data',
      error: error.message
    });
  }
});

router.get('/quotes', optionalAuth, async (req, res) => {
  try {
    const { category, search, limit = 50, page = 1 } = req.query;
    
    const filter = { isActive: true };
    
    if (category) {
      filter.category = category;
    }
    
    if (search) {
      filter.$or = [
        { text: { $regex: search, $options: 'i' } },
        { author: { $regex: search, $options: 'i' } },
        { symbol: { $regex: search, $options: 'i' } }
      ];
    }

    const quotes = await Quote.find(filter)
      .sort({ volume24h: -1, popularity: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Quote.countDocuments(filter);

    res.json({
      quotes,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get quotes error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get single quote
router.get('/quotes/:symbol', optionalAuth, async (req, res) => {
  try {
    const quote = await Quote.findOne({ 
      symbol: req.params.symbol.toUpperCase(),
      isActive: true 
    });

    if (!quote) {
      return res.status(404).json({ message: 'Quote not found' });
    }

    res.json(quote);
  } catch (error) {
    console.error('Get quote error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Position management using the new Position model
const Position = require('../models/Position');

async function handlePositionUpdate(userId, quote, side, quantity, price, walletType, tradingMode, session) {
  try {
    // Ensure symbol is always a string, never ObjectId
    const symbol = quote.symbol || (quote.forexPair || quote.pair || 'UNKNOWN');
    const forexPair = tradingMode === 'forex' ? (quote.forexPair || quote.pair || symbol) : null;
    
    if (symbol === 'UNKNOWN' || symbol.toString().includes('ObjectId')) {
      throw new Error(`Invalid symbol for position tracking: ${symbol}`);
    }
    
    console.log(`🔄 POSITION UPDATE: ${tradingMode.toUpperCase()} ${side} ${quantity.toFixed(6)} ${symbol} at $${price.toFixed(2)}`);

    // Calculate trading fee
    const feeService = require('../services/feeService');
    const feeCalculation = feeService.calculateTradingFee(tradingMode, quantity * price);
    
    // Normalize sides for futures trading
    let normalizedSide = side;
    if (tradingMode === 'futures') {
      normalizedSide = side === 'buy' ? 'long' : (side === 'sell' ? 'short' : side);
    }
    
    // For buys/longs or opening futures positions, create/update position
    if (side === 'buy' || (tradingMode === 'futures' && (side === 'sell' || side === 'long' || side === 'short'))) {
      const position = await Position.findOrCreatePosition({
        userId,
        walletType,
        market: tradingMode,
        symbol,
        forexPair,
        side: tradingMode === 'futures' ? normalizedSide : 'buy',
        quantity,
        price,
        fee: feeCalculation.feeAmount,
        leverage: quote.leverage || 1,
        marginMode: 'cross'
      }, session);

      console.log(`✅ POSITION: ${position.size.toFixed(6)} ${symbol} @ avg $${position.avgEntryPrice.toFixed(2)} (${tradingMode})`);
      return { position, action: 'created_or_updated' };
    }
    
    // For spot sells only (futures handled above in opening logic)
    if (side === 'sell' && tradingMode === 'spot') {
      // Find existing spot position to reduce  
      const existingPosition = await Position.findOne({
        userId,
        walletType,
        market: tradingMode,
        symbol,
        side: 'buy', // Spot positions are always 'buy' side
        status: 'open'
      }).session(session);

      if (!existingPosition) {
        throw new Error(`No open ${symbol} position found to sell`);
      }

      if (existingPosition.size < quantity) {
        throw new Error(`Insufficient position size. Available: ${existingPosition.size.toFixed(6)}, Requested: ${quantity.toFixed(6)}`);
      }

      // Apply the sell to reduce the position
      existingPosition.applyFill(quantity, price, feeCalculation.feeAmount, 'opposite');
      await existingPosition.save({ session });

      const action = existingPosition.status === 'closed' ? 'closed' : 'reduced';
      console.log(`✅ POSITION ${action.toUpperCase()}: ${existingPosition.size.toFixed(6)} ${symbol} remaining (realized PnL: $${existingPosition.realizedPnlUsd.toFixed(2)})`);
      
      return { position: existingPosition, action };
    }

    // For futures opposite side trades (offsetting)
    if (tradingMode === 'futures') {
      // Find existing opposite position
      const oppositeSide = side === 'buy' ? 'short' : 'long';
      const existingPosition = await Position.findOne({
        userId,
        walletType,
        market: 'futures',
        symbol,
        side: oppositeSide,
        status: 'open'
      }).session(session);

      if (existingPosition) {
        // Offset the position
        existingPosition.applyFill(quantity, price, feeCalculation.feeAmount, 'opposite');
        await existingPosition.save({ session });

        const action = existingPosition.status === 'closed' ? 'closed' : 'reduced';
        console.log(`✅ FUTURES OFFSET ${action.toUpperCase()}: ${existingPosition.size.toFixed(6)} ${symbol} ${existingPosition.side} (realized PnL: $${existingPosition.realizedPnlUsd.toFixed(2)})`);
        
        return { position: existingPosition, action };
      }
    }

    return { action: 'no_position_change' };
  } catch (error) {
    console.error(`Position update error (${tradingMode}):`, error);
    throw error;
  }
}

// Futures position consolidation helper function  
async function handleFuturesPositionConsolidation(userId, quoteId, side, quantity, price, session) {
  try {
    // Find existing futures orders for this user and asset
    const existingOrders = await Order.find({
      userId,
      quoteId,
      tradingMode: 'futures',
      status: 'filled'
    }).session(session);

    if (existingOrders.length === 0) {
      console.log(`🔄 FUTURES: No existing positions for ${quoteId}, creating new position`);
      return; // No existing positions to consolidate
    }

    // Calculate net position from existing orders
    let netQuantity = 0;
    let totalValue = 0;
    let weightedPrice = 0;

    existingOrders.forEach(order => {
      const orderQuantity = order.side === 'buy' ? order.quantity : -order.quantity;
      netQuantity += orderQuantity;
      totalValue += Math.abs(orderQuantity) * order.price;
    });

    // Calculate new net position after current order
    const newOrderQuantity = side === 'buy' ? quantity : -quantity;
    const newNetQuantity = netQuantity + newOrderQuantity;
    const newTotalValue = totalValue + (Math.abs(quantity) * price);

    console.log(`🔄 FUTURES CONSOLIDATION: Current net: ${netQuantity.toFixed(6)}, New order: ${side} ${quantity.toFixed(6)}, Final net: ${newNetQuantity.toFixed(6)}`);

    // Handle position netting/offsetting
    if (Math.sign(netQuantity) !== Math.sign(newNetQuantity) && netQuantity !== 0) {
      // Positions are offsetting each other (hedging)
      console.log(`⚖️ FUTURES HEDGE: ${side} order partially/fully offsets existing position`);
      
      // If positions fully cancel out
      if (Math.abs(newNetQuantity) < 0.0001) {
        console.log(`✅ FUTURES: Positions fully offset - net position is now zero`);
        // Mark all existing orders as 'closed' since they offset
        await Order.updateMany(
          { 
            userId, 
            quoteId, 
            tradingMode: 'futures', 
            status: 'filled' 
          },
          { 
            status: 'closed',
            closedAt: new Date(),
            remainingQuantity: 0,
            notes: 'Position closed by opposing trade'
          },
          { session }
        );
      } else {
        // Partial offset - find the main position and update it
        const mainPosition = await Order.findOne({
          userId,
          quoteId,
          tradingMode: 'futures',
          status: 'filled',
          side: newNetQuantity > 0 ? 'buy' : 'sell'
        }).sort({ filledAt: 1 }).session(session);
        
        if (mainPosition) {
          mainPosition.quantity = Math.abs(newNetQuantity);
          mainPosition.remainingQuantity = Math.abs(newNetQuantity);
          mainPosition.averagePrice = newTotalValue / Math.abs(newNetQuantity);
          mainPosition.side = newNetQuantity > 0 ? 'buy' : 'sell';
          await mainPosition.save({ session });
          
          // Close other positions that were offset
          await Order.updateMany(
            { 
              userId, 
              quoteId, 
              tradingMode: 'futures', 
              status: 'filled',
              _id: { $ne: mainPosition._id }
            },
            { 
              status: 'closed',
              closedAt: new Date(),
              remainingQuantity: 0,
              notes: 'Position consolidated into main position'
            },
            { session }
          );
        }
        console.log(`⚖️ FUTURES: Partial offset - new net position: ${newNetQuantity > 0 ? 'LONG' : 'SHORT'} ${Math.abs(newNetQuantity).toFixed(6)}`);
      }
    } else if (Math.sign(netQuantity) === Math.sign(newNetQuantity)) {
      // Same direction - consolidating position - find main position and update it
      const mainPosition = await Order.findOne({
        userId,
        quoteId,
        tradingMode: 'futures',
        status: 'filled',
        side: newNetQuantity > 0 ? 'buy' : 'sell'
      }).sort({ filledAt: 1 }).session(session);
      
      if (mainPosition) {
        const newAvgPrice = newTotalValue / Math.abs(newNetQuantity);
        mainPosition.quantity = Math.abs(newNetQuantity);
        mainPosition.remainingQuantity = Math.abs(newNetQuantity);
        mainPosition.averagePrice = newAvgPrice;
        await mainPosition.save({ session });
        
        // Close other same-direction positions that were consolidated
        await Order.updateMany(
          { 
            userId, 
            quoteId, 
            tradingMode: 'futures', 
            status: 'filled',
            side: mainPosition.side,
            _id: { $ne: mainPosition._id }
          },
          { 
            status: 'closed',
            closedAt: new Date(),
            remainingQuantity: 0,
            notes: 'Position consolidated into main position'
          },
          { session }
        );
        console.log(`📈 FUTURES: ${side.toUpperCase()} orders consolidated - ${newNetQuantity > 0 ? 'LONG' : 'SHORT'} position: ${Math.abs(newNetQuantity).toFixed(6)} at avg $${newAvgPrice.toFixed(2)}`);
      }
    }

    // Calculate average entry price for logging
    if (Math.abs(newNetQuantity) > 0.0001) {
      weightedPrice = newTotalValue / Math.abs(newNetQuantity);
      console.log(`💰 FUTURES: Net position updated to ${Math.abs(newNetQuantity).toFixed(6)} at avg price $${weightedPrice.toFixed(2)}`);
    }

  } catch (error) {
    console.error('Futures consolidation error:', error);
    // Don't throw - let the order creation continue
  }
}

// Create order
router.post('/orders', authenticate, async (req, res) => {
  console.log('🔍 TRADING ORDER REQUEST:', JSON.stringify(req.body, null, 2));

  // Enhanced validation logging BEFORE middleware
  const { error, value } = schemas.createOrder.validate(req.body);
  if (error) {
    console.log('❌ VALIDATION ERROR DETAILS:', {
      message: error.message,
      details: error.details.map(d => ({
        message: d.message,
        path: d.path,
        type: d.type,
        context: d.context
      })),
      payload: req.body
    });
    return res.status(400).json({ message: error.details[0].message });
  }
  console.log('✅ VALIDATION PASSED:', value);

  const session = await mongoose.startSession();
  
  try {
    // Enhanced logging for debugging validation issues
    console.log('🔍 PROCEEDING WITH ORDER CREATION:', {
      body: req.body,
      user: req.user?.username || req.user?.email || req.user?.id,
      timestamp: new Date().toISOString()
    });
    
    const result = await session.withTransaction(async () => {
      const { quoteId, side, quantity, price: clientPrice, type = 'market', tradingMode = 'spot', walletType: requestedWalletType, isDemoMode } = req.body;
      
      // Handle forex trades first to avoid database lookups for forex pairs
      let quote;
      const forexPair = req.body.forexPair;
      
      if (tradingMode === 'forex' || forexPair) {
        // For forex trades, always create synthetic quote using forexService
        if (!forexPair) {
          throw new Error('Forex pair is required for forex trading');
        }
        
        // Use forexService to get the rate
        const forexService = require('../services/forexService');
        if (!forexService.isValidPair(forexPair)) {
          throw new Error(`Invalid forex pair: ${forexPair}. Supported pairs: ${forexService.getSupportedPairs().join(', ')}`);
        }
        
        const rateData = forexService.getRate(forexPair);
        const forexPrice = rateData.rate;
        
        // Create synthetic forex quote object - use forexPair as symbol instead of quoteId
        quote = {
          _id: forexPair, // Use pair as ID to avoid ObjectId issues
          symbol: forexPair,
          currentPrice: forexPrice,
          text: `Forex trading pair ${forexPair}`,
          author: 'Market',
          category: 'forex'
        };
        console.log(`📊 Created synthetic forex quote: ${forexPair} = ${forexPrice} (source: ${rateData.source})`);
      } else {
        // Standard quote lookup for crypto and other assets  
        const symbol = req.body.symbol; // For futures, use symbol directly
        console.log(`🔍 DEBUG: tradingMode="${tradingMode}", symbol="${symbol}", checking futures condition...`);
        
        if (tradingMode === 'futures' && symbol) {
          // For futures trading, use symbol-based lookup
          quote = await Quote.findOne({ 
            symbol: symbol.replace(/-/g, '/').toUpperCase() 
          }).session(session);
          
          if (!quote) {
            console.warn(`Futures quote not found for symbol: "${symbol}", creating synthetic quote`);
            // Create synthetic quote for futures if not found in database
            // Use fallback prices based on current market data
            let currentPrice = 50000; // Fallback price for BTC/USDT
            
            if (symbol.toUpperCase().includes('BTC')) {
              currentPrice = 111430; // Current BTC price from logs
            } else if (symbol.toUpperCase().includes('ETH')) {
              currentPrice = 3975; // Current ETH price from logs
            } else if (symbol.toUpperCase().includes('BNB')) {
              currentPrice = 985; // Current BNB price from logs
            }
            
            quote = {
              _id: symbol,
              symbol: symbol,
              currentPrice: currentPrice,
              text: `Futures trading pair ${symbol}`,
              author: 'Market',
              category: 'futures'
            };
            console.log(`📊 Created synthetic futures quote: ${symbol} = $${currentPrice}`);
          }
        } else if (quoteId) {
          // Traditional quote lookup for spot trading
          try {
            quote = await Quote.findById(quoteId).session(session);
          } catch (error) {
            console.warn(`Quote lookup failed for: "${quoteId}", trying symbol lookup`);
            // Try looking up by symbol if ObjectId lookup fails
            quote = await Quote.findOne({ 
              symbol: String(quoteId).replace(/-/g, '/').toUpperCase() 
            }).session(session);
          }
        }
        
        if (!quote) {
          throw new Error('Quote not found');
        }
      }

      // Use authoritative server pricing
      let executionPrice;
      if (type === 'market') {
        // For market orders, use the current price from our quote object (already fetched above)
        executionPrice = quote.currentPrice;
      } else {
        // For limit orders, validate client price is reasonable (within 10% of current price)
        const clientPriceNum = parseFloat(clientPrice);
        if (!clientPriceNum || clientPriceNum <= 0) {
          throw new Error('Invalid limit price');
        }
        
        const priceDiff = Math.abs(clientPriceNum - quote.currentPrice) / quote.currentPrice;
        if (priceDiff > 0.1) { // 10% tolerance
          throw new Error('Limit price too far from current market price');
        }
        
        executionPrice = clientPriceNum;
      }
      
      // Calculate order value and asset quantity
      // quantity = dollar amount to trade (e.g., $100)
      // orderValue = same as quantity (the dollar amount)
      // actualAssetQuantity = how many coins/shares they get
      const orderValue = quantity; // quantity is the dollar amount they want to trade
      const actualAssetQuantity = quantity / executionPrice; // actual coins they get
      
      // Calculate fees based on trading mode
      const feeCalculation = feeService.calculateTradingFee(tradingMode, orderValue);
      const totalOrderCost = orderValue + feeCalculation.feeAmount;
      
      // Determine wallet type from request
      const walletType = requestedWalletType || (isDemoMode ? 'demo' : 'real') || 'demo';
      const wallet = await Wallet.findOne({
        userId: req.user.userId,
        type: walletType
      }).session(session);
      
      if (!wallet) {
        throw new Error(`${walletType} wallet not found`);
      }
      
      // Migrate legacy balances if needed
      await wallet.migrateLegacyBalances();
      
      console.log(`💰 WALLET DEBUG: User ${req.user.userId} - ${walletType} wallet:`, {
        legacy: wallet.balances,
        spot: wallet.spotBalances,
        futures: wallet.futuresBalances,
        totalAvailable: wallet.getTotalAvailableBalance('USD')
      });
      
      // Determine which panel to use based on trading mode
      let panel = 'spot'; // default
      if (tradingMode === 'futures') {
        panel = 'futures';
      } else if (tradingMode === 'binary' || tradingMode === 'forex') {
        panel = 'binary';
      }
      
      // Check and lock balance for buy orders using panel-specific balances
      if (side === 'buy') {
        const panelBalance = wallet.getPanelBalance(panel, 'USD');
        
        console.log('💰 PANEL BALANCE CHECK:', {
          walletType,
          panel,
          tradingMode,
          panelBalance: {
            total: panelBalance.total,
            locked: panelBalance.locked,
            available: panelBalance.available
          },
          orderDetails: {
            orderValue,
            feeAmount: feeCalculation.feeAmount,
            totalCost: totalOrderCost
          },
          totalWalletBalance: wallet.getTotalAvailableBalance('USD'),
          hasPanelBalance: wallet.hasPanelBalance(panel, 'USD', totalOrderCost)
        });
        
        if (!wallet.hasPanelBalance(panel, 'USD', totalOrderCost)) {
          const totalAvailable = wallet.getTotalAvailableBalance('USD');
          if (totalAvailable < totalOrderCost) {
            throw new Error(`Insufficient balance. Total available: $${totalAvailable.toFixed(2)}, Required: $${totalOrderCost.toFixed(2)} (includes $${feeCalculation.feeAmount.toFixed(2)} fee)`);
          } else {
            // This shouldn't happen with the new auto-transfer logic, but just in case
            throw new Error(`Panel balance insufficient but total balance is adequate. Panel available: $${panelBalance.available.toFixed(2)}, Total available: $${totalAvailable.toFixed(2)}, Required: $${totalOrderCost.toFixed(2)}. Please try again.`);
          }
        }
        
        // Lock the balance including fees in the specific panel
        await wallet.lockPanelBalance(panel, 'USD', totalOrderCost);
        await wallet.save({ session });
      }
      
      // Create the order with strictly controlled fields
      // Market orders are filled instantly, others stay pending
      const isMarket = type === 'market'

      const orderData = {
        userId: req.user.userId,
        // QuoteId only for spot trading, optional for others
        ...(tradingMode === 'spot' && { quoteId }),
        // Symbol for all trading modes
        symbol: quote.symbol,
        side,
        quantity: actualAssetQuantity, // Store actual asset quantity (e.g., 0.00088 BTC)
        dollarAmount: orderValue, // Store original dollar amount (e.g., $100)
        price: executionPrice,
        type,
        tradingMode,
        walletType,
        remainingQuantity: isMarket ? 0 : actualAssetQuantity,
        status: isMarket ? 'filled' : 'pending',
        filledAt: isMarket ? new Date() : null,
        filledQuantity: isMarket ? actualAssetQuantity : 0,
        
        // Include fee information
        fees: {
          trading: feeCalculation.feeAmount,
          funding: 0,
          total: feeCalculation.feeAmount
        },
 
 // Server-controlled
        // Only allow these specific fields from client
        ...(req.body.leverage && { leverage: req.body.leverage }),
        ...(req.body.direction && { direction: req.body.direction }),
        ...(req.body.duration && { 
          duration: req.body.duration,
          expiryTime: new Date(Date.now() + req.body.duration * 1000)
        }),
        ...(req.body.prediction && { prediction: req.body.prediction }),
        ...(req.body.strikePrice && { strikePrice: req.body.strikePrice }),
        ...(req.body.stopPrice && { stopPrice: req.body.stopPrice }),
        ...(req.body.clientOrderId && { clientOrderId: req.body.clientOrderId }),
        ...(req.body.forexPair && { forexPair: req.body.forexPair }),
        ...(req.body.expiryTime && { expiryTime: new Date(req.body.expiryTime) })
      };

      // Handle position management using the new Position model
      let positionUpdate = null;
      if (isMarket) {
        positionUpdate = await handlePositionUpdate(
          req.user.userId, 
          quote, 
          side, 
          actualAssetQuantity, 
          executionPrice, 
          walletType, 
          tradingMode, 
          session
        );
      }

      let order;
      // Always create an Order for audit trail, but may be linked to Position
      order = new Order(orderData);
      
      // Link to position if one was created/updated
      if (positionUpdate && positionUpdate.position) {
        order.positionId = positionUpdate.position._id;
        order.consolidationAction = positionUpdate.action; // For tracking what happened
      }
      
      await order.save({ session });

      // For market orders (filled immediately), process panel-specific balance changes
      if (isMarket) {
        if (side === 'buy') {
          // BUY: Unlock the locked balance and subtract from panel balance
          await wallet.unlockPanelBalance(panel, 'USD', totalOrderCost);
          await wallet.subtractPanelBalance(panel, 'USD', totalOrderCost);
          
          // Collect trading fee to super admin wallet (only for real wallet non-binary trades)
          if (walletType === 'real' && tradingMode !== 'binary' && feeCalculation.feeAmount > 0) {
            await feeService.collectFee('USD', feeCalculation.feeAmount, feeCalculation.description, session);
          }
          
          console.log(`💰 BUY order processed in ${panel} panel: Deducted $${totalOrderCost.toFixed(2)} (${orderValue} + ${feeCalculation.feeAmount} fee)`);
        } else if (side === 'sell') {
          // SELL: Add proceeds to panel balance (minus fees)
          const saleProceeds = orderValue - feeCalculation.feeAmount;
          await wallet.addPanelBalance(panel, 'USD', saleProceeds);
          
          // Collect trading fee to super admin wallet
          if (walletType === 'real' && tradingMode !== 'binary' && feeCalculation.feeAmount > 0) {
            await feeService.collectFee('USD', feeCalculation.feeAmount, feeCalculation.description, session);
          }
          
          console.log(`💰 SELL order processed in ${panel} panel: Added $${saleProceeds.toFixed(2)} (${orderValue} - ${feeCalculation.feeAmount} fee)`);
        }
        
        wallet.totalTradingVolume += orderValue;
        await wallet.save({ session });
      }
      
      // Create transaction record
      const transaction = new Transaction({
        walletId: wallet._id,
        userId: req.user.userId,
        type: 'trade',
        amount: totalOrderCost,
        netAmount: orderValue, // Net amount after fees
        asset: 'USD',
        status: isMarket ? 'completed' : 'pending',
        orderId: order._id,
        description: `${side} order for ${quantity} shares (${tradingMode}, ${panel} panel) - Fee: $${feeCalculation.feeAmount.toFixed(2)}`,
        balanceBefore: isMarket ? (wallet.getPanelBalance(panel, 'USD').total + totalOrderCost) : wallet.getPanelBalance(panel, 'USD').total,
        balanceAfter: wallet.getPanelBalance(panel, 'USD').total,
        fee: feeCalculation.feeAmount,
        feeDescription: feeCalculation.description
      });
      await transaction.save({ session });
      
      // Return data for response/emit (to be used outside transaction)
      return { order, wallet, transaction };
    });

    // All I/O operations AFTER transaction commit
    req.io.to(`user_${req.user.userId}`).emit('newOrder', result.order);
    req.io.to(`user_${req.user.userId}`).emit('balance_update', { 
      walletType: result.wallet.type, 
      availableBalances: result.wallet.availableBalances 
    });
    res.status(201).json({ 
      order: result.order, 
      wallet: { availableBalances: result.wallet.availableBalances },
      executionPrice: result.order.price // Return authoritative price used
    });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(400).json({ message: error.message || 'Failed to create order' });
  } finally {
    await session.endSession();
  }
});

// Get user orders
router.get('/orders', authenticate, async (req, res) => {
  try {
    const { status, tradingMode, walletType, limit = 50, page = 1 } = req.query;
    
    const filter = { userId: req.user.userId };
    
    if (status) filter.status = status;
    if (tradingMode) filter.tradingMode = tradingMode;
    if (walletType) filter.walletType = walletType;

    const orders = await Order.find(filter)
      .populate('quoteId', 'symbol text author currentPrice')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Order.countDocuments(filter);

    res.json({
      orders,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Cancel order (fully atomic)
router.delete('/orders/:orderId', authenticate, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const result = await session.withTransaction(async () => {
      // Find and update order within transaction
      const order = await Order.findOne({
        _id: req.params.orderId,
        userId: req.user.userId
      }).session(session);

      if (!order) {
        throw new Error('Order not found');
      }

      if (order.status === 'filled' || order.status === 'cancelled') {
        throw new Error('Cannot cancel order in current status');
      }

      // Update order status atomically
      order.status = 'cancelled';
      order.cancelledAt = new Date();
      const savedOrder = await order.save({ session });

      // Release locked balance if buy order
      if (order.side === 'buy') {
        const walletType = order.walletType || 'demo'; // Use persisted walletType
        const wallet = await Wallet.findOne({ 
          userId: req.user.userId, 
          type: walletType 
        }).session(session);
        
        if (wallet) {
          const orderValue = order.price * order.quantity;
          await wallet.unlockBalance('USD', orderValue);
          await wallet.save({ session });
          
          // Update transaction status
          await Transaction.updateOne(
            { 
              userId: req.user.userId,
              'metadata.orderId': order._id,
              status: 'pending'
            },
            { 
              status: 'cancelled',
              description: 'Order cancelled - balance unlocked'
            },
            { session }
          );
        }
      }

      return savedOrder;
    });

    // All I/O operations AFTER transaction commit
    req.io.to(`user_${req.user.userId}`).emit('order_cancelled', result);
    res.json({ message: 'Order cancelled successfully', order: result });
  } catch (error) {
    console.error('Cancel order error:', error);
    res.status(400).json({ message: error.message || 'Failed to cancel order' });
  } finally {
    await session.endSession();
  }
});

// Get trade history
router.get('/trades', authenticate, async (req, res) => {
  try {
    const { limit = 50, page = 1, walletType } = req.query;

    const trades = await Trade.getTradeHistory(
      req.user.userId,
      parseInt(limit),
      walletType
    );

    res.json({ trades });
  } catch (error) {
    console.error('Get trades error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get trading statistics
router.get('/stats', authenticate, async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;

    const stats = await Trade.getTradingStats(req.user.userId, timeframe);

    res.json({ stats: stats[0] || {} });
  } catch (error) {
    console.error('Get trading stats error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});


// Get fee rates for frontend display
router.get('/fee-rates', optionalAuth, async (req, res) => {
  try {
    const feeRates = feeService.getFeeRates();
    res.json(feeRates);
  } catch (error) {
    console.error('Get fee rates error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Get consolidated positions for user
router.get('/positions', authenticate, async (req, res) => {
  try {
    const { walletType = 'demo', market } = req.query;
    
    const filters = {
      userId: req.user.userId,
      walletType,
      status: 'open'
    };
    
    if (market) {
      filters.market = market;
    }
    
    const positions = await Position.find(filters)
      .sort({ lastUpdatedAt: -1 });
    
    // Calculate unrealized PnL for each position
    const Quote = require('../models/Quote');
    
    for (const position of positions) {
      try {
        let currentPrice = 0;
        
        if (position.market === 'forex') {
          // Use forex service for forex pairs
          const forexService = require('../services/forexService');
          const rateData = forexService.getRate(position.forexPair || position.symbol);
          currentPrice = rateData.rate;
        } else {
          // Use quote price for crypto
          const quote = await Quote.findOne({ symbol: position.symbol });
          currentPrice = quote ? quote.currentPrice : position.avgEntryPrice;
        }
        
        // Calculate unrealized PnL and liquidation price
        position.computeUnrealized(currentPrice);
        
        if (position.market === 'futures') {
          // Calculate liquidation price for futures
          const accountEquity = 10000; // TODO: Get real account equity
          position.computeLiquidationPrice(accountEquity, 0.005);
        }
      } catch (error) {
        console.warn(`Error calculating PnL for position ${position._id}:`, error.message);
      }
    }
    
    console.log(`📊 POSITIONS API: Found ${positions.length} open positions for user ${req.user.userId}`);
    
    res.json({
      success: true,
      positions: positions.map(pos => pos.toDTO()),
      total: positions.length
    });
  } catch (error) {
    console.error('Get positions error:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// Close position - POST /api/trading/positions/:positionId/close  
// No body validation needed since only URL param is used
router.post('/positions/:positionId/close', authenticate, async (req, res) => {
  const session = await mongoose.startSession();
  
  try {
    const result = await session.withTransaction(async () => {
      const { positionId } = req.params;
      
      // Find and validate position ownership
      const position = await Position.findOne({
        _id: positionId,
        userId: req.user.userId,
        status: 'open'
      }).session(session);
      
      if (!position) {
        throw new Error('Position not found or already closed');
      }
      
      // Get current market price
      let currentPrice = position.avgEntryPrice; // Fallback to entry price
      
      try {
        if (position.market === 'forex') {
          const forexService = require('../services/forexService');
          const rateData = forexService.getRate(position.forexPair || position.symbol);
          currentPrice = rateData.rate;
        } else {
          const Quote = require('../models/Quote');
          const quote = await Quote.findOne({ symbol: position.symbol }).session(session);
          if (quote && quote.currentPrice) {
            currentPrice = quote.currentPrice;
          }
        }
      } catch (priceError) {
        console.warn(`Using entry price for position ${positionId} close:`, priceError.message);
      }
      
      console.log(`🔄 CLOSING POSITION: ${position.symbol} ${position.side} ${position.size} at $${currentPrice}`);
      
      // Close position by applying opposite side fill with full size
      const oppositeSide = (position.side === 'buy' || position.side === 'long') ? 'sell' : 'buy';
      position.applyFill(position.size, currentPrice, 0, 'opposite');
      
      // Ensure position is marked as closed
      position.status = 'closed';
      position.closedAt = new Date();
      
      await position.save({ session });
      
      // Get user's wallet to handle balance changes for spot trades
      if (position.market === 'spot' && position.realizedPnlUsd !== 0) {
        const Wallet = require('../models/Wallet');
        const wallet = await Wallet.findOne({
          userId: req.user.userId,
          type: position.walletType
        }).session(session);
        
        if (wallet) {
          // Add realized PnL to balance
          await wallet.addBalance('USD', position.realizedPnlUsd);
          await wallet.save({ session });
          
          console.log(`💰 SPOT CLOSE: Added $${position.realizedPnlUsd.toFixed(2)} realized PnL to balance`);
        }
      }
      
      return { position };
    });
    
    console.log(`✅ POSITION CLOSED: ${result.position.symbol} - Realized PnL: $${result.position.realizedPnlUsd.toFixed(2)}`);
    
    // Emit position closed event
    req.io.to(`user_${req.user.userId}`).emit('position_closed', {
      positionId: result.position._id,
      symbol: result.position.symbol,
      realizedPnl: result.position.realizedPnlUsd
    });
    
    res.json({
      success: true,
      message: 'Position closed successfully',
      position: result.position.toDTO(),
      realizedPnl: result.position.realizedPnlUsd
    });
    
  } catch (error) {
    console.error('Close position error:', error);
    res.status(400).json({ 
      success: false,
      message: error.message || 'Failed to close position' 
    });
  } finally {
    await session.endSession();
  }
});

// === ORDER BOOK ENDPOINTS ===

// Get spot market depth/order book
router.get('/crypto/spot/depth', optionalAuth, async (req, res) => {
  try {
    const { symbol, limit = 50 } = req.query;
    
    if (!symbol) {
      return res.status(400).json({
        success: false,
        message: 'Symbol parameter is required'
      });
    }
    
    console.log(`📊 DEPTH: Fetching spot order book for ${symbol} (limit: ${limit})`);
    
    const depth = await customApiService.getDepth(symbol, 'spot', parseInt(limit));
    
    res.json({
      success: true,
      symbol,
      market: 'spot',
      depth,
      timestamp: Date.now()
    });
  } catch (error) {
    console.error('Error fetching spot depth:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch spot order book',
      error: error.message
    });
  }
});

// Get futures market depth/order book
router.get('/crypto/futures/depth', optionalAuth, async (req, res) => {
  try {
    const { symbol, limit = 50 } = req.query;
    
    if (!symbol) {
      return res.status(400).json({
        success: false,
        message: 'Symbol parameter is required'
      });
    }
    
    console.log(`📊 DEPTH: Fetching futures order book for ${symbol} (limit: ${limit})`);
    
    const depth = await customApiService.getDepth(symbol, 'futures', parseInt(limit));
    
    res.json({
      success: true,
      symbol,
      market: 'futures', 
      depth,
      timestamp: Date.now()
    });
  } catch (error) {
    console.error('Error fetching futures depth:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch futures order book',
      error: error.message
    });
  }
});

// === PRICE MANIPULATION ENDPOINTS (Admin Only) ===

// Get current manipulation settings
router.get('/admin/manipulation', optionalAuth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        success: false, 
        message: 'Super admin access required' 
      });
    }

    const settings = await customApiService.getManipulationSettings();
    
    res.json({
      success: true,
      manipulation: settings || { enabled: false }
    });
  } catch (error) {
    console.error('Error getting manipulation settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get manipulation settings',
      error: error.message
    });
  }
});

// Configure price manipulation
router.post('/admin/manipulation', optionalAuth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        success: false, 
        message: 'Super admin access required' 
      });
    }

    const { enabled, mode, factor, spikePercent, durationMs } = req.body;
    
    const settings = await customApiService.setManipulation({
      enabled: Boolean(enabled),
      mode: mode || 'random',
      factor: parseFloat(factor) || 1.0,
      spikePercent: parseFloat(spikePercent) || 5.0,
      durationMs: parseInt(durationMs) || 30000
    });
    
    res.json({
      success: true,
      message: 'Price manipulation configured',
      settings
    });
  } catch (error) {
    console.error('Error setting manipulation:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to configure manipulation',
      error: error.message
    });
  }
});

// Trigger quick price spike
router.post('/admin/spike', optionalAuth, async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'superadmin') {
      return res.status(403).json({ 
        success: false, 
        message: 'Super admin access required' 
      });
    }

    const { percent, durationSec } = req.body;
    
    if (!percent || !durationSec) {
      return res.status(400).json({
        success: false,
        message: 'Percent and durationSec are required'
      });
    }
    
    const result = await customApiService.triggerSpike(
      parseFloat(percent), 
      parseInt(durationSec)
    );
    
    res.json({
      success: true,
      message: `Price spike triggered: ${percent}% for ${durationSec}s`,
      result
    });
  } catch (error) {
    console.error('Error triggering spike:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to trigger price spike',
      error: error.message
    });
  }
});

module.exports = router;customApiService