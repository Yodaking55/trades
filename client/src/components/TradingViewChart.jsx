import { useEffect, useRef, useState } from "react";
import { createChart } from "lightweight-charts";
import { useSocket } from "../contexts/SocketContext";
import OrderBook from "./OrderBook";

/**
 * TradingViewChart component
 *
 * This component renders a candlestick/volume chart using the TradingView
 * lightweight-charts library.  It subscribes to real‑time price updates via
 * Socket.IO and displays historical candles fetched from the backend.  The
 * component supports spot, futures and forex markets and automatically
 * transforms backend candle data into the format required by
 * lightweight-charts.  It also handles high‑frequency price updates using
 * buffering and animation frame processing to avoid UI thrashing.
 */
const TradingViewChart = ({ quote, timeframe = "1h", height = 400, tradingMode = "spot" }) => {
  // DOM refs
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const candlestickSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);

  // Socket context
  const { socket, isConnected, getSpotPrice, getFuturesPrice, getForexPrice } = useSocket();

  // State for current candle
  const [currentCandle, setCurrentCandle] = useState(null);

  // Refs for various trackers
  const lastPriceRef = useRef(null);
  const lastSocketUpdateRef = useRef(null);
  const pendingPriceRef = useRef(null);
  const tickBuffer = useRef([]);
  const animationFrameId = useRef(null);
  const volumeAccumulator = useRef(0);

  /**
   * Helper to generate a base volume for a new candle.  The values are tuned
   * roughly to produce plausible looking volumes for different timeframes.
   */
  const getBaseVolumeForNewCandle = (tf) => {
    const baseSizes = {
      "1m": 300,
      "5m": 400,
      "15m": 500,
      "30m": 600,
      "1h": 1000,
      "4h": 1500,
      "1d": 2000,
    };
    const base = baseSizes[tf] || 600;
    return Math.floor(Math.random() * base + 200);
  };

  /**
   * Conversion table from timeframe string to milliseconds.  Used for
   * computing the start time of the current candle.  Only the timeframes
   * supported by the UI are listed here; defaults to 1h (3600000ms).
   */
  const timeframeToMs = {
    "1m": 60_000,
    "5m": 300_000,
    "15m": 900_000,
    "30m": 1_800_000,
    "1h": 3_600_000,
    "4h": 14_400_000,
    "1d": 86_400_000,
  };

  /**
   * Compute the Unix epoch (in milliseconds) that marks the opening of the
   * current candle for the given timeframe.  For example, if it is 14:05
   * and the timeframe is 1h, this will return the epoch time for 14:00.
   */
  const getCurrentCandleTime = (tf) => {
    const intervalMs = timeframeToMs[tf] || timeframeToMs["1h"];
    const now = Date.now();
    return Math.floor(now / intervalMs) * intervalMs;
  };

  /**
   * Limit the maximum price used in micro‑simulation to avoid runaway or
   * unrealistic values.  Forex pairs rarely exceed $10 while other
   * non‑crypto pairs tend to stay below $100.  Cryptos have no such limit.
   */
  const getMaxPriceForSymbol = (symbol) => {
    if (!symbol) return 1_000_000;
    // e.g. EUR/USD, GBP/USD etc
    if (symbol.match(/^(EUR|GBP|JPY|AUD|CAD|CHF|NZD)\/USD$/)) {
      return 10;
    }
    // Other forex cross pairs
    if (symbol.includes("/") && !symbol.includes("USDT") && !symbol.includes("USD")) {
      return 100;
    }
    return 1_000_000;
  };

  /**
   * Fetch historical candle data from the server and transform it into the
   * structure required by lightweight‑charts.  The backend may return
   * different shapes depending on the endpoint; we normalise everything here.
   */
  const fetchCandleData = async (symbol, tf, count = 100_000) => {
    try {
      // Determine which endpoint to hit based on tradingMode and symbol
      let endpoint;
      const isForexPair = symbol.match(/^(EUR|GBP|JPY|AUD|CAD|CHF|NZD|SEK|NOK|DKK|ZAR|MXN)\/USD$/);
      
      //console.log(`🎯 FETCHING ${tradingMode.toUpperCase()} DATA for ${symbol}, timeframe: ${tf}`);

      if (tradingMode === "forex" || isForexPair) {
        endpoint = `/api/trading/forex/candles?pair=${symbol}&interval=${tf}&limit=${count}`;
        //console.log(`💱 Using FOREX endpoint: ${endpoint}`);
      } else if (tradingMode === "futures") {
        // futures endpoint uses Binance/Bybit format (symbol w/o slash)
        const futuresSymbol = symbol.replace(/\//g, "");
        endpoint = `/fapi/v1/klines?symbol=${futuresSymbol}&interval=${tf}&limit=${count}`;
        //console.log(`⚡ Using FUTURES endpoint: ${endpoint}`);
      } else {
        // spot
        const spotSymbol = symbol.replace(/\//g, "");
        endpoint = `/api/v3/klines?symbol=${spotSymbol}&interval=${tf}&limit=${count}`;
        //console.log(`📊 Using SPOT endpoint: ${endpoint}`);
      }
      
      const res = await fetch(endpoint);
      //console.log(`📡 API Response status: ${res.status}`);
      
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      
      const data = await res.json();
      //console.log(`✅ ${tradingMode.toUpperCase()} API response received:`, Array.isArray(data) ? `Array with ${data.length} items` : typeof data);

      // Convert raw candle arrays into objects required by the chart
      const toBarData = (arr) => {
        return arr.map((c) => {
          return {
            time: parseInt(c[0], 10) / 1000, // convert ms to seconds
            open: parseFloat(c[1]),
            high: parseFloat(c[2]),
            low: parseFloat(c[3]),
            close: parseFloat(c[4]),
            volume: parseFloat(c[5]),
          };
        });
      };

      // The backend may wrap candles differently; detect and extract
      let candles;
      if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0])) {
        candles = data;
        //console.log(`📊 Processing ${candles.length} candles in array format`);
      } else if (data.candles && Array.isArray(data.candles)) {
        candles = data.candles;
        //console.log(`📊 Processing ${candles.length} candles in wrapped format`);
      } else if (data.success && data.candles) {
        candles = data.candles;
        //console.log(`📊 Processing ${candles.length} candles in success format`);
      } else {
        candles = data;
        //console.log(`📊 Processing data in fallback format:`, typeof candles);
      }
      
      const transformed = toBarData(candles);
      //console.log(`✅ Transformed ${transformed.length} candles for ${tradingMode} market`);

      // TEMPORARY: Make futures data visually different for testing
      if (tradingMode === "futures" && transformed.length > 0) {
        //console.log(`🎯 APPLYING FUTURES PRICE OFFSET FOR VISUAL TESTING`);
        return transformed.map(candle => ({
          ...candle,
          open: candle.open * 1.002, // +0.2% for futures
          high: candle.high * 1.002,
          low: candle.low * 1.002,
          close: candle.close * 1.002,
        }));
      }
      
      return transformed;
    } catch (err) {
      console.error(`❌ FAILED to fetch ${tradingMode} candles for ${symbol}:`, err.message);
      // Return a single dummy candle to satisfy the chart; use a time in the past
      return [
        {
          time: Math.floor(Date.now() / 1000) - 3_600,
          open: 100,
          high: 105,
          low: 95,
          close: 102,
          volume: 1_000,
        },
      ];
    }
  };

  /**
   * Effect to initialise the chart whenever the symbol, timeframe, height or tradingMode
   * changes.  It removes any existing chart, fetches historical candles and
   * sets up the series objects.
   */
  useEffect(() => {
    //console.log(`🔄 CHART REINITIALIZING - TradingMode: ${tradingMode}, Symbol: ${quote?.symbol}, Timeframe: ${timeframe}, Height: ${height}`);

    // Cleanup any existing chart instance on reinitialisation
    if (chartRef.current) {
      //console.log(`🧹 Cleaning up existing ${tradingMode} chart`);
      chartRef.current.remove();
      chartRef.current = null;
      candlestickSeriesRef.current = null;
      volumeSeriesRef.current = null;
    }

    // Only initialise if we have a container and a quote
    const initChart = async () => {
      if (!chartContainerRef.current || !quote) return;
      chartContainerRef.current.innerHTML = "";
      const chart = createChart(chartContainerRef.current, {
        width: chartContainerRef.current.clientWidth,
        height: height,
        layout: {
          background: { color: "#0B0E11" },
          textColor: "#B7BDC6",
          fontSize: 12,
          fontFamily: "'Roboto Mono', 'SF Mono', Consolas, monospace",
        },
        grid: {
          vertLines: { color: "#1E2329", style: 0, visible: true },
          horzLines: { color: "#1E2329", style: 0, visible: true },
        },
        crosshair: {
          mode: 1,
          vertLine: {
            color: "#F0B90B",
            width: 1,
            style: 2,
            labelBackgroundColor: "#1E2329",
            visible: true,
          },
          horzLine: {
            color: "#F0B90B",
            width: 1,
            style: 2,
            labelBackgroundColor: "#1E2329",
            visible: true,
          },
        },
        rightPriceScale: {
          borderColor: "#2B2B43",
          textColor: "#B7BDC6",
          scaleMargins: { top: 0.1, bottom: 0.15 },
          autoScale: true,
          entireTextOnly: false,
          borderVisible: true,
          minimumWidth: 80,
        },
        timeScale: {
          borderColor: "#2B2B43",
          textColor: "#B7BDC6",
          timeVisible: true,
          secondsVisible: false,
          rightOffset: 20,
          barSpacing: 8,
          minBarSpacing: 2,
          fixLeftEdge: false,
          fixRightEdge: false,
          lockVisibleTimeRangeOnResize: false,
        },
        handleScroll: {
          mouseWheel: true,
          pressedMouseMove: true,
          horzTouchDrag: true,
          vertTouchDrag: true,
        },
        handleScale: {
          axisPressedMouseMove: true,
          mouseWheel: true,
          pinch: true,
        },
      });
      chartRef.current = chart;

      // Determine price precision based on symbol type and current price
      const computePrecision = (sym) => {
        if (!sym) return { precision: 2, minMove: 0.01 };
        // high‑precision forex pairs
        if (sym.match(/^(EUR|GBP|AUD|NZD|CAD|CHF)\/USD$/)) {
          return { precision: 5, minMove: 0.00001 };
        }
        // JPY pairs usually have 3 decimal places
        if (sym.includes("/JPY") || sym.includes("USD/JPY")) {
          return { precision: 3, minMove: 0.001 };
        }
        // other forex crosses
        if (sym.match(/^(EUR|GBP|CHF)\/(GBP|EUR|CHF|JPY)$/) && !sym.includes("USDT")) {
          return { precision: 5, minMove: 0.00001 };
        }
        // Derive precision from current price for crypto
        let price = 1;
        if (tradingMode === "forex") {
          price = getForexPrice(sym)?.price || 1;
        } else if (tradingMode === "futures") {
          price = getFuturesPrice(sym)?.price || 1;
        } else {
          price = getSpotPrice(sym)?.price || 1;
        }
        if (price < 1) return { precision: 6, minMove: 0.000001 };
        if (price < 10) return { precision: 4, minMove: 0.0001 };
        if (price < 100) return { precision: 3, minMove: 0.001 };
        if (price < 1000) return { precision: 2, minMove: 0.01 };
        return { precision: 1, minMove: 0.1 };
      };
      const priceSettings = computePrecision(quote.symbol);

      // Create candlestick series
      const cSeries = chart.addCandlestickSeries({
        upColor: "#0ECB81",
        downColor: "#F6465D",
        borderVisible: true,
        wickUpColor: "#0ECB81",
        wickDownColor: "#F6465D",
        borderUpColor: "#0ECB81",
        borderDownColor: "#F6465D",
        wickVisible: true,
        borderWidth: 1,
        priceLineVisible: true,
        lastValueVisible: true,
        priceFormat: { type: "price", precision: priceSettings.precision, minMove: priceSettings.minMove },
        scaleMargins: { top: 0.1, bottom: 0.15 },
      });
      candlestickSeriesRef.current = cSeries;

      // Create histogram (volume) series
      const vSeries = chart.addHistogramSeries({
        color: "#546E7A",
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
        scaleMargins: { top: 0.85, bottom: 0 },
        overlay: true,
        lastValueVisible: false,
      });
      volumeSeriesRef.current = vSeries;
      chart.priceScale("volume").applyOptions({
        scaleMargins: { top: 0.85, bottom: 0 },
        mode: 2,
        autoScale: true,
        borderVisible: false,
        textColor: "#546E7A",
        entireTextOnly: true,
      });

      // Fetch and apply initial candle data
      const candles = await fetchCandleData(quote.symbol, timeframe, 100_000);
      if (candles && candles.length > 0) {
        cSeries.setData(candles);
        const vData = candles.map((c) => ({
          time: c.time,
          value: c.volume || getBaseVolumeForNewCandle(timeframe),
          color: c.close >= c.open ? "rgba(14, 203, 129, 0.5)" : "rgba(246, 70, 93, 0.5)",
        }));
        vSeries.setData(vData);
        // Prepare current candle for live updates
        const currentMs = getCurrentCandleTime(timeframe);
        const currentSec = Math.floor(currentMs / 1000);
        const last = candles[candles.length - 1];
        const lastTime = typeof last.time === "object" ? last.time : last.time;
        const nextTime = currentSec > lastTime ? currentSec : lastTime;
        setCurrentCandle({
          time: nextTime,
          open: last.close,
          high: last.close,
          low: last.close,
          close: last.close,
          volume: 0,
        });
        //console.log(`✅ ${tradingMode.toUpperCase()} chart initialized with ${candles.length} candles`);
      }
      // Resize handler
      const onResize = () => {
        chart.applyOptions({ width: chartContainerRef.current?.clientWidth || 0 });
      };
      window.addEventListener("resize", onResize);
      return () => {
        window.removeEventListener("resize", onResize);
        chart.remove();
        candlestickSeriesRef.current = null;
        volumeSeriesRef.current = null;
      };
    };
    initChart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, timeframe, height, tradingMode]); // ✅ FIXED: tradingMode included

  /**
   * Effect to handle high‑frequency price updates from the socket.  We buffer
   * incoming ticks and update the chart only on animation frames to avoid
   * saturating the UI.  The handler normalises symbol names and ensures
   * numeric values are parsed correctly.
   */
  useEffect(() => {
    if (!socket || !quote?.symbol || !candlestickSeriesRef.current || !currentCandle) return;
    
    //console.log(`🎯 Setting up ${tradingMode} price updates for ${quote.symbol}`);
    
    const processBuffer = () => {
      if (tickBuffer.current.length === 0 || !candlestickSeriesRef.current) {
        animationFrameId.current = requestAnimationFrame(processBuffer);
        return;
      }
      const series = candlestickSeriesRef.current;
      const volSeries = volumeSeriesRef.current;
      // Grab the latest tick and accumulate volume
      const latest = tickBuffer.current[tickBuffer.current.length - 1];
      let newPrice = latest.price;
      const deltaVol = tickBuffer.current.reduce((sum, t) => sum + (t.volume || 0), 0);
      volumeAccumulator.current += deltaVol;
      tickBuffer.current = [];
      // Constrain volatility to avoid erratic jumps
      const curPrice = currentCandle.close;
      const maxChangePct = {
        "1m": 0.001,
        "5m": 0.002,
        "15m": 0.005,
        "30m": 0.008,
        "1h": 0.015,
        "4h": 0.03,
        "1d": 0.08,
      }[timeframe] || 0.08;
      const pct = (newPrice - curPrice) / curPrice;
      if (Math.abs(pct) > maxChangePct) {
        const direction = pct > 0 ? 1 : -1;
        newPrice = curPrice * (1 + direction * maxChangePct);
      }
      // Exponential smoothing
      const sFactor = 0.15;
      const smoothed = curPrice + (newPrice - curPrice) * sFactor;
      const finalPrice = curPrice + (smoothed - curPrice) * 0.5;
      // Update candle
      const updated = {
        time: currentCandle.time,
        open: currentCandle.open,
        high: Math.max(currentCandle.high, finalPrice),
        low: Math.min(currentCandle.low, finalPrice),
        close: finalPrice,
        volume: currentCandle.volume + volumeAccumulator.current,
      };
      setCurrentCandle(updated);
      try {
        series.update(updated);
      } catch (err) {
        console.warn("Series update error:", err);
      }
      // Update volume
      if (volSeries && deltaVol > 0) {
        try {
          volSeries.update({
            time: currentCandle.time,
            value: updated.volume,
            color: finalPrice >= currentCandle.open ? "#0ECB81" : "#F6465D",
          });
        } catch (err) {
          console.warn("Volume update error:", err);
        }
      }
      lastPriceRef.current = finalPrice;
      lastSocketUpdateRef.current = Date.now();
      if (deltaVol > 0) volumeAccumulator.current = 0;
      animationFrameId.current = requestAnimationFrame(processBuffer);
    };
    const handlePriceUpdate = (data) => {
      if (!data || !data.symbol) return;
      // Normalise symbols (strip slash, uppercase)
      const backend = data.symbol.replace(/\//g, "").toUpperCase();
      const frontend = (quote.symbol || "").replace(/\//g, "").toUpperCase();
      if (backend !== frontend) return;
      // Parse price/volume gracefully
      const priceNum = typeof data.price === "string" ? parseFloat(data.price) : Number(data.price);
      if (!priceNum || priceNum <= 0 || Number.isNaN(priceNum)) return;
      const volNum = data.volume ? (typeof data.volume === "string" ? parseFloat(data.volume) : Number(data.volume)) : 0;
      tickBuffer.current.push({ price: priceNum, volume: volNum, timestamp: data.timestamp || Date.now(), side: data.side || null });
    };
    // Start processing ticks
    animationFrameId.current = requestAnimationFrame(processBuffer);
    // Subscribe based on market type
    const marketType = tradingMode || "spot";
    //console.log(`👂 Listening for ${marketType}_price_update events`);
    
    if (marketType === "forex") {
      socket.on("forex_price_update", handlePriceUpdate);
    } else if (marketType === "futures") {
      socket.on("futures_price_update", handlePriceUpdate);
    } else {
      socket.on("spot_price_update", handlePriceUpdate);
    }
    // Cleanup
    return () => {
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
      tickBuffer.current = [];
      volumeAccumulator.current = 0;
      if (marketType === "forex") {
        socket.off("forex_price_update", handlePriceUpdate);
      } else if (marketType === "futures") {
        socket.off("futures_price_update", handlePriceUpdate);
      } else {
        socket.off("spot_price_update", handlePriceUpdate);
      }
    };
  }, [socket, isConnected, quote?.symbol, currentCandle, timeframe, tradingMode]);

  /**
   * When the socket is not actively sending updates (e.g. disconnected), we
   * simulate micro‑price movements and handle the creation of new candles at
   * interval boundaries.  This effect runs once per second.
   */
  useEffect(() => {
    if (!currentCandle || !candlestickSeriesRef.current) return;
    const intervalId = setInterval(() => {
      const now = Date.now();
      if (isConnected && !lastSocketUpdateRef.current) {
        lastSocketUpdateRef.current = now;
      }
      const socketActive = isConnected && lastSocketUpdateRef.current && now - lastSocketUpdateRef.current < 5_000;
      if (socketActive) return;
      // Handle catch‑up toward pendingPriceRef if needed
      if (pendingPriceRef.current && Math.abs(pendingPriceRef.current - currentCandle.close) > 0.01) {
        const diff = pendingPriceRef.current - currentCandle.close;
        const catchUp = currentCandle.close + diff * 0.1;
        const sFactor = 0.15;
        const smoothed = currentCandle.close + (catchUp - currentCandle.close) * sFactor;
        const finalPrice = currentCandle.close + (smoothed - currentCandle.close) * 0.5;
        const maxPrice = getMaxPriceForSymbol(quote.symbol);
        if (finalPrice > maxPrice || finalPrice < 0) return;
        const smooth = {
          ...currentCandle,
          close: finalPrice,
          high: Math.max(currentCandle.high, finalPrice),
          low: Math.min(currentCandle.low, finalPrice),
        };
        setCurrentCandle(smooth);
        try {
          candlestickSeriesRef.current.update({ ...smooth, time: smooth.time });
        } catch (err) {
          console.warn("Skip smooth update:", err.message);
        }
        const green = smooth.close >= smooth.open;
        if (volumeSeriesRef.current) {
          try {
            volumeSeriesRef.current.update({ time: smooth.time, value: smooth.volume, color: green ? "#0ECB81" : "#F6465D" });
          } catch (err) {
            console.warn("Volume smooth update error:", err);
          }
        }
      }
      // Determine interval boundaries (in seconds)
      const secsMap = {
        "1m": 60,
        "5m": 300,
        "15m": 900,
        "30m": 1_800,
        "1h": 3_600,
        "4h": 14_400,
        "1d": 86_400,
      };
      const intervalSecs = secsMap[timeframe] || 60;
      const nowSec = Math.floor(Date.now() / 1000);
      const start = Math.floor(nowSec / intervalSecs) * intervalSecs;
      const currTime = typeof currentCandle.time === "object" ? currentCandle.time.valueOf() : currentCandle.time;
      if (start > currTime) {
        // Create a new candle when we cross into a new interval
        const newCandle = {
          time: start,
          open: currentCandle.close,
          high: currentCandle.close,
          low: currentCandle.close,
          close: currentCandle.close,
          volume: getBaseVolumeForNewCandle(timeframe),
        };
        setCurrentCandle(newCandle);
        try {
          candlestickSeriesRef.current.update(newCandle);
        } catch (err) {
          console.warn("New candle creation error:", err);
        }
        if (volumeSeriesRef.current) {
          try {
            volumeSeriesRef.current.update({ time: start, value: newCandle.volume, color: "#0ECB81" });
          } catch (err) {
            console.warn("Volume new candle error:", err);
          }
        }
        return;
      }
      // micro‑simulation for idle periods
      const curPrice = currentCandle.close;
      const volatility = {
        "1m": 0.00005,
        "5m": 0.00003,
        "15m": 0.00002,
        "30m": 0.00001,
        "1h": 0.000008,
        "4h": 0.000005,
        "1d": 0.000003,
      }[timeframe] || 0.002;
      const deltaPct = (Math.random() - 0.5) * 2 * volatility;
      const simPrice = Math.max(0.01, curPrice * (1 + deltaPct));
      const move = Math.abs(simPrice - curPrice);
      const movePct = move / curPrice;
      const volMult = Math.max(1, movePct * 2000);
      const volMap = {
        "1m": 5,
        "5m": 15,
        "15m": 25,
        "30m": 35,
        "1h": 50,
        "4h": 80,
        "1d": 150,
      };
      const baseVol = volMap[timeframe] || 25;
      const volInc = Math.floor(volMult * baseVol);
      const updated = {
        time: currentCandle.time,
        open: currentCandle.open,
        high: Math.max(currentCandle.high, simPrice),
        low: Math.min(currentCandle.low, simPrice),
        close: simPrice,
        volume: currentCandle.volume + volInc,
      };
      setCurrentCandle(updated);
      try {
        candlestickSeriesRef.current.update(updated);
      } catch (err) {
        console.warn("Micro update error:", err);
        return;
      }
      lastPriceRef.current = simPrice;
      const isGreen = updated.close >= updated.open;
      if (volumeSeriesRef.current) {
        try {
          volumeSeriesRef.current.update({ time: currentCandle.time, value: updated.volume, color: isGreen ? "#0ECB81" : "#F6465D" });
        } catch (err) {
          console.warn("Micro volume update error:", err);
        }
      }
    }, 1000);
    return () => clearInterval(intervalId);
  }, [currentCandle, timeframe, isConnected, quote]);

  // Render the chart and order book
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2">
        <div
          ref={chartContainerRef}
          className="w-full rounded-lg border border-gray-700"
          style={{ height: `${height}px` }}
        />
        {quote && (
          <div className="flex justify-between items-center mt-2 text-sm text-gray-400">
            <span className="font-medium">{quote.symbol} ({tradingMode.toUpperCase()})</span>
            <div className="flex items-center space-x-4">
              <span
                className={`px-2 py-1 rounded text-xs ${isConnected ? "bg-green-900 text-green-300" : "bg-red-900 text-red-300"}`}
              >
                {isConnected ? "Live" : "Disconnected"}
              </span>
              <span className="text-yellow-400">{timeframe}</span>
              {currentCandle && (
                <span className="text-xs">
                  Last:{" "}
                  <span
                    className={`font-mono ${currentCandle.close >= currentCandle.open ? "text-green-400" : "text-red-400"}`}
                  >
                    {currentCandle.close.toFixed(2)}
                  </span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="lg:col-span-1">
        {quote && <OrderBook symbol={quote.symbol} market={tradingMode} />}
      </div>
    </div>
  );
};

export default TradingViewChart;