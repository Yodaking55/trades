// Shared timeframe utilities for consistent countdown logic across all trading charts

// Convert timeframe string to milliseconds (EXACT timing)
export const timeframeToMs = (tf) => {
  const map = {
    '1m': 60000,      // 1 minute
    '5m': 300000,     // 5 minutes  
    '15m': 900000,    // 15 minutes
    '30m': 1800000,   // 30 minutes
    '1h': 3600000,    // 1 hour
    '4h': 14400000,   // 4 hours
    '1d': 86400000,   // 1 day
  }
  return map[tf] || 60000 // Default to 1 minute
}

// Calculate remaining time for current candle (FIXED: No extra minute)
export const calculateRemainingTime = (timeframe) => {
  const candleInterval = timeframeToMs(timeframe)
  const now = Date.now()
  
  // Calculate the NEXT candle start time based on current time and interval
  const nextCandleTime = Math.ceil(now / candleInterval) * candleInterval
  const remainingTime = Math.max(0, nextCandleTime - now)
  
  return remainingTime
}

// Format remaining time for display
export const formatCountdownTime = (milliseconds) => {
  if (milliseconds <= 0) return '00:00'
  
  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  
  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
  }
  
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}