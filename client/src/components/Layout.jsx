import React, { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useWallet } from '../contexts/WalletContext'
import { useTheme } from '../contexts/ThemeContext'
import { 
  LayoutDashboard, 
  TrendingUp, 
  Wallet, 
  User, 
  Settings, 
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  ShieldCheck
} from 'lucide-react'

const Layout = () => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const { user, logout, isAdmin } = useAuth()
  const { activeWallet, switchWallet, isFundedMode } = useWallet()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Trading', href: '/trading', icon: TrendingUp },
    { name: 'Wallet', href: '/wallet', icon: Wallet },
    { name: 'Profile', href: '/profile', icon: User },
  ]

  const handleLogout = () => {
    logout()
    setIsMobileMenuOpen(false)
  }

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen(!isMobileMenuOpen)
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
        <div className="flex grow flex-col gap-y-5 overflow-y-auto border-r border-gray-200 bg-white px-6 pb-4 dark:bg-gray-900 dark:border-gray-700">
          <div className="flex h-16 shrink-0 items-center">
            <h1 className="text-2xl font-bold text-primary">QuoteTrader</h1>
          </div>
          
          {/* Wallet Selector */}
          <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">Active Wallet</span>
              <span className={`text-xs px-2 py-1 rounded ${isFundedMode ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'}`}>
                {isFundedMode ? 'FUNDED' : 'LIVE'}
              </span>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => switchWallet('funded')}
                className={`flex-1 px-3 py-2 text-sm rounded ${activeWallet === 'funded' ? 'bg-primary text-primary-foreground' : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-600 dark:text-gray-200'}`}
              >
                Funded
              </button>
              <button
                onClick={() => switchWallet('real')}
                className={`flex-1 px-3 py-2 text-sm rounded ${activeWallet === 'real' ? 'bg-primary text-primary-foreground' : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-600 dark:text-gray-200'}`}
              >
                Real
              </button>
            </div>
          </div>

          <nav className="flex flex-1 flex-col">
            <ul role="list" className="flex flex-1 flex-col gap-y-7">
              <li>
                <ul role="list" className="-mx-2 space-y-1">
                  {navigation.map((item) => (
                    <li key={item.name}>
                      <NavLink
                        to={item.href}
                        className={({ isActive }) =>
                          `group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold ${
                            isActive
                              ? 'bg-primary text-primary-foreground'
                              : 'text-gray-700 hover:text-primary hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800'
                          }`
                        }
                      >
                        <item.icon className="h-6 w-6 shrink-0" />
                        {item.name}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </li>
              
              <li className="mt-auto">
                {isAdmin && (
                  <NavLink
                    to="/super-admin"
                    className="group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold text-orange-600 hover:text-orange-500 hover:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-900/20"
                  >
                    <ShieldCheck className="h-6 w-6 shrink-0" />
                    Admin Panel
                  </NavLink>
                )}
                
                <div className="flex items-center justify-between py-2">
                  <button
                    onClick={toggleTheme}
                    className="p-2 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700"
                  >
                    {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                  </button>
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-x-2 p-2 text-sm text-red-600 hover:text-red-500 hover:bg-red-50 rounded-md dark:text-red-400 dark:hover:bg-red-900/20"
                  >
                    <LogOut className="h-5 w-5" />
                    Logout
                  </button>
                </div>
              </li>
            </ul>
          </nav>
        </div>
      </div>

      {/* Mobile menu */}
      <div className="lg:hidden">
        <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-x-4 border-b border-gray-200 bg-white px-4 shadow-sm dark:bg-gray-900 dark:border-gray-700">
          <button
            type="button"
            className="-m-2.5 p-2.5 text-gray-700 lg:hidden dark:text-gray-200"
            onClick={toggleMobileMenu}
          >
            <Menu className="h-6 w-6" />
          </button>
          
          <div className="flex flex-1 gap-x-4 self-stretch lg:gap-x-6">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-primary">QuoteTrader</h1>
            </div>
            <div className="flex items-center gap-x-4 lg:gap-x-6 ml-auto">
              <span className={`text-xs px-2 py-1 rounded ${isFundedMode ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'}`}>
                {isFundedMode ? 'FUNDED' : 'LIVE'}
              </span>
            </div>
          </div>
        </div>

        {/* Mobile menu overlay */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="fixed inset-0 bg-gray-900/80" onClick={toggleMobileMenu} />
            <div className="fixed inset-y-0 left-0 z-50 w-full overflow-y-auto bg-white px-6 py-6 sm:max-w-sm dark:bg-gray-900">
              <div className="flex items-center justify-between">
                <h1 className="text-xl font-bold text-primary">QuoteTrader</h1>
                <button
                  type="button"
                  className="-m-2.5 rounded-md p-2.5 text-gray-700 dark:text-gray-200"
                  onClick={toggleMobileMenu}
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
              
              {/* Mobile Wallet Selector */}
              <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 mt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">Active Wallet</span>
                  <span className={`text-xs px-2 py-1 rounded ${isFundedMode ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' : 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'}`}>
                    {isFundedMode ? 'FUNDED' : 'LIVE'}
                  </span>
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => switchWallet('funded')}
                    className={`flex-1 px-3 py-2 text-sm rounded ${activeWallet === 'funded' ? 'bg-primary text-primary-foreground' : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-600 dark:text-gray-200'}`}
                  >
                    Funded
                  </button>
                  <button
                    onClick={() => switchWallet('real')}
                    className={`flex-1 px-3 py-2 text-sm rounded ${activeWallet === 'real' ? 'bg-primary text-primary-foreground' : 'bg-gray-200 text-gray-700 hover:bg-gray-300 dark:bg-gray-600 dark:text-gray-200'}`}
                  >
                    Real
                  </button>
                </div>
              </div>

              <nav className="mt-6">
                <ul role="list" className="space-y-1">
                  {navigation.map((item) => (
                    <li key={item.name}>
                      <NavLink
                        to={item.href}
                        onClick={toggleMobileMenu}
                        className={({ isActive }) =>
                          `group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold ${
                            isActive
                              ? 'bg-primary text-primary-foreground'
                              : 'text-gray-700 hover:text-primary hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800'
                          }`
                        }
                      >
                        <item.icon className="h-6 w-6 shrink-0" />
                        {item.name}
                      </NavLink>
                    </li>
                  ))}
                  
                  {isAdmin && (
                    <li>
                      <NavLink
                        to="/super-admin"
                        onClick={toggleMobileMenu}
                        className="group flex gap-x-3 rounded-md p-2 text-sm leading-6 font-semibold text-orange-600 hover:text-orange-500 hover:bg-orange-50 dark:text-orange-400 dark:hover:bg-orange-900/20"
                      >
                        <ShieldCheck className="h-6 w-6 shrink-0" />
                        Admin Panel
                      </NavLink>
                    </li>
                  )}
                </ul>
                
                <div className="mt-8 border-t border-gray-200 dark:border-gray-700 pt-4">
                  <div className="flex items-center justify-between">
                    <button
                      onClick={toggleTheme}
                      className="p-2 rounded-md hover:bg-gray-200 dark:hover:bg-gray-700"
                    >
                      {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                    </button>
                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-x-2 p-2 text-sm text-red-600 hover:text-red-500 hover:bg-red-50 rounded-md dark:text-red-400 dark:hover:bg-red-900/20"
                    >
                      <LogOut className="h-5 w-5" />
                      Logout
                    </button>
                  </div>
                </div>
              </nav>
            </div>
          </div>
        )}
      </div>

      {/* Main content */}
      <main className="lg:pl-72">
        <div className="px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export default Layout