const customApiService = require('./customApiService'); // Using custom API instead of legacy services

class CryptoFuturesService {
  constructor() {
    this.futuresPrices = new Map();
    this.basisData = new Map();
    this.fundingRates = new Map();
    this.lastUpdate = null;
    
    // Perpetual futures symbols that we support
    this.supportedSymbols = [
      'BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT',
      'ADA/USDT', 'XRP/USDT', 'DOGE/USDT'
    ];
    
    // Initialize basis and funding for each symbol
    this.supportedSymbols.forEach(symbol => {
      this.initializeBasisData(symbol);
    });
    
    this.startPriceUpdates();
  }

  initializeBasisData(symbol) {
    // Realistic basis ranges like OKX/Bybit - futures track spot very closely
    const basisRanges = {
      'BTC/USDT': { min: -0.0005, max: 0.0005 }, // ±0.05% (very stable)
      'ETH/USDT': { min: -0.0008, max: 0.0008 }, // ±0.08%
      'BNB/USDT': { min: -0.001, max: 0.001 },   // ±0.1%
      'SOL/USDT': { min: -0.0012, max: 0.0012 }, // ±0.12%
      'ADA/USDT': { min: -0.001, max: 0.001 },   // ±0.1%
      'XRP/USDT': { min: -0.001, max: 0.001 },   // ±0.1%
      'DOGE/USDT': { min: -0.0015, max: 0.0015 } // ±0.15%
    };
    
    const range = basisRanges[symbol] || { min: -0.001, max: 0.001 };
    
    this.basisData.set(symbol, {
      currentBasis: 0,
      targetBasis: this.randomBasis(range),
      range: range,
      lastUpdate: Date.now(),
      volatility: 0.0002 // Much lower volatility for stability
    });
    
    // Funding rates (simulated 8-hour rates)
    this.fundingRates.set(symbol, {
      rate: this.randomFunding(),
      nextFunding: this.getNextFundingTime(),
      history: []
    });
  }

  randomBasis(range) {
    return range.min + Math.random() * (range.max - range.min);
  }

  randomFunding() {
    // Funding rates typically range from -0.375% to +0.375% per 8 hours
    return -0.00375 + Math.random() * 0.0075;
  }

  getNextFundingTime() {
    const now = new Date();
    const currentHour = now.getUTCHours();
    const fundingHours = [0, 8, 16]; // 00:00, 08:00, 16:00 UTC
    
    let nextHour = fundingHours.find(h => h > currentHour);
    if (!nextHour) {
      nextHour = fundingHours[0] + 24; // Tomorrow 00:00
    }
    
    const nextFunding = new Date(now);
    nextFunding.setUTCHours(nextHour, 0, 0, 0);
    
    return nextFunding.getTime();
  }

  updateBasis(symbol) {
    const basis = this.basisData.get(symbol);
    if (!basis) return;
    
    const timeDelta = Date.now() - basis.lastUpdate;
    const seconds = timeDelta / 1000;
    
    // Very slow, smooth convergence like real exchanges
    const convergenceSpeed = 0.02; // Much slower convergence for stability
    const direction = Math.sign(basis.targetBasis - basis.currentBasis);
    const change = direction * convergenceSpeed * seconds * basis.volatility;
    
    basis.currentBasis += change;
    
    // If we're close to target, pick a new target (very small threshold)
    if (Math.abs(basis.targetBasis - basis.currentBasis) < 0.0001) {
      basis.targetBasis = this.randomBasis(basis.range);
    }
    
    // Minimal random walk for realism
    const noise = (Math.random() - 0.5) * basis.volatility * 0.02; // Much smaller noise
    basis.currentBasis = Math.max(basis.range.min, 
      Math.min(basis.range.max, basis.currentBasis + noise));
    
    basis.lastUpdate = Date.now();
  }

  calculateFuturesPrice(symbol, spotPrice) {
    const basis = this.basisData.get(symbol);
    if (!basis) return spotPrice;
    
    this.updateBasis(symbol);
    
    // Futures = Spot * (1 + tiny_basis + minimal_funding_impact)
    const funding = this.fundingRates.get(symbol);
    const fundingImpact = funding ? funding.rate * 0.02 : 0; // Minimal funding impact
    
    const multiplier = 1 + basis.currentBasis + fundingImpact;
    const futuresPrice = spotPrice * multiplier;
    
    return futuresPrice;
  }

  async updatePrices() {
    try {
      // Get all spot prices
      const spotPrices = await customApiService.getAllPrices('spot');
      
      this.supportedSymbols.forEach(symbol => {
        const spotPriceData = spotPrices[symbol];
        // Handle both number and object with price property
        let actualSpotPrice = null;
        
        if (typeof spotPriceData === 'number') {
          actualSpotPrice = spotPriceData;
        } else if (spotPriceData && typeof spotPriceData.price === 'number') {
          actualSpotPrice = spotPriceData.price;
        }
        
        if (actualSpotPrice) {
          const futuresPrice = this.calculateFuturesPrice(symbol, actualSpotPrice);
          
          const futuresData = {
            symbol,
            price: parseFloat(futuresPrice.toFixed(2)),
            spotPrice: parseFloat(actualSpotPrice.toFixed(2)),
            basis: this.basisData.get(symbol)?.currentBasis || 0,
            fundingRate: this.fundingRates.get(symbol)?.rate || 0,
            timestamp: Date.now(),
            market: 'futures'
          };
          
          this.futuresPrices.set(symbol, futuresData);
        }
      });
      
      this.lastUpdate = Date.now();
      
      if (this.futuresPrices.size > 0) {
        const symbols = Array.from(this.futuresPrices.keys()).slice(0, 3);
        const samplePrices = symbols.map(s => {
          const data = this.futuresPrices.get(s);
          return `${s}=$${data.price} (spot: $${data.spotPrice})`;
        }).join(', ');
        
        console.log(`⚡ Futures prices updated: ${samplePrices}`);
      }
      
    } catch (error) {
      console.error('❌ Error updating futures prices:', error);
    }
  }

  startPriceUpdates() {
    // Initial update
    this.updatePrices();
    
    // Update every 10 seconds (more frequent than spot for basis changes)
    setInterval(() => {
      this.updatePrices();
    }, 10000);
    
    // Update funding rates every hour
    setInterval(() => {
      this.updateFundingRates();
    }, 3600000);
  }

  updateFundingRates() {
    this.supportedSymbols.forEach(symbol => {
      const funding = this.fundingRates.get(symbol);
      if (funding) {
        // Update funding rate every hour with some randomness
        funding.rate = this.randomFunding();
        
        // Update next funding time if needed
        if (Date.now() >= funding.nextFunding) {
          funding.nextFunding = this.getNextFundingTime();
        }
      }
    });
    
    console.log('📊 Updated funding rates for all futures contracts');
  }

  getPrice(symbol) {
    return this.futuresPrices.get(symbol);
  }

  getAllPrices() {
    const result = {};
    this.futuresPrices.forEach((data, symbol) => {
      result[symbol] = data;
    });
    return result;
  }

  getBasisData(symbol) {
    return this.basisData.get(symbol);
  }

  getFundingRate(symbol) {
    return this.fundingRates.get(symbol);
  }

  getSupportedSymbols() {
    return this.supportedSymbols;
  }
}

module.exports = new CryptoFuturesService();