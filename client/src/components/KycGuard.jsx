import React, { useState, useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Shield, AlertTriangle } from 'lucide-react';
import api from '../services/api';

const KycGuard = ({ children, requiresKyc = false }) => {
  const [kycStatus, setKycStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  useEffect(() => {
    // Only check KYC status if this component requires it
    if (requiresKyc) {
      checkKycStatus();
    } else {
      setLoading(false);
    }
  }, [requiresKyc]);

  const checkKycStatus = async () => {
    try {
      const response = await api.get('/kyc/status');
      setKycStatus(response.data.status);
    } catch (error) {
      console.error('KYC status check failed:', error);
      setKycStatus('none');
    } finally {
      setLoading(false);
    }
  };

  if (loading && requiresKyc) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Checking verification status...</p>
        </div>
      </div>
    );
  }

  // If KYC is not required for this component, allow access
  if (!requiresKyc) {
    return children;
  }

  // If KYC is required but not completed, show restriction message
  if (kycStatus === 'none' || kycStatus === 'pending' || kycStatus === 'rejected') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          <Shield className="h-16 w-16 text-orange-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Identity Verification Required
          </h2>
          <p className="text-gray-600 mb-6">
            This feature requires identity verification to ensure security and compliance.
          </p>
          <div className="space-y-3">
            <Navigate to="/kyc" />
            <button
              onClick={() => window.history.back()}
              className="w-full bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Show warning for submitted/under review status but allow access for some features
  if (kycStatus === 'submitted' || kycStatus === 'under_review') {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-yellow-50 border-b border-yellow-200 p-4">
          <div className="max-w-7xl mx-auto flex items-center">
            <AlertTriangle className="h-5 w-5 text-yellow-400 mr-2" />
            <p className="text-yellow-800 text-sm">
              Your identity verification is under review. This feature may be limited until verification is complete.
            </p>
          </div>
        </div>
        {children}
      </div>
    );
  }

  // Allow full access for approved users
  return children;
};

export default KycGuard;