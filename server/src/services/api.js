const API_ROOT = process.env.REACT_APP_API_ROOT || "http://localhost:5000"

class ApiService {
  constructor() {
    this.baseURL = API_ROOT
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`
    const config = {
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      ...options,
    }

    try {
      const response = await fetch(url, config)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      return await response.json()
    } catch (error) {
      console.error("API request failed:", error)
      throw error
    }
  }

  // 🔹 Get candles for asset/timeframe
  async getCandles(symbol, interval = "1m", limit = 100) {
    return this.request(`/api/trading/candles/${symbol}?interval=${interval}&limit=${limit}`)
  }

  // 🔹 Get available quotes/markets
  async getQuotes(limit = 50, page = 1) {
    return this.request(`/api/trading/quotes?limit=${limit}&page=${page}`)
  }

  // 🔹 Place an order
  async placeOrder(orderData) {
    return this.request("/api/trading/orders", {
      method: "POST",
      body: JSON.stringify(orderData),
    })
  }

  // 🔹 Get user orders
  async getOrders(tradingMode = "spot", limit = 50, page = 1) {
    return this.request(`/api/trading/orders?tradingMode=${tradingMode}&limit=${limit}&page=${page}`)
  }

  // 🔹 Cancel an order
  async cancelOrder(orderId) {
    return this.request(`/api/trading/orders/${orderId}`, { method: "DELETE" })
  }

  // 🔹 Get trade history
  async getTradeHistory(limit = 50, page = 1) {
    return this.request(`/api/trading/trades?limit=${limit}&page=${page}`)
  }
}

export default new ApiService()
