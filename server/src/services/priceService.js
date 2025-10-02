const Quote = require('../models/Quote');

// Real-time price service using Socket.IO
class PriceService {
  constructor(io) {
    this.io = io;
    this.priceIntervals = new Map();
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) return;
    
    console.log('🔄 Starting price service...');
    this.isRunning = true;
    
    // Start price updates for all active quotes
    this.startPriceUpdates();
  }

  stop() {
    console.log('⏹️ Stopping price service...');
    this.isRunning = false;
    
    // Clear all intervals
    this.priceIntervals.forEach(interval => clearInterval(interval));
    this.priceIntervals.clear();
  }

  async startPriceUpdates() {
    try {
      const quotes = await Quote.find({ isActive: true });
      
      quotes.forEach(quote => {
        this.startQuotePriceUpdates(quote);
      });
      
      console.log(`📈 Started price updates for ${quotes.length} quotes`);
    } catch (error) {
      console.error('Error starting price updates:', error);
    }
  }

  startQuotePriceUpdates(quote) {
    // Update price every 1-5 seconds (random for more realistic feel)
    const interval = setInterval(() => {
      this.updateQuotePrice(quote);
    }, Math.random() * 4000 + 1000);

    this.priceIntervals.set(quote.symbol, interval);
  }

  async updateQuotePrice(quote) {
    try {
      // Fetch fresh quote from database to avoid stale ObjectId errors
      const freshQuote = await Quote.findOne({ symbol: quote.symbol, isActive: true });
      if (!freshQuote) {
        console.log(`Quote ${quote.symbol} no longer exists or is inactive`);
        return;
      }

      // Generate realistic price movement
      const volatility = 0.001; // 0.1% max change - ultra smooth backend
      const direction = Math.random() > 0.5 ? 1 : -1;
      const changePercent = Math.random() * volatility * direction;
      
      const newPrice = freshQuote.currentPrice * (1 + changePercent);
      const roundedPrice = Math.round(newPrice * 100) / 100; // Round to 2 decimal places

      // Update fresh quote in database
      await freshQuote.updatePrice(roundedPrice);

      // Prepare price data for broadcast using fresh quote
      const priceData = {
        symbol: freshQuote.symbol,
        price: roundedPrice,
        previousPrice: freshQuote.previousPrice,
        change: roundedPrice - freshQuote.previousPrice,
        changePercent: freshQuote.priceChangePercent24h,
        volume24h: freshQuote.volume24h,
        timestamp: new Date().toISOString()
      };

      // Broadcast to all trading rooms for this symbol
      this.io.to(`trading_${freshQuote.symbol}`).emit('price_update', priceData);

      // Also broadcast to general trading room
      this.io.to('trading_general').emit('price_update', priceData);

    } catch (error) {
      console.error(`Error updating price for ${quote.symbol}:`, error);
    }
  }

  async addNewQuote(quoteData) {
    try {
      const quote = new Quote(quoteData);
      await quote.save();
      
      // Start price updates for new quote
      this.startQuotePriceUpdates(quote);
      
      console.log(`Added new quote: ${quote.symbol}`);
      return quote;
    } catch (error) {
      console.error('Error adding new quote:', error);
      throw error;
    }
  }

  removeQuote(symbol) {
    const interval = this.priceIntervals.get(symbol);
    if (interval) {
      clearInterval(interval);
      this.priceIntervals.delete(symbol);
      console.log(`Removed price updates for ${symbol}`);
    }
  }

  // Market data aggregation
  async getMarketOverview() {
    try {
      const quotes = await Quote.find({ isActive: true })
        .sort({ volume24h: -1 })
        .limit(20);

      const marketData = {
        totalMarketCap: quotes.reduce((sum, quote) => sum + quote.marketCap, 0),
        totalVolume24h: quotes.reduce((sum, quote) => sum + quote.volume24h, 0),
        topGainers: quotes
          .filter(q => q.priceChangePercent24h > 0)
          .sort((a, b) => b.priceChangePercent24h - a.priceChangePercent24h)
          .slice(0, 5),
        topLosers: quotes
          .filter(q => q.priceChangePercent24h < 0)
          .sort((a, b) => a.priceChangePercent24h - b.priceChangePercent24h)
          .slice(0, 5),
        mostActive: quotes
          .sort((a, b) => b.volume24h - a.volume24h)
          .slice(0, 5)
      };

      return marketData;
    } catch (error) {
      console.error('Error getting market overview:', error);
      throw error;
    }
  }
}

// Initialize and export price service
module.exports = (io) => {
  const priceService = new PriceService(io);
  
  // Start the service
  priceService.start();
  
  // Handle graceful shutdown
  process.on('SIGTERM', () => {
    priceService.stop();
  });
  
  process.on('SIGINT', () => {
    priceService.stop();
  });
  
  return priceService;
};