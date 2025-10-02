// LEGACY ALTERNATIVE PRICE SERVICE - DISABLED  
// This file has been disabled in favor of customApiService
// All fallback exchange API calls have been replaced with the unified custom API

console.log('⚠️ AlternativePriceService (legacy fallbacks) has been disabled - using CustomApiService instead');

class AlternativePriceService {
  constructor() {
    console.log('🚫 Legacy AlternativePriceService disabled - use CustomApiService');
  }

  async initialize() {
    console.log('🚫 AlternativePriceService.initialize() called but service is disabled');
    return Promise.resolve();
  }

  getAllPrices() {
    console.log('🚫 AlternativePriceService.getAllPrices() called but service is disabled');
    return new Map();
  }

  getCurrentPrice(symbol) {
    console.log(`🚫 AlternativePriceService.getCurrentPrice(${symbol}) called but service is disabled`);
    return null;
  }

  subscribe() {
    console.log('🚫 AlternativePriceService.subscribe() called but service is disabled');
  }

  unsubscribe() {
    console.log('🚫 AlternativePriceService.unsubscribe() called but service is disabled');
  }
}

module.exports = new AlternativePriceService();