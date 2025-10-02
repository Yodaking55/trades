import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, BookOpen, Shield, TrendingUp, DollarSign, AlertTriangle, Check, Play, X } from 'lucide-react';

const UserOnboarding = ({ isOpen, onClose, onComplete }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState(new Set());
  const [quizAnswers, setQuizAnswers] = useState({});

  const onboardingSteps = [
    {
      id: 'welcome',
      title: 'Welcome to QuoteTrader',
      icon: BookOpen,
      content: {
        title: 'Your Gateway to Quote Trading',
        description: 'QuoteTrader revolutionizes trading by allowing you to trade on inspirational quotes from famous personalities. Experience a unique blend of wisdom and financial opportunity.',
        features: [
          'Demo trading to practice risk-free',
          'Real money trading with verified accounts',
          'AI-powered trading bots',
          'Comprehensive wallet management',
          'Multi-currency support'
        ],
        tips: [
          'Start with demo trading to learn the platform',
          'Complete identity verification for full access',
          'Set up strong security with 2FA',
          'Never invest more than you can afford to lose'
        ]
      }
    },
    {
      id: 'trading_basics',
      title: 'Trading Fundamentals',
      icon: TrendingUp,
      content: {
        title: 'Understanding Quote Trading',
        description: 'Learn the basics of how quote trading works and the different trading modes available.',
        concepts: [
          {
            term: 'Quote Trading',
            definition: 'Trading based on the popularity and sentiment of inspirational quotes from famous personalities.'
          },
          {
            term: 'Spot Trading',
            definition: 'Direct buying and selling of quotes at current market prices with immediate settlement.'
          },
          {
            term: 'Futures Trading',
            definition: 'Trading contracts for future delivery of quotes with leverage options.'
          },
          {
            term: 'Binary Trading',
            definition: 'Predict whether a quote\'s popularity will go up or down within a specific timeframe.'
          },
          {
            term: 'AI Trading',
            definition: 'Automated trading using artificial intelligence to analyze market trends and execute trades.'
          }
        ],
        strategies: [
          'Trend Following: Follow the momentum of popular quotes',
          'Sentiment Analysis: Analyze the emotional impact of quotes',
          'Diversification: Spread trades across different personalities',
          'Risk Management: Use stop-losses and position sizing'
        ]
      }
    },
    {
      id: 'safety_security',
      title: 'Safety & Security',
      icon: Shield,
      content: {
        title: 'Protecting Your Investment',
        description: 'Learn essential safety practices and security measures to protect your account and funds.',
        securityMeasures: [
          {
            title: '2-Factor Authentication (2FA)',
            description: 'Add an extra layer of security to your account',
            importance: 'Critical',
            action: 'Enable in Account Settings'
          },
          {
            title: 'Identity Verification (KYC)',
            description: 'Verify your identity for full platform access',
            importance: 'Required',
            action: 'Complete KYC Process'
          },
          {
            title: 'Strong Password',
            description: 'Use a unique, complex password',
            importance: 'Critical',
            action: 'Update in Security Settings'
          },
          {
            title: 'Withdrawal Whitelist',
            description: 'Restrict withdrawals to verified addresses',
            importance: 'Recommended',
            action: 'Set up in Wallet Settings'
          }
        ],
        riskWarnings: [
          'Trading involves significant risk of loss',
          'Never invest borrowed money or life savings',
          'Past performance does not guarantee future results',
          'Be aware of market volatility and emotional trading',
          'Always use risk management tools like stop-losses'
        ]
      }
    },
    {
      id: 'wallet_finance',
      title: 'Wallet & Finance',
      icon: DollarSign,
      content: {
        title: 'Managing Your Funds',
        description: 'Learn how to deposit, withdraw, and manage your trading capital safely.',
        walletFeatures: [
          {
            feature: 'Multi-Currency Support',
            description: 'Support for USD, BTC, ETH, and other major cryptocurrencies'
          },
          {
            feature: 'Secure Storage',
            description: 'Your funds are stored in secure, segregated accounts'
          },
          {
            feature: 'Instant Deposits',
            description: 'Quick deposits via bank transfer or crypto networks'
          },
          {
            feature: 'Fast Withdrawals',
            description: 'Withdraw your profits quickly and securely'
          }
        ],
        depositMethods: [
          'Bank Transfer (ACH, Wire)',
          'Credit/Debit Card',
          'Cryptocurrency (BTC, ETH, USDT)',
          'E-wallets (PayPal, Skrill)'
        ],
        fees: [
          { type: 'Trading Fee', rate: '0.1% - 0.25%' },
          { type: 'Deposit Fee', rate: 'Free' },
          { type: 'Withdrawal Fee', rate: 'Network Fee Only' },
          { type: 'Inactivity Fee', rate: 'None' }
        ]
      }
    },
    {
      id: 'platform_features',
      title: 'Platform Features',
      icon: Play,
      content: {
        title: 'Explore Platform Capabilities',
        description: 'Discover all the powerful features available to enhance your trading experience.',
        features: [
          {
            category: 'Trading Tools',
            items: [
              'Professional Trading Charts',
              'Real-time Price Feeds',
              'Technical Analysis Indicators',
              'Order Types (Market, Limit, Stop)',
              'Trading History & Analytics'
            ]
          },
          {
            category: 'Account Management',
            items: [
              'Portfolio Dashboard',
              'Performance Analytics',
              'Risk Management Tools',
              'Trading Limits & Controls',
              'Account Statements'
            ]
          },
          {
            category: 'Advanced Features',
            items: [
              'AI Trading Bots',
              'Copy Trading',
              'Social Trading Features',
              'Price Alerts & Notifications',
              'Mobile Trading App'
            ]
          }
        ],
        nextSteps: [
          'Complete identity verification',
          'Set up security features',
          'Make your first deposit',
          'Start with demo trading',
          'Explore advanced features'
        ]
      }
    },
    {
      id: 'quiz',
      title: 'Knowledge Check',
      icon: AlertTriangle,
      content: {
        title: 'Test Your Understanding',
        description: 'Complete this quick quiz to ensure you understand the key concepts.',
        questions: [
          {
            id: 'q1',
            question: 'What should you do before starting real money trading?',
            options: [
              'Jump straight into trading',
              'Practice with demo trading first',
              'Invest all your savings',
              'Skip identity verification'
            ],
            correct: 1,
            explanation: 'Always practice with demo trading to learn the platform before risking real money.'
          },
          {
            id: 'q2',
            question: 'What is the most important security feature to enable?',
            options: [
              'Email notifications',
              'Trading alerts',
              '2-Factor Authentication (2FA)',
              'Dark mode'
            ],
            correct: 2,
            explanation: '2FA adds an essential extra layer of security to protect your account.'
          },
          {
            id: 'q3',
            question: 'How much should you invest when starting?',
            options: [
              'All your savings',
              'Borrowed money',
              'Only what you can afford to lose',
              'Your emergency fund'
            ],
            correct: 2,
            explanation: 'Never invest more than you can afford to lose, as trading involves significant risk.'
          },
          {
            id: 'q4',
            question: 'What is quote trading?',
            options: [
              'Traditional stock trading',
              'Trading based on inspirational quotes',
              'Currency exchange',
              'Commodity trading'
            ],
            correct: 1,
            explanation: 'Quote trading is our unique approach to trading based on the popularity of inspirational quotes.'
          }
        ]
      }
    }
  ];

  const currentStepData = onboardingSteps[currentStep];

  const handleNext = () => {
    if (currentStep < onboardingSteps.length - 1) {
      setCompletedSteps(prev => new Set([...prev, currentStep]));
      setCurrentStep(currentStep + 1);
    } else {
      // Complete onboarding
      handleComplete();
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleStepClick = (stepIndex) => {
    setCurrentStep(stepIndex);
  };

  const handleQuizAnswer = (questionId, selectedOption) => {
    setQuizAnswers(prev => ({
      ...prev,
      [questionId]: selectedOption
    }));
  };

  const handleComplete = () => {
    setCompletedSteps(prev => new Set([...prev, currentStep]));
    if (onComplete) {
      onComplete();
    }
    onClose();
  };

  const getQuizScore = () => {
    if (currentStepData.id !== 'quiz') return 0;
    
    const questions = currentStepData.content.questions;
    let correct = 0;
    
    questions.forEach(question => {
      if (quizAnswers[question.id] === question.correct) {
        correct++;
      }
    });
    
    return Math.round((correct / questions.length) * 100);
  };

  const canProceed = () => {
    if (currentStepData.id === 'quiz') {
      const questions = currentStepData.content.questions;
      const answeredAll = questions.every(q => quizAnswers[q.id] !== undefined);
      return answeredAll && getQuizScore() >= 75; // Need 75% to pass
    }
    return true;
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <currentStepData.icon className="h-8 w-8" />
              <div>
                <h2 className="text-2xl font-bold">{currentStepData.title}</h2>
                <p className="opacity-90">Step {currentStep + 1} of {onboardingSteps.length}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-gray-200 transition-colors"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Progress Steps */}
          <div className="mt-6 flex items-center space-x-2">
            {onboardingSteps.map((step, index) => (
              <div key={step.id} className="flex items-center">
                <button
                  onClick={() => handleStepClick(index)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                    index === currentStep
                      ? 'bg-white text-blue-600'
                      : completedSteps.has(index)
                      ? 'bg-green-500 text-white'
                      : 'bg-blue-800 text-blue-300 hover:bg-blue-700'
                  }`}
                >
                  {completedSteps.has(index) ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    index + 1
                  )}
                </button>
                {index < onboardingSteps.length - 1 && (
                  <div className={`w-4 h-0.5 ${completedSteps.has(index) ? 'bg-green-500' : 'bg-blue-800'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(90vh - 200px)' }}>
          {/* Welcome Step */}
          {currentStepData.id === 'welcome' && (
            <div className="space-y-6">
              <div className="text-center">
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {currentStepData.content.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-lg">
                  {currentStepData.content.description}
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                    Platform Features
                  </h4>
                  <ul className="space-y-2">
                    {currentStepData.content.features.map((feature, index) => (
                      <li key={index} className="flex items-center space-x-2">
                        <Check className="h-5 w-5 text-green-500" />
                        <span className="text-gray-700 dark:text-gray-300">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                    Getting Started Tips
                  </h4>
                  <ul className="space-y-2">
                    {currentStepData.content.tips.map((tip, index) => (
                      <li key={index} className="flex items-start space-x-2">
                        <AlertTriangle className="h-5 w-5 text-yellow-500 mt-0.5" />
                        <span className="text-gray-700 dark:text-gray-300">{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Trading Basics Step */}
          {currentStepData.id === 'trading_basics' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {currentStepData.content.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-lg mb-6">
                  {currentStepData.content.description}
                </p>
              </div>

              <div>
                <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  Key Trading Concepts
                </h4>
                <div className="grid gap-4">
                  {currentStepData.content.concepts.map((concept, index) => (
                    <div key={index} className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
                      <h5 className="font-semibold text-gray-900 dark:text-white mb-2">
                        {concept.term}
                      </h5>
                      <p className="text-gray-600 dark:text-gray-300">
                        {concept.definition}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  Trading Strategies
                </h4>
                <ul className="space-y-2">
                  {currentStepData.content.strategies.map((strategy, index) => (
                    <li key={index} className="flex items-start space-x-2">
                      <TrendingUp className="h-5 w-5 text-blue-500 mt-0.5" />
                      <span className="text-gray-700 dark:text-gray-300">{strategy}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Safety & Security Step */}
          {currentStepData.id === 'safety_security' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {currentStepData.content.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-lg mb-6">
                  {currentStepData.content.description}
                </p>
              </div>

              <div>
                <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                  Essential Security Measures
                </h4>
                <div className="grid gap-4">
                  {currentStepData.content.securityMeasures.map((measure, index) => (
                    <div key={index} className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg">
                      <div className="flex items-center justify-between mb-2">
                        <h5 className="font-semibold text-gray-900 dark:text-white">
                          {measure.title}
                        </h5>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          measure.importance === 'Critical' 
                            ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                            : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
                        }`}>
                          {measure.importance}
                        </span>
                      </div>
                      <p className="text-gray-600 dark:text-gray-300 mb-2">
                        {measure.description}
                      </p>
                      <p className="text-blue-600 dark:text-blue-400 text-sm font-medium">
                        {measure.action}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                <h4 className="text-lg font-semibold text-red-800 dark:text-red-200 mb-3 flex items-center">
                  <AlertTriangle className="h-5 w-5 mr-2" />
                  Important Risk Warnings
                </h4>
                <ul className="space-y-2">
                  {currentStepData.content.riskWarnings.map((warning, index) => (
                    <li key={index} className="text-red-700 dark:text-red-300 flex items-start space-x-2">
                      <span className="w-2 h-2 bg-red-500 rounded-full mt-2"></span>
                      <span>{warning}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Wallet & Finance Step */}
          {currentStepData.id === 'wallet_finance' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {currentStepData.content.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-lg mb-6">
                  {currentStepData.content.description}
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                    Wallet Features
                  </h4>
                  <div className="space-y-3">
                    {currentStepData.content.walletFeatures.map((feature, index) => (
                      <div key={index} className="bg-gray-50 dark:bg-gray-700 p-3 rounded-lg">
                        <h5 className="font-semibold text-gray-900 dark:text-white mb-1">
                          {feature.feature}
                        </h5>
                        <p className="text-gray-600 dark:text-gray-300 text-sm">
                          {feature.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                    Deposit Methods
                  </h4>
                  <ul className="space-y-2 mb-6">
                    {currentStepData.content.depositMethods.map((method, index) => (
                      <li key={index} className="flex items-center space-x-2">
                        <Check className="h-5 w-5 text-green-500" />
                        <span className="text-gray-700 dark:text-gray-300">{method}</span>
                      </li>
                    ))}
                  </ul>

                  <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                    Fee Structure
                  </h4>
                  <div className="space-y-2">
                    {currentStepData.content.fees.map((fee, index) => (
                      <div key={index} className="flex justify-between items-center py-2 border-b border-gray-200 dark:border-gray-600">
                        <span className="text-gray-700 dark:text-gray-300">{fee.type}</span>
                        <span className="font-semibold text-gray-900 dark:text-white">{fee.rate}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Platform Features Step */}
          {currentStepData.id === 'platform_features' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {currentStepData.content.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-lg mb-6">
                  {currentStepData.content.description}
                </p>
              </div>

              <div className="grid gap-6">
                {currentStepData.content.features.map((category, index) => (
                  <div key={index} className="bg-gray-50 dark:bg-gray-700 p-6 rounded-lg">
                    <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                      {category.category}
                    </h4>
                    <ul className="grid md:grid-cols-2 gap-2">
                      {category.items.map((item, itemIndex) => (
                        <li key={itemIndex} className="flex items-center space-x-2">
                          <Check className="h-4 w-4 text-green-500" />
                          <span className="text-gray-700 dark:text-gray-300">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <h4 className="text-lg font-semibold text-blue-800 dark:text-blue-200 mb-3">
                  Your Next Steps
                </h4>
                <ol className="space-y-2">
                  {currentStepData.content.nextSteps.map((step, index) => (
                    <li key={index} className="text-blue-700 dark:text-blue-300 flex items-start space-x-2">
                      <span className="bg-blue-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold mt-0.5">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}

          {/* Quiz Step */}
          {currentStepData.id === 'quiz' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                  {currentStepData.content.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-lg mb-6">
                  {currentStepData.content.description}
                </p>
              </div>

              <div className="space-y-6">
                {currentStepData.content.questions.map((question, index) => (
                  <div key={question.id} className="bg-gray-50 dark:bg-gray-700 p-6 rounded-lg">
                    <h4 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                      Question {index + 1}: {question.question}
                    </h4>
                    
                    <div className="space-y-2 mb-4">
                      {question.options.map((option, optionIndex) => (
                        <label key={optionIndex} className="flex items-center space-x-3 cursor-pointer">
                          <input
                            type="radio"
                            name={question.id}
                            value={optionIndex}
                            checked={quizAnswers[question.id] === optionIndex}
                            onChange={() => handleQuizAnswer(question.id, optionIndex)}
                            className="w-4 h-4 text-blue-600"
                          />
                          <span className="text-gray-700 dark:text-gray-300">{option}</span>
                        </label>
                      ))}
                    </div>

                    {quizAnswers[question.id] !== undefined && (
                      <div className={`p-3 rounded ${
                        quizAnswers[question.id] === question.correct
                          ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                          : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                      }`}>
                        <p className="font-medium">
                          {quizAnswers[question.id] === question.correct ? '✓ Correct!' : '✗ Incorrect'}
                        </p>
                        <p className="text-sm mt-1">{question.explanation}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {Object.keys(quizAnswers).length === currentStepData.content.questions.length && (
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                  <h4 className="text-lg font-semibold text-blue-800 dark:text-blue-200 mb-2">
                    Quiz Score: {getQuizScore()}%
                  </h4>
                  <p className="text-blue-700 dark:text-blue-300">
                    {getQuizScore() >= 75
                      ? '🎉 Excellent! You can proceed to complete your onboarding.'
                      : '📚 You need at least 75% to pass. Please review the materials and try again.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-gray-50 dark:bg-gray-700 px-6 py-4 flex items-center justify-between">
          <button
            onClick={handlePrevious}
            disabled={currentStep === 0}
            className="flex items-center space-x-2 px-4 py-2 text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Previous</span>
          </button>

          <div className="text-sm text-gray-500 dark:text-gray-400">
            {currentStep + 1} of {onboardingSteps.length}
          </div>

          <button
            onClick={handleNext}
            disabled={!canProceed()}
            className="flex items-center space-x-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>{currentStep === onboardingSteps.length - 1 ? 'Complete' : 'Next'}</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default UserOnboarding;