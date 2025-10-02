import React, { useState, useEffect } from 'react';
import { Shield, AlertTriangle, CheckCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

const WithdrawalGuard = ({ children, onKycRequired }) => {
  const [kycStatus, setKycStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    checkKycStatus();
  }, []);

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

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-gray-600">Checking verification status...</p>
        </div>
      </div>
    );
  }

  // If KYC is approved, allow withdrawals
  if (kycStatus === 'approved') {
    return children;
  }

  // If KYC is submitted or under review, show pending message
  if (kycStatus === 'submitted' || kycStatus === 'under_review') {
    return (
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 text-center">
        <AlertTriangle className="h-12 w-12 text-yellow-500 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Verification Under Review
        </h3>
        <p className="text-gray-600 mb-4">
          Your identity verification is currently being reviewed. Withdrawals will be available once verification is complete.
        </p>
        <p className="text-sm text-gray-500">
          This process typically takes 1-3 business days.
        </p>
      </div>
    );
  }

  // If KYC is not completed, show verification required message
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 text-center">
      <Shield className="h-12 w-12 text-blue-600 mx-auto mb-4" />
      <h3 className="text-lg font-semibold text-gray-900 mb-2">
        Identity Verification Required
      </h3>
      <p className="text-gray-600 mb-6">
        To withdraw funds, you need to complete identity verification for security and regulatory compliance.
      </p>
      
      <div className="bg-white rounded-lg p-4 mb-6">
        <h4 className="font-medium text-gray-900 mb-3">What you can do without verification:</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <div className="flex items-center">
            <CheckCircle className="h-4 w-4 text-green-500 mr-2" />
            <span>Trade on all platforms</span>
          </div>
          <div className="flex items-center">
            <CheckCircle className="h-4 w-4 text-green-500 mr-2" />
            <span>Make deposits</span>
          </div>
          <div className="flex items-center">
            <CheckCircle className="h-4 w-4 text-green-500 mr-2" />
            <span>View portfolio</span>
          </div>
          <div className="flex items-center">
            <CheckCircle className="h-4 w-4 text-green-500 mr-2" />
            <span>Access trading tools</span>
          </div>
        </div>
      </div>
      
      <div className="space-y-3">
        <button
          onClick={() => navigate('/kyc')}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md font-medium"
        >
          Start Verification Process
        </button>
        <button
          onClick={() => onKycRequired && onKycRequired()}
          className="w-full bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md"
        >
          Maybe Later
        </button>
      </div>
    </div>
  );
};

export default WithdrawalGuard;