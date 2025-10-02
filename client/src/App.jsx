import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { WalletProvider } from './contexts/WalletContext'
import { SocketProvider } from './contexts/SocketContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { Toaster } from 'sonner'

// Pages
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import TradingPage from './pages/TradingPage'
import EnhancedTradingPage from './pages/EnhancedTradingPage'
import WalletPage from './pages/WalletPage'
import WalletPageEnhanced from './pages/WalletPageEnhanced'
import ProfilePage from './pages/ProfilePage'
import SuperAdminPage from './pages/SuperAdminPage'
import SubAdminPage from './pages/SubAdminPage'
import KycPage from "./pages/KycPage"
import MobileFaceVerification from "./pages/MobileFaceVerification"

// Components
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import AdminRoute from './components/AdminRoute'
import KycGuard from './components/KycGuard'

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <WalletProvider>
          <SocketProvider>
            <div className="min-h-screen bg-background">
              <Routes>
                {/* Public routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/mobile-face-verification/:token" element={<MobileFaceVerification />} />
                
                {/* KYC route - protected but outside layout */}
                <Route path="/kyc" element={
                  <ProtectedRoute>
                    <KycPage />
                  </ProtectedRoute>
                } />

                {/* Protected routes with layout - no mandatory KYC */}
                <Route path="/" element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }>
                  <Route index element={<DashboardPage />} />
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="trading" element={<EnhancedTradingPage />} />
                  <Route path="trading/:mode" element={<EnhancedTradingPage />} />
                  <Route path="trading/original/*" element={<TradingPage />} />
                  <Route path="wallet" element={<WalletPageEnhanced />} />
                  <Route path="wallet/original" element={<WalletPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                </Route>

                {/* Admin routes */}
                <Route path="/super-admin" element={
                  <AdminRoute>
                    <SuperAdminPage />
                  </AdminRoute>
                } />
                <Route path="/sub-admin" element={
                  <AdminRoute>
                    <SubAdminPage />
                  </AdminRoute>
                } />

                {/* Redirect to dashboard by default */}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
              
              <Toaster position="top-right" />
            </div>
          </SocketProvider>
        </WalletProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App