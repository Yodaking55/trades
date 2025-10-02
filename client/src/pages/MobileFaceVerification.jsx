import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Camera, CheckCircle, XCircle, AlertCircle, Smartphone } from 'lucide-react';
import axios from 'axios';

const MobileFaceVerification = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [verificationStatus, setVerificationStatus] = useState('idle');
  const [stream, setStream] = useState(null);
  const [tokenValid, setTokenValid] = useState(false);
  const [loading, setLoading] = useState(true);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  // Verify token on component mount
  useEffect(() => {
    const verifyToken = async () => {
      try {
        const response = await axios.get(`${import.meta.env.VITE_API_URL || 'http://localhost:3001/api'}/kyc/mobile-verification-status/${token}`);
        if (response.data.status === 'pending') {
          setTokenValid(true);
        } else {
          setVerificationStatus('expired');
        }
      } catch (error) {
        console.error('Token verification failed:', error);
        setVerificationStatus('expired');
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      verifyToken();
    } else {
      setLoading(false);
      setVerificationStatus('expired');
    }
  }, [token]);

  const startCamera = useCallback(async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        }
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play();
      }
      
      setStream(mediaStream);
      setIsCapturing(true);
    } catch (error) {
      console.error('Error accessing camera:', error);
      setVerificationStatus('camera-error');
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsCapturing(false);
  }, [stream]);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    canvas.toBlob((blob) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCapturedImage(reader.result);
        stopCamera();
        submitVerification(blob);
      };
      reader.readAsDataURL(blob);
    }, 'image/jpeg', 0.8);
  }, [stopCamera]);

  const submitVerification = async (imageBlob) => {
    setVerificationStatus('processing');
    
    try {
      const formData = new FormData();
      formData.append('faceImage', imageBlob, 'face-verification.jpg');
      
      await axios.post(
        `${import.meta.env.VITE_API_URL || 'http://localhost:3001/api'}/kyc/mobile-face-verification/${token}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      
      setVerificationStatus('success');
    } catch (error) {
      console.error('Verification submission failed:', error);
      setVerificationStatus('failed');
    }
  };

  const retryCapture = () => {
    setCapturedImage(null);
    setVerificationStatus('idle');
    startCamera();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Verifying access...</p>
        </div>
      </div>
    );
  }

  if (!tokenValid || verificationStatus === 'expired') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Invalid or Expired Link</h1>
          <p className="text-gray-600 mb-4">
            This verification link is invalid or has expired. Please return to your computer and generate a new QR code.
          </p>
        </div>
      </div>
    );
  }

  if (verificationStatus === 'success') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          {capturedImage && (
            <div className="mb-6">
              <img 
                src={capturedImage} 
                alt="Captured for verification" 
                className="w-32 h-32 rounded-full mx-auto object-cover border-4 border-green-500"
              />
            </div>
          )}
          <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Verification Complete!</h1>
          <p className="text-gray-600 mb-4">
            Your face verification has been submitted successfully. You can now return to your computer to continue.
          </p>
          <p className="text-sm text-gray-500">
            You can safely close this window.
          </p>
        </div>
      </div>
    );
  }

  if (verificationStatus === 'failed') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Verification Failed</h1>
          <p className="text-gray-600 mb-4">
            There was an error submitting your verification. Please try again.
          </p>
          <button
            onClick={retryCapture}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md font-medium"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (verificationStatus === 'processing') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          {capturedImage && (
            <div className="mb-6">
              <img 
                src={capturedImage} 
                alt="Captured for verification" 
                className="w-32 h-32 rounded-full mx-auto object-cover"
              />
            </div>
          )}
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Processing Verification</h1>
          <p className="text-gray-600">
            Please wait while we process your face verification...
          </p>
        </div>
      </div>
    );
  }

  if (verificationStatus === 'camera-error') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          <AlertCircle className="h-16 w-16 text-orange-500 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Camera Access Required</h1>
          <p className="text-gray-600 mb-4">
            Please allow camera access to complete face verification.
          </p>
          <button
            onClick={() => {
              setVerificationStatus('idle');
              startCamera();
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md font-medium"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-md mx-auto p-4">
        <div className="text-center mb-6 pt-8">
          <Smartphone className="h-12 w-12 text-blue-600 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Face Verification</h1>
          <p className="text-gray-600">
            Complete your identity verification using your mobile device
          </p>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          {!isCapturing ? (
            <div className="text-center">
              <div className="bg-blue-50 rounded-lg p-6 mb-6">
                <AlertCircle className="h-8 w-8 text-blue-500 mx-auto mb-4" />
                <h4 className="font-medium text-gray-900 mb-2">Before you start:</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• Ensure you're in a well-lit area</li>
                  <li>• Remove glasses or face coverings</li>
                  <li>• Look directly at the camera</li>
                  <li>• Keep your face centered in the frame</li>
                </ul>
              </div>
              <button
                onClick={startCamera}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-md font-medium w-full"
              >
                <Camera className="h-5 w-5 inline mr-2" />
                Start Camera
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative bg-black rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  className="w-full h-64 object-cover"
                  autoPlay
                  muted
                  playsInline
                />
                <div className="absolute inset-0 border-4 border-blue-500 rounded-lg pointer-events-none">
                  <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
                    <div className="w-40 h-52 border-2 border-white rounded-full opacity-50"></div>
                  </div>
                </div>
              </div>
              
              <div className="flex space-x-4">
                <button
                  onClick={stopCamera}
                  className="flex-1 bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md"
                >
                  Cancel
                </button>
                <button
                  onClick={capturePhoto}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md font-medium"
                >
                  Capture Photo
                </button>
              </div>
            </div>
          )}
        </div>

        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
};

export default MobileFaceVerification;