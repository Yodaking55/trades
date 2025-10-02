import React, { useState } from 'react'

export default function BotTrading() {
  const [status, setStatus] = useState('stopped')

  const toggleBot = () => {
    setStatus(status === 'running' ? 'stopped' : 'running')
  }

  return (
    <div className="p-4 bg-gray-50 rounded-lg">
      <h3 className="text-lg font-semibold mb-4 text-gray-700">Simple Bot Trading</h3>
      <div className="bg-white p-4 rounded border">
        <p className="mb-3">
          <span className="font-medium">Status:</span> 
          <span className={`ml-2 px-2 py-1 rounded text-sm ${
            status === 'running' 
              ? 'bg-green-100 text-green-700' 
              : 'bg-gray-100 text-gray-600'
          }`}>
            {status}
          </span>
        </p>
        <button 
          onClick={toggleBot}
          className={`px-4 py-2 rounded font-medium ${
            status === 'running'
              ? 'bg-red-500 hover:bg-red-600 text-white'
              : 'bg-green-500 hover:bg-green-600 text-white'
          }`}
        >
          {status === 'running' ? 'Stop Bot' : 'Start Bot'}
        </button>
      </div>
      <div className="mt-4 p-3 bg-blue-50 rounded border border-blue-200">
        <p className="text-sm text-blue-700">
          💡 <strong>Want advanced AI trading?</strong> Try the new "🤖 AI Trading" panel with multiple investment plans and higher returns!
        </p>
      </div>
    </div>
  )
}
