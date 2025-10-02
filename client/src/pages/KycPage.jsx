import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle, XCircle, Clock, User, FileText, Camera, Shield } from 'lucide-react';
import api from '../services/api';
import ObjectUploader from '../components/ObjectUploader';
import FaceVerification from '../components/FaceVerification';

const KycPage = () => {
  const navigate = useNavigate();
  const [kycData, setKycData] = useState({
    status: 'none',
    step: 0,
    level: 0,
    personalInfo: {},
    documents: [],
    faceVerification: { status: 'none' }
  });
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [personalForm, setPersonalForm] = useState({
    firstName: '',
    lastName: '',
    middleName: '',
    dateOfBirth: '',
    nationality: '',
    countryOfResidence: '',
    stateOrProvince: '',
    city: '',
    postalCode: '',
    address: '',
    phoneNumber: '',
    idNumber: '',
    idType: 'passport',
    occupation: '',
    employer: '',
    annualIncome: '',
    sourceOfFunds: ''
  });

  useEffect(() => {
    fetchKycStatus();
  }, []);

  const fetchKycStatus = async () => {
    try {
      console.log('Fetching KYC status...');
      const response = await api.get('/kyc/status');
      console.log('KYC Status Response:', response.data);
      setKycData(response.data);
      setCurrentStep(Math.max(1, response.data.step));
      
      if (response.data.personalInfo) {
        setPersonalForm(prev => ({
          ...prev,
          ...response.data.personalInfo,
          dateOfBirth: response.data.personalInfo.dateOfBirth 
            ? new Date(response.data.personalInfo.dateOfBirth).toISOString().split('T')[0] 
            : ''
        }));
      }
    } catch (err) {
      console.error('KYC Status Error:', err);
      setError('Failed to load KYC status: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handlePersonalInfoSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      await api.post('/kyc/personal-info', personalForm);
      await fetchKycStatus();
      setCurrentStep(2);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save personal information');
    } finally {
      setLoading(false);
    }
  };

  const handleDocumentUpload = async (file, documentType) => {
    try {
      setLoading(true);
      
      // Create FormData for file upload
      const formData = new FormData();
      formData.append('document', file);
      formData.append('documentType', documentType);
      formData.append('documentNumber', ''); // User can add this in a future enhancement
      formData.append('issuingCountry', personalForm.nationality);
      
      const response = await api.post('/kyc/documents', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      await fetchKycStatus();
      
      // Automatically move to face verification after successful upload
      if (response.data.step >= 2) {
        setCurrentStep(3);
      }
      
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload document');
    } finally {
      setLoading(false);
    }
  };


  const handleFaceVerificationComplete = async (verificationData) => {
    try {
      await api.post('/kyc/face-verification', {
        faceImageUrl: verificationData.imageDataUrl
      });
      
      await fetchKycStatus();
      setCurrentStep(4);
    } catch (err) {
      setError(err.response?.data?.message || 'Face verification failed');
    }
  };

  const handleFinalSubmit = async () => {
    setLoading(true);
    
    try {
      await api.post('/kyc/submit');
      await fetchKycStatus();
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit KYC');
    } finally {
      setLoading(false);
    }
  };

  const getStepStatus = (step) => {
    // For new users (kycData.step = 0), step 1 should be current
    const effectiveStep = Math.max(1, kycData.step);
    
    if (effectiveStep > step) return 'completed';
    if (effectiveStep === step) return 'current';
    return 'pending';
  };

  const getDocumentStatus = (documentType) => {
    const doc = kycData.documents.find(d => d.type === documentType);
    return doc ? doc.status : 'none';
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <p className="ml-3">Loading KYC status...</p>
      </div>
    );
  }

  if (kycData.status === 'submitted' || kycData.status === 'under_review') {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6 text-center">
          <Clock className="h-16 w-16 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            KYC Under Review
          </h2>
          <p className="text-gray-600 mb-4">
            Your KYC application has been submitted and is currently under review. 
            This process typically takes 1-3 business days.
          </p>
          <p className="text-sm text-gray-500">
            Submitted on: {new Date(kycData.submittedAt).toLocaleDateString()}
          </p>
        </div>
      </div>
    );
  }

  if (kycData.status === 'approved') {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
          <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            KYC Approved
          </h2>
          <p className="text-gray-600 mb-4">
            Your identity has been successfully verified. You now have full access to all platform features.
          </p>
          <button
            onClick={() => navigate('/dashboard')}
            className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-md"
          >
            Continue to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (kycData.status === 'rejected') {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            KYC Rejected
          </h2>
          <p className="text-gray-600 mb-4">
            Your KYC application has been rejected. Please review the feedback and submit again.
          </p>
          {kycData.rejectionReason && (
            <div className="bg-white border border-red-200 rounded p-3 mb-4">
              <p className="text-sm text-red-700">
                <strong>Reason:</strong> {kycData.rejectionReason}
              </p>
            </div>
          )}
          <button
            onClick={() => window.location.reload()}
            className="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded-md"
          >
            Start New Application
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="mb-8 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Identity Verification</h1>
          <p className="text-gray-600">
            Complete your KYC verification to unlock withdrawal features and ensure account security.
          </p>
        </div>
        <button
          onClick={() => navigate('/dashboard')}
          className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md"
        >
          Skip for Now
        </button>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-md p-4">
          <p className="text-red-800">{error}</p>
        </div>
      )}

      {/* Progress Steps */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          {[
            { step: 1, title: 'Personal Info', icon: User },
            { step: 2, title: 'Documents', icon: FileText },
            { step: 3, title: 'Face Verification', icon: Camera },
            { step: 4, title: 'Review', icon: Shield }
          ].map(({ step, title, icon: Icon }) => {
            const status = getStepStatus(step);
            return (
              <div key={step} className="flex flex-col items-center">
                <div className={`flex items-center justify-center w-10 h-10 rounded-full ${
                  status === 'completed' ? 'bg-green-500 text-white' :
                  status === 'current' ? 'bg-blue-500 text-white' :
                  'bg-gray-200 text-gray-500'
                }`}>
                  {status === 'completed' ? <CheckCircle className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                </div>
                <span className={`mt-2 text-sm ${
                  status === 'current' ? 'text-blue-600 font-medium' : 'text-gray-500'
                }`}>
                  {title}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div className="bg-white rounded-lg shadow p-6 min-h-[600px]">
        {(currentStep === 1 || kycData.status === 'none') && (
          <div>
            <h2 className="text-xl font-semibold mb-6">Personal Information</h2>
            <form onSubmit={handlePersonalInfoSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={personalForm.firstName}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, firstName: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={personalForm.lastName}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, lastName: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    value={personalForm.dateOfBirth}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Nationality *
                  </label>
                  <input
                    type="text"
                    required
                    value={personalForm.nationality}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, nationality: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Country of Residence *
                  </label>
                  <input
                    type="text"
                    required
                    value={personalForm.countryOfResidence}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, countryOfResidence: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={personalForm.phoneNumber}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, phoneNumber: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    ID Type *
                  </label>
                  <select
                    required
                    value={personalForm.idType}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, idType: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="passport">Passport</option>
                    <option value="national_id">National ID</option>
                    <option value="drivers_license">Driver's License</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    ID Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={personalForm.idNumber}
                    onChange={(e) => setPersonalForm(prev => ({ ...prev, idNumber: e.target.value }))}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Address *
                </label>
                <textarea
                  required
                  rows={3}
                  value={personalForm.address}
                  onChange={(e) => setPersonalForm(prev => ({ ...prev, address: e.target.value }))}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md font-medium disabled:opacity-50"
                >
                  {loading ? 'Saving...' : 'Continue'}
                </button>
              </div>
            </form>
          </div>
        )}

        {currentStep === 2 && (
          <div>
            <h2 className="text-xl font-semibold mb-6">Document Upload</h2>
            <div className="space-y-6">
              {/* ID Document */}
              <div className="border border-gray-200 rounded-lg p-4">
                <h3 className="font-medium mb-3">Identity Document</h3>
                <p className="text-sm text-gray-600 mb-4">
                  Upload a clear photo of your {personalForm.idType === 'passport' ? 'passport' : 
                  personalForm.idType === 'national_id' ? 'national ID' : 'driver\'s license'}.
                </p>
                
                <div className="flex items-center space-x-4">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        handleDocumentUpload(file, personalForm.idType);
                      }
                    }}
                    className="block w-full text-sm text-gray-500
                               file:mr-4 file:py-2 file:px-4
                               file:rounded-md file:border-0
                               file:text-sm file:font-medium
                               file:bg-blue-50 file:text-blue-700
                               hover:file:bg-blue-100"
                  />
                  
                  {getDocumentStatus(personalForm.idType) === 'pending' && (
                    <span className="text-yellow-600 text-sm">● Uploaded, pending review</span>
                  )}
                  {getDocumentStatus(personalForm.idType) === 'approved' && (
                    <span className="text-green-600 text-sm">✓ Approved</span>
                  )}
                  {getDocumentStatus(personalForm.idType) === 'rejected' && (
                    <span className="text-red-600 text-sm">✗ Rejected</span>
                  )}
                </div>
              </div>


              <div className="flex justify-between items-center">
                <div className="text-sm text-gray-600">
                  {kycData.documents && kycData.documents.length > 0 ? (
                    <span className="text-green-600">✓ Document uploaded successfully</span>
                  ) : (
                    <span>Please upload your {personalForm.idType === 'passport' ? 'passport' : 
                          personalForm.idType === 'national_id' ? 'national ID' : 'driver\'s license'}</span>
                  )}
                </div>
                
                {kycData.documents && kycData.documents.length > 0 && (
                  <button
                    onClick={() => setCurrentStep(3)}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md font-medium"
                  >
                    Continue to Face Verification
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {currentStep === 3 && (
          <div>
            <h2 className="text-xl font-semibold mb-6">Face Verification</h2>
            <FaceVerification 
              onComplete={handleFaceVerificationComplete}
              onError={setError}
            />
          </div>
        )}

        {currentStep === 4 && (
          <div>
            <h2 className="text-xl font-semibold mb-6">Review and Submit</h2>
            
            <div className="space-y-6">
              <div className="bg-gray-50 rounded-lg p-4">
                <h3 className="font-medium mb-3">Verification Summary</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Personal Information:</span>
                    <div className="flex items-center mt-1">
                      <CheckCircle className="h-4 w-4 text-green-500 mr-1" />
                      <span>Complete</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-gray-600">Documents:</span>
                    <div className="flex items-center mt-1">
                      {getDocumentStatus(personalForm.idType) === 'pending' ? (
                        <>
                          <Clock className="h-4 w-4 text-yellow-500 mr-1" />
                          <span>Uploaded</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle className="h-4 w-4 text-green-500 mr-1" />
                          <span>Complete</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <span className="text-gray-600">Face Verification:</span>
                    <div className="flex items-center mt-1">
                      {kycData.faceVerification.status === 'approved' ? (
                        <>
                          <CheckCircle className="h-4 w-4 text-green-500 mr-1" />
                          <span>Verified</span>
                        </>
                      ) : kycData.faceVerification.status === 'pending' ? (
                        <>
                          <Clock className="h-4 w-4 text-yellow-500 mr-1" />
                          <span>Under Review</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 text-red-500 mr-1" />
                          <span>Failed</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-blue-50 rounded-lg p-4">
                <h4 className="font-medium text-blue-900 mb-2">Next Steps</h4>
                <p className="text-blue-800 text-sm">
                  After submission, our team will review your application within 1-3 business days. 
                  You'll receive an email notification once the review is complete.
                </p>
              </div>

              <div className="flex justify-between">
                <button
                  onClick={() => setCurrentStep(3)}
                  className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded-md"
                >
                  Back
                </button>
                <button
                  onClick={handleFinalSubmit}
                  disabled={loading || (kycData.faceVerification.status !== 'approved' && kycData.faceVerification.status !== 'pending')}
                  className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-md font-medium disabled:opacity-50"
                >
                  {loading ? 'Submitting...' : 'Submit for Review'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default KycPage;