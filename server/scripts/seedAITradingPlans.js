const mongoose = require('mongoose');
require('dotenv').config();

// Import models
const AITradingPlan = require('../src/models/AITradingPlan');

const aiTradingPlans = [
  {
    name: "1 Day AI Trading",
    duration: 1,
    minAmount: 2000,
    maxAmount: 18000,
    dailyIncomeMin: 0.65,
    dailyIncomeMax: 0.80,
    arbitrageCoinTypes: [
      { symbol: "BTC", color: "#f7931a" }
    ],
    hostingAmount: {
      minimum: 2000
    },
    description: "High-frequency AI trading with daily returns. Perfect for short-term investments.",
    riskLevel: "low"
  },
  {
    name: "5 Days AI Trading",
    duration: 5,
    minAmount: 18000,
    maxAmount: 50000,
    dailyIncomeMin: 0.80,
    dailyIncomeMax: 1.00,
    arbitrageCoinTypes: [
      { symbol: "BTC", color: "#f7931a" },
      { symbol: "ETH", color: "#627eea" }
    ],
    hostingAmount: {
      minimum: 18000
    },
    description: "Enhanced AI strategies for medium-term gains with improved returns.",
    riskLevel: "medium"
  },
  {
    name: "30 Days AI Trading",
    duration: 30,
    minAmount: 50000,
    maxAmount: 100000,
    dailyIncomeMin: 1.00,
    dailyIncomeMax: 1.50,
    arbitrageCoinTypes: [
      { symbol: "BTC", color: "#f7931a" },
      { symbol: "ETH", color: "#627eea" },
      { symbol: "BNB", color: "#f3ba2f" }
    ],
    hostingAmount: {
      minimum: 50000
    },
    description: "Advanced AI algorithms for substantial monthly returns with diversified portfolio.",
    riskLevel: "medium"
  },
  {
    name: "90 Days AI Trading",
    duration: 90,
    minAmount: 100000,
    maxAmount: 300000,
    dailyIncomeMin: 1.50,
    dailyIncomeMax: 2.00,
    arbitrageCoinTypes: [
      { symbol: "BTC", color: "#f7931a" },
      { symbol: "ETH", color: "#627eea" },
      { symbol: "BNB", color: "#f3ba2f" },
      { symbol: "ADA", color: "#0033ad" }
    ],
    hostingAmount: {
      minimum: 100000
    },
    description: "Premium AI trading with maximum diversification and higher returns over 3 months.",
    riskLevel: "high"
  },
  {
    name: "120 Days AI Trading",
    duration: 120,
    minAmount: 300000,
    maxAmount: 900000,
    dailyIncomeMin: 2.00,
    dailyIncomeMax: 3.50,
    arbitrageCoinTypes: [
      { symbol: "BTC", color: "#f7931a" },
      { symbol: "ETH", color: "#627eea" },
      { symbol: "BNB", color: "#f3ba2f" },
      { symbol: "ADA", color: "#0033ad" },
      { symbol: "SOL", color: "#9945ff" }
    ],
    hostingAmount: {
      minimum: 300000
    },
    description: "Elite AI trading program with the highest returns and full cryptocurrency diversification.",
    riskLevel: "high"
  }
];

async function seedAITradingPlans() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas');

    // Check if plans already exist
    const existingPlans = await AITradingPlan.find();
    if (existingPlans.length > 0) {
      console.log('ℹ️ AI Trading plans already exist. Updating existing plans...');
      
      // Delete existing plans to refresh data
      await AITradingPlan.deleteMany({});
      console.log('🗑️ Cleared existing AI Trading plans');
    }

    // Insert new plans
    const createdPlans = await AITradingPlan.insertMany(aiTradingPlans);
    console.log(`✅ Successfully created ${createdPlans.length} AI Trading plans:`);
    
    createdPlans.forEach(plan => {
      console.log(`   - ${plan.name}: ${plan.duration} days, $${plan.minAmount}-$${plan.maxAmount}, ${plan.dailyIncomeMin}%-${plan.dailyIncomeMax}% daily`);
    });

    console.log('\n🎉 AI Trading plans seeding completed successfully!');
    
  } catch (error) {
    console.error('❌ Error seeding AI Trading plans:', error);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
  }
}

// Run the seeding function
if (require.main === module) {
  seedAITradingPlans();
}

module.exports = seedAITradingPlans;