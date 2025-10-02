const Conversion = require('../models/Conversion');
const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const mongoose = require('mongoose');

class ConversionService {
  constructor() {
    // Mock exchange rates - in production, fetch from real exchange APIs
    this.exchangeRates = {
      'BTC/USDT': 45000,
      'ETH/USDT': 2500,
      'BNB/USDT': 300,
      'POL/USDT': 0.85,
      'USDT/BTC': 1/45000,
      'USDT/ETH': 1/2500,
      'USDT/BNB': 1/300,
      'USDT/POL': 1/0.85,
    };
    
    // Conversion fees (percentage)
    this.conversionFee = 0.001; // 0.1%
  }

  // Get current exchange rate
  getExchangeRate(fromAsset, toAsset) {
    if (fromAsset === toAsset) return 1;
    
    const pair = `${fromAsset}/${toAsset}`;
    const reversePair = `${toAsset}/${fromAsset}`;
    
    if (this.exchangeRates[pair]) {
      return this.exchangeRates[pair];
    } else if (this.exchangeRates[reversePair]) {
      return 1 / this.exchangeRates[reversePair];
    }
    
    // If no direct rate, return fallback rate (avoid infinite recursion)
    return 1;
  }

  // Calculate conversion details
  calculateConversion(fromAsset, toAsset, fromAmount) {
    const exchangeRate = this.getExchangeRate(fromAsset, toAsset);
    const toAmountBeforeFee = fromAmount * exchangeRate;
    const fee = toAmountBeforeFee * this.conversionFee;
    const toAmount = toAmountBeforeFee - fee;
    
    return {
      exchangeRate,
      toAmountBeforeFee,
      fee,
      toAmount,
      feePercentage: this.conversionFee * 100
    };
  }

  // Perform conversion
  async performConversion(userId, fromAsset, toAsset, fromAmount) {
    const session = await mongoose.startSession();
    let result;
    
    try {
      await session.withTransaction(async () => {
        // Get user's wallet
        const wallet = await Wallet.findOne({ 
          userId, 
          type: 'real' // Only allow conversions in real wallet
        }).session(session);
        
        if (!wallet) {
          throw new Error('Wallet not found');
        }
        
        // Check if user has sufficient balance
        if (!wallet.hasBalance(fromAsset, fromAmount)) {
          throw new Error(`Insufficient ${fromAsset} balance`);
        }
        
        // Calculate conversion
        const calculation = this.calculateConversion(fromAsset, toAsset, fromAmount);
        
        // Create conversion record
        const conversion = new Conversion({
          userId,
          walletId: wallet._id,
          fromAsset,
          toAsset,
          fromAmount,
          toAmount: calculation.toAmount,
          exchangeRate: calculation.exchangeRate,
          fee: calculation.fee,
          feeAsset: toAsset,
          balanceBeforeFrom: wallet.balances[fromAsset] || 0,
          balanceBeforeTo: wallet.balances[toAsset] || 0,
          description: `Convert ${fromAmount} ${fromAsset} to ${calculation.toAmount.toFixed(8)} ${toAsset}`,
          status: 'processing'
        });
        
        // Update wallet balances
        wallet.balances[fromAsset] = (wallet.balances[fromAsset] || 0) - fromAmount;
        wallet.balances[toAsset] = (wallet.balances[toAsset] || 0) + calculation.toAmount;
        
        // Update conversion with new balances
        conversion.balanceAfterFrom = wallet.balances[fromAsset];
        conversion.balanceAfterTo = wallet.balances[toAsset];
        
        // Collect conversion fee to platform wallet
        if (calculation.fee > 0) {
          await Wallet.collectFee(toAsset, calculation.fee, session);
          console.log(`Collected conversion fee: ${calculation.fee} ${toAsset} to platform wallet`);
        }

        // Save both documents
        await wallet.save({ session });
        await conversion.save({ session });
        
        // Create transaction records
        const fromTransaction = new Transaction({
          userId,
          walletId: wallet._id,
          type: 'trade',
          subType: 'crypto_conversion',
          asset: fromAsset,
          amount: -fromAmount,
          fee: 0,
          netAmount: -fromAmount,
          status: 'completed',
          description: `Convert ${fromAsset} to ${toAsset}`,
          balanceBefore: conversion.balanceBeforeFrom,
          balanceAfter: conversion.balanceAfterFrom,
          metadata: {
            conversionId: conversion._id,
            toAsset,
            toAmount: calculation.toAmount
          }
        });
        
        const toTransaction = new Transaction({
          userId,
          walletId: wallet._id,
          type: 'trade',
          subType: 'crypto_conversion',
          asset: toAsset,
          amount: calculation.toAmount,
          fee: calculation.fee,
          netAmount: calculation.toAmount,
          status: 'completed',
          description: `Receive ${toAsset} from ${fromAsset} conversion`,
          balanceBefore: conversion.balanceBeforeTo,
          balanceAfter: conversion.balanceAfterTo,
          metadata: {
            conversionId: conversion._id,
            fromAsset,
            fromAmount
          }
        });
        
        await Promise.all([
          fromTransaction.save({ session }),
          toTransaction.save({ session })
        ]);
        
        // Complete conversion
        conversion.status = 'completed';
        await conversion.save({ session });
        
        result = {
          success: true,
          conversion,
          wallet,
          calculation
        };
      });
    } catch (error) {
      result = {
        success: false,
        message: error.message
      };
    } finally {
      await session.endSession();
    }
    
    return result;
  }

  // Get supported conversion pairs
  getSupportedPairs() {
    const assets = ['BTC', 'ETH', 'BNB', 'POL', 'USDT', 'USDC'];
    const pairs = [];
    
    for (const from of assets) {
      for (const to of assets) {
        if (from !== to) {
          pairs.push({
            from,
            to,
            rate: this.getExchangeRate(from, to),
            fee: this.conversionFee * 100
          });
        }
      }
    }
    
    return pairs;
  }

  // Get conversion history for user
  async getConversionHistory(userId, limit = 20, skip = 0) {
    return await Conversion.find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip)
      .exec();
  }

  // Update exchange rates (call this periodically)
  updateExchangeRates(newRates) {
    Object.assign(this.exchangeRates, newRates);
  }
}

module.exports = new ConversionService();