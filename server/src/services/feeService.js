const Wallet = require('../models/Wallet');

class FeeService {
  constructor() {
    // Trading fee rates
    this.feeRates = {
      spot: 0.006,     // 0.6%
      futures: 0.006,  // 0.6%
      binary: {
        win: 0.006,    // 0.6% of trade amount if user wins  
        loss: 1.00     // 100% of trade amount if user loses (platform takes all)
      },
      forex: 0.006     // 0.6% for forex trading
    };
  }

  // Calculate trading fee based on mode and amount
  calculateTradingFee(tradingMode, amount, binaryOutcome = null) {
    switch (tradingMode) {
      case 'spot':
        return {
          feeAmount: amount * this.feeRates.spot,
          feeRate: this.feeRates.spot,
          description: 'Spot trading fee (0.6%)'
        };
        
      case 'futures':
        return {
          feeAmount: amount * this.feeRates.futures,
          feeRate: this.feeRates.futures,
          description: 'Futures trading fee (0.6%)'
        };
        
      case 'binary':
        if (binaryOutcome === null) {
          // For order creation, we don't know outcome yet
          return {
            feeAmount: 0, // No upfront fee
            feeRate: 0,
            description: 'Binary options - fee applied on settlement'
          };
        }
        
        if (binaryOutcome === 'win') {
          return {
            feeAmount: amount * this.feeRates.binary.win,
            feeRate: this.feeRates.binary.win,
            description: 'Binary options win fee (0.6%)'
          };
        } else {
          return {
            feeAmount: amount * this.feeRates.binary.loss,
            feeRate: this.feeRates.binary.loss,
            description: 'Binary options loss fee (100%)'
          };
        }

      case 'forex':
        return {
          feeAmount: amount * this.feeRates.forex,
          feeRate: this.feeRates.forex,
          description: 'Forex trading fee (0.6%)'
        };
        
      default:
        throw new Error(`Unknown trading mode: ${tradingMode}`);
    }
  }

  // Collect fee to super admin wallet
  async collectFee(asset, amount, description, session = null) {
    if (amount <= 0) return null;

    try {
      const superAdminWallet = await Wallet.collectFee(asset, amount, session);
      
      console.log(`Fee collected: ${amount} ${asset} - ${description}`);
      return {
        success: true,
        amount,
        asset,
        description,
        superAdminWalletId: superAdminWallet._id
      };
    } catch (error) {
      console.error('Fee collection failed:', error);
      throw new Error(`Failed to collect fee: ${error.message}`);
    }
  }

  // Calculate and collect trading fee
  async calculateAndCollectFee(tradingMode, amount, asset = 'USD', binaryOutcome = null, session = null) {
    const feeCalc = this.calculateTradingFee(tradingMode, amount, binaryOutcome);
    
    if (feeCalc.feeAmount > 0) {
      const feeResult = await this.collectFee(asset, feeCalc.feeAmount, feeCalc.description, session);
      return {
        ...feeCalc,
        collected: feeResult
      };
    }
    
    return feeCalc;
  }

  // Get fee rates for frontend display
  getFeeRates() {
    return {
      spot: {
        rate: this.feeRates.spot,
        percentage: `${(this.feeRates.spot * 100).toFixed(1)}%`,
        description: 'Applied on each trade'
      },
      futures: {
        rate: this.feeRates.futures,
        percentage: `${(this.feeRates.futures * 100).toFixed(1)}%`,
        description: 'Applied on each trade'
      },
      binary: {
        win: {
          rate: this.feeRates.binary.win,
          percentage: `${(this.feeRates.binary.win * 100).toFixed(1)}%`,
          description: 'Applied if you win'
        },
        loss: {
          rate: this.feeRates.binary.loss,
          percentage: `${(this.feeRates.binary.loss * 100).toFixed(0)}%`,
          description: 'Platform keeps entire amount if you lose'
        }
      },
      forex: {
        rate: this.feeRates.forex,
        percentage: `${(this.feeRates.forex * 100).toFixed(1)}%`,
        description: 'Applied on each trade'
      }
    };
  }

  // Get current fee structure (alias for admin interface)
  getFeeStructure() {
    return this.getFeeRates();
  }

  // Update fee rates (for admin configuration)
  updateFeeRates(newRates) {
    if (newRates.spot !== undefined) {
      const newSpotRate = parseFloat(newRates.spot);
      if (newSpotRate >= 0 && newSpotRate <= 0.1) {
        this.feeRates.spot = newSpotRate;
      }
    }
    
    if (newRates.futures !== undefined) {
      const newFuturesRate = parseFloat(newRates.futures);
      if (newFuturesRate >= 0 && newFuturesRate <= 0.1) {
        this.feeRates.futures = newFuturesRate;
      }
    }
    
    if (newRates.binary) {
      if (newRates.binary.win !== undefined) {
        const newWinRate = parseFloat(newRates.binary.win);
        if (newWinRate >= 0 && newWinRate <= 0.5) {
          this.feeRates.binary.win = newWinRate;
        }
      }
      
      if (newRates.binary.loss !== undefined) {
        const newLossRate = parseFloat(newRates.binary.loss);
        if (newLossRate >= 0 && newLossRate <= 1) {
          this.feeRates.binary.loss = newLossRate;
        }
      }
    }
    
    console.log('Fee rates updated:', this.feeRates);
    return this.feeRates;
  }

  // Get raw fee rates (for API responses)
  getRawFeeRates() {
    return { ...this.feeRates };
  }

  // Calculate net amount after fees for order preview
  calculateNetAmount(tradingMode, grossAmount, side = 'buy', binaryOutcome = null) {
    const feeCalc = this.calculateTradingFee(tradingMode, grossAmount, binaryOutcome);
    
    if (tradingMode === 'binary') {
      // For binary options, fee is deducted from winnings, not upfront
      return {
        netAmount: grossAmount,
        feeAmount: feeCalc.feeAmount,
        totalCost: grossAmount,
        description: feeCalc.description
      };
    }
    
    // For spot and futures, fee is deducted upfront
    if (side === 'buy') {
      return {
        netAmount: grossAmount - feeCalc.feeAmount,
        feeAmount: feeCalc.feeAmount,
        totalCost: grossAmount,
        description: feeCalc.description
      };
    } else {
      return {
        netAmount: grossAmount - feeCalc.feeAmount,
        feeAmount: feeCalc.feeAmount,
        totalReceived: grossAmount - feeCalc.feeAmount,
        description: feeCalc.description
      };
    }
  }
}

module.exports = new FeeService();