import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { toast } from 'sonner'
import api from '../services/api'
import UserOnboarding from '../components/UserOnboarding'
import TradingAnalyticsDashboard from '../components/TradingAnalyticsDashboard'
import AdminRiskManagement from '../components/AdminRiskManagement'
import NotificationCenter from '../components/NotificationCenter'
import FinancialReporting from '../components/FinancialReporting'
import { 
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Eye,
  Check,
  X,
  DollarSign,
  Users,
  TrendingUp,
  Activity,
  UserCheck,
  UserX,
  Search,
  Bell,
  FileText,
  BarChart3,
  Wallet,
  Download,
  Shield,
  UserPlus,
  Settings,
  Star,
  Calculator,
  Key,
  Link,
  Trash2,
  Edit,
  Plus,
  Save,
  PieChart,
  Target
} from 'lucide-react'

const SuperAdminPage = () => {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState('overview')
  const [withdrawalRequests, setWithdrawalRequests] = useState([])
  const [isProcessingWithdrawal, setIsProcessingWithdrawal] = useState(false)
  const [selectedWithdrawal, setSelectedWithdrawal] = useState(null)
  const [adminNotes, setAdminNotes] = useState('')
  
  // New state for comprehensive admin features
  const [dashboardStats, setDashboardStats] = useState(null)
  const [users, setUsers] = useState([])
  const [transactions, setTransactions] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [notification, setNotification] = useState('')
  const [notificationTitle, setNotificationTitle] = useState('')
  const [notificationPriority, setNotificationPriority] = useState('medium')
  const [financialData, setFinancialData] = useState(null)
  const [isProcessingUser, setIsProcessingUser] = useState(false)
  
  // Payment requests state
  const [paymentRequests, setPaymentRequests] = useState([])
  const [selectedRequest, setSelectedRequest] = useState(null)
  const [isProcessingRequest, setIsProcessingRequest] = useState(false)
  const [requestNotes, setRequestNotes] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  
  // Enhanced platform management state
  const [showNotificationCenter, setShowNotificationCenter] = useState(false)
  const [showUserOnboarding, setShowUserOnboarding] = useState(false)
  
  // Platform wallet state
  const [platformWallet, setPlatformWallet] = useState(null)
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawAsset, setWithdrawAsset] = useState('USD')
  const [withdrawAddress, setWithdrawAddress] = useState('')
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState(false)
  
  // New admin features state
  const [permissions, setPermissions] = useState([])
  const [userPermissions, setUserPermissions] = useState({})
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('sub_admin')
  const [inviteOrgId, setInviteOrgId] = useState('')
  const [tradeLimits, setTradeLimits] = useState([])
  const [specialAccess, setSpecialAccess] = useState([])
  const [walletFees, setWalletFees] = useState(null)
  const [feeConfig, setFeeConfig] = useState(null)
  const [newTradeLimitForm, setNewTradeLimitForm] = useState({ name: '', spotLimit: '', futuresLimit: '', binaryLimit: '' })
  const [selectedUser, setSelectedUser] = useState(null)
  const [newPermissionForm, setNewPermissionForm] = useState({ name: '', description: '', category: 'general' })
  
  // Campaign management state
  const [campaignAnalytics, setCampaignAnalytics] = useState(null)
  const [campaignPerformance, setCampaignPerformance] = useState([])
  const [campaignLeaderboard, setCampaignLeaderboard] = useState([])
  const [newCampaignForm, setNewCampaignForm] = useState({
    name: '',
    source: '',
    medium: '',
    term: '',
    content: '',
    email: '',
    role: 'user',
    expiresInDays: 7,
    maxUses: 1,
    rewardEnabled: false,
    rewardAmount: 0,
    rewardCurrency: 'USD',
    rewardTier: 'bronze'
  })

  useEffect(() => {
    if (activeTab === 'withdrawals') {
      fetchPendingWithdrawals()
    } else if (activeTab === 'overview') {
      fetchDashboardStats()
    } else if (activeTab === 'users') {
      fetchUsers()
    } else if (activeTab === 'transactions') {
      fetchTransactions()
    } else if (activeTab === 'financial') {
      fetchFinancialOverview()
    } else if (activeTab === 'platform-wallet') {
      fetchPlatformWallet()
    } else if (activeTab === 'permissions') {
      fetchPermissions()
    } else if (activeTab === 'user-management') {
      fetchEnhancedUsers()
    } else if (activeTab === 'trade-limits') {
      fetchTradeLimits()
    } else if (activeTab === 'special-access') {
      fetchSpecialAccess()
    } else if (activeTab === 'wallet-fees') {
      fetchWalletFees()
    } else if (activeTab === 'campaigns') {
      fetchCampaignData()
    } else if (activeTab === 'payment-requests') {
      fetchPaymentRequests()
    }
  }, [activeTab, searchTerm, filterStatus])

  const fetchPendingWithdrawals = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/withdrawals/pending')
      setWithdrawalRequests(response.data)
    } catch (error) {
      console.error('Failed to fetch withdrawal requests:', error)
      toast.error('Failed to fetch withdrawal requests')
      setWithdrawalRequests([])
    } finally {
      setLoading(false)
    }
  }

  // New comprehensive admin functions
  const fetchDashboardStats = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/dashboard')
      setDashboardStats(response.data)
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error)
      toast.error('Failed to load dashboard statistics')
    } finally {
      setLoading(false)
    }
  }

  const fetchUsers = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/users', {
        params: { search: searchTerm, status: filterStatus, limit: 100 }
      })
      setUsers(response.data.users || [])
    } catch (error) {
      console.error('Failed to fetch users:', error)
      toast.error('Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  const fetchTransactions = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/transactions', {
        params: { limit: 100 }
      })
      setTransactions(response.data.transactions || [])
    } catch (error) {
      console.error('Failed to fetch transactions:', error)
      toast.error('Failed to load transactions')
    } finally {
      setLoading(false)
    }
  }

  const updateUserStatus = async (userId, action) => {
    try {
      setIsProcessingUser(true)
      await api.put(`/admin/users/${userId}/status`, { action })
      toast.success(`User ${action} successfully`)
      fetchUsers() // Reload users list
    } catch (error) {
      console.error('Failed to update user status:', error)
      toast.error('Failed to update user status')
    } finally {
      setIsProcessingUser(false)
    }
  }

  const sendSystemNotification = async () => {
    try {
      setLoading(true)
      await api.post('/admin/notifications/system', { 
        title: notificationTitle, 
        message: notification, 
        priority: notificationPriority 
      })
      toast.success('System notification sent successfully')
      setNotification('')
      setNotificationTitle('')
      setNotificationPriority('medium')
    } catch (error) {
      console.error('Failed to send notification:', error)
      toast.error('Failed to send notification')
    } finally {
      setLoading(false)
    }
  }

  const fetchFinancialOverview = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/financial')
      setFinancialData(response.data)
    } catch (error) {
      console.error('Failed to fetch financial data:', error)
      toast.error('Failed to load financial overview')
    } finally {
      setLoading(false)
    }
  }

  const fetchPlatformWallet = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/platform-wallet')
      setPlatformWallet(response.data)
    } catch (error) {
      console.error('Failed to fetch platform wallet:', error)
      toast.error('Failed to load platform wallet')
    } finally {
      setLoading(false)
    }
  }

  const handlePlatformWithdraw = async () => {
    if (!withdrawAmount || !withdrawAddress) {
      toast.error('Please fill in all fields')
      return
    }
    
    try {
      setIsProcessingWithdraw(true)
      await api.post('/admin/platform-wallet/withdraw', {
        asset: withdrawAsset,
        amount: parseFloat(withdrawAmount),
        toAddress: withdrawAddress
      })
      toast.success('Platform withdrawal initiated successfully')
      setWithdrawAmount('')
      setWithdrawAddress('')
      fetchPlatformWallet()
    } catch (error) {
      console.error('Platform withdrawal failed:', error)
      toast.error(error.response?.data?.message || 'Platform withdrawal failed')
    } finally {
      setIsProcessingWithdraw(false)
    }
  }

  // New admin feature functions
  const fetchPermissions = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/user-permissions/available')
      setPermissions(response.data.permissions || [])
    } catch (error) {
      console.error('Failed to fetch permissions:', error)
      toast.error('Failed to load permissions')
    } finally {
      setLoading(false)
    }
  }

  const fetchEnhancedUsers = async () => {
    try {
      setLoading(true)
      const response = await api.get('/admin/user-management', {
        params: { page: 1, limit: 50, search: searchTerm }
      })
      setUsers(response.data.users || [])
    } catch (error) {
      console.error('Failed to fetch enhanced users:', error)
      toast.error('Failed to load user management data')
    } finally {
      setLoading(false)
    }
  }

  const fetchTradeLimits = async () => {
    try {
      setLoading(true)
      const response = await api.get('/trade-limits/summary')
      setTradeLimits(response.data.summary || [])
    } catch (error) {
      console.error('Failed to fetch trade limits:', error)
      toast.error('Failed to load trade limits')
    } finally {
      setLoading(false)
    }
  }

  const fetchSpecialAccess = async () => {
    try {
      setLoading(true)
      const response = await api.get('/special-access/users')
      setSpecialAccess(response.data.users || [])
    } catch (error) {
      console.error('Failed to fetch special access:', error)
      toast.error('Failed to load special access data')
    } finally {
      setLoading(false)
    }
  }

  const fetchWalletFees = async () => {
    try {
      setLoading(true)
      const [analyticsResponse, configResponse] = await Promise.all([
        api.get('/wallet-fees/analytics'),
        api.get('/wallet-fees/config')
      ])
      setWalletFees(analyticsResponse.data.analytics || {})
      setFeeConfig(configResponse.data.config || {})
    } catch (error) {
      console.error('Failed to fetch wallet fees:', error)
      toast.error('Failed to load wallet fees data')
    } finally {
      setLoading(false)
    }
  }

  const createInviteLink = async () => {
    if (!inviteEmail || !inviteRole) {
      toast.error('Please fill in all required fields')
      return
    }
    
    try {
      setLoading(true)
      const response = await api.post('/admin/user-management/invite', {
        email: inviteEmail,
        role: inviteRole,
        orgId: inviteOrgId || undefined
      })
      toast.success(`Invitation sent to ${inviteEmail}`)
      setInviteEmail('')
      setInviteRole('sub_admin')
      setInviteOrgId('')
    } catch (error) {
      console.error('Failed to create invite:', error)
      toast.error(error.response?.data?.message || 'Failed to create invitation')
    } finally {
      setLoading(false)
    }
  }

  const createTradeLimit = async () => {
    if (!newTradeLimitForm.name) {
      toast.error('Please enter a policy name')
      return
    }
    
    try {
      setLoading(true)
      await api.post('/admin/user-management/assign-limits', {
        userId: 'new_policy',
        name: newTradeLimitForm.name,
        limits: {
          spotTradingLimit: parseFloat(newTradeLimitForm.spotLimit) || 0,
          futuresTradingLimit: parseFloat(newTradeLimitForm.futuresLimit) || 0,
          binaryTradingLimit: parseFloat(newTradeLimitForm.binaryLimit) || 0
        }
      })
      toast.success('Trade limit policy created successfully')
      setNewTradeLimitForm({ name: '', spotLimit: '', futuresLimit: '', binaryLimit: '' })
      fetchTradeLimits()
    } catch (error) {
      console.error('Failed to create trade limit:', error)
      toast.error('Failed to create trade limit policy')
    } finally {
      setLoading(false)
    }
  }

  // Campaign management functions
  const fetchCampaignData = async () => {
    try {
      setLoading(true)
      const [analyticsResponse, performanceResponse, leaderboardResponse] = await Promise.all([
        api.get('/campaigns/analytics'),
        api.get('/campaigns/performance/by-source'),
        api.get('/campaigns/leaderboard?period=month')
      ])
      
      setCampaignAnalytics(analyticsResponse.data.analytics || null)
      setCampaignPerformance(performanceResponse.data.performance || [])
      setCampaignLeaderboard(leaderboardResponse.data.leaderboard || [])
    } catch (error) {
      console.error('Failed to fetch campaign data:', error)
      toast.error('Failed to load campaign data')
    } finally {
      setLoading(false)
    }
  }

  const createCampaignInvitation = async () => {
    if (!newCampaignForm.name || !newCampaignForm.source) {
      toast.error('Please provide campaign name and source')
      return
    }
    
    try {
      setLoading(true)
      const campaignData = {
        orgId: inviteOrgId || 'default-org-id', // You might need to set a default org
        email: newCampaignForm.email,
        role: newCampaignForm.role,
        expiresInDays: parseInt(newCampaignForm.expiresInDays),
        maxUses: parseInt(newCampaignForm.maxUses),
        campaign: {
          name: newCampaignForm.name,
          source: newCampaignForm.source,
          medium: newCampaignForm.medium,
          term: newCampaignForm.term,
          content: newCampaignForm.content,
          utmSource: newCampaignForm.source,
          utmMedium: newCampaignForm.medium,
          utmCampaign: newCampaignForm.name
        },
        referralReward: {
          enabled: newCampaignForm.rewardEnabled,
          amount: parseFloat(newCampaignForm.rewardAmount) || 0,
          currency: newCampaignForm.rewardCurrency,
          tier: newCampaignForm.rewardTier
        }
      }
      
      await api.post('/campaigns/invitation', campaignData)
      toast.success('Campaign invitation created successfully')
      
      // Reset form
      setNewCampaignForm({
        name: '',
        source: '',
        medium: '',
        term: '',
        content: '',
        email: '',
        role: 'user',
        expiresInDays: 7,
        maxUses: 1,
        rewardEnabled: false,
        rewardAmount: 0,
        rewardCurrency: 'USD',
        rewardTier: 'bronze'
      })
      
      // Refresh campaign data
      fetchCampaignData()
    } catch (error) {
      console.error('Failed to create campaign invitation:', error)
      toast.error(error.response?.data?.message || 'Failed to create campaign invitation')
    } finally {
      setLoading(false)
    }
  }

  const createPermission = async () => {
    if (!newPermissionForm.name) {
      toast.error('Please enter a permission name')
      return
    }
    
    try {
      setLoading(true)
      await api.post('/admin/user-permissions/create', newPermissionForm)
      toast.success('Permission created successfully')
      setNewPermissionForm({ name: '', description: '', category: 'general' })
      fetchPermissions()
    } catch (error) {
      console.error('Failed to create permission:', error)
      toast.error('Failed to create permission')
    } finally {
      setLoading(false)
    }
  }

  // Payment request management functions
  const fetchPaymentRequests = async () => {
    try {
      setLoading(true)
      const response = await api.get('/funded-account/admin/pending')
      setPaymentRequests(response.data.requests || [])
    } catch (error) {
      console.error('Failed to fetch payment requests:', error)
      toast.error('Failed to fetch payment requests')
      setPaymentRequests([])
    } finally {
      setLoading(false)
    }
  }

  const handleApproveRequest = async (requestId) => {
    setIsProcessingRequest(true)
    try {
      await api.post(`/funded-account/admin/${requestId}/approve`, {
        notes: requestNotes
      })
      toast.success('Payment request approved successfully')
      setRequestNotes('')
      setSelectedRequest(null)
      fetchPaymentRequests()
    } catch (error) {
      toast.error('Failed to approve payment request')
      console.error('Approval failed:', error)
    } finally {
      setIsProcessingRequest(false)
    }
  }

  const handleRejectRequest = async (requestId) => {
    if (!rejectionReason) {
      toast.error('Please provide a rejection reason')
      return
    }
    
    setIsProcessingRequest(true)
    try {
      await api.post(`/funded-account/admin/${requestId}/reject`, {
        reason: rejectionReason,
        notes: requestNotes
      })
      toast.success('Payment request rejected')
      setRequestNotes('')
      setRejectionReason('')
      setSelectedRequest(null)
      fetchPaymentRequests()
    } catch (error) {
      toast.error('Failed to reject payment request')
      console.error('Rejection failed:', error)
    } finally {
      setIsProcessingRequest(false)
    }
  }

  const handleApproveWithdrawal = async (withdrawalId) => {
    setIsProcessingWithdrawal(true)
    try {
      await api.post(`/admin/withdrawals/${withdrawalId}/approve`, {
        notes: adminNotes
      })
      toast.success('Withdrawal approved successfully')
      setAdminNotes('')
      setSelectedWithdrawal(null)
      fetchPendingWithdrawals()
    } catch (error) {
      toast.error('Failed to approve withdrawal')
      console.error('Approval failed:', error)
    } finally {
      setIsProcessingWithdrawal(false)
    }
  }

  const handleRejectWithdrawal = async (withdrawalId, reason) => {
    setIsProcessingWithdrawal(true)
    try {
      await api.post(`/admin/withdrawals/${withdrawalId}/reject`, {
        reason: reason || adminNotes
      })
      toast.success('Withdrawal rejected')
      setAdminNotes('')
      setSelectedWithdrawal(null)
      fetchPendingWithdrawals()
    } catch (error) {
      toast.error('Failed to reject withdrawal')
      console.error('Rejection failed:', error)
    } finally {
      setIsProcessingWithdrawal(false)
    }
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />
      case 'approved':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'rejected':
        return <XCircle className="h-4 w-4 text-red-500" />
      default:
        return <AlertCircle className="h-4 w-4 text-gray-500" />
    }
  }

  const formatDate = (date) => {
    return new Date(date).toLocaleString()
  }

  const truncateAddress = (address) => {
    return `${address.slice(0, 6)}...${address.slice(-4)}`
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Super Admin Panel
          </h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            Administrative tools and system management
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="mb-6">
          <div className="border-b border-gray-200 dark:border-gray-700">
            <nav className="-mb-px flex space-x-8">
              {[
                { key: 'overview', label: 'Overview', icon: Activity },
                { key: 'users', label: 'User Management', icon: Users },
                { key: 'permissions', label: 'Permissions', icon: Shield },
                { key: 'user-management', label: 'User Admin', icon: UserPlus },
                { key: 'trading-analytics', label: 'Trading Analytics', icon: Target },
                { key: 'risk-management', label: 'Risk Management', icon: Shield },
                { key: 'financial-reporting', label: 'Financial Reports', icon: PieChart },
                { key: 'trade-limits', label: 'Trade Limits', icon: Settings },
                { key: 'special-access', label: 'Special Access', icon: Star },
                { key: 'wallet-fees', label: 'Wallet Fees', icon: Calculator },
                { key: 'campaigns', label: 'Marketing Campaigns', icon: TrendingUp },
                { key: 'payment-requests', label: 'Payment Requests', icon: Check },
                { key: 'withdrawals', label: 'Withdrawal Requests', icon: DollarSign },
                { key: 'transactions', label: 'Transaction History', icon: FileText },
                { key: 'financial', label: 'Financial Overview', icon: BarChart3 },
                { key: 'platform-wallet', label: 'Platform Wallet', icon: Wallet },
                { key: 'notifications', label: 'System Notifications', icon: Bell }
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`py-2 px-1 border-b-2 font-medium text-sm ${
                    activeTab === key
                      ? 'border-primary text-primary'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-300'
                  }`}
                >
                  <div className="flex items-center">
                    <Icon className="h-4 w-4 mr-2" />
                    {label}
                  </div>
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Key Performance Indicators */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {dashboardStats ? (
                <>
                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <Users className="h-6 w-6 text-blue-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Total Users</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">{dashboardStats.users?.total?.toLocaleString() || 0}</dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-green-600 font-medium">+{dashboardStats.users?.newToday || 0}</span>
                        <span className="text-gray-500 dark:text-gray-400"> new today</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <Activity className="h-6 w-6 text-green-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Active Users (24h)</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">{dashboardStats.users?.activeLastDay?.toLocaleString() || 0}</dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-blue-600 font-medium">{dashboardStats.users?.retentionRate || 0}%</span>
                        <span className="text-gray-500 dark:text-gray-400"> retention rate</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <TrendingUp className="h-6 w-6 text-purple-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Trading Volume</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">${dashboardStats.trading?.totalVolume?.toLocaleString() || 0}</dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-green-600 font-medium">${dashboardStats.trading?.volumeLast24h?.toLocaleString() || 0}</span>
                        <span className="text-gray-500 dark:text-gray-400"> last 24h</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <DollarSign className="h-6 w-6 text-yellow-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Revenue (Fees)</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">${dashboardStats.financial?.totalFeesCollected?.toLocaleString() || 0}</dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-blue-600 font-medium">${dashboardStats.financial?.avgFeePerTrade || 0}</span>
                        <span className="text-gray-500 dark:text-gray-400"> avg per trade</span>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="animate-pulse">
                        <div className="flex items-center">
                          <div className="w-6 h-6 bg-gray-300 rounded"></div>
                          <div className="ml-5 w-0 flex-1">
                            <div className="h-4 bg-gray-300 rounded w-3/4 mb-2"></div>
                            <div className="h-6 bg-gray-300 rounded w-1/2"></div>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="h-4 bg-gray-300 rounded w-1/3"></div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Trading Performance Analytics */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  Trading Performance
                </h2>
                {dashboardStats && dashboardStats.trading ? (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-600 dark:text-gray-400">Win Rate</span>
                      <span className="text-2xl font-bold text-green-600 dark:text-green-400">{dashboardStats.trading.winRate}%</span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Trades</p>
                        <p className="text-xl font-bold text-green-600 dark:text-green-400">
                          {dashboardStats.trading.totalTrades?.toLocaleString() || 0}
                        </p>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Today's Trades</p>
                        <p className="text-xl font-bold text-blue-600 dark:text-blue-400">
                          {dashboardStats.trading.tradesLast24h?.toLocaleString() || 0}
                        </p>
                      </div>
                      <div className="bg-purple-50 dark:bg-purple-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Active Orders</p>
                        <p className="text-xl font-bold text-purple-600 dark:text-purple-400">
                          {dashboardStats.trading.activeOrders?.toLocaleString() || 0}
                        </p>
                      </div>
                      <div className="bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Win Trades</p>
                        <p className="text-xl font-bold text-yellow-600 dark:text-yellow-400">
                          {dashboardStats.trading.performance?.win?.count || 0}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                  </div>
                )}
              </div>

              {/* Financial Overview */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  Financial Overview
                </h2>
                {dashboardStats && dashboardStats.financial ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Deposits</p>
                        <p className="text-xl font-bold text-green-600 dark:text-green-400">
                          ${dashboardStats.financial.totalDeposits?.toLocaleString() || 0}
                        </p>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Today's Deposits</p>
                        <p className="text-xl font-bold text-blue-600 dark:text-blue-400">
                          ${dashboardStats.financial.depositsLast24h?.toLocaleString() || 0}
                        </p>
                      </div>
                      <div className="bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Pending Withdrawals</p>
                        <p className="text-xl font-bold text-yellow-600 dark:text-yellow-400">
                          {dashboardStats.financial.pendingWithdrawals || 0}
                        </p>
                      </div>
                      <div className="bg-purple-50 dark:bg-purple-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Fee Transactions</p>
                        <p className="text-xl font-bold text-purple-600 dark:text-purple-400">
                          {dashboardStats.financial.feeTransactions?.toLocaleString() || 0}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                  </div>
                )}
              </div>

              {/* User Engagement Stats */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  User Engagement
                </h2>
                {dashboardStats && dashboardStats.users ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Weekly Active</p>
                        <p className="text-xl font-bold text-blue-600 dark:text-blue-400">
                          {dashboardStats.users.activeLastWeek?.toLocaleString() || 0}
                        </p>
                      </div>
                      <div className="bg-green-50 dark:bg-green-900/20 p-3 rounded-lg">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">New This Week</p>
                        <p className="text-xl font-bold text-green-600 dark:text-green-400">
                          {dashboardStats.users.newThisWeek || 0}
                        </p>
                      </div>
                    </div>
                    
                    {dashboardStats.users.byRole && (
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">By Role:</p>
                        {Object.entries(dashboardStats.users.byRole).map(([role, stats]) => (
                          <div key={role} className="flex justify-between items-center">
                            <span className="text-sm text-gray-500 dark:text-gray-400 capitalize">{role}s:</span>
                            <div className="text-right">
                              <span className="text-sm font-medium">{stats.total}</span>
                              <span className="text-xs text-green-600 ml-2">({stats.verificationRate}% verified)</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                  </div>
                )}
              </div>

              {/* KYC Compliance */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  KYC Compliance
                </h2>
                {dashboardStats && dashboardStats.kyc ? (
                  <div className="space-y-3">
                    {Object.entries(dashboardStats.kyc).map(([status, count]) => (
                      <div key={status} className="flex justify-between items-center">
                        <span className="text-sm font-medium text-gray-600 dark:text-gray-400 capitalize">
                          {status === 'none' ? 'Not Started' : status}:
                        </span>
                        <span className="text-sm font-bold">
                          {count?.toLocaleString() || 0}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="animate-pulse space-y-4">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4"></div>
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                Quick Actions
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <button 
                  onClick={() => setActiveTab('withdrawals')}
                  className="flex items-center justify-between px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 rounded-md border border-gray-200 dark:text-gray-200 dark:hover:bg-gray-700 dark:border-gray-600"
                >
                  <span>Review Withdrawals</span>
                  {dashboardStats?.financial?.pendingWithdrawals > 0 && (
                    <span className="bg-yellow-100 text-yellow-800 text-xs px-2 py-1 rounded-full">
                      {dashboardStats.financial.pendingWithdrawals}
                    </span>
                  )}
                </button>
                <button 
                  onClick={() => setActiveTab('users')}
                  className="flex items-center justify-between px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 rounded-md border border-gray-200 dark:text-gray-200 dark:hover:bg-gray-700 dark:border-gray-600"
                >
                  <span>Manage Users</span>
                  {dashboardStats?.users?.total && (
                    <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">
                      {dashboardStats.users.total}
                    </span>
                  )}
                </button>
                <button 
                  onClick={() => setActiveTab('financial')}
                  className="px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 rounded-md border border-gray-200 dark:text-gray-200 dark:hover:bg-gray-700 dark:border-gray-600"
                >
                  Financial Overview
                </button>
                <button 
                  onClick={() => setActiveTab('notifications')}
                  className="px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 rounded-md border border-gray-200 dark:text-gray-200 dark:hover:bg-gray-700 dark:border-gray-600"
                >
                  Send Notifications
                </button>
              </div>
            </div>
          </div>
        )}

        {/* User Management Tab */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white">User Management</h2>
              <div className="flex space-x-4">
                <div className="relative">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search users..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  />
                </div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                >
                  <option value="">All Users</option>
                  <option value="verified">Verified</option>
                  <option value="unverified">Unverified</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">User</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Status</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Joined</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {users.map((userData) => (
                    <tr key={userData._id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="w-10 h-10 bg-gray-300 dark:bg-gray-600 rounded-full flex items-center justify-center">
                            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                              {userData.email.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900 dark:text-white">{userData.email}</div>
                            <div className="text-sm text-gray-500 dark:text-gray-400">
                              {userData.profile?.firstName} {userData.profile?.lastName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col space-y-1">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            userData.isVerified ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
                          }`}>
                            {userData.isVerified ? 'Verified' : 'Unverified'}
                          </span>
                          {userData.isSuspended && (
                            <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200">
                              Suspended
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(userData.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                        {!userData.isVerified && (
                          <button
                            onClick={() => updateUserStatus(userData._id, 'verify')}
                            disabled={isProcessingUser}
                            className="text-green-600 hover:text-green-900 dark:text-green-400 dark:hover:text-green-300 disabled:opacity-50"
                          >
                            <UserCheck className="h-4 w-4" />
                          </button>
                        )}
                        {!userData.isSuspended ? (
                          <button
                            onClick={() => updateUserStatus(userData._id, 'suspend')}
                            disabled={isProcessingUser}
                            className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 disabled:opacity-50"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            onClick={() => updateUserStatus(userData._id, 'unsuspend')}
                            disabled={isProcessingUser}
                            className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 disabled:opacity-50"
                          >
                            <UserCheck className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {users.length === 0 && (
                <div className="p-6 text-center">
                  <p className="text-gray-500 dark:text-gray-400">No users found</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Transactions Tab */}
        {activeTab === 'transactions' && (
          <div className="space-y-6">
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">Transaction History</h2>
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-700">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">User</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Type</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Amount</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Status</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {transactions.map((transaction) => (
                    <tr key={transaction._id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {new Date(transaction.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {transaction.userId?.email || 'Unknown'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          transaction.type === 'deposit' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' :
                          transaction.type === 'withdrawal' ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200' :
                          'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                        }`}>
                          {transaction.type}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {transaction.amount} {transaction.asset}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          transaction.status === 'completed' ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' :
                          transaction.status === 'pending' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' :
                          'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                        }`}>
                          {transaction.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {transactions.length === 0 && (
                <div className="p-6 text-center">
                  <p className="text-gray-500 dark:text-gray-400">No transactions found</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Financial Overview Tab */}
        {activeTab === 'financial' && (
          <div className="space-y-6">
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">Financial Overview</h2>
            {financialData ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                  <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Deposits</h3>
                  <p className="text-2xl font-bold text-green-600 dark:text-green-400">${financialData.totalDeposits?.toLocaleString() || '0'}</p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                  <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Withdrawals</h3>
                  <p className="text-2xl font-bold text-red-600 dark:text-red-400">${financialData.totalWithdrawals?.toLocaleString() || '0'}</p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                  <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">Pending Withdrawals</h3>
                  <p className="text-2xl font-bold text-yellow-600 dark:text-yellow-400">${financialData.pendingWithdrawals?.toLocaleString() || '0'}</p>
                </div>
                <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                  <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">24h Trading Volume</h3>
                  <p className="text-2xl font-bold text-purple-600 dark:text-purple-400">${financialData.tradingVolume24h?.toLocaleString() || '0'}</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {[1,2,3,4].map(i => (
                  <div key={i} className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow animate-pulse">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 mb-2"></div>
                    <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Platform Wallet Tab */}
        {activeTab === 'platform-wallet' && (
          <div className="space-y-6">
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">Platform Wallet Management</h2>
            
            {/* Platform Wallet Balances */}
            {platformWallet ? (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
                {Object.entries(platformWallet.balances).map(([asset, balance]) => (
                  <div key={asset} className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                    <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400">{asset} Balance</h3>
                    <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                      {typeof balance === 'number' ? balance.toLocaleString() : '0'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
                {['USD', 'BTC', 'ETH', 'USDT', 'USDC'].map(asset => (
                  <div key={asset} className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow animate-pulse">
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 mb-2"></div>
                    <div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                  </div>
                ))}
              </div>
            )}

            {/* Platform Withdrawal Interface */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Platform Withdrawal</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Asset
                  </label>
                  <select 
                    value={withdrawAsset}
                    onChange={(e) => setWithdrawAsset(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="USD">USD</option>
                    <option value="BTC">BTC</option>
                    <option value="ETH">ETH</option>
                    <option value="USDT">USDT</option>
                    <option value="USDC">USDC</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Amount
                  </label>
                  <input
                    type="number"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Withdrawal Address
                  </label>
                  <input
                    type="text"
                    value={withdrawAddress}
                    onChange={(e) => setWithdrawAddress(e.target.value)}
                    placeholder="Enter destination address"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    onClick={handlePlatformWithdraw}
                    disabled={isProcessingWithdraw}
                    className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    {isProcessingWithdraw ? 'Processing...' : 'Withdraw from Platform Wallet'}
                  </button>
                </div>
              </div>
            </div>

            {/* Platform Stats */}
            {platformWallet && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Platform Statistics</h3>
                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500 dark:text-gray-400">Total Collected Fees</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        ${(platformWallet.totalCollected || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500 dark:text-gray-400">Total Platform Withdrawals</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        ${(platformWallet.totalWithdrawn || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-500 dark:text-gray-400">Wallet Created</span>
                      <span className="text-sm font-medium text-gray-900 dark:text-white">
                        {platformWallet.createdAt ? new Date(platformWallet.createdAt).toLocaleDateString() : 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Recent Fee Collections</h3>
                  <div className="text-sm text-gray-500 dark:text-gray-400">
                    Recent fee collection history would be displayed here once backend is updated.
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Payment Requests Tab */}
        {activeTab === 'payment-requests' && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-medium text-gray-900 dark:text-white">
                Funded Account Payment Requests
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                {paymentRequests.length} Pending
              </span>
            </div>

            <div className="bg-white dark:bg-gray-800 shadow overflow-hidden sm:rounded-md">
              {loading ? (
                <div className="text-center py-8">
                  <div className="animate-spin mx-auto h-8 w-8 border-b-2 border-blue-600 rounded-full"></div>
                  <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Loading payment requests...</p>
                </div>
              ) : paymentRequests.length === 0 ? (
                <div className="text-center py-12">
                  <Check className="mx-auto h-12 w-12 text-gray-400" />
                  <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">No pending requests</h3>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    All payment requests have been processed.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-gray-200 dark:divide-gray-700">
                  {paymentRequests.map((request) => (
                    <li key={request.id} className="p-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <div className="h-10 w-10 rounded-full bg-gray-300 dark:bg-gray-600 flex items-center justify-center">
                              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                {request.username?.charAt(0).toUpperCase()}
                              </span>
                            </div>
                          </div>
                          <div className="ml-4">
                            <div className="flex items-center">
                              <p className="text-sm font-medium text-gray-900 dark:text-white">
                                {request.username}
                              </p>
                              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                {request.fundingDetails.amount} {request.fundingDetails.currency}
                              </span>
                            </div>
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                              {request.email}
                            </p>
                            <div className="mt-1 flex items-center text-xs text-gray-500 dark:text-gray-400">
                              <span>Network: {request.network}</span>
                              <span className="mx-2">•</span>
                              <span>Submitted: {formatDate(request.submittedAt)}</span>
                            </div>
                            {request.transactionHash && (
                              <div className="mt-1 flex items-center text-xs text-gray-500 dark:text-gray-400">
                                <span>Tx: {truncateAddress(request.transactionHash)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setSelectedRequest(request)}
                            className="inline-flex items-center px-3 py-1.5 border border-gray-300 shadow-sm text-xs font-medium rounded text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-600"
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            Review
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Payment Request Review Modal */}
            {selectedRequest && (
              <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
                <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white dark:bg-gray-800">
                  <div className="mt-3">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-medium text-gray-900 dark:text-white">
                        Review Payment Request
                      </h3>
                      <button
                        onClick={() => setSelectedRequest(null)}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">User</label>
                        <p className="text-sm text-gray-900 dark:text-white">{selectedRequest.username}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{selectedRequest.email}</p>
                      </div>

                      <div>
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Payment Details</label>
                        <p className="text-sm text-gray-900 dark:text-white">
                          {selectedRequest.fundingDetails.amount} {selectedRequest.fundingDetails.currency}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Network: {selectedRequest.network}
                        </p>
                      </div>

                      {selectedRequest.transactionHash && (
                        <div>
                          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Transaction Hash</label>
                          <p className="text-xs text-gray-900 dark:text-white font-mono break-all">
                            {selectedRequest.transactionHash}
                          </p>
                        </div>
                      )}

                      <div>
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Wallet Address</label>
                        <p className="text-xs text-gray-900 dark:text-white font-mono break-all">
                          {selectedRequest.walletAddress}
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Admin Notes (Optional)
                        </label>
                        <textarea
                          value={requestNotes}
                          onChange={(e) => setRequestNotes(e.target.value)}
                          placeholder="Add any notes about this request..."
                          rows={3}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                          Rejection Reason (Required for rejection)
                        </label>
                        <input
                          type="text"
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="e.g., Invalid transaction, insufficient payment, etc."
                          className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="flex space-x-3 mt-6">
                      <button
                        onClick={() => handleApproveRequest(selectedRequest.id)}
                        disabled={isProcessingRequest}
                        className="flex-1 inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isProcessingRequest ? (
                          <div className="animate-spin h-4 w-4 border-b-2 border-white rounded-full mr-2"></div>
                        ) : (
                          <Check className="h-4 w-4 mr-2" />
                        )}
                        Approve & Fund Account
                      </button>
                      <button
                        onClick={() => handleRejectRequest(selectedRequest.id)}
                        disabled={isProcessingRequest || !rejectionReason}
                        className="flex-1 inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isProcessingRequest ? (
                          <div className="animate-spin h-4 w-4 border-b-2 border-white rounded-full mr-2"></div>
                        ) : (
                          <X className="h-4 w-4 mr-2" />
                        )}
                        Reject Request
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* System Notifications Tab */}
        {activeTab === 'notifications' && (
          <div className="space-y-6">
            <h2 className="text-lg font-medium text-gray-900 dark:text-white">System Notifications</h2>
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Notification Title
                  </label>
                  <input
                    type="text"
                    value={notificationTitle}
                    onChange={(e) => setNotificationTitle(e.target.value)}
                    placeholder="Enter notification title..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Priority
                  </label>
                  <select
                    value={notificationPriority}
                    onChange={(e) => setNotificationPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Notification Message
                  </label>
                  <textarea
                    value={notification}
                    onChange={(e) => setNotification(e.target.value)}
                    placeholder="Enter system notification message..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                    rows="4"
                  />
                </div>
                <button
                  onClick={sendSystemNotification}
                  disabled={!notification || !notificationTitle || loading}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Bell className="h-4 w-4 mr-2" />
                  Send Notification
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'withdrawals' && (
          <div className="space-y-6">
            {/* Withdrawal Requests List */}
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg">
              <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white">
                  Pending Withdrawal Requests
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  Review and approve or reject withdrawal requests from users
                </p>
              </div>

              {withdrawalRequests.length > 0 ? (
                <div className="divide-y divide-gray-200 dark:divide-gray-700">
                  {withdrawalRequests.map((request) => (
                    <div key={request._id} className="p-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-4">
                          {getStatusIcon(request.status)}
                          <div>
                            <div className="flex items-center space-x-3">
                              <span className="text-sm font-medium text-gray-900 dark:text-white">
                                {request.amount} {request.asset}
                              </span>
                              <span className="px-2 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 text-xs rounded font-medium">
                                {request.network.toUpperCase()}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                              To: {truncateAddress(request.toAddress)}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              Requested: {formatDate(request.requestedAt)}
                            </p>
                            {request.userNotes && (
                              <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                                Note: "{request.userNotes}"
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => setSelectedWithdrawal(request)}
                            className="inline-flex items-center px-3 py-1 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-600"
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            Review
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-500">Net Amount:</span>
                          <span className="font-medium text-gray-900 dark:text-white">
                            {request.netAmount} {request.asset}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">Total Fee:</span>
                          <span className="text-gray-900 dark:text-white">
                            {request.totalFee} {request.asset}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 text-center">
                  <p className="text-gray-500 dark:text-gray-400">No pending withdrawal requests</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-40">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white dark:bg-gray-800">
              <div className="mt-3 text-center">
                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-blue-100 dark:bg-blue-900">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                </div>
                <h3 className="text-lg leading-6 font-medium text-gray-900 dark:text-white mt-2">Loading...</h3>
                <div className="mt-2 px-7 py-3">
                  <p className="text-sm text-gray-500 dark:text-gray-400">Please wait while we fetch the data.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Withdrawal Review Modal */}
        {selectedWithdrawal && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
            <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white dark:bg-gray-800">
              <div className="mt-3">
                <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  Review Withdrawal Request
                </h3>
                
                <div className="space-y-3 mb-6">
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-500">Amount:</span>
                    <span className="text-sm font-medium">{selectedWithdrawal.amount} {selectedWithdrawal.asset}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-500">Network:</span>
                    <span className="text-sm">{selectedWithdrawal.network.toUpperCase()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-500">To Address:</span>
                    <span className="text-sm font-mono">{truncateAddress(selectedWithdrawal.toAddress)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-500">Fee:</span>
                    <span className="text-sm">{selectedWithdrawal.totalFee} {selectedWithdrawal.asset}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-500">Net Amount:</span>
                    <span className="text-sm font-medium">{selectedWithdrawal.netAmount} {selectedWithdrawal.asset}</span>
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Admin Notes
                  </label>
                  <textarea
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Add notes for this decision..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                    rows="3"
                  />
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={() => handleApproveWithdrawal(selectedWithdrawal._id)}
                    disabled={isProcessingWithdrawal}
                    className="flex-1 inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4 mr-2" />
                    Approve
                  </button>
                  <button
                    onClick={() => handleRejectWithdrawal(selectedWithdrawal._id)}
                    disabled={isProcessingWithdrawal}
                    className="flex-1 inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Reject
                  </button>
                </div>

                <button
                  onClick={() => {
                    setSelectedWithdrawal(null)
                    setAdminNotes('')
                  }}
                  className="mt-3 w-full inline-flex justify-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-600"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Marketing Campaigns Tab */}
        {activeTab === 'campaigns' && (
          <div className="space-y-6">
            {/* Campaign Analytics Overview */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {campaignAnalytics ? (
                <>
                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <TrendingUp className="h-6 w-6 text-blue-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Total Campaigns</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">
                              {campaignAnalytics.overall?.activeCampaigns?.length || 0}
                            </dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-green-600 font-medium">
                          {campaignAnalytics.overall?.totalInvitations || 0}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400"> invitations</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <Users className="h-6 w-6 text-green-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Total Clicks</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">
                              {campaignAnalytics.overall?.totalClicks || 0}
                            </dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-blue-600 font-medium">
                          {campaignAnalytics.overall?.totalConversions || 0}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400"> conversions</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <DollarSign className="h-6 w-6 text-yellow-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Total Rewards</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">
                              ${campaignAnalytics.overall?.totalRewardAmount?.toFixed(2) || '0.00'}
                            </dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm">
                        <span className="text-purple-600 font-medium">
                          {campaignAnalytics.referrals?.length || 0}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400"> top referrers</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="flex items-center">
                        <div className="flex-shrink-0">
                          <BarChart3 className="h-6 w-6 text-purple-400" />
                        </div>
                        <div className="ml-5 w-0 flex-1">
                          <dl>
                            <dt className="text-sm font-medium text-gray-500 dark:text-gray-400 truncate">Avg Conversion</dt>
                            <dd className="text-lg font-medium text-gray-900 dark:text-white">
                              {campaignAnalytics.overall?.totalClicks > 0 
                                ? ((campaignAnalytics.overall.totalConversions / campaignAnalytics.overall.totalClicks) * 100).toFixed(1)
                                : '0'}%
                            </dd>
                          </dl>
                        </div>
                      </div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-700 px-5 py-3">
                      <div className="text-sm text-gray-500 dark:text-gray-400">
                        Platform average
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg">
                    <div className="p-5">
                      <div className="animate-pulse">
                        <div className="flex items-center">
                          <div className="w-6 h-6 bg-gray-300 rounded"></div>
                          <div className="ml-5 w-0 flex-1">
                            <div className="h-4 bg-gray-300 rounded w-3/4 mb-2"></div>
                            <div className="h-6 bg-gray-300 rounded w-1/2"></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Campaign Creation Form */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  Create Campaign Invitation
                </h2>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Campaign Name *
                      </label>
                      <input
                        type="text"
                        value={newCampaignForm.name}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, name: e.target.value})}
                        placeholder="e.g., Q4 Social Media Campaign"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Source *
                      </label>
                      <select
                        value={newCampaignForm.source}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, source: e.target.value})}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      >
                        <option value="">Select Source</option>
                        <option value="facebook">Facebook</option>
                        <option value="twitter">Twitter</option>
                        <option value="linkedin">LinkedIn</option>
                        <option value="email">Email</option>
                        <option value="instagram">Instagram</option>
                        <option value="youtube">YouTube</option>
                        <option value="google">Google Ads</option>
                        <option value="referral">Referral</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Medium
                      </label>
                      <input
                        type="text"
                        value={newCampaignForm.medium}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, medium: e.target.value})}
                        placeholder="e.g., social, email, paid-ads"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Term
                      </label>
                      <input
                        type="text"
                        value={newCampaignForm.term}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, term: e.target.value})}
                        placeholder="e.g., trading, crypto"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Content
                      </label>
                      <input
                        type="text"
                        value={newCampaignForm.content}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, content: e.target.value})}
                        placeholder="e.g., banner-v1"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Target Email
                      </label>
                      <input
                        type="email"
                        value={newCampaignForm.email}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, email: e.target.value})}
                        placeholder="Optional specific email"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Role
                      </label>
                      <select
                        value={newCampaignForm.role}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, role: e.target.value})}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      >
                        <option value="user">User</option>
                        <option value="sub_admin">Sub Admin</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Expires In (Days)
                      </label>
                      <input
                        type="number"
                        value={newCampaignForm.expiresInDays}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, expiresInDays: parseInt(e.target.value)})}
                        min="1"
                        max="365"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Max Uses
                      </label>
                      <input
                        type="number"
                        value={newCampaignForm.maxUses}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, maxUses: parseInt(e.target.value)})}
                        min="1"
                        max="1000"
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Referral Rewards Section */}
                  <div className="space-y-3 p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        checked={newCampaignForm.rewardEnabled}
                        onChange={(e) => setNewCampaignForm({...newCampaignForm, rewardEnabled: e.target.checked})}
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <label className="ml-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                        Enable Referral Rewards
                      </label>
                    </div>
                    
                    {newCampaignForm.rewardEnabled && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Reward Amount
                          </label>
                          <input
                            type="number"
                            value={newCampaignForm.rewardAmount}
                            onChange={(e) => setNewCampaignForm({...newCampaignForm, rewardAmount: parseFloat(e.target.value)})}
                            min="0"
                            step="0.01"
                            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Currency
                          </label>
                          <select
                            value={newCampaignForm.rewardCurrency}
                            onChange={(e) => setNewCampaignForm({...newCampaignForm, rewardCurrency: e.target.value})}
                            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                          >
                            <option value="USD">USD</option>
                            <option value="BTC">BTC</option>
                            <option value="ETH">ETH</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Tier
                          </label>
                          <select
                            value={newCampaignForm.rewardTier}
                            onChange={(e) => setNewCampaignForm({...newCampaignForm, rewardTier: e.target.value})}
                            className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                          >
                            <option value="bronze">Bronze</option>
                            <option value="silver">Silver</option>
                            <option value="gold">Gold</option>
                            <option value="platinum">Platinum</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={createCampaignInvitation}
                    disabled={loading || !newCampaignForm.name || !newCampaignForm.source}
                    className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <TrendingUp className="h-4 w-4 mr-2" />
                    Create Campaign Invitation
                  </button>
                </div>
              </div>

              {/* Performance by Source */}
              <div className="bg-white dark:bg-gray-800 shadow rounded-lg p-6">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
                  Performance by Source
                </h2>
                {campaignPerformance.length > 0 ? (
                  <div className="space-y-3">
                    {campaignPerformance.map((source, index) => (
                      <div key={index} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg">
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">
                            {source.source || 'Unknown'}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {source.totalInvitations} invitations • {source.totalClicks} clicks
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-green-600">
                            {source.conversionRate?.toFixed(1) || 0}%
                          </p>
                          <p className="text-xs text-gray-500">
                            {source.totalConversions} conversions
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <BarChart3 className="mx-auto h-12 w-12 text-gray-400" />
                    <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">No campaign data</h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Create your first campaign to see performance metrics.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Referral Leaderboard */}
            <div className="bg-white dark:bg-gray-800 shadow rounded-lg">
              <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
                <h2 className="text-lg font-medium text-gray-900 dark:text-white">
                  Referral Leaderboard (This Month)
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                  Top performing referrers by conversion count
                </p>
              </div>
              <div className="overflow-hidden">
                {campaignLeaderboard.length > 0 ? (
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Rank</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Referrer</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Invitations</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Clicks</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Conversions</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Conversion Rate</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">Rewards</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {campaignLeaderboard.map((entry, index) => (
                        <tr key={index} className={index < 3 ? 'bg-yellow-50 dark:bg-yellow-900/20' : ''}>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              {index === 0 && <span className="text-yellow-500">🥇</span>}
                              {index === 1 && <span className="text-gray-400">🥈</span>}
                              {index === 2 && <span className="text-yellow-600">🥉</span>}
                              <span className={`ml-2 text-sm font-medium ${index < 3 ? 'text-gray-900 dark:text-white' : 'text-gray-500'}`}>
                                #{index + 1}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm font-medium text-gray-900 dark:text-white">
                              {entry.inviterEmail || 'Unknown'}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                            {entry.totalInvitations}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                            {entry.totalClicks}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-green-600">
                            {entry.totalConversions}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                            {entry.conversionRate?.toFixed(1) || 0}%
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-yellow-600">
                            ${entry.totalRewards?.toFixed(2) || '0.00'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="text-center py-12">
                    <Users className="mx-auto h-12 w-12 text-gray-400" />
                    <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">No referral data</h3>
                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      Start creating campaigns to see the referral leaderboard.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Trading Analytics Tab */}
        {activeTab === 'trading-analytics' && (
          <TradingAnalyticsDashboard />
        )}

        {/* Risk Management Tab */}
        {activeTab === 'risk-management' && (
          <AdminRiskManagement />
        )}

        {/* Financial Reporting Tab */}
        {activeTab === 'financial-reporting' && (
          <FinancialReporting />
        )}
      </div>

      {/* User Onboarding Modal */}
      <UserOnboarding 
        isOpen={showUserOnboarding}
        onClose={() => setShowUserOnboarding(false)}
        onComplete={() => {
          setShowUserOnboarding(false);
          toast.success('User onboarding completed successfully!');
        }}
      />

      {/* Notification Center Modal */}
      <NotificationCenter 
        isOpen={showNotificationCenter}
        onClose={() => setShowNotificationCenter(false)}
      />
    </div>
  )
}

export default SuperAdminPage