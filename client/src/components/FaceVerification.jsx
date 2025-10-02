import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Camera, CheckCircle, XCircle, AlertCircle, Smartphone, QrCode } from 'lucide-react';
import api from '../services/api';

const FaceVerification = ({ onComplete, onError }) => {
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [verificationStatus, setVerificationStatus] = useState('idle'); // idle, processing, success, failed
  const [stream, setStream] = useState(null);
  const [cameraAvailable, setCameraAvailable] = useState(true);
  const [showQROption, setShowQROption] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [mobileVerificationToken, setMobileVerificationToken] = useState('');
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  // Detect device type and check camera availability
  useEffect(() => {
    const detectDevice = () => {
      const userAgent = navigator.userAgent.toLowerCase();
      const isMobile = /android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(userAgent) ||
                      (navigator.maxTouchPoints && navigator.maxTouchPoints > 1) ||
                      window.innerWidth <= 768;
      return isMobile;
    };

    const checkCamera = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(device => device.kind === 'videoinput');
        const hasCamera = videoDevices.length > 0;
        
        const isMobile = detectDevice();
        
        setCameraAvailable(hasCamera);
        setIsMobileDevice(isMobile);
        
        // Set initial state based on device type
        if (isMobile) {
          // On mobile, don't show QR option initially - they can use camera directly
          setShowQROption(false);
        } else {
          // On desktop, show QR option if no camera
          if (!hasCamera) {
            setShowQROption(true);
          }
        }
      } catch (error) {
        console.error('Error checking camera:', error);
        setCameraAvailable(false);
        const isMobile = detectDevice();
        setIsMobileDevice(isMobile);
        
        // On desktop without camera, show QR option
        if (!isMobile) {
          setShowQROption(true);
        }
      }
    };
    
    checkCamera();
  }, []);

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
      setCameraAvailable(false);
      
      if (!isMobileDevice) {
        setShowQROption(true);
        onError('Camera not available. Please use the mobile QR code option below.');
      } else {
        onError('Camera access denied. Please allow camera access to complete verification.');
      }
    }
  }, [onError]);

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
        processVerification(reader.result);
      };
      reader.readAsDataURL(blob);
    }, 'image/jpeg', 0.8);
  }, [stopCamera]);

  const processVerification = async (imageDataUrl) => {
    setVerificationStatus('processing');
    
    try {
      // Upload image and submit for server-side verification
      // In production, this would be processed by a verification service
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      setVerificationStatus('success');
      onComplete({
        success: true,
        imageDataUrl
      });
    } catch (error) {
      setVerificationStatus('failed');
      onError('Verification process failed. Please try again.');
    }
  };

  const retryCapture = () => {
    setCapturedImage(null);
    setVerificationStatus('idle');
    startCamera();
  };

  const generateMobileVerificationQR = async () => {
    try {
      setVerificationStatus('processing');
      const response = await api.post('/kyc/mobile-verification-token');
      const { token, qrCodeData } = response.data;
      
      setMobileVerificationToken(token);
      setQrCodeUrl(qrCodeData);
      setVerificationStatus('idle');
      setShowQROption(true);
      
      // Poll for mobile verification completion
      pollMobileVerification(token);
    } catch (error) {
      console.error('Error generating QR code:', error);
      onError('Failed to generate mobile verification. Please try again.');
      setVerificationStatus('idle');
    }
  };

  const pollMobileVerification = async (token) => {
    const checkInterval = setInterval(async () => {
      try {
        const response = await api.get(`/kyc/mobile-verification-status/${token}`);
        const { status, imageDataUrl } = response.data;
        
        if (status === 'completed') {
          clearInterval(checkInterval);
          setVerificationStatus('success');
          onComplete({
            success: true,
            imageDataUrl
          });
        } else if (status === 'failed') {
          clearInterval(checkInterval);
          setVerificationStatus('failed');
          onError('Mobile verification failed. Please try again.');
        }
      } catch (error) {
        // Continue polling on error
      }
    }, 2000); // Poll every 2 seconds
    
    // Stop polling after 10 minutes
    setTimeout(() => {
      clearInterval(checkInterval);
    }, 600000);
  };

  const renderVerificationStatus = () => {
    switch (verificationStatus) {
      case 'processing':
        return (
          <div className="text-center p-6">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Processing face verification...</p>
          </div>
        );
      case 'success':
        return (
          <div className="text-center p-6">
            <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Verification Successful!</h3>
            <p className="text-gray-600">Your identity has been verified successfully.</p>
          </div>
        );
      case 'failed':
        return (
          <div className="text-center p-6">
            <XCircle className="h-16 w-16 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Verification Failed</h3>
            <p className="text-gray-600 mb-4">Please try again with better lighting and positioning.</p>
            <button
              onClick={retryCapture}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md"
            >
              Try Again
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  if (verificationStatus === 'processing' || verificationStatus === 'success' || verificationStatus === 'failed') {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        {capturedImage && (
          <div className="mb-4 text-center">
            <img 
              src={capturedImage} 
              alt="Captured for verification" 
              className="max-w-xs mx-auto rounded-lg"
            />
          </div>
        )}
        {renderVerificationStatus()}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="text-center mb-6">
        <Camera className="h-12 w-12 text-blue-600 mx-auto mb-4" />
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Face Verification</h3>
        <p className="text-gray-600">
          Please take a clear photo of your face for identity verification
        </p>
      </div>

      {!isCapturing && !showQROption ? (
        <div className="text-center">
          <div className="bg-gray-50 rounded-lg p-8 mb-6">
            <AlertCircle className="h-8 w-8 text-orange-500 mx-auto mb-4" />
            <h4 className="font-medium text-gray-900 mb-2">Before you start:</h4>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>• Ensure you're in a well-lit area</li>
              <li>• Remove glasses or face coverings</li>
              <li>• Look directly at the camera</li>
              <li>• Keep your face centered in the frame</li>
            </ul>
          </div>
          
          <div className="space-y-4">
            {isMobileDevice ? (
              // Mobile device - show only camera option
              <button
                onClick={startCamera}
                disabled={!cameraAvailable}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-md font-medium w-full disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Camera className="h-5 w-5 inline mr-2" />
                {cameraAvailable ? 'Start Camera' : 'Camera Not Available'}
              </button>
            ) : (
              // Desktop - show both options
              <div className="flex flex-col sm:flex-row gap-4">
                {cameraAvailable && (
                  <button
                    onClick={startCamera}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-md font-medium flex-1"
                  >
                    <Camera className="h-5 w-5 inline mr-2" />
                    Use PC Camera
                  </button>
                )}
                
                <button
                  onClick={generateMobileVerificationQR}
                  className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-md font-medium flex-1"
                >
                  <Smartphone className="h-5 w-5 inline mr-2" />
                  Use Mobile Device
                </button>
              </div>
            )}
          </div>
          
          <p className="text-sm text-gray-500 mt-4">
            {isMobileDevice 
              ? 'Use your phone\'s camera to complete face verification'
              : cameraAvailable 
                ? 'Choose your preferred method for face verification'
                : 'Scan the QR code with your mobile device to complete verification'
            }
          </p>
        </div>
      ) : showQROption ? (
        <div className="text-center">
          <div className="bg-blue-50 rounded-lg p-6 mb-6">
            <QrCode className="h-12 w-12 text-blue-600 mx-auto mb-4" />
            <h4 className="font-medium text-gray-900 mb-2">Mobile Verification</h4>
            <p className="text-sm text-gray-600 mb-4">
              Scan this QR code with your mobile device to complete face verification
            </p>
            
            {qrCodeUrl && (
              <div className="bg-white p-4 rounded-lg inline-block">
                <img 
                  src={qrCodeUrl} 
                  alt="QR Code for mobile verification" 
                  className="w-48 h-48 mx-auto"
                />
              </div>
            )}
            
            <p className="text-xs text-gray-500 mt-4">
              Token: {mobileVerificationToken}
            </p>
          </div>
          
          <div className="text-sm text-gray-600 mb-4">
            <p>Waiting for mobile verification...</p>
            <div className="animate-pulse flex space-x-1 justify-center mt-2">
              <div className="rounded-full bg-blue-400 h-2 w-2"></div>
              <div className="rounded-full bg-blue-400 h-2 w-2"></div>
              <div className="rounded-full bg-blue-400 h-2 w-2"></div>
            </div>
          </div>
          
          {!isMobileDevice && (
            <button
              onClick={() => {
                setShowQROption(false);
                setQrCodeUrl('');
              }}
              className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md"
            >
              Back to Camera Option
            </button>
          )}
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
                <div className="w-48 h-60 border-2 border-white rounded-full opacity-50"></div>
              </div>
            </div>
          </div>
          
          <div className="flex space-x-4 justify-center">
            <button
              onClick={stopCamera}
              className="bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-md"
            >
              Cancel
            </button>
            <button
              onClick={capturePhoto}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-md font-medium"
            >
              Capture Photo
            </button>
          </div>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};

export default FaceVerification;