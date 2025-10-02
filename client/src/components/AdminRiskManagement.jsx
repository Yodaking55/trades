import React, { useState, useEffect } from 'react';
import { Shield, AlertTriangle, Settings, Users, TrendingDown, Lock, Activity, Plus, Edit, Trash2, Eye, Search } from 'lucide-react';
import api from '../services/api';

const AdminRiskManagement = () => {
  const [riskPolicies, setRiskPolicies] = useState([]);
  const [whitelistEntries, setWhitelistEntries] = useState([]);
  const [riskAlerts, setRiskAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('policies');
  const [showCreatePolicy, setShowCreatePolicy] = useState(false);
  const [showCreateWhitelist, setShowCreateWhitelist] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newPolicy, setNewPolicy] = useState({
    name: '',
    description: '',
    scope: 'global',
    scopeRef: '',
    enabled: true,
    caps: {
      maxLeverage: 10,
      maxPositionUSD: 10000,
      maxDailyLossUSD: 1000,
      maxOpenOrders: 10,
      maxDailyTrades: 100,
      minOrderSizeUSD: 10
    },
    switches: {
      tradingPaused: false,
      symbolsBlocked: [],
      marketOrdersBlocked: false,
      leverageDisabled: false,
      withdrawalsBlocked: false
    },
    riskParams: {
      slippageToleranceBps: 50,
      maxDrawdownPercent: 20,
      coolingOffPeriodHours: 24,
      requireApprovalAboveUSD: 10000
    }
  });
  const [newWhitelist, setNewWhitelist] = useState({
    subjectType: 'user',
    subjectId: '',
    reason: '',
    flags: {
      feeWaiver: false,
      higherLimits: false,
      riskExemption: false,
      withdrawalFastTrack: false,
      tradingVip: false,
      kyc_bypass: false
    },
    enhancedLimits: {
      maxLeverage: 50,
      maxPositionUSD: 100000,
      maxDailyVolumeUSD: 500000,
      maxWithdrawalDaily: 50000,
      maxOpenOrders: 50
    },
    validUntil: ''
  });

  useEffect(() => {
    fetchRiskData();
  }, []);

  const fetchRiskData = async () => {
    try {
      setLoading(true);
      const [policiesResponse, whitelistResponse] = await Promise.all([
        api.get('/admin/risk-policies'),
        api.get('/admin/whitelist')
      ]);
      
      setRiskPolicies(policiesResponse.data.policies || []);
      setWhitelistEntries(whitelistResponse.data.entries || []);
      
      // Fetch real risk alerts from backend
      const alertsResponse = await api.get('/admin/risk-alerts');
      setRiskAlerts(alertsResponse.data.alerts || []);
    } catch (error) {
      console.error('Failed to fetch risk data:', error);
      setError('Failed to load risk management data. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const createRiskPolicy = async () => {
    try {
      const response = await api.post('/admin/risk-policies', newPolicy);
      setRiskPolicies(prev => [response.data.policy, ...prev]);
      setShowCreatePolicy(false);
      setNewPolicy({
        name: '',
        description: '',
        scope: 'global',
        scopeRef: '',
        enabled: true,
        caps: {
          maxLeverage: 10,
          maxPositionUSD: 10000,
          maxDailyLossUSD: 1000,
          maxOpenOrders: 10,
          maxDailyTrades: 100,
          minOrderSizeUSD: 10
        },
        switches: {
          tradingPaused: false,
          symbolsBlocked: [],
          marketOrdersBlocked: false,
          leverageDisabled: false,
          withdrawalsBlocked: false
        },
        riskParams: {
          slippageToleranceBps: 50,
          maxDrawdownPercent: 20,
          coolingOffPeriodHours: 24,
          requireApprovalAboveUSD: 10000
        }
      });
    } catch (error) {
      console.error('Failed to create risk policy:', error);
    }
  };

  const createWhitelistEntry = async () => {
    try {
      const response = await api.post('/admin/whitelist', newWhitelist);
      setWhitelistEntries(prev => [response.data.entry, ...prev]);
      setShowCreateWhitelist(false);
      setNewWhitelist({
        subjectType: 'user',
        subjectId: '',
        reason: '',
        flags: {
          feeWaiver: false,
          higherLimits: false,
          riskExemption: false,
          withdrawalFastTrack: false,
          tradingVip: false,
          kyc_bypass: false
        },
        enhancedLimits: {
          maxLeverage: 50,
          maxPositionUSD: 100000,
          maxDailyVolumeUSD: 500000,
          maxWithdrawalDaily: 50000,
          maxOpenOrders: 50
        },
        validUntil: ''
      });
    } catch (error) {
      console.error('Failed to create whitelist entry:', error);
    }
  };

  const togglePolicyStatus = async (policyId, enabled) => {
    try {
      await api.patch(`/admin/risk-policies/${policyId}`, { enabled });
      setRiskPolicies(prev => prev.map(policy => 
        policy._id === policyId ? { ...policy, enabled } : policy
      ));
    } catch (error) {
      console.error('Failed to toggle policy status:', error);
    }
  };

  const resolveAlert = async (alertId) => {
    setRiskAlerts(prev => prev.map(alert => 
      alert.id === alertId ? { ...alert, resolved: true } : alert
    ));
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical': return 'text-red-600 bg-red-100 dark:bg-red-900 dark:text-red-200';
      case 'high': return 'text-orange-600 bg-orange-100 dark:bg-orange-900 dark:text-orange-200';
      case 'medium': return 'text-yellow-600 bg-yellow-100 dark:bg-yellow-900 dark:text-yellow-200';
      default: return 'text-blue-600 bg-blue-100 dark:bg-blue-900 dark:text-blue-200';
    }
  };

  const filteredPolicies = riskPolicies.filter(policy =>
    policy.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    policy.description?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredWhitelist = whitelistEntries.filter(entry =>
    entry.reason?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    entry.subjectId?.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredAlerts = riskAlerts.filter(alert =>
    alert.message?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    alert.user?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-300 rounded w-1/3"></div>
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
          <Shield className="h-8 w-8 text-red-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              Risk Management
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Monitor and control platform risk exposure
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Risk Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Active Policies</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {riskPolicies.filter(p => p.enabled).length}
              </p>
            </div>
            <Settings className="h-8 w-8 text-blue-500" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Risk Alerts</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {riskAlerts.filter(a => !a.resolved).length}
              </p>
            </div>
            <AlertTriangle className="h-8 w-8 text-red-500" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Whitelisted Users</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {whitelistEntries.filter(e => e.isActive).length}
              </p>
            </div>
            <Users className="h-8 w-8 text-green-500" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Blocked Users</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">
                {riskPolicies.filter(p => p.switches?.tradingPaused).length}
              </p>
            </div>
            <Lock className="h-8 w-8 text-orange-500" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'policies', label: 'Risk Policies', icon: Settings },
            { id: 'whitelist', label: 'Whitelist', icon: Users },
            { id: 'alerts', label: 'Risk Alerts', icon: AlertTriangle }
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

      {/* Risk Policies Tab */}
      {activeTab === 'policies' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Risk Policies
            </h2>
            <button
              onClick={() => setShowCreatePolicy(true)}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>Create Policy</span>
            </button>
          </div>

          <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Policy
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Scope
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {filteredPolicies.map((policy) => (
                  <tr key={policy._id}>
                    <td className="px-6 py-4">
                      <div>
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {policy.name}
                        </div>
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          {policy.description}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-1 text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200 rounded">
                        {policy.scope}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <button
                        onClick={() => togglePolicyStatus(policy._id, !policy.enabled)}
                        className={`px-2 py-1 text-xs font-medium rounded ${
                          policy.enabled
                            ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                            : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                        }`}
                      >
                        {policy.enabled ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex space-x-2">
                        <button className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button className="text-yellow-600 hover:text-yellow-900 dark:text-yellow-400 dark:hover:text-yellow-300">
                          <Edit className="h-4 w-4" />
                        </button>
                        <button className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300">
                          <Trash2 className="h-4 w-4" />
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

      {/* Whitelist Tab */}
      {activeTab === 'whitelist' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              Whitelist Management
            </h2>
            <button
              onClick={() => setShowCreateWhitelist(true)}
              className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <Plus className="h-4 w-4" />
              <span>Add to Whitelist</span>
            </button>
          </div>

          <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Subject
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Privileges
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Reason
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {filteredWhitelist.map((entry) => (
                  <tr key={entry._id}>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">
                        {entry.subjectType === 'user' ? 'User' : 'Organization'}
                      </div>
                      <div className="text-sm text-gray-500 dark:text-gray-400">
                        {entry.subjectId?.email || entry.subjectId?.name || 'Unknown'}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(entry.flags || {}).filter(([_, value]) => value).map(([key]) => (
                          <span key={key} className="px-2 py-1 text-xs bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded">
                            {key.replace(/([A-Z])/g, ' $1').trim()}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-gray-900 dark:text-white">
                        {entry.reason}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex space-x-2">
                        <button className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button className="text-yellow-600 hover:text-yellow-900 dark:text-yellow-400 dark:hover:text-yellow-300">
                          <Edit className="h-4 w-4" />
                        </button>
                        <button className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300">
                          <Trash2 className="h-4 w-4" />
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

      {/* Risk Alerts Tab */}
      {activeTab === 'alerts' && (
        <div className="space-y-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Risk Alerts
          </h2>

          <div className="space-y-4">
            {filteredAlerts.map((alert) => (
              <div key={alert.id} className={`p-4 rounded-lg border-l-4 ${
                alert.resolved 
                  ? 'bg-gray-50 dark:bg-gray-800 border-gray-400' 
                  : 'bg-white dark:bg-gray-800 border-red-500'
              }`}>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <span className={`px-2 py-1 text-xs font-medium rounded ${getSeverityColor(alert.severity)}`}>
                        {alert.severity.toUpperCase()}
                      </span>
                      <span className="text-sm text-gray-600 dark:text-gray-400">
                        {alert.timestamp.toLocaleString()}
                      </span>
                      {alert.resolved && (
                        <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded">
                          RESOLVED
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-medium text-gray-900 dark:text-white mb-1">
                      {alert.user}
                    </h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      {alert.message}
                    </p>
                  </div>
                  {!alert.resolved && (
                    <button
                      onClick={() => resolveAlert(alert.id)}
                      className="ml-4 px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Policy Modal */}
      {showCreatePolicy && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Create Risk Policy
              </h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Policy Name
                  </label>
                  <input
                    type="text"
                    value={newPolicy.name}
                    onChange={(e) => setNewPolicy({...newPolicy, name: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Description
                  </label>
                  <textarea
                    value={newPolicy.description}
                    onChange={(e) => setNewPolicy({...newPolicy, description: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                    rows="3"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Scope
                  </label>
                  <select
                    value={newPolicy.scope}
                    onChange={(e) => setNewPolicy({...newPolicy, scope: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="global">Global</option>
                    <option value="org">Organization</option>
                    <option value="user">User</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Max Leverage
                    </label>
                    <input
                      type="number"
                      value={newPolicy.caps.maxLeverage}
                      onChange={(e) => setNewPolicy({
                        ...newPolicy, 
                        caps: {...newPolicy.caps, maxLeverage: parseInt(e.target.value)}
                      })}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Max Position (USD)
                    </label>
                    <input
                      type="number"
                      value={newPolicy.caps.maxPositionUSD}
                      onChange={(e) => setNewPolicy({
                        ...newPolicy, 
                        caps: {...newPolicy.caps, maxPositionUSD: parseInt(e.target.value)}
                      })}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Risk Controls
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={newPolicy.switches.tradingPaused}
                        onChange={(e) => setNewPolicy({
                          ...newPolicy,
                          switches: {...newPolicy.switches, tradingPaused: e.target.checked}
                        })}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">Pause Trading</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={newPolicy.switches.marketOrdersBlocked}
                        onChange={(e) => setNewPolicy({
                          ...newPolicy,
                          switches: {...newPolicy.switches, marketOrdersBlocked: e.target.checked}
                        })}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">Block Market Orders</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={newPolicy.switches.withdrawalsBlocked}
                        onChange={(e) => setNewPolicy({
                          ...newPolicy,
                          switches: {...newPolicy.switches, withdrawalsBlocked: e.target.checked}
                        })}
                        className="mr-2"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">Block Withdrawals</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowCreatePolicy(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-200 dark:bg-gray-600 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-gray-500"
                >
                  Cancel
                </button>
                <button
                  onClick={createRiskPolicy}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  Create Policy
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminRiskManagement;