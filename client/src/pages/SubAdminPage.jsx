import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useSocket } from '../contexts/SocketContext'
import { toast } from 'sonner'
import api from '../services/api'
import AdminRiskManagement from '../components/AdminRiskManagement'
import NotificationCenter from '../components/NotificationCenter'
import TradingAnalyticsDashboard from '../components/TradingAnalyticsDashboard'
import { 
  Users,
  TrendingUp,
  Activity,
  Bell,
  FileText,
  BarChart3,
  Shield,
  Settings,
  Eye,
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  Filter,
  Download
} from 'lucide-react'

const SubAdminPage = () => {
  const { user } = useAuth()
  const { socket } = useSocket()
  const [activeTab, setActiveTab] = useState('overview')
  const [dashboardData, setDashboardData] = useState(null)
  const [realtimeUpdates, setRealtimeUpdates] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchDashboardData()
    
    // Listen for real-time admin updates
    if (socket) {
      socket.on('org_admin_action', (action) => {
        setRealtimeUpdates(prev => [action, ...prev.slice(0, 19)]) // Keep last 20 updates
        toast.info(`${action.actor} performed ${action.action}`)
      })

      socket.on('user_activity', (activity) => {
        if (activity.orgId === user.orgId) {
          setRealtimeUpdates(prev => [activity, ...prev.slice(0, 19)])
        }
      })

      socket.on('system_alert', (alert) => {
        toast.warning(alert.message)
      })

      return () => {
        socket.off('org_admin_action')
        socket.off('user_activity')
        socket.off('system_alert')
      }
    }
  }, [socket, user.orgId])

  const fetchDashboardData = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/dashboard')
      setDashboardData(response.data)
    } catch (error) {
      console.error('Failed to fetch dashboard data:', error)
      toast.error('Failed to load dashboard data')
    } finally {
      setLoading(false)
    }
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp },
    { id: 'risk', label: 'Risk Management', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'activity', label: 'Live Activity', icon: Activity }
  ]

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Sub-Admin Dashboard</h1>
          <p className="text-gray-600 mt-2">
            Organization: {user.organization?.name || 'Default Organization'}
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="border-b border-gray-200 mb-8">
          <nav className="-mb-px flex space-x-8">
            {tabs.map((tab) => {
              const Icon = tab.icon
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === tab.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-5 h-5 mr-2" />
                  {tab.label}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="space-y-6">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Overview Stats */}
              <div className="bg-white p-6 rounded-lg shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Org Users</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {dashboardData?.organizationStats?.totalUsers || 0}
                    </p>
                  </div>
                  <Users className="w-8 h-8 text-blue-500" />
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Active Users</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {dashboardData?.organizationStats?.activeUsers || 0}
                    </p>
                  </div>
                  <Activity className="w-8 h-8 text-green-500" />
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Today's Volume</p>
                    <p className="text-3xl font-bold text-gray-900">
                      ${dashboardData?.organizationStats?.dailyVolume?.toLocaleString() || 0}
                    </p>
                  </div>
                  <TrendingUp className="w-8 h-8 text-purple-500" />
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600">Pending Actions</p>
                    <p className="text-3xl font-bold text-gray-900">
                      {dashboardData?.organizationStats?.pendingActions || 0}
                    </p>
                  </div>
                  <Clock className="w-8 h-8 text-orange-500" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'analytics' && <TradingAnalyticsDashboard />}
          {activeTab === 'risk' && <AdminRiskManagement />}
          {activeTab === 'notifications' && <NotificationCenter />}

          {activeTab === 'activity' && (
            <div className="bg-white rounded-lg shadow-sm">
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">Live Activity Feed</h3>
                <p className="text-sm text-gray-600">Real-time updates for your organization</p>
              </div>
              <div className="p-6">
                {realtimeUpdates.length > 0 ? (
                  <div className="space-y-4">
                    {realtimeUpdates.map((update, index) => (
                      <div key={index} className="flex items-start space-x-3 p-3 bg-gray-50 rounded-lg">
                        <div className="flex-shrink-0">
                          {update.status === 'success' ? (
                            <CheckCircle className="w-5 h-5 text-green-500" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-red-500" />
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium text-gray-900">
                            {update.actor} {update.action}
                          </p>
                          <p className="text-xs text-gray-500">
                            {new Date(update.timestamp).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Activity className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-gray-500">No recent activity</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="bg-white rounded-lg shadow-sm">
              <div className="p-6 border-b border-gray-200">
                <h3 className="text-lg font-semibold text-gray-900">Organization Users</h3>
                <p className="text-sm text-gray-600">Manage users within your organization</p>
              </div>
              <div className="p-6">
                <div className="text-center py-8">
                  <Users className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500">User management interface coming soon</p>
                  <p className="text-xs text-gray-400">Limited to organization scope</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default SubAdminPage