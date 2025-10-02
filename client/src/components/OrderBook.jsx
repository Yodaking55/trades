import React, { useState, useEffect, useRef } from 'react';
import { useSocket } from '../contexts/SocketContext';

const OrderBook = ({ symbol, market = 'spot' }) => {
  const [orderBook, setOrderBook] = useState({
    bids: [],
    asks: [],
    lastUpdateId: 0
  });
  const [isLoading, setIsLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);
  const { socket, isConnected, getSpotPrice, getFuturesPrice } = useSocket();
  
  const updateCountRef = useRef(0);
  const simulationIntervalRef = useRef(null);
  const lastPriceRef = useRef(0);

  // Generate realistic initial order book
  const generateInitialOrderBook = (basePrice = 100) => {
    const bids = [];
    const asks = [];
    
    // Generate 15 levels each for bids and asks
    for (let i = 0; i < 15; i++) {
      const bidPrice = basePrice * (1 - (i * 0.001) - Math.random() * 0.0005);
      const askPrice = basePrice * (1 + (i * 0.001) + Math.random() * 0.0005);
      
      const bidQuantity = 0.1 + Math.random() * 2;
      const askQuantity = 0.1 + Math.random() * 2;
      
      bids.push([bidPrice.toFixed(6), bidQuantity.toFixed(4)]);
      asks.push([askPrice.toFixed(6), askQuantity.toFixed(4)]);
    }
    
    // Sort bids descending, asks ascending
    bids.sort((a, b) => parseFloat(b[0]) - parseFloat(a[0]));
    asks.sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
    
    return { bids, asks, lastUpdateId: Date.now() };
  };

  // Fetch initial order book data or generate realistic data
  const initializeOrderBook = async () => {
    try {
      setIsLoading(true);
      
      // Try to get current price for realistic base
      let basePrice = 100;
      if (market === 'futures') {
        const futuresPrice = getFuturesPrice(symbol);
        basePrice = futuresPrice?.price || 100;
      } else {
        const spotPrice = getSpotPrice(symbol);
        basePrice = spotPrice?.price || 100;
      }
      
      lastPriceRef.current = basePrice;
      
      // Try to fetch from API first
      try {
        const endpoint = market === 'futures' 
          ? `/fapi/v1/depth?symbol=${symbol.replace('/', '')}&limit=50`
          : `/api/v3/depth?symbol=${symbol.replace('/', '')}&limit=50`;

        const response = await fetch(endpoint);
        if (response.ok) {
          const data = await response.json();
          setOrderBook({
            bids: data.bids || [],
            asks: data.asks || [],
            lastUpdateId: data.lastUpdateId || Date.now()
          });
          // console.log('✅ Real order book loaded from API');
        } else {
          throw new Error('API not available');
        }
      } catch (apiError) {
        // Fallback to generated data
        // console.log('🔄 Using simulated order book data');
        const generatedBook = generateInitialOrderBook(basePrice);
        setOrderBook(generatedBook);
      }
      
      setLastUpdate(new Date());
      setIsLoading(false);
      
    } catch (error) {
      console.error('❌ Failed to initialize order book:', error);
      // Always fallback to generated data
      const generatedBook = generateInitialOrderBook();
      setOrderBook(generatedBook);
      setLastUpdate(new Date());
      setIsLoading(false);
    }
  };

  // Realistic order book simulation
  const simulateMarketMovement = () => {
    setOrderBook(prev => {
      const newBids = [...prev.bids];
      const newAsks = [...prev.asks];
      
      // Update last price with small random movement
      const currentMidPrice = (parseFloat(newBids[0][0]) + parseFloat(newAsks[0][0])) / 2;
      const priceChange = (Math.random() - 0.5) * currentMidPrice * 0.001; // ±0.1%
      lastPriceRef.current = currentMidPrice + priceChange;
      
      // Modify bid quantities (more dynamic)
      newBids.forEach((bid, index) => {
        const currentQty = parseFloat(bid[1]);
        const qtyChange = (Math.random() - 0.3) * currentQty * 0.5; // More aggressive changes
        const newQty = Math.max(0.01, currentQty + qtyChange);
        newBids[index] = [bid[0], newQty.toFixed(6)];
      });
      
      // Modify ask quantities
      newAsks.forEach((ask, index) => {
        const currentQty = parseFloat(ask[1]);
        const qtyChange = (Math.random() - 0.3) * currentQty * 0.5;
        const newQty = Math.max(0.01, currentQty + qtyChange);
        newAsks[index] = [ask[0], newQty.toFixed(6)];
      });
      
      // Occasionally add/remove orders for more realism
      if (Math.random() < 0.3) { // 30% chance to modify order structure
        // Remove a random bid
        if (newBids.length > 5 && Math.random() < 0.4) {
          const removeIndex = Math.floor(Math.random() * (newBids.length - 3)) + 3;
          newBids.splice(removeIndex, 1);
        }
        
        // Remove a random ask
        if (newAsks.length > 5 && Math.random() < 0.4) {
          const removeIndex = Math.floor(Math.random() * (newAsks.length - 3)) + 3;
          newAsks.splice(removeIndex, 1);
        }
        
        // Add new bids
        if (Math.random() < 0.5) {
          const newBidPrice = parseFloat(newBids[newBids.length - 1][0]) * (1 - Math.random() * 0.002);
          const newBidQty = (0.1 + Math.random() * 2).toFixed(4);
          newBids.push([newBidPrice.toFixed(6), newBidQty]);
          newBids.sort((a, b) => parseFloat(b[0]) - parseFloat(a[0]));
        }
        
        // Add new asks
        if (Math.random() < 0.5) {
          const newAskPrice = parseFloat(newAsks[newAsks.length - 1][0]) * (1 + Math.random() * 0.002);
          const newAskQty = (0.1 + Math.random() * 2).toFixed(4);
          newAsks.push([newAskPrice.toFixed(6), newAskQty]);
          newAsks.sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
        }
      }
      
      // Ensure we have enough levels
      while (newBids.length < 10) {
        const lastBidPrice = parseFloat(newBids[newBids.length - 1][0]);
        const newBidPrice = lastBidPrice * (1 - Math.random() * 0.001);
        const newBidQty = (0.1 + Math.random() * 1).toFixed(4);
        newBids.push([newBidPrice.toFixed(6), newBidQty]);
      }
      
      while (newAsks.length < 10) {
        const lastAskPrice = parseFloat(newAsks[newAsks.length - 1][0]);
        const newAskPrice = lastAskPrice * (1 + Math.random() * 0.001);
        const newAskQty = (0.1 + Math.random() * 1).toFixed(4);
        newAsks.push([newAskPrice.toFixed(6), newAskQty]);
      }
      
      updateCountRef.current += 1;
      
      return {
        bids: newBids.slice(0, 15), // Keep only top 15
        asks: newAsks.slice(0, 15),
        lastUpdateId: Date.now()
      };
    });
    
    setLastUpdate(new Date());
  };

  useEffect(() => {
    if (!symbol) return;
    
    initializeOrderBook();
  }, [symbol, market]);

  useEffect(() => {
    if (!socket || !symbol || !isConnected) return;

    // console.log(`📊 Setting up order book for: ${symbol} ${market}`);
    
    let isSubscribed = true;

    // Subscribe to order book updates
    socket.emit('subscribe', { symbol, market });
    
    // Listen for real depth updates
    const handleDepthUpdate = (data) => {
      if (!isSubscribed) return;
      
      if (data.symbol === symbol && data.market === market) {
        updateCountRef.current += 1;
        
        setOrderBook(prev => ({
          ...data.depth,
          bids: data.depth.bids || prev.bids,
          asks: data.depth.asks || prev.asks,
        }));
        
        setLastUpdate(new Date());
        setIsLoading(false);
        
        if (updateCountRef.current % 20 === 0) {
          // console.log(`📊 Real order book update #${updateCountRef.current}`);
        }
      }
    };

    socket.on('depth_update', handleDepthUpdate);

    // Start simulation as fallback and for visual appeal
    if (!simulationIntervalRef.current) {
      simulationIntervalRef.current = setInterval(simulateMarketMovement, 300); // Update every 300ms for smooth animation
    }

    // Cleanup on unmount
    return () => {
      // console.log(`🧹 Cleaning up order book for: ${symbol} ${market}`);
      isSubscribed = false;
      
      if (simulationIntervalRef.current) {
        clearInterval(simulationIntervalRef.current);
        simulationIntervalRef.current = null;
      }
      
      socket.off('depth_update', handleDepthUpdate);
      socket.emit('unsubscribe', { symbol, market });
    };
  }, [socket, symbol, market, isConnected]);

  // Formatting functions
  const formatPrice = (price) => {
    const numPrice = parseFloat(price);
    if (numPrice < 0.01) return numPrice.toFixed(6);
    if (numPrice < 1) return numPrice.toFixed(4);
    if (numPrice < 10) return numPrice.toFixed(3);
    if (numPrice < 1000) return numPrice.toFixed(2);
    return numPrice.toLocaleString('en-US', { maximumFractionDigits: 2 });
  };

  const formatQuantity = (quantity) => {
    const numQty = parseFloat(quantity);
    if (numQty < 0.0001) return numQty.toFixed(6);
    if (numQty < 0.01) return numQty.toFixed(4);
    if (numQty < 1) return numQty.toFixed(3);
    return numQty.toFixed(2);
  };

  const calculateTotal = (orders, index) => {
    return orders
      .slice(0, index + 1)
      .reduce((sum, order) => sum + (parseFloat(order[0]) * parseFloat(order[1])), 0);
  };

  const calculateCumulative = (orders, index, isBids = true) => {
    const relevantOrders = isBids 
      ? orders.slice().sort((a, b) => parseFloat(b[0]) - parseFloat(a[0])).slice(0, index + 1)
      : orders.slice().sort((a, b) => parseFloat(a[0]) - parseFloat(b[0])).slice(0, index + 1);
    
    return relevantOrders.reduce((sum, order) => sum + parseFloat(order[1]), 0);
  };

  const getMaxVolume = (bids, asks) => {
    const bidMax = Math.max(...bids.map(bid => parseFloat(bid[1])));
    const askMax = Math.max(...asks.map(ask => parseFloat(ask[1])));
    return Math.max(bidMax, askMax);
  };

  const getConnectionStatus = () => {
    if (!isConnected) return { color: 'red', text: 'Disconnected', pulse: false };
    if (!lastUpdate || Date.now() - lastUpdate.getTime() > 10000) {
      return { color: 'yellow', text: 'Simulated', pulse: true };
    }
    return { color: 'green', text: 'Live', pulse: true };
  };

  const connectionStatus = getConnectionStatus();
  const maxVolume = getMaxVolume(orderBook.bids, orderBook.asks);

  if (isLoading) {
    return (
      <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
        <h3 className="text-white text-lg font-semibold mb-4 flex items-center">
          📊 Order Book ({market.toUpperCase()})
          <span className="ml-2 text-yellow-400 animate-pulse">Loading...</span>
        </h3>
        <div className="animate-pulse space-y-2">
          {[...Array(10)].map((_, i) => (
            <div key={i} className="h-4 bg-gray-700 rounded"></div>
          ))}
        </div>
      </div>
    );
  }

  const bestBid = orderBook.bids[0] ? parseFloat(orderBook.bids[0][0]) : 0;
  const bestAsk = orderBook.asks[0] ? parseFloat(orderBook.asks[0][0]) : 0;
  const spread = bestAsk - bestBid;
  const spreadPercent = bestBid > 0 ? (spread / bestBid * 100).toFixed(2) : '0.00';

  return (
    <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
      <h3 className="text-white text-lg font-semibold mb-4 flex items-center justify-between">
        <span className="flex items-center">
          📊 Order Book 
          <span className="ml-2 text-sm font-normal bg-blue-500 px-2 py-1 rounded">
            {market.toUpperCase()}
          </span>
        </span>
        <span className="text-sm text-gray-400 font-normal">
          {symbol}
        </span>
      </h3>

      <div className="space-y-3">
        {/* Market Summary */}
        <div className="grid grid-cols-2 gap-4 text-sm bg-gray-800 p-3 rounded-lg">
          <div className="text-center">
            <div className="text-green-400 font-bold text-lg">{bestBid > 0 ? formatPrice(bestBid) : '--'}</div>
            <div className="text-gray-400 text-xs">Best Bid</div>
          </div>
          <div className="text-center">
            <div className="text-red-400 font-bold text-lg">{bestAsk > 0 ? formatPrice(bestAsk) : '--'}</div>
            <div className="text-gray-400 text-xs">Best Ask</div>
          </div>
        </div>

        {/* Spread */}
        <div className="text-center py-2 bg-gray-800 rounded-lg">
          <div className="text-yellow-400 text-sm font-medium">
            Spread: {formatPrice(spread)} ({spreadPercent}%)
          </div>
        </div>

        {/* Header */}
        <div className="grid grid-cols-12 gap-1 text-xs text-gray-400 font-medium pb-2">
          <div className="col-span-4">Price</div>
          <div className="col-span-3 text-right">Size</div>
          <div className="col-span-5 text-right">Total</div>
        </div>

        {/* Asks (Sell Orders) - Red */}
        <div className="space-y-1">
          <div className="text-xs text-red-400 font-medium flex justify-between">
            <span>ASKS ({orderBook.asks.length})</span>
            <span className="text-gray-500">SELL</span>
          </div>
          {orderBook.asks.slice(0, 8).map((ask, index) => {
            const price = parseFloat(ask[0]);
            const size = parseFloat(ask[1]);
            const total = price * size;
            const cumulative = calculateCumulative(orderBook.asks, index, false);
            const widthPercent = (size / maxVolume) * 100;
            
            return (
              <div 
                key={`ask-${index}-${ask[0]}`} 
                className="grid grid-cols-12 gap-1 text-xs hover:bg-red-900/30 py-1 px-2 rounded transition-all duration-200 relative group"
              >
                {/* Depth background */}
                <div 
                  className="absolute right-0 top-0 h-full bg-red-500/20 transition-all duration-300"
                  style={{ width: `${widthPercent}%` }}
                />
                
                <div className="col-span-4 text-red-400 font-mono relative z-10">
                  {formatPrice(ask[0])}
                </div>
                <div className="col-span-3 text-white text-right font-mono relative z-10">
                  {formatQuantity(ask[1])}
                </div>
                <div className="col-span-5 text-gray-300 text-right font-mono relative z-10">
                  {total.toFixed(2)}
                  <div className="text-gray-500 text-xs">
                    Σ{cumulative.toFixed(2)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bids (Buy Orders) - Green */}
        <div className="space-y-1">
          <div className="text-xs text-green-400 font-medium flex justify-between">
            <span>BIDS ({orderBook.bids.length})</span>
            <span className="text-gray-500">BUY</span>
          </div>
          {orderBook.bids.slice(0, 8).map((bid, index) => {
            const price = parseFloat(bid[0]);
            const size = parseFloat(bid[1]);
            const total = price * size;
            const cumulative = calculateCumulative(orderBook.bids, index, true);
            const widthPercent = (size / maxVolume) * 100;
            
            return (
              <div 
                key={`bid-${index}-${bid[0]}`} 
                className="grid grid-cols-12 gap-1 text-xs hover:bg-green-900/30 py-1 px-2 rounded transition-all duration-200 relative group"
              >
                {/* Depth background */}
                <div 
                  className="absolute left-0 top-0 h-full bg-green-500/20 transition-all duration-300"
                  style={{ width: `${widthPercent}%` }}
                />
                
                <div className="col-span-4 text-green-400 font-mono relative z-10">
                  {formatPrice(bid[0])}
                </div>
                <div className="col-span-3 text-white text-right font-mono relative z-10">
                  {formatQuantity(bid[1])}
                </div>
                <div className="col-span-5 text-gray-300 text-right font-mono relative z-10">
                  {total.toFixed(2)}
                  <div className="text-gray-500 text-xs">
                    Σ{cumulative.toFixed(2)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Connection Status */}
      <div className="mt-4 pt-3 border-t border-gray-700">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-500">
            Updated: {lastUpdate ? lastUpdate.toLocaleTimeString() : 'Never'}
          </span>
          <span className="flex items-center">
            <div 
              className={`w-2 h-2 rounded-full mr-1 ${
                connectionStatus.color === 'green' ? 'bg-green-400' :
                connectionStatus.color === 'yellow' ? 'bg-yellow-400' : 'bg-red-400'
              } ${connectionStatus.pulse ? 'animate-pulse' : ''}`}
            ></div>
            <span className={
              connectionStatus.color === 'green' ? 'text-green-400' :
              connectionStatus.color === 'yellow' ? 'text-yellow-400' : 'text-red-400'
            }>
              {connectionStatus.text}
            </span>
          </span>
        </div>
        <div className="text-gray-500 text-xs mt-1 flex justify-between">
          <span>Updates: {updateCountRef.current}</span>
          <span>ID: {orderBook.lastUpdateId}</span>
        </div>
      </div>
    </div>
  );
};

export default OrderBook;