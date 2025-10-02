import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { toast } from 'sonner';
import { useWallet } from '../contexts/WalletContext';

export default function AITrading({ quote, wallet, onOrderPlaced }) {
  const [plans, setPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [investments, setInvestments] = useState([]);
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const { refreshWallet } = useWallet();

  // Fetch AI trading plans on component mount
  useEffect(() => {
    fetchPlans();
    fetchInvestments();
  }, []);

  const fetchPlans = async () => {
    try {
      const response = await api.get('/ai-trading/plans');
      setPlans(response.data.plans || []);
    } catch (error) {
      console.error('Failed to fetch AI trading plans:', error);
      toast.error('Failed to load AI trading plans');
    }
  };

  const fetchInvestments = async () => {
    try {
      const response = await api.get('/ai-trading/investments');
      setInvestments(response.data.investments || []);
    } catch (error) {
      console.error('Failed to fetch investments:', error);
    }
  };

  const handlePlanSelect = (plan) => {
    setSelectedPlan(plan);
    setAmount(plan.hostingAmount.minimum.toString());
    setShowCreateForm(true);
  };

  const handleCreateInvestment = async () => {
    if (!selectedPlan || !amount) {
      toast.error('Please select a plan and enter an amount');
      return;
    }

    const investmentAmount = parseFloat(amount);
    if (investmentAmount < selectedPlan.minAmount || investmentAmount > selectedPlan.maxAmount) {
      toast.error(`Amount must be between $${selectedPlan.minAmount.toLocaleString()} and $${selectedPlan.maxAmount.toLocaleString()}`);
      return;
    }

    if (investmentAmount < selectedPlan.hostingAmount.minimum) {
      toast.error(`Minimum hosting amount is $${selectedPlan.hostingAmount.minimum.toLocaleString()}`);
      return;
    }

    try {
      setIsLoading(true);
      const response = await api.post('/ai-trading/invest', {
        planId: selectedPlan._id,
        amount: investmentAmount,
        walletType: wallet?.type || 'real' // Uses passed wallet prop, already proper
      });

      toast.success('AI investment created successfully!');
      await refreshWallet();
      fetchInvestments();
      setShowCreateForm(false);
      setSelectedPlan(null);
      setAmount('');
      onOrderPlaced?.(response.data);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create AI investment');
    } finally {
      setIsLoading(false);
    }
  };

  const getCoinTypeIcon = (symbol, color) => (
    <div 
      className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold"
      style={{ backgroundColor: color }}
    >
      {symbol.charAt(0)}
    </div>
  );

  if (showCreateForm && selectedPlan) {
    return (
      <div className="bg-gray-900 text-white p-6 rounded-lg">
        <div className="flex items-center justify-between mb-6">
          <button 
            onClick={() => setShowCreateForm(false)}
            className="text-gray-400 hover:text-white"
          >
            ← Back
          </button>
          <h3 className="text-xl font-bold">{selectedPlan.duration} Days</h3>
          <div></div>
        </div>

        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <span className="text-gray-400">Hosting Cycle:</span>
            <span className="text-white font-medium">{selectedPlan.duration} Days</span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-gray-400">Amount:</span>
            <span className="text-white font-medium">
              ${selectedPlan.minAmount.toLocaleString()}-${selectedPlan.maxAmount.toLocaleString()}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-gray-400">Daily Income:</span>
            <span className="text-white font-medium">
              {selectedPlan.dailyIncomeMin}%-{selectedPlan.dailyIncomeMax}%
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-gray-400">Arbitrage Coin Types</span>
            <div className="flex space-x-2">
              {selectedPlan.arbitrageCoinTypes.map((coin, index) => (
                <div key={index}>
                  {getCoinTypeIcon(coin.symbol, coin.color)}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-gray-400">Hosting Amount</span>
              <span className="text-gray-400">Max</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">
                Minimum${selectedPlan.hostingAmount.minimum.toLocaleString()}
              </span>
            </div>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min={selectedPlan.hostingAmount.minimum}
              max={selectedPlan.maxAmount}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 text-white text-right focus:border-purple-500 focus:outline-none"
              placeholder="Enter amount"
            />
          </div>

          <button
            onClick={handleCreateInvestment}
            disabled={isLoading}
            className="w-full bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-medium py-4 px-6 rounded-lg transition-all duration-200 disabled:opacity-50"
          >
            {isLoading ? 'Creating...' : 'Create'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-900 text-white p-6 rounded-lg">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
          <h2 className="text-xl font-bold">Intelligent AI Trading</h2>
        </div>
        <div className="bg-purple-600 text-white px-3 py-1 rounded-full text-sm">
          6003Brd
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 mb-6">
        <div className="flex justify-between items-center text-sm">
          <span>Total Planned Amount</span>
          <span>Cumulative Profit</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-2xl font-bold">$0</span>
          <span className="text-2xl font-bold">$0</span>
        </div>
      </div>

      <div className="space-y-3">
        {plans.map((plan, index) => (
          <div 
            key={plan._id} 
            className="bg-gray-800 hover:bg-gray-700 rounded-lg p-4 cursor-pointer transition-all duration-200"
            onClick={() => handlePlanSelect(plan)}
          >
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium">{plan.duration}Days</span>
                  <span className="text-gray-400 text-sm">Daily Income:</span>
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-gray-400 text-sm">Amount:</span>
                  <span className="text-gray-400 text-sm">
                    {plan.dailyIncomeMin}%-{plan.dailyIncomeMax}%
                  </span>
                </div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm">
                    ${plan.minAmount.toLocaleString()}-${plan.maxAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex space-x-1">
                    {plan.arbitrageCoinTypes.map((coin, idx) => (
                      <div key={idx}>
                        {getCoinTypeIcon(coin.symbol, coin.color)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="text-right ml-4">
                <span className="text-xl font-bold">→</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {investments.length > 0 && (
        <div className="mt-8">
          <h3 className="text-lg font-semibold mb-4">Your AI Investments</h3>
          <div className="space-y-3">
            {investments.map((investment) => (
              <div key={investment._id} className="bg-gray-800 rounded-lg p-4">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-medium">{investment.planId?.name}</p>
                    <p className="text-sm text-gray-400">
                      ${investment.amount.toLocaleString()} • {investment.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-green-400 font-medium">
                      +${investment.totalProfit.toFixed(2)}
                    </p>
                    <p className="text-sm text-gray-400">
                      {investment.totalReturnPercentage.toFixed(2)}%
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 text-xs text-gray-500 text-center">
        <p>Activate Windows</p>
        <p>Go to Settings to activate Windows</p>
      </div>
    </div>
  );
}