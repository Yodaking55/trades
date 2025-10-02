import React, { useState, useEffect } from 'react'
import { Clock } from 'lucide-react'

const ForexCountdown = ({ expiryTime, duration }) => {
  const [timeLeft, setTimeLeft] = useState(0)

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = Date.now()
      let targetTime

      if (expiryTime) {
        // Use provided expiry time
        targetTime = new Date(expiryTime).getTime()
      } else if (duration) {
        // Calculate from duration (in seconds)
        targetTime = now + (duration * 1000)
      } else {
        return 0
      }

      const difference = targetTime - now
      return Math.max(0, Math.floor(difference / 1000))
    }

    // Initial calculation
    setTimeLeft(calculateTimeLeft())

    // Update every second
    const timer = setInterval(() => {
      const newTimeLeft = calculateTimeLeft()
      setTimeLeft(newTimeLeft)
      
      // Stop when expired
      if (newTimeLeft <= 0) {
        clearInterval(timer)
      }
    }, 1000)

    return () => clearInterval(timer)
  }, [expiryTime, duration])

  const formatTime = (seconds) => {
    if (seconds <= 0) return '00:00'
    
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    
    if (minutes >= 60) {
      const hours = Math.floor(minutes / 60)
      const remainingMinutes = minutes % 60
      return `${hours.toString().padStart(2, '0')}:${remainingMinutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`
    }
    
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`
  }

  const getColorClass = () => {
    if (timeLeft <= 0) return 'text-red-600 dark:text-red-400'
    if (timeLeft <= 30) return 'text-orange-600 dark:text-orange-400'
    if (timeLeft <= 60) return 'text-yellow-600 dark:text-yellow-400'
    return 'text-green-600 dark:text-green-400'
  }

  return (
    <div className={`flex items-center space-x-1 text-xs ${getColorClass()}`}>
      <Clock className="w-3 h-3" />
      <span className="font-mono">{formatTime(timeLeft)}</span>
      {timeLeft <= 0 && <span className="ml-1">Expired</span>}
    </div>
  )
}

export default ForexCountdown