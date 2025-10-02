import React, { useState, useEffect } from 'react';
import { DollarSign, TrendingUp, TrendingDown, Calendar, Download, Filter, Search, Eye, FileText, BarChart3, PieChart } from 'lucide-react';
import { Line, Bar, Doughnut } from 'react-chartjs-2';
import api from '../services/api';

const FinancialReporting = () => {
  const [reports, setReports] = useState([]);
  const [revenue, setRevenue] = useState(null);
  const [fees, setFees] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [dateRange, setDateRange] = useState('30d');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchFinancialData();
  }, [dateRange]);

  const fetchFinancialData = async () => {
    try {
      setLoading(true);
      // Fetch real financial data from backend
      const [revenueResponse, feesResponse, reportsResponse] = await Promise.all([
        api.get(`/admin/financial/revenue?period=${dateRange}`),
        api.get(`/admin/financial/fees?period=${dateRange}`),
        api.get(`/admin/financial/reports?period=${dateRange}`)
      ]);
      
      setRevenue(revenueResponse.data);
      setFees(feesResponse.data);
      setReports(reportsResponse.data.reports || []);
    } catch (error) {
      console.error('Failed to fetch financial data:', error);
      setError('Failed to load financial data. Please check your connection and try again.');
      setRevenue(null);
      setFees(null);
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  const generateMockRevenue = () => {
    return {
      overview: {
        totalRevenue: 125430.50,
        tradingFees: 89240.30,
        withdrawalFees: 12850.70,
        subscriptionFees: 15680.20,
        otherRevenue: 7659.30,
        growth: 18.5
      },
      daily: Array.from({ length: 30 }, (_, i) => ({
        date: new Date(Date.now() - (29 - i) * 24 * 60 * 60 * 1000),
        revenue: 3000 + Math.random() * 2000,
        tradingFees: 2000 + Math.random() * 1500,
        withdrawalFees: 300 + Math.random() * 200,
        subscriptionFees: 400 + Math.random() * 300
      })),
      byCategory: [
        { category: 'Trading Fees', amount: 89240.30, percentage: 71.2, change: 15.3 },
        { category: 'Withdrawal Fees', amount: 12850.70, percentage: 10.2, change: -3.2 },
        { category: 'Subscription Fees', amount: 15680.20, percentage: 12.5, change: 25.8 },
        { category: 'AI Trading Fees', amount: 5659.30, percentage: 4.5, change: 45.2 },
        { category: 'Other', amount: 2000.00, percentage: 1.6, change: 8.1 }
      ]
    };
  };

  const generateMockFees = () => {
    return {
      structure: [
        { type: 'Spot Trading', rate: '0.1%', volume: 2540000, revenue: 2540.00 },
        { type: 'Futures Trading', rate: '0.05%', volume: 1890000, revenue: 945.00 },
        { type: 'Binary Trading', rate: '0.15%', volume: 890000, revenue: 1335.00 },
        { type: 'Crypto Withdrawal', rate: 'Variable', volume: 245, revenue: 2450.00 },
        { type: 'Bank Withdrawal', rate: '$25', volume: 156, revenue: 3900.00 },
        { type: 'AI Trading', rate: '2%', volume: 125000, revenue: 2500.00 }
      ],
      tiers: [
        { tier: 'Basic', users: 2340, volumeRequirement: '$0', tradingFee: '0.25%', withdrawalFee: '$25' },
        { tier: 'Silver', users: 890, volumeRequirement: '$10,000', tradingFee: '0.20%', withdrawalFee: '$20' },
        { tier: 'Gold', users: 234, volumeRequirement: '$50,000', tradingFee: '0.15%', withdrawalFee: '$15' },
        { tier: 'Platinum', users: 67, volumeRequirement: '$100,000', tradingFee: '0.10%', withdrawalFee: '$10' },
        { tier: 'VIP', users: 23, volumeRequirement: '$500,000', tradingFee: '0.05%', withdrawalFee: '$5' }
      ],
      discounts: [
        { type: 'Volume Discount', users: 456, discount: '10-50%', revenue: -8940.30 },
        { type: 'Referral Bonus', users: 234, discount: '25%', revenue: -4560.20 },
        { type: 'VIP Privileges', users: 89, discount: '75%', revenue: -12450.50 },
        { type: 'Promotional', users: 123, discount: '50%', revenue: -2340.60 }
      ]
    };
  };

  const generateMockReports = () => {
    return [
      {
        id: '1',
        name: 'Monthly Revenue Report - October 2024',
        type: 'revenue',
        period: 'October 2024',
        generatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        size: '2.4 MB',
        status: 'completed'
      },
      {
        id: '2',
        name: 'Trading Fees Analysis - Q3 2024',
        type: 'fees',
        period: 'Q3 2024',
        generatedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        size: '3.1 MB',
        status: 'completed'
      },
      {
        id: '3',
        name: 'User Tier Distribution Report',
        type: 'users',
        period: 'Current',
        generatedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        size: '1.8 MB',
        status: 'completed'
      },
      {
        id: '4',
        name: 'Platform Financial Summary - 2024',
        type: 'summary',
        period: '2024',
        generatedAt: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
        size: '5.2 MB',
        status: 'completed'
      }
    ];
  };

  const generateReport = async (type) => {
    // Simulate report generation
    const newReport = {
      id: Date.now().toString(),
      name: `${type.charAt(0).toUpperCase() + type.slice(1)} Report - ${new Date().toLocaleDateString()}`,
      type,
      period: dateRange,
      generatedAt: new Date(),
      size: '0 KB',
      status: 'generating'
    };
    
    setReports(prev => [newReport, ...prev]);
    
    // Simulate generation time
    setTimeout(() => {
      setReports(prev => prev.map(report => 
        report.id === newReport.id 
          ? { ...report, status: 'completed', size: `${(Math.random() * 5 + 1).toFixed(1)} MB` }
          : report
      ));
    }, 3000);
  };

  const downloadReport = (reportId) => {
    // Simulate download
    const report = reports.find(r => r.id === reportId);
    if (report) {
      // Create a mock download
      const mockData = {
        reportName: report.name,
        generatedAt: report.generatedAt,
        period: report.period,
        data: {
          revenue: revenue,
          fees: fees
        }
      };
      
      const blob = new Blob([JSON.stringify(mockData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${report.name.replace(/\s+/g, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const revenueChartData = {
    labels: revenue?.daily?.map(d => d.date.toLocaleDateString().slice(0, 5)) || [],
    datasets: [
      {
        label: 'Total Revenue',
        data: revenue?.daily?.map(d => d.revenue) || [],
        borderColor: 'rgb(59, 130, 246)',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: true
      },
      {
        label: 'Trading Fees',
        data: revenue?.daily?.map(d => d.tradingFees) || [],
        borderColor: 'rgb(16, 185, 129)',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        tension: 0.4,
        fill: false
      }
    ]
  };

  const feeDistributionData = {
    labels: revenue?.byCategory?.map(c => c.category) || [],
    datasets: [
      {
        data: revenue?.byCategory?.map(c => c.amount) || [],
        backgroundColor: [
          'rgba(59, 130, 246, 0.8)',
          'rgba(16, 185, 129, 0.8)',
          'rgba(245, 158, 11, 0.8)',
          'rgba(239, 68, 68, 0.8)',
          'rgba(139, 92, 246, 0.8)'
        ],
        borderWidth: 0
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom'
      }
    },
    scales: {
      y: {
        beginAtZero: true,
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

  const filteredReports = reports.filter(report =>
    report.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    report.type.toLowerCase().includes(searchTerm.toLowerCase())
  );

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

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <FileText className="h-8 w-8 text-green-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Financial Reporting
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Comprehensive financial analytics and reporting
            </p>
          </div>
        </div>
        
        <div className="flex items-center space-x-4">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="1y">Last Year</option>
          </select>
          
          <button
            onClick={() => generateReport('comprehensive')}
            className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Download className="h-4 w-4" />
            <span>Generate Report</span>
          </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total Revenue</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                ${revenue?.overview?.totalRevenue?.toLocaleString() || '0'}
              </p>
            </div>
            <DollarSign className="h-8 w-8 text-green-500" />
          </div>
          <div className="mt-2 flex items-center text-sm">
            <TrendingUp className="h-4 w-4 text-green-500 mr-1" />
            <span className="text-green-600">+{revenue?.overview?.growth?.toFixed(1) || '0'}%</span>
            <span className="text-gray-500 ml-1">from last period</span>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Trading Fees</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                ${revenue?.overview?.tradingFees?.toLocaleString() || '0'}
              </p>
            </div>
            <BarChart3 className="h-8 w-8 text-blue-500" />
          </div>
          <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            71.2% of total revenue
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Active Fee Tiers</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {fees?.tiers?.length || 0}
              </p>
            </div>
            <PieChart className="h-8 w-8 text-purple-500" />
          </div>
          <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            Across all user segments
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Total Discounts</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                $28,291
              </p>
            </div>
            <TrendingDown className="h-8 w-8 text-orange-500" />
          </div>
          <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            Volume & loyalty discounts
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'overview', label: 'Revenue Overview', icon: BarChart3 },
            { id: 'fees', label: 'Fee Structure', icon: DollarSign },
            { id: 'reports', label: 'Generated Reports', icon: FileText }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-2 py-2 px-1 border-b-2 font-medium text-sm ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Revenue Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Revenue Chart */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Revenue Trends
              </h2>
              <div className="flex items-center space-x-2 text-sm text-gray-600 dark:text-gray-400">
                <Calendar className="h-4 w-4" />
                <span>Last {dateRange === '7d' ? '7 days' : dateRange === '30d' ? '30 days' : '90 days'}</span>
              </div>
            </div>
            <div className="h-64">
              <Line data={revenueChartData} options={chartOptions} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Revenue by Category */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-6">
                Revenue by Category
              </h2>
              <div className="h-64">
                <Doughnut 
                  data={feeDistributionData} 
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

            {/* Category Breakdown */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-6">
                Category Performance
              </h2>
              <div className="space-y-4">
                {revenue?.byCategory?.map((category, index) => (
                  <div key={index} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                    <div className="flex-1">
                      <h3 className="font-medium text-gray-900 dark:text-white">
                        {category.category}
                      </h3>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        {category.percentage}% of total
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900 dark:text-white">
                        ${category.amount?.toLocaleString()}
                      </p>
                      <p className={`text-sm ${
                        category.change >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {category.change >= 0 ? '+' : ''}{category.change?.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fee Structure Tab */}
      {activeTab === 'fees' && (
        <div className="space-y-6">
          {/* Fee Structure Overview */}
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Fee Structure Overview
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Fee Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Rate
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Volume
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Revenue
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {fees?.structure?.map((fee, index) => (
                    <tr key={index}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {fee.type}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {fee.rate}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {typeof fee.volume === 'number' ? fee.volume.toLocaleString() : fee.volume}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-green-600">
                          ${fee.revenue?.toFixed(2)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* User Tiers */}
          <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                User Tier Distribution
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Tier
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Users
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Volume Requirement
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Trading Fee
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                      Withdrawal Fee
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {fees?.tiers?.map((tier, index) => (
                    <tr key={index}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className={`text-sm font-medium ${
                          tier.tier === 'VIP' ? 'text-yellow-600' : 
                          tier.tier === 'Platinum' ? 'text-purple-600' :
                          tier.tier === 'Gold' ? 'text-yellow-500' :
                          tier.tier === 'Silver' ? 'text-gray-500' : 'text-gray-900 dark:text-white'
                        }`}>
                          {tier.tier}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {tier.users.toLocaleString()}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {tier.volumeRequirement}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {tier.tradingFee}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900 dark:text-white">
                          {tier.withdrawalFee}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Reports Tab */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Generated Reports
            </h2>
            <div className="flex items-center space-x-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search reports..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                />
              </div>
              <div className="flex space-x-2">
                <button
                  onClick={() => generateReport('revenue')}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                >
                  Revenue Report
                </button>
                <button
                  onClick={() => generateReport('fees')}
                  className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm"
                >
                  Fee Analysis
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Report Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Period
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Generated
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Size
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {filteredReports.map((report) => (
                  <tr key={report.id}>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">
                        {report.name}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded">
                        {report.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 dark:text-white">
                        {report.period}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 dark:text-white">
                        {report.generatedAt.toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 dark:text-white">
                        {report.size}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex space-x-2">
                        <button
                          className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300"
                          title="View Report"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => downloadReport(report.id)}
                          disabled={report.status === 'generating'}
                          className="text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-300 disabled:opacity-50"
                          title="Download Report"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default FinancialReporting;