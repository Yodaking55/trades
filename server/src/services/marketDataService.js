const WebSocket = require('ws');
const EventEmitter = require('events');

class MarketDataService extends EventEmitter {
  /**
   * Create a new market data service.
   * @param {object} opts
   * @param {string[]} opts.spotSymbols Array of symbols to subscribe on spot (e.g. ["BTC/USDT", "ETH/USDT"]).
   * @param {string[]} opts.futuresSymbols Array of symbols to subscribe on futures/perpetuals.
   */
  constructor({ spotSymbols = [], futuresSymbols = [] } = {}) {
    super();
    this.spotSymbols = spotSymbols;
    this.futuresSymbols = futuresSymbols;

    // Normalise symbols: e.g. "BTC/USDT" → "BTCUSDT"
    this.spotSymbolsRaw = spotSymbols.map((s) => s.replace(/\//g, ''));
    this.futuresSymbolsRaw = futuresSymbols.map((s) => s.replace(/\//g, ''));

    // Caches for order books and candles. Keys are symbol strings (no slash).
    // Each order book object: { bids: [[price, qty], ...], asks: [[price, qty], ...], lastUpdateId }
    this.spotOrderBooks = new Map();
    this.futuresOrderBooks = new Map();

    // 1m candle history; key: `${symbol}` → array of { start, open, high, low, close, volume }
    this.spotCandles1m = new Map();
    this.futuresCandles1m = new Map();

    // Current prices cache for quick access
    this.spotPrices = new Map();
    this.futuresPrices = new Map();

    // Current provider state
    this.activeProvider = 'bybit';
    this.connected = false;
    this.isInitialized = false;

    // WebSocket instances
    this.bybitWsSpot = null;
    this.bybitWsLinear = null;
    this.okxWs = null;
    this.mexcWs = null;

    // Map interval strings to milliseconds for candle derivation
    this.intervalMsMap = {
      '1m': 60 * 1000,
      '3m': 3 * 60 * 1000,
      '5m': 5 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      '30m': 30 * 60 * 1000,
      '1h': 60 * 60 * 1000,
      '2h': 2 * 60 * 60 * 1000,
      '4h': 4 * 60 * 60 * 1000,
      '6h': 6 * 60 * 1000,
      '8h': 8 * 60 * 1000,
      '12h': 12 * 60 * 1000,
      '1d': 24 * 60 * 60 * 1000,
      '3d': 3 * 24 * 60 * 60 * 1000,
      '1w': 7 * 24 * 60 * 60 * 1000,
      '1M': 30 * 24 * 60 * 60 * 1000
    };
  }

  async initialize() {
  //console.log("🔗 MarketDataService initializing...");
  
  // ✅ ADD THIS LINE - Validate symbols before initializing
  this._validateSymbols();
  
  // Initialize empty data structures for all symbols
  this.spotSymbolsRaw.forEach(symbol => {
    this.spotOrderBooks.set(symbol, {
      bids: [],
      asks: [],
      lastUpdateId: 0
    });
    this.spotCandles1m.set(symbol, []);
    this.spotPrices.set(symbol, '0');
  });

  this.futuresSymbolsRaw.forEach(symbol => {
    this.futuresOrderBooks.set(symbol, {
      bids: [],
      asks: [],
      lastUpdateId: 0
    });
    this.futuresCandles1m.set(symbol, []);
    this.futuresPrices.set(symbol, '0');
  });

  this.isInitialized = true;
  this.start();
  //console.log("✅ MarketDataService initialized!");
}

  /**
   * Start the service. Connects to Bybit WebSockets and begins
   * populating caches. Will automatically fall back to OKX/MEXC on
   * connection loss.
   */
  start() {
    this._connectBybit();
  }

  /**
   * Subscribe to Bybit spot and linear (futures) WebSocket streams.
   * Uses the unified V5 public endpoints.
   */
  _connectBybit() {
    this.activeProvider = 'bybit';

    const spotUrl = 'wss://stream.bybit.com/v5/public/spot';
    const linearUrl = 'wss://stream.bybit.com/v5/public/linear';

    // Spot connection
    this.bybitWsSpot = new WebSocket(spotUrl);
    this.bybitWsSpot.on('open', () => {
      //console.log('✅ Connected to Bybit Spot WebSocket');
      // Subscribe to orderbook and kline topics for each spot symbol
      const args = [];
      this.spotSymbolsRaw.forEach((sym) => {
        args.push(`orderbook.50.${sym}`);
        // Subscribe only 1m klines; larger intervals will be derived
        args.push(`kline.1.${sym}`);
      });
      const payload = { op: 'subscribe', args };
      this.bybitWsSpot.send(JSON.stringify(payload));
      //console.log(`📡 Subscribed to ${args.length} spot channels`);
    });
    this.bybitWsSpot.on('message', (msg) => {
        try {
            const data = JSON.parse(msg.toString());
            //console.log("📩 RAW Spot WS Message:", JSON.stringify(data).slice(0, 200));
            this._handleBybitMessage(data, 'spot');
        } catch (err) {
            console.warn('Failed to parse Bybit spot message', err.message);
        }
        });

    this.bybitWsSpot.on('error', (err) => {
      console.error('Bybit spot WS error', err.message);
    });
    this.bybitWsSpot.on('close', () => {
      console.warn('Bybit spot WS closed, falling back');
      this._fallback('spot');
    });

    // Futures (linear) connection
    this.bybitWsLinear = new WebSocket(linearUrl);
    this.bybitWsLinear.on('open', () => {
      //console.log('✅ Connected to Bybit Futures WebSocket');
      const args = [];
      this.futuresSymbolsRaw.forEach((sym) => {
        args.push(`orderbook.50.${sym}`);
        args.push(`kline.1.${sym}`);
      });
      const payload = { op: 'subscribe', args };
      this.bybitWsLinear.send(JSON.stringify(payload));
      //console.log(`📡 Subscribed to ${args.length} futures channels`);
    });
    this.bybitWsLinear.on('message', (msg) => {
      try {
        const data = JSON.parse(msg.toString());
        this._handleBybitMessage(data, 'futures');
      } catch (err) {
        console.warn('Failed to parse Bybit linear message', err.message);
      }
    });
    this.bybitWsLinear.on('error', (err) => {
      console.error('Bybit linear WS error', err.message);
    });
    this.bybitWsLinear.on('close', () => {
      console.warn('Bybit linear WS closed, falling back');
      this._fallback('futures');
    });

    this.connected = true;
  }


  /**
 * Ensure we have symbols to subscribe to
 */
_validateSymbols() {
  // If no symbols provided, use defaults
  if (this.spotSymbolsRaw.length === 0) {
    console.warn('⚠️ No spot symbols configured, using defaults');
    this.spotSymbolsRaw = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'ADAUSDT', 'XRPUSDT'];
    this.spotSymbols = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT', 'ADA/USDT', 'XRP/USDT'];
  }
  
  if (this.futuresSymbolsRaw.length === 0) {
    console.warn('⚠️ No futures symbols configured, using defaults');
    this.futuresSymbolsRaw = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT'];
    this.futuresSymbols = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT'];
  }
  
  //console.log(`📊 Spot symbols: ${this.spotSymbolsRaw.join(', ')}`);
  //console.log(`📊 Futures symbols: ${this.futuresSymbolsRaw.join(', ')}`);
}

  /**
   * Fallback logic: if Bybit connection closes, switch to OKX and then MEXC.
   * Only logs the switch here; actual implementations for OKX/MEXC should
   * establish new WebSocket connections and update caches in a similar manner
   * to _connectBybit().
   * @param {string} market 'spot' or 'futures'
   */
  _fallback(market) {
    if (this.activeProvider === 'bybit') {
      console.warn(`Falling back to OKX for ${market}`);
      this.activeProvider = 'okx';
      this._connectOkx(market);
    } else if (this.activeProvider === 'okx') {
      console.warn(`Falling back to MEXC for ${market}`);
      this.activeProvider = 'mexc';
      this._connectMexc(market);
    } else {
      console.error(`All providers exhausted for ${market}, no data available`);
    }
  }

  /**
   * Placeholder for OKX connection.
   */
  _connectOkx(market) {
    console.warn('OKX fallback not implemented; data may be stale');
  }

  /**
   * Placeholder for MEXC connection.
   */
  _connectMexc(market) {
    console.warn('MEXC fallback not implemented; data may be stale');
  }

  /**
   * Process an incoming Bybit WebSocket message.
   * @param {object} message Parsed JSON message
   * @param {string} market 'spot' or 'futures'
   */
  _handleBybitMessage(message, market) {
    if (!message || !message.topic) return;
    const { topic, type, data } = message;
    const parts = topic.split('.');
    
    // orderbook.50.BTCUSDT
    if (parts[0] === 'orderbook') {
      const depth = parts[1];
      const symbol = parts[2];
      this._updateOrderBookFromBybit(symbol, market, type, data);
    } else if (parts[0] === 'kline') {
      const interval = parts[1];
      const symbol = parts[2];
      this._updateCandleFromBybit(symbol, market, interval, data);
    } else if (message.topic?.includes('tickers')) {
      // Handle ticker updates if needed
      this._updateTickerFromBybit(message, market);
    }
  }

  /**
   * Update order book cache from Bybit snapshot/delta message.
   * @param {string} symbol Raw symbol (no slash)
   * @param {string} market 'spot' or 'futures'
   * @param {string} type 'snapshot' or 'delta'
   * @param {object} data Data object from Bybit message
   */
    _updateOrderBookFromBybit(symbol, market, type, data) {
    if (!data) return;
    const cache = market === 'spot' ? this.spotOrderBooks : this.futuresOrderBooks;

    if (type === 'snapshot') {
        const bids = data.b.map(([price, size]) => [parseFloat(price), parseFloat(size)]);
        const asks = data.a.map(([price, size]) => [parseFloat(price), parseFloat(size)]);
        cache.set(symbol, {
        bids: bids.sort((a, b) => b[0] - a[0]),
        asks: asks.sort((a, b) => a[0] - b[0]),
        lastUpdateId: data.u || 0,
        });

        // ✅ Pick best bid as "last price"
        if (bids.length > 0) {
        const priceCache = market === 'spot' ? this.spotPrices : this.futuresPrices;
        const bestBid = bids[0][0];
        priceCache.set(symbol, bestBid.toString());

        // 🔥 Emit price update event
        this.emit(`${market}_price_update`, {
            symbol,
            price: bestBid,
            ts: Date.now(),
        });

        //console.log(`📡 Emitted ${market}_price_update for ${symbol}: ${bestBid}`);
        }
    }

    if (type === 'delta') {
        const book = cache.get(symbol);
        if (!book) return;

        const bidMap = new Map(book.bids.map(([p, q]) => [p, q]));
        const askMap = new Map(book.asks.map(([p, q]) => [p, q]));

        if (data.b) {
        for (const [p, q] of data.b) {
            const price = parseFloat(p);
            const size = parseFloat(q);
            if (size === 0) bidMap.delete(price);
            else bidMap.set(price, size);
        }
        }

        if (data.a) {
        for (const [p, q] of data.a) {
            const price = parseFloat(p);
            const size = parseFloat(q);
            if (size === 0) askMap.delete(price);
            else askMap.set(price, size);
        }
        }

        const updatedBids = Array.from(bidMap.entries()).sort((a, b) => b[0] - a[0]);
        const updatedAsks = Array.from(askMap.entries()).sort((a, b) => a[0] - b[0]);

        cache.set(symbol, {
        bids: updatedBids,
        asks: updatedAsks,
        lastUpdateId: data.u || book.lastUpdateId,
        });

        if (updatedBids.length > 0) {
        const priceCache = market === 'spot' ? this.spotPrices : this.futuresPrices;
        const bestBid = updatedBids[0][0];
        priceCache.set(symbol, bestBid.toString());

        // 🔥 Emit price update event
        this.emit(`${market}_price_update`, {
            symbol,
            price: bestBid,
            ts: Date.now(),
        });

        //console.log(`📡 Emitted ${market}_price_update for ${symbol}: ${bestBid}`);
        }
    }
    }

  /**
   * Update candle history from Bybit message.
   * @param {string} symbol Raw symbol (no slash)
   * @param {string} market 'spot' or 'futures'
   * @param {string} interval Bybit interval (e.g. '1')
   * @param {array} data Array of candle objects
   */
  _updateCandleFromBybit(symbol, market, interval, data) {
    // Only handle 1m interval (Bybit sends '1' not '1m')
    if (interval !== '1' || !Array.isArray(data) || data.length === 0) return;
    
    const key = symbol;
    const target = market === 'spot' ? this.spotCandles1m : this.futuresCandles1m;
    let list = target.get(key);
    
    if (!list) {
      list = [];
      target.set(key, list);
    }
    
    for (const candle of data) {
      const start = parseInt(candle.start);
      const open = parseFloat(candle.open);
      const high = parseFloat(candle.high);
      const low = parseFloat(candle.low);
      const close = parseFloat(candle.close);
      const volume = parseFloat(candle.volume);
      const confirm = candle.confirm || false;
      
      // If candle with same start exists, replace it
      const idx = list.findIndex((c) => c.start === start);
      const newCandle = { 
        start, 
        open, 
        high, 
        low, 
        close, 
        volume, 
        confirm,
        interval: '1m'
      };
      
      if (idx >= 0) {
        list[idx] = newCandle;
      } else {
        list.push(newCandle);
      }
    }
    
    // Keep only last 2000 candles to cap memory
    if (list.length > 2000) {
      list.splice(0, list.length - 2000);
    }
    
    // Sort by timestamp
    list.sort((a, b) => a.start - b.start);
  }

  /**
   * Update ticker data (placeholder)
   */
  _updateTickerFromBybit(message, market) {
    // Implement if needed for real-time price updates
  }

  /* ================================
     PUBLIC API METHODS
     ================================ */

  /**
   * Get current order book for a symbol/market.
   * @param {string} symbol Symbol in any format
   * @param {string} market 'spot' or 'futures'
   * @param {number} limit Number of levels to return
   */
  getOrderBook(symbol, market = 'spot', limit = 50) {
    const raw = symbol.replace(/\//g, '');
    const cache = market === 'spot' ? this.spotOrderBooks : this.futuresOrderBooks;
    const book = cache.get(raw);
    
    if (!book) {
      return {
        lastUpdateId: 0,
        bids: [],
        asks: []
      };
    }
    
    const limitedBids = book.bids.slice(0, limit);
    const limitedAsks = book.asks.slice(0, limit);
    
    return {
      lastUpdateId: book.lastUpdateId,
      bids: limitedBids.map(([p, q]) => [p.toString(), q.toString()]),
      asks: limitedAsks.map(([p, q]) => [p.toString(), q.toString()])
    };
  }

  /**
   * Get candles for a symbol/interval/market.
   * @param {string} symbol Symbol in any format
   * @param {string} interval Interval string
   * @param {string} market 'spot' or 'futures'
   * @param {number} limit Number of candles to return
   */
  getCandles(symbol, interval = '1m', market = 'spot', limit = 500) {
    const raw = symbol.replace(/\//g, '');
    const history = market === 'spot' ? this.spotCandles1m.get(raw) : this.futuresCandles1m.get(raw);
    
    if (!history || history.length === 0) {
      // Return empty candles structure
      return this._generateEmptyCandles(interval, limit);
    }
    
    const lim = Math.min(limit, 1000);
    
    if (interval === '1m') {
      const slice = history.slice(-lim);
      return slice.map(c => this._formatCandle(c, interval));
    }
    
    // Derive higher time frame from 1m candles
    return this._deriveHigherTimeframe(history, interval, lim);
  }

  /**
   * Get all spot prices
   */
  getAllSpotPrices() {
    const prices = {};
    this.spotSymbols.forEach(symbol => {
      const rawSymbol = symbol.replace(/\//g, '');
      const price = this.spotPrices.get(rawSymbol) || '0';
      prices[symbol] = {
        symbol: symbol,
        price: price
      };
    });
    return prices;
  }

  /**
   * Get all futures prices
   */
  getAllFuturesPrices() {
    const prices = {};
    this.futuresSymbols.forEach(symbol => {
      const rawSymbol = symbol.replace(/\//g, '');
      const price = this.futuresPrices.get(rawSymbol) || '0';
      prices[symbol] = {
        symbol: symbol,
        price: price
      };
    });
    return prices;
  }

  /**
   * Get single spot price
   */
  getSpotPrice(symbol) {
    const rawSymbol = symbol.replace(/\//g, '');
    return this.spotPrices.get(rawSymbol) || null;
  }

  /**
   * Get single futures price
   */
  getFuturesPrice(symbol) {
    const rawSymbol = symbol.replace(/\//g, '');
    return this.futuresPrices.get(rawSymbol) || null;
  }

  /**
   * Convert symbol to internal format
   */
  convertSymbol(symbol) {
    return symbol.includes('/') ? symbol : this.parseSymbol(symbol);
  }

  /**
   * Parse symbol from exchange format to internal format
   */
  parseSymbol(symbol) {
    if (symbol.endsWith('USDT')) {
      return symbol.replace('USDT', '/USDT');
    }
    if (symbol.endsWith('BUSD')) {
      return symbol.replace('BUSD', '/BUSD');
    }
    if (symbol.endsWith('BTC')) {
      return symbol.replace('BTC', '/BTC');
    }
    if (symbol.endsWith('ETH')) {
      return symbol.replace('ETH', '/ETH');
    }
    return symbol;
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      initialized: this.isInitialized,
      connected: this.connected,
      activeProvider: this.activeProvider,
      spotSymbols: this.spotSymbols,
      futuresSymbols: this.futuresSymbols
    };
  }

  /* ================================
     PRIVATE HELPER METHODS
     ================================ */

  /**
   * Generate empty candles when no data is available
   */
  _generateEmptyCandles(interval, limit) {
    const candles = [];
    const intervalMs = this.intervalMsMap[interval] || 60000;
    const now = Date.now();
    
    for (let i = limit - 1; i >= 0; i--) {
      const time = now - (i * intervalMs);
      candles.push([
        time.toString(),
        '0', '0', '0', '0', '0',
        (time + intervalMs).toString(),
        '0', '0', '0', '0', '0'
      ]);
    }
    
    return candles;
  }

  /**
   * Format candle to Binance-compatible format
   */
  _formatCandle(candle, interval) {
    const intervalMs = this.intervalMsMap[interval] || 60000;
    return [
      candle.start.toString(),          // Open time
      candle.open.toString(),           // Open
      candle.high.toString(),           // High
      candle.low.toString(),            // Low
      candle.close.toString(),          // Close
      candle.volume.toString(),         // Volume
      (candle.start + intervalMs).toString(), // Close time
      '0',                              // Quote asset volume
      '0',                              // Number of trades
      '0',                              // Taker buy base asset volume
      '0',                              // Taker buy quote asset volume
      '0'                               // Ignore
    ];
  }

  /**
   * Derive higher timeframe candles from 1m data
   */
  _deriveHigherTimeframe(history, interval, limit) {
    const intervalMs = this.intervalMsMap[interval];
    if (!intervalMs) return this._generateEmptyCandles(interval, limit);

    const agg = new Map(); // key: start time → aggregated candle
    
    for (const c of history) {
      const bucketStart = Math.floor(c.start / intervalMs) * intervalMs;
      let aggC = agg.get(bucketStart);
      
      if (!aggC) {
        aggC = {
          start: bucketStart,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          volume: c.volume,
        };
        agg.set(bucketStart, aggC);
      } else {
        aggC.high = Math.max(aggC.high, c.high);
        aggC.low = Math.min(aggC.low, c.low);
        aggC.close = c.close;
        aggC.volume += c.volume;
      }
    }
    
    // Convert to array sorted by start time
    const candles = Array.from(agg.values()).sort((a, b) => a.start - b.start);
    const slice = candles.slice(-limit);
    
    return slice.map(c => this._formatCandle(c, interval));
  }
}

module.exports = MarketDataService;