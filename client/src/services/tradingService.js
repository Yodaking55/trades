import api from './api'

// Trading API service functions
export const tradingService = {
  // Quote/Market Data endpoints
  async getQuotes(params = {}) {
    try {
      const { data } = await api.get('/trading/quotes', { params })
      return data
    } catch (error) {
      console.error('Error fetching quotes:', error)
      throw error
    }
  },

  async getQuote(symbol) {
    try {
      const { data } = await api.get(`/trading/quotes/${symbol}`)
      return data
    } catch (error) {
      console.error('Error fetching quote:', error)
      throw error
    }
  },

  // Order Management endpoints
  async createOrder(orderData) {
    try {
      const { data } = await api.post('/trading/orders', orderData)
      return data
    } catch (error) {
      console.error('Error creating order:', error)
      throw error
    }
  },

  async getOrders(params = {}) {
    try {
      const { data } = await api.get('/trading/orders', { params })
      return data
    } catch (error) {
      console.error('Error fetching orders:', error)
      throw error
    }
  },

  // Position endpoints
  async getPositions(params = {}) {
    try {
      const { data } = await api.get('/trading/positions', { params })
      return data
    } catch (error) {
      console.error('Error fetching positions:', error)
      throw error
    }
  },

  async cancelOrder(orderId) {
    try {
      const { data } = await api.delete(`/trading/orders/${orderId}`)
      return data
    } catch (error) {
      console.error('Error cancelling order:', error)
      throw error
    }
  },

  // Trade History endpoints
  async getTrades(params = {}) {
    try {
      const { data } = await api.get('/trading/trades', { params })
      return data
    } catch (error) {
      console.error('Error fetching trades:', error)
      throw error
    }
  },

  // Trading Statistics endpoints
  async getTradingStats(timeframe = '24h') {
    try {
      const { data } = await api.get('/trading/stats', { 
        params: { timeframe } 
      })
      return data
    } catch (error) {
      console.error('Error fetching trading stats:', error)
      throw error
    }
  },

  // Trading specific order creation helpers
  async createSpotOrder({ quoteId, side, quantity, price, type = 'market' }) {
    return this.createOrder({
      quoteId,
      side,
      quantity,
      price,
      type,
      tradingMode: 'spot'
    })
  },

  async createFuturesOrder({ 
    quoteId, 
    symbol, // Required for futures validation
    side, 
    quantity, 
    price, 
    type = 'market',
    leverage = 1 
  }) {
    return this.createOrder({
      quoteId,
      symbol, // Include symbol for backend validation
      side,
      quantity,
      price,
      type,
      tradingMode: 'futures',
      leverage
    })
  },

  async createBinaryOrder({ 
    quoteId, 
    symbol,
    prediction, 
    quantity, 
    strikePrice,
    expiryTime 
  }) {
    return this.createOrder({
      quoteId,
      symbol, // Required for binary trading validation
      side: 'buy', // Binary options are always 'buy' predictions
      quantity,
      price: strikePrice,
      type: 'market',
      tradingMode: 'binary',
      prediction,
      expiryTime
    })
  }
}

export default tradingService