const axios = require('axios');

class ForexService {
  constructor() {
    this.rates = new Map();
    this.lastUpdate = null;
    this.updateInterval = 60000; // 1 minute
    this.supportedPairs = [
      'EUR/USD', 'GBP/USD', 'USD/JPY', 'USD/CHF', 
      'AUD/USD', 'USD/CAD', 'NZD/USD', 'EUR/GBP',
      'EUR/JPY', 'GBP/JPY', 'USD/ZAR', 'USD/MXN',
      'CHF/JPY', 'AUD/JPY', 'EUR/CHF', 'GBP/CHF'
    ];
    
    // Fallback rates for when API fails
    this.fallbackRates = {
      'EUR/USD': 1.0847,
      'GBP/USD': 1.2642,
      'USD/JPY': 150.23,
      'USD/CHF': 0.8734,
      'AUD/USD': 0.6589,
      'USD/CAD': 1.3845,
      'NZD/USD': 0.5987,
      'EUR/GBP': 0.8582,
      'EUR/JPY': 162.95,
      'GBP/JPY': 189.89,
      'USD/ZAR': 18.42,
      'USD/MXN': 20.15,
      'CHF/JPY': 172.18,
      'AUD/JPY': 98.94,
      'EUR/CHF': 0.9456,
      'GBP/CHF': 1.1034
    };
    
    this.startPriceUpdates();
  }

  async fetchRates() {
    try {
      console.log('🏦 Fetching forex rates from exchangerate.host...');
      
      // Fetch major currencies against USD
      const response = await axios.get('https://api.exchangerate.host/latest?base=USD', {
        timeout: 10000
      });
      
      if (response.data && response.data.success && response.data.rates) {
        const usdRates = response.data.rates;
        
        // Calculate cross rates for all supported pairs
        this.supportedPairs.forEach(pair => {
          const [base, quote] = pair.split('/');
          let rate;
          
          if (base === 'USD') {
            rate = usdRates[quote];
          } else if (quote === 'USD') {
            rate = 1 / usdRates[base];
          } else {
            // Cross rate: multiply by USD rates
            rate = usdRates[quote] / usdRates[base];
          }
          
          if (rate && !isNaN(rate)) {
            this.rates.set(pair, {
              rate: parseFloat(rate.toFixed(5)),
              timestamp: Date.now(),
              source: 'exchangerate.host'
            });
          } else {
            // Use fallback
            this.rates.set(pair, {
              rate: this.fallbackRates[pair] || 1.0,
              timestamp: Date.now(),
              source: 'fallback'
            });
          }
        });
        
        this.lastUpdate = Date.now();
        console.log(`💱 Updated ${this.rates.size} forex pairs successfully`);
        return true;
      }
    } catch (error) {
      console.error('❌ Error fetching forex rates:', error.message);
    }
    
    // Fallback to hardcoded rates
    this.supportedPairs.forEach(pair => {
      this.rates.set(pair, {
        rate: this.fallbackRates[pair] || 1.0,
        timestamp: Date.now(),
        source: 'fallback_error'
      });
    });
    
    this.lastUpdate = Date.now();
    return false;
  }

  async startPriceUpdates() {
    // Initial fetch
    await this.fetchRates();
    
    // Update every minute
    setInterval(() => {
      this.fetchRates();
    }, this.updateInterval);
  }

  getRate(pair) {
    return this.rates.get(pair) || {
      rate: this.fallbackRates[pair] || 1.0,
      timestamp: Date.now(),
      source: 'fallback_missing'
    };
  }

  getAllRates() {
    const result = {};
    this.supportedPairs.forEach(pair => {
      result[pair] = this.getRate(pair);
    });
    return result;
  }

  getSupportedPairs() {
    return this.supportedPairs;
  }

  isValidPair(pair) {
    return this.supportedPairs.includes(pair);
  }

  // Generate realistic forex volatility (much lower than crypto)
  generateVolatility(pair, interval) {
    const baseVolatilities = {
      'EUR/USD': 0.0008, // 0.08%
      'GBP/USD': 0.0012, // 0.12%
      'USD/JPY': 0.0010, // 0.10%
      'USD/CHF': 0.0007, // 0.07%
      'AUD/USD': 0.0015, // 0.15%
      'USD/CAD': 0.0009, // 0.09%
      'NZD/USD': 0.0018, // 0.18%
      'EUR/GBP': 0.0006, // 0.06%
      'EUR/JPY': 0.0012, // 0.12%
      'GBP/JPY': 0.0015, // 0.15%
      'USD/ZAR': 0.0025, // 0.25%
      'USD/MXN': 0.0020, // 0.20%
    };
    
    let baseVol = baseVolatilities[pair] || 0.001; // 0.1% default
    
    // Scale by timeframe
    const timeframeMultipliers = {
      '1m': 0.3,
      '5m': 0.5,
      '15m': 0.8,
      '30m': 1.0,
      '1h': 1.2,
      '4h': 1.8,
      '1d': 2.5
    };
    
    return baseVol * (timeframeMultipliers[interval] || 1.0);
  }
}

module.exports = new ForexService();