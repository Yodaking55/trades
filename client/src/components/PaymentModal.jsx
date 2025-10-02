import React, { useState, useEffect } from 'react'
import { X, Copy, CheckCircle, AlertCircle, CreditCard, Smartphone } from 'lucide-react'
import QRCode from 'qrcode'

const PaymentModal = ({ isOpen, onClose, paymentData, onNetworkChange, isLoading, wallets, paymentStatus, activateFundedWallet }) => {
  const [copied, setCopied] = useState(false)
  const [selectedNetwork, setSelectedNetwork] = useState('polygon')
  const [qrCodeUrl, setQrCodeUrl] = useState('')

  const copyToClipboard = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy:', err)
    }
  }

  const handleNetworkChange = (network) => {
    setSelectedNetwork(network)
    if (onNetworkChange) {
      onNetworkChange(network)
    }
  }

  // Generate QR code when payment data changes
  useEffect(() => {
    const generateQRCode = async () => {
      if (paymentData?.paymentDetails?.address && paymentData?.paymentDetails?.amount) {
        try {
          const { network, address, amount, currency } = paymentData.paymentDetails
          
          // Create appropriate QR code data for each network
          let qrData = ''
          switch (network) {
            case 'ethereum':
              qrData = `ethereum:${address}?value=${amount}`
              break
            case 'bsc':
              qrData = `https://metamask.app.link/send/${address}?value=${amount}`
              break
            case 'polygon':
              qrData = `polygon:${address}?value=${amount}`
              break
            case 'tron':
              qrData = `tron:${address}?amount=${amount}`
              break
            default:
              qrData = `${network}:${address}?amount=${amount}`
          }
          
          // Generate QR code as data URL
          const qrCodeDataURL = await QRCode.toDataURL(qrData, {
            width: 200,
            margin: 2,
            color: {
              dark: '#000000',
              light: '#FFFFFF'
            }
          })
          
          setQrCodeUrl(qrCodeDataURL)
        } catch (error) {
          console.error('Error generating QR code:', error)
          setQrCodeUrl('')
        }
      } else {
        setQrCodeUrl('')
      }
    }

    generateQRCode()
  }, [paymentData])

  if (!isOpen) return null

  // Check if user has existing funded account (regardless of balance)
  const hasFundedAccount = wallets?.funded

  const networks = [
    { id: 'polygon', name: 'Polygon', fee: '$0.02', time: '1-2 minutes' },
    { id: 'ethereum', name: 'Ethereum', fee: '$5-20', time: '2-5 minutes' },
    { id: 'bsc', name: 'BSC', fee: '$0.50', time: '1-3 minutes' },
    { id: 'tron', name: 'TRON (TRC-20)', fee: '$0.01', time: '30 seconds' }
  ]

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              Activate Funded Account
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Pay $10 to get 10,000 USDT for practice trading
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Payment Status Content */}
          {paymentStatus && paymentStatus.status === 'pending' ? (
            // Pending Approval
            <div className="text-center space-y-4">
              <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-lg p-6">
                <AlertCircle className="w-12 h-12 text-yellow-600 mx-auto mb-4" />
                <h4 className="font-medium text-yellow-900 dark:text-yellow-100 mb-2">
                  Payment Pending Approval
                </h4>
                <p className="text-sm text-yellow-800 dark:text-yellow-200">
                  Your payment has been received and is awaiting admin approval. 
                  You'll receive access to your 10,000 USDT funded account once approved.
                </p>
              </div>
              <div className="text-sm text-gray-600 dark:text-gray-400">
                Transaction: {paymentStatus.transactionHash && (
                  <span className="font-mono">{paymentStatus.transactionHash.slice(0, 10)}...{paymentStatus.transactionHash.slice(-6)}</span>
                )}
              </div>
            </div>
          ) : paymentStatus && paymentStatus.status === 'rejected' ? (
            // Rejected Status
            <div className="text-center space-y-4">
              <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-6">
                <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
                <h4 className="font-medium text-red-900 dark:text-red-100 mb-2">
                  Payment Rejected
                </h4>
                <p className="text-sm text-red-800 dark:text-red-200 mb-4">
                  {paymentStatus.rejectionReason || 'Your payment was rejected. Please try again with a new payment.'}
                </p>
                <button
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                >
                  Try New Payment
                </button>
              </div>
            </div>
          ) : paymentStatus && paymentStatus.status === 'approved' ? (
            // Approved Status
            <div className="text-center space-y-4">
              <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-6">
                <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-4" />
                <h4 className="font-medium text-green-900 dark:text-green-100 mb-2">
                  Payment Approved!
                </h4>
                <p className="text-sm text-green-800 dark:text-green-200 mb-4">
                  Your funded account has been activated with 10,000 USDT for practice trading.
                </p>
                <button
                  onClick={() => {
                    activateFundedWallet()
                  }}
                  className="px-6 py-3 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors font-medium"
                >
                  Access Funded Account
                </button>
              </div>
            </div>
          ) : (
            // Default Payment Flow (New Users)
            <>
              {/* Benefits */}
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4">
                <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-2">
                  What you get:
                </h4>
                <ul className="text-sm text-blue-800 dark:text-blue-200 space-y-1">
                  <li>• 10,000 USDT for risk-free practice trading</li>
                  <li>• Full trading platform access</li>
                  <li>• Reset option when funds are depleted</li>
                  <li>• No withdrawal restrictions (practice only)</li>
                </ul>
              </div>

              {/* Network Selection */}
              <div>
                <h4 className="font-medium text-gray-900 dark:text-white mb-3">
                  Choose Payment Network:
                </h4>
                <div className="space-y-2">
                  {networks.map(network => (
                    <button
                      key={network.id}
                      onClick={() => handleNetworkChange(network.id)}
                      disabled={isLoading}
                      className={`w-full p-3 rounded-lg border-2 text-left transition-colors ${
                        selectedNetwork === network.id
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                          : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'
                      } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-gray-900 dark:text-white">
                          {network.name}
                        </span>
                        <div className="text-sm text-gray-600 dark:text-gray-400">
                          Fee: {network.fee} • Time: {network.time}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Payment Details */}
              {paymentData && paymentData.paymentDetails && (
                <div className="space-y-4">
                  <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4">
                    <h4 className="font-medium text-gray-900 dark:text-white mb-3 flex items-center">
                      <CreditCard className="w-4 h-4 mr-2" />
                      Payment Details
                    </h4>
                    
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                          Network
                        </label>
                        <p className="text-sm font-mono text-gray-900 dark:text-white capitalize">
                          {paymentData.paymentDetails.network}
                        </p>
                      </div>
                      
                      <div>
                        <label className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                          Amount to Send
                        </label>
                        <p className="text-lg font-bold text-gray-900 dark:text-white">
                          {paymentData.paymentDetails.amount} {paymentData.paymentDetails.currency}
                        </p>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                          Deposit Address
                        </label>
                        <div className="flex items-center space-x-2 mt-1">
                          <p className="text-sm font-mono text-gray-900 dark:text-white bg-white dark:bg-gray-800 px-3 py-2 rounded border flex-1 break-all">
                            {paymentData.paymentDetails.address}
                          </p>
                          <button
                            onClick={() => copyToClipboard(paymentData.paymentDetails.address)}
                            className="flex items-center space-x-1 px-3 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
                          >
                            {copied ? (
                              <CheckCircle className="w-4 h-4" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span className="text-sm">
                              {copied ? 'Copied!' : 'Copy'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {paymentData.paymentDetails.supportedTokens && (
                        <div>
                          <label className="text-xs font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wide">
                            Supported Tokens
                          </label>
                          <p className="text-sm text-gray-900 dark:text-white">
                            {paymentData.paymentDetails.supportedTokens.join(', ')}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Instructions */}
                  <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-lg p-4">
                    <h4 className="font-medium text-yellow-900 dark:text-yellow-100 mb-2 flex items-center">
                      <AlertCircle className="w-4 h-4 mr-2" />
                      Important Instructions
                    </h4>
                    <ul className="text-sm text-yellow-800 dark:text-yellow-200 space-y-1">
                      <li>• Send exactly {paymentData.paymentDetails.amount} {paymentData.paymentDetails.currency} to the address above</li>
                      <li>• Network fee: {paymentData.paymentDetails.fee}</li>
                      <li>• Confirmation time: {paymentData.paymentDetails.confirmationTime}</li>
                      <li>• Do not send from exchange - use your own wallet</li>
                      <li>• Double-check the address before sending</li>
                    </ul>
                  </div>

                  {/* QR Code Info */}
                  <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-4">
                    <h4 className="font-medium text-green-900 dark:text-green-100 mb-2 flex items-center">
                      <Smartphone className="w-4 h-4 mr-2" />
                      Mobile Payment
                    </h4>
                    <p className="text-sm text-green-800 dark:text-green-200 mb-3">
                      Scan this QR code with your wallet app:
                    </p>
                    <div className="flex justify-center">
                      {qrCodeUrl ? (
                        <img 
                          src={qrCodeUrl} 
                          alt="Payment QR Code" 
                          className="w-48 h-48 border-2 border-white rounded-lg shadow-md"
                        />
                      ) : (
                        <div className="w-48 h-48 bg-gray-200 dark:bg-gray-700 rounded-lg flex items-center justify-center">
                          <p className="text-gray-500 dark:text-gray-400 text-sm">
                            Generating QR code...
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Loading State */}
              {isLoading && (
                <div className="text-center py-8">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                    Generating payment address...
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700">
          <div className="flex space-x-3">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors"
            >
              Close
            </button>
            
            {/* Status-based footer buttons */}
            {paymentStatus && paymentStatus.status === 'approved' ? (
              // Already handled in the approved status section
              null
            ) : paymentStatus && paymentStatus.status === 'pending' ? (
              <button
                onClick={() => window.location.reload()}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
              >
                Refresh Status
              </button>
            ) : paymentStatus && paymentStatus.status === 'rejected' ? (
              // Already handled in the rejected status section
              null
            ) : (
              // Default payment flow buttons
              <>
                {/* Access Funded Account button for existing approved users */}
                {hasFundedAccount && (
                  <button
                    onClick={() => {
                      activateFundedWallet()
                    }}
                    className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors"
                  >
                    Access Funded Account
                  </button>
                )}
                
                {/* Copy Address button for payment flow */}
                {!hasFundedAccount && paymentData && paymentData.paymentDetails && (
                  <button
                    onClick={() => copyToClipboard(paymentData.paymentDetails.address)}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
                  >
                    Copy Address
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default PaymentModal