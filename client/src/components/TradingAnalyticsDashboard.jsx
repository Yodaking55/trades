import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, DollarSign, BarChart3, Clock, Target, Award, AlertTriangle, Download, Calendar } from 'lucide-react';
import { Line, Doughnut, Bar } from 'react-chartjs-2';
import api from '../services/api';

const TradingAnalyticsDashboard = () => {
  const [analytics, setAnalytics] = useState(null);
  const [timeframe, setTimeframe] = useState('30d');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchAnalytics();
  }, [timeframe]);

  const fetchAnalytics = async () => {
    try {
      setLoading(true);
      const response = await api.get(`/analytics/trading?period=${timeframe}`);
      setAnalytics(response.data);
    } catch (err) {
      console.error('Failed to fetch trading analytics:', err);
      setError('Unable to load analytics data. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const generateMockPerformanceData = (period) => {
    const dataPoints = period === 'daily' ? 30 : period === 'weekly' ? 12 : 6;
    const data = [];
    let cumulative = 1000;

    for (let i = 0; i < dataPoints; i++) {
      const change = (Math.random() - 0.4) * 100; // Slight positive bias
      cumulative += change;
      data.push({
        date: new Date(Date.now() - (dataPoints - i) * 24 * 60 * 60 * 1000),
        value: cumulative,
        pnl: change
      });
    }
    return data;
  };

  const exportReport = () => {
    // Generate and download trading report
    const reportData = {
      period: timeframe,
      generatedAt: new Date().toISOString(),
      analytics: analytics
    };
    
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trading-report-${timeframe}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false
      }
    },
    scales: {
      y: {
        beginAtZero: false,
        grid: {
          color: 'rgba(0,0,0,0.1)'
        }
      },
      x: {
        grid: {
          display: false
        }
      }
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-300 rounded w-1/3"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-32 bg-gray-300 rounded"></div>
            ))}
          </div>
          <div className="h-64 bg-gray-300 rounded"></div>
        </div>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="p-6 text-center">
        <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
          Unable to Load Analytics
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">{error}</p>
        <button
          onClick={fetchAnalytics}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Retry
        </button>
      </div>
    );
  }

  const performanceData = analytics?.performance?.[timeframe === '7d' ? 'weekly' : timeframe === '30d' ? 'monthly' : 'daily'] || [];

  const chartData = {
    labels: performanceData.map(d => d.date.toLocaleDateString()),
    datasets: [
      {
        label: 'Portfolio Value',
        data: performanceData.map(d => d.value),
        borderColor: 'rgb(59, 130, 246)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: true
      }
    ]
  };

  const typeBreakdownData = {
    labels: ['Spot Trading', 'Futures Trading', 'Binary Trading'],
    datasets: [
      {
        data: [
          analytics?.breakdown?.byType?.spot?.volume || 0,
          analytics?.breakdown?.byType?.futures?.volume || 0,
          analytics?.breakdown?.byType?.binary?.volume || 0
        ],
        backgroundColor: [
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)'
        ],
        borderWidth: 0
      }
    ]
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Trading Analytics
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Comprehensive view of your trading performance
          </p>
        </div>
        
        <div className="flex items-center space-x-4">
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          
          <button
            onClick={exportReport}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Download className="h-4 w-4" />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total Trades</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {analytics?.overview?.totalTrades || 0}
              </p>
            </div>
            <BarChart3 className="h-8 w-8 text-blue-500" />
          </div>
          <div className="mt-2 text-sm text-green-600">
            +12% from last period
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total Volume</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                ${analytics?.overview?.totalVolume?.toLocaleString() || '0'}
              </p>
            </div>
            <DollarSign className="h-8 w-8 text-green-500" />
          </div>
          <div className="mt-2 text-sm text-green-600">
            +8.5% from last period
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total P&L</p>
              <p className={`text-2xl font-bold ${
                (analytics?.overview?.totalPnL || 0) >= 0 ? 'text-green-600' : 'text-red-600'
              }`}>
                ${analytics?.overview?.totalPnL >= 0 ? '+' : ''}
                {analytics?.overview?.totalPnL?.toFixed(2) || '0.00'}
              </p>
            </div>
            {(analytics?.overview?.totalPnL || 0) >= 0 ? (
              <TrendingUp className="h-8 w-8 text-green-500" />
            ) : (
              <TrendingDown className="h-8 w-8 text-red-500" />
            )}
          </div>
          <div className="mt-2 text-sm text-green-600">
            +15.2% from last period
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Win Rate</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {analytics?.overview?.winRate?.toFixed(1) || '0.0'}%
              </p>
            </div>
            <Target className="h-8 w-8 text-purple-500" />
          </div>
          <div className="mt-2 text-sm text-green-600">
            +2.3% from last period
          </div>
        </div>
      </div>

      {/* Performance Chart */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Portfolio Performance
          </h2>
          <div className="flex items-center space-x-2 text-sm text-gray-600 dark:text-gray-400">
            <Calendar className="h-4 w-4" />
            <span>Last {timeframe === '7d' ? '7 days' : timeframe === '30d' ? '30 days' : '90 days'}</span>
          </div>
        </div>
        <div className="h-64">
          <Line data={chartData} options={chartOptions} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Trading Breakdown */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-6">
            Trading Type Breakdown
          </h2>
          <div className="h-64">
            <Doughnut 
              data={typeBreakdownData} 
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    position: 'bottom'
                  }
                }
              }} 
            />
          </div>
        </div>

        {/* Risk Metrics */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-6">
            Risk Metrics
          </h2>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Sharpe Ratio</span>
              <span className="font-semibold text-gray-900 dark:text-white">
                {analytics?.riskMetrics?.sharpeRatio?.toFixed(2) || '0.00'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Max Drawdown</span>
              <span className="font-semibold text-red-600">
                {analytics?.riskMetrics?.maxDrawdown?.toFixed(1) || '0.0'}%
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Current Drawdown</span>
              <span className="font-semibold text-orange-600">
                {analytics?.riskMetrics?.currentDrawdown?.toFixed(1) || '0.0'}%
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Profit Factor</span>
              <span className="font-semibold text-green-600">
                {analytics?.riskMetrics?.profitFactor?.toFixed(2) || '0.00'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Average Win</span>
              <span className="font-semibold text-green-600">
                ${analytics?.riskMetrics?.averageWin?.toFixed(2) || '0.00'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-600 dark:text-gray-400">Average Loss</span>
              <span className="font-semibold text-red-600">
                ${analytics?.riskMetrics?.averageLoss?.toFixed(2) || '0.00'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Top Performing Quotes */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-6">
          Top Performing Quotes
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="text-left py-3 text-gray-600 dark:text-gray-400">Symbol</th>
                <th className="text-right py-3 text-gray-600 dark:text-gray-400">Trades</th>
                <th className="text-right py-3 text-gray-600 dark:text-gray-400">Volume</th>
                <th className="text-right py-3 text-gray-600 dark:text-gray-400">P&L</th>
                <th className="text-right py-3 text-gray-600 dark:text-gray-400">Change</th>
              </tr>
            </thead>
            <tbody>
              {analytics?.breakdown?.byQuote?.map((quote, index) => (
                <tr key={index} className="border-b border-gray-100 dark:border-gray-700">
                  <td className="py-3 font-medium text-gray-900 dark:text-white">
                    {quote.symbol}
                  </td>
                  <td className="py-3 text-right text-gray-600 dark:text-gray-400">
                    {quote.trades}
                  </td>
                  <td className="py-3 text-right text-gray-600 dark:text-gray-400">
                    ${quote.volume?.toLocaleString()}
                  </td>
                  <td className={`py-3 text-right font-semibold ${
                    quote.pnl >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    ${quote.pnl >= 0 ? '+' : ''}{quote.pnl?.toFixed(2)}
                  </td>
                  <td className={`py-3 text-right font-semibold ${
                    quote.change >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {quote.change >= 0 ? '+' : ''}{quote.change?.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Trades */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-6">
          Recent Trades
        </h2>
        <div className="space-y-4">
          {analytics?.recentTrades?.map((trade) => (
            <div key={trade.id} className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <div className="flex items-center space-x-4">
                <div className={`w-3 h-3 rounded-full ${
                  trade.side === 'buy' || trade.side === 'call' ? 'bg-green-500' : 'bg-red-500'
                }`}></div>
                <div>
                  <p className="font-medium text-gray-900 dark:text-white">
                    {trade.symbol}
                  </p>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {trade.type.toUpperCase()} • {trade.side.toUpperCase()} • {trade.quantity} @ ${trade.price}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className={`font-semibold ${
                  trade.pnl >= 0 ? 'text-green-600' : 'text-red-600'
                }`}>
                  ${trade.pnl >= 0 ? '+' : ''}{trade.pnl?.toFixed(2)}
                </p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {trade.timestamp?.toLocaleTimeString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default TradingAnalyticsDashboard;