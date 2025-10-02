const express = require('express');
const router = express.Router();

/**
 * Convert "BTCUSDT" → "BTC/USDT"
 * If a slash already exists, just return the symbol unchanged.
 */
function toInternalSymbol(mds, sym) {
  if (!sym) return sym;
  
  // If symbol already has slash, return as is
  if (sym.includes('/')) return sym;
  
  // Try to parse symbol (add your own logic based on your symbol format)
  // Simple implementation for common patterns
  if (sym.endsWith('USDT')) {
    return sym.replace('USDT', '/USDT');
  }
  if (sym.endsWith('BTC')) {
    return sym.replace('BTC', '/BTC');
  }
  
  return sym; // Return original if no pattern matches
}

/**
 * Convert symbol back to exchange format "BTC/USDT" → "BTCUSDT"
 */
function fromInternalSymbol(sym) {
  if (!sym) return sym;
  return sym.replace(/\//g, '');
}

/**
 * Convert interval string into milliseconds.
 * Examples: "1m" → 60000, "1h" → 3600000
 */
function intervalToMs(interval) {
  const multipliers = { m: 60000, h: 3600000, d: 86400000 };
  const match = /^(\d+)([mhd])$/.exec(interval);
  return match ? parseInt(match[1]) * multipliers[match[2]] : 60000;
}

/* ================================
   Spot price endpoints - FIXED
   ================================ */

// GET /api/v3/ticker/price → all spot prices
router.get('/api/v3/ticker/price', (req, res) => {
  try {
    const mds = req.app.locals.marketDataService;
    
    // Get order books and extract latest prices
    const result = [];
    
    // Iterate through spot symbols and get their order books
    mds.spotSymbols.forEach(symbol => {
      const rawSymbol = fromInternalSymbol(symbol);
      const orderBook = mds.getOrderBook(rawSymbol, 'spot');
      
      if (orderBook && orderBook.bids && orderBook.bids.length > 0) {
        // Use the best bid price as current price
        const bestBid = parseFloat(orderBook.bids[0][0]);
        result.push({
          symbol: symbol,
          price: bestBid.toString()
        });
      }
    });
    
    res.json(result);
  } catch (err) {
    console.error('Error fetching spot prices:', err.message);
    res.status(500).json({ error: 'Failed to fetch spot prices' });
  }
});

// GET /api/v3/ticker/price/:symbol → single spot price
router.get('/api/v3/ticker/price/:symbol', (req, res) => {
  try {
    const mds = req.app.locals.marketDataService;
    const internal = toInternalSymbol(mds, req.params.symbol);
    const rawSymbol = fromInternalSymbol(internal);
    
    const orderBook = mds.getOrderBook(rawSymbol, 'spot');
    if (!orderBook || !orderBook.bids || orderBook.bids.length === 0) {
      return res.status(404).json({ error: 'Symbol not found' });
    }
    
    const bestBid = parseFloat(orderBook.bids[0][0]);
    res.json({ 
      symbol: req.params.symbol, 
      price: bestBid.toString() 
    });
    // ✅ Add debug here
    console.log(`📡 REST API → ${req.params.symbol} = ${bestBid}`);
  } catch (err) {
    console.error(`Error fetching spot price for ${req.params.symbol}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch spot price' });
  }
});

/* ================================
   Futures price endpoints - FIXED
   ================================ */

// GET /fapi/v1/ticker/price → all futures prices
router.get('/fapi/v1/ticker/price', (req, res) => {
  try {
    const mds = req.app.locals.marketDataService;
    const result = [];
    
    // Iterate through futures symbols and get their order books
    mds.futuresSymbols.forEach(symbol => {
      const rawSymbol = fromInternalSymbol(symbol);
      const orderBook = mds.getOrderBook(rawSymbol, 'futures');
      
      if (orderBook && orderBook.bids && orderBook.bids.length > 0) {
        const bestBid = parseFloat(orderBook.bids[0][0]);
        result.push({
          symbol: symbol,
          price: bestBid.toString()
        });
      }
    });
    
    res.json(result);
  } catch (err) {
    console.error('Error fetching futures prices:', err.message);
    res.status(500).json({ error: 'Failed to fetch futures prices' });
  }
});

// GET /fapi/v1/ticker/price/:symbol → single futures price
router.get('/fapi/v1/ticker/price/:symbol', (req, res) => {
  try {
    const mds = req.app.locals.marketDataService;
    const internal = toInternalSymbol(mds, req.params.symbol);
    const rawSymbol = fromInternalSymbol(internal);
    
    const orderBook = mds.getOrderBook(rawSymbol, 'futures');
    if (!orderBook || !orderBook.bids || orderBook.bids.length === 0) {
      return res.status(404).json({ error: 'Symbol not found' });
    }
    
    const bestBid = parseFloat(orderBook.bids[0][0]);
    res.json({ 
      symbol: req.params.symbol, 
      price: bestBid.toString() 
    });
  } catch (err) {
    console.error(`Error fetching futures price for ${req.params.symbol}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch futures price' });
  }
});

/* ================================
   Spot klines (candles) - FIXED
   ================================ */

router.get('/api/v3/klines', (req, res) => {
  const { symbol, interval = '1m', limit = 500 } = req.query;
  if (!symbol) return res.status(400).json({ error: 'symbol required' });

  try {
    const mds = req.app.locals.marketDataService;
    const internal = toInternalSymbol(mds, symbol);
    const rawSymbol = fromInternalSymbol(internal);
    
    const candles = mds.getCandles(rawSymbol, interval, 'spot', parseInt(limit));
    
    if (!candles || candles.length === 0) {
      return res.status(404).json({ error: 'No candle data available for symbol' });
    }
    
    const ms = intervalToMs(interval);
    const formattedCandles = candles.map(c => [
      c[0].toString(),        // openTime
      c[1].toString(),        // open
      c[2].toString(),        // high
      c[3].toString(),        // low
      c[4].toString(),        // close
      c[5].toString(),        // volume
      c[6].toString(),        // closeTime
      c[7].toString(),        // quoteAssetVolume
      c[8].toString(),        // numberOfTrades
      c[9].toString(),        // takerBuyBaseAssetVolume
      c[10].toString(),       // takerBuyQuoteAssetVolume
      c[11].toString()        // ignore
    ]);
    
    res.json(formattedCandles);
  } catch (err) {
    console.error(`Error fetching spot klines for ${symbol}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch spot klines' });
  }
});

/* ================================
   Futures klines (candles) - FIXED
   ================================ */

router.get('/fapi/v1/klines', (req, res) => {
  const { symbol, interval = '1m', limit = 500 } = req.query;
  if (!symbol) return res.status(400).json({ error: 'symbol required' });

  try {
    const mds = req.app.locals.marketDataService;
    const internal = toInternalSymbol(mds, symbol);
    const rawSymbol = fromInternalSymbol(internal);
    
    const candles = mds.getCandles(rawSymbol, interval, 'futures', parseInt(limit));
    
    if (!candles || candles.length === 0) {
      return res.status(404).json({ error: 'No candle data available for symbol' });
    }
    
    const ms = intervalToMs(interval);
    const formattedCandles = candles.map(c => [
      c[0].toString(),        // openTime
      c[1].toString(),        // open
      c[2].toString(),        // high
      c[3].toString(),        // low
      c[4].toString(),        // close
      c[5].toString(),        // volume
      c[6].toString(),        // closeTime
      c[7].toString(),        // quoteAssetVolume
      c[8].toString(),        // numberOfTrades
      c[9].toString(),        // takerBuyBaseAssetVolume
      c[10].toString(),       // takerBuyQuoteAssetVolume
      c[11].toString()        // ignore
    ]);
    
    res.json(formattedCandles);
  } catch (err) {
    console.error(`Error fetching futures klines for ${symbol}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch futures klines' });
  }
});

/* ================================
   Depth (order book) - FIXED
   ================================ */

router.get('/api/v3/depth', (req, res) => {
  const { symbol, limit = 50 } = req.query;
  if (!symbol) return res.status(400).json({ error: 'symbol required' });

  try {
    const mds = req.app.locals.marketDataService;
    const internal = toInternalSymbol(mds, symbol);
    const rawSymbol = fromInternalSymbol(internal);
    
    const depth = mds.getOrderBook(rawSymbol, 'spot', parseInt(limit));
    if (!depth) {
      return res.status(404).json({ error: 'Symbol not found' });
    }
    
    res.json({
      lastUpdateId: depth.lastUpdateId || Date.now(),
      bids: depth.bids || [],
      asks: depth.asks || []
    });
  } catch (err) {
    console.error(`Error fetching spot depth for ${symbol}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch spot depth' });
  }
});

router.get('/fapi/v1/depth', (req, res) => {
  const { symbol, limit = 50 } = req.query;
  if (!symbol) return res.status(400).json({ error: 'symbol required' });

  try {
    const mds = req.app.locals.marketDataService;
    const internal = toInternalSymbol(mds, symbol);
    const rawSymbol = fromInternalSymbol(internal);
    
    const depth = mds.getOrderBook(rawSymbol, 'futures', parseInt(limit));
    if (!depth) {
      return res.status(404).json({ error: 'Symbol not found' });
    }
    
    res.json({
      lastUpdateId: depth.lastUpdateId || Date.now(),
      bids: depth.bids || [],
      asks: depth.asks || []
    });
  } catch (err) {
    console.error(`Error fetching futures depth for ${symbol}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch futures depth' });
  }
});

module.exports = router;