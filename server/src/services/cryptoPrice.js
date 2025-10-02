// LEGACY BINANCE SERVICE - COMPLETELY DISABLED
// This service has been replaced by customApiService which provides unified access
// to multiple exchanges through the user's custom aggregated API

module.exports = {
  initialize: () => {
    console.log('🚫 CryptoPriceService disabled - using CustomApiService instead');
    return Promise.resolve();
  },
  getAllPrices: () => new Map(),
  getCurrentPrice: () => null,
  subscribe: () => {},
  unsubscribe: () => {},
  fetchAllPrices: () => Promise.resolve(),
  startWebSocketStream: () => {},
  stopWebSocketStream: () => {},
  notifySubscribers: () => {}
};