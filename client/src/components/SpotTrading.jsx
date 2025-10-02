import React, { useState } from 'react'
import api from '../services/api'
import { toast } from 'sonner'
import { useWallet } from '../contexts/WalletContext'
import { useSocket } from '../contexts/SocketContext'

export default function SpotTrading({ quote, wallet, onOrderPlaced }) {
  const { activeWallet, isFundedMode } = useWallet()
  const { getSpotPrice } = useSocket()
  
  // Get market-specific SPOT price instead of generic quote.currentPrice
  const spotPriceData = getSpotPrice(quote?.symbol)
  const currentSpotPrice = spotPriceData?.price || quote?.currentPrice || 0
  const [side, setSide] = useState('buy')
  const [amount, setAmount] = useState('')
  const [price, setPrice] = useState('')
  const [orderType, setOrderType] = useState('market')
  const [isLoading, setIsLoading] = useState(false)

  const placeOrder = async () => {
    if (!amount || (orderType === 'limit' && !price)) {
      toast.error('Please fill in required fields')
      return
    }
    try {
      setIsLoading(true)
      const orderData = {
        quoteId: quote._id,
        symbol: quote.symbol, // Required for spot trading validation
        side,
        type: orderType, // market or limit
        quantity: parseFloat(amount),
        price: orderType === 'limit' ? parseFloat(price) : currentSpotPrice,
        tradingMode: 'spot',
        walletType: activeWallet, // Use current wallet type
        isFundedMode: isFundedMode // Use current mode
      }
      const res = await api.post('/trading/orders', orderData)
      toast.success('Spot order placed')
      onOrderPlaced?.(res.data)
      setAmount('')
      setPrice('')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Spot order failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="p-4 border rounded-lg bg-white dark:bg-gray-800">
      <h3 className="text-lg font-semibold mb-3">Spot Trading</h3>

      {/* Order Type */}
      <label>Order Type</label>
      <select value={orderType} onChange={(e) => setOrderType(e.target.value)} className="w-full mb-3 p-2">
        <option value="market">Market</option>
        <option value="limit">Limit</option>
      </select>

      {/* Price for Limit */}
      {orderType === 'limit' && (
        <input
          type="number"
          placeholder="Limit price"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-full mb-3 p-2"
        />
      )}

      {/* Amount */}
      <input
        type="number"
        placeholder="Amount"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="w-full mb-3 p-2"
      />

      {/* Buy / Sell Buttons */}
      <div className="flex gap-2">
        <button disabled={isLoading} onClick={() => { setSide('buy'); placeOrder() }} className="flex-1 bg-green-600 text-white py-2 rounded">
          Buy
        </button>
        <button disabled={isLoading} onClick={() => { setSide('sell'); placeOrder() }} className="flex-1 bg-red-600 text-white py-2 rounded">
          Sell
        </button>
      </div>
    </div>
  )
}
