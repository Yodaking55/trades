const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Quote = require('../models/Quote');
const Wallet = require('../models/Wallet');
const Order = require('../models/Order');
const Trade = require('../models/Trade');
const Transaction = require('../models/Transaction');
require('dotenv').config();

// Sample quotes data for trading
const quotesData = [
  {
    symbol: 'STEVE001',
    text: 'The only way to do great work is to love what you do.',
    author: 'Steve Jobs',
    category: 'motivation',
    currentPrice: 52.80,
    change24h: 5.2,
    volume24h: 1234567,
    high24h: 55.20,
    low24h: 49.10,
    marketCap: 52800000,
    circulatingSupply: 1000000,
    popularity: 95,
    isActive: true,
    tags: ['work', 'passion', 'success']
  },
  {
    symbol: 'STEVE002',
    text: 'Innovation distinguishes between a leader and a follower.',
    author: 'Steve Jobs',
    category: 'innovation',
    currentPrice: 41.20,
    change24h: -2.1,
    volume24h: 987654,
    high24h: 43.50,
    low24h: 40.80,
    marketCap: 41200000,
    circulatingSupply: 1000000,
    popularity: 88,
    isActive: true,
    tags: ['innovation', 'leadership', 'difference']
  },
  {
    symbol: 'ELON001',
    text: 'When something is important enough, you do it even if the odds are not in your favor.',
    author: 'Elon Musk',
    category: 'motivation',
    currentPrice: 78.45,
    change24h: 12.8,
    volume24h: 2345678,
    high24h: 79.20,
    low24h: 65.30,
    marketCap: 78450000,
    circulatingSupply: 1000000,
    popularity: 92,
    isActive: true,
    tags: ['determination', 'importance', 'perseverance']
  },
  {
    symbol: 'BEZOS001',
    text: 'I knew that if I failed I wouldn\'t regret that, but I knew the one thing I might regret is not trying.',
    author: 'Jeff Bezos',
    category: 'business',
    currentPrice: 63.25,
    change24h: 3.7,
    volume24h: 1567890,
    high24h: 64.80,
    low24h: 59.90,
    marketCap: 63250000,
    circulatingSupply: 1000000,
    popularity: 85,
    isActive: true,
    tags: ['risk', 'regret', 'trying']
  },
  {
    symbol: 'GATES001',
    text: 'Your most unhappy customers are your greatest source of learning.',
    author: 'Bill Gates',
    category: 'business',
    currentPrice: 35.60,
    change24h: -1.4,
    volume24h: 876543,
    high24h: 37.20,
    low24h: 35.10,
    marketCap: 35600000,
    circulatingSupply: 1000000,
    popularity: 82,
    isActive: true,
    tags: ['customers', 'learning', 'feedback']
  },
  {
    symbol: 'TRUMP001',
    text: 'As long as you\'re going to be thinking anyway, think big.',
    author: 'Donald Trump',
    category: 'motivation',
    currentPrice: 29.85,
    change24h: 7.3,
    volume24h: 1123456,
    high24h: 30.20,
    low24h: 27.50,
    marketCap: 29850000,
    circulatingSupply: 1000000,
    popularity: 75,
    isActive: true,
    tags: ['thinking', 'ambition', 'scale']
  },
  {
    symbol: 'WARREN001',
    text: 'Rule No. 1: Never lose money. Rule No. 2: Never forget rule No. 1.',
    author: 'Warren Buffett',
    category: 'business',
    currentPrice: 95.40,
    change24h: 2.8,
    volume24h: 3456789,
    high24h: 97.20,
    low24h: 92.80,
    marketCap: 95400000,
    circulatingSupply: 1000000,
    popularity: 98,
    isActive: true,
    tags: ['investing', 'money', 'rules']
  },
  {
    symbol: 'OPRAH001',
    text: 'The biggest adventure you can take is to live the life of your dreams.',
    author: 'Oprah Winfrey',
    category: 'motivation',
    currentPrice: 44.70,
    change24h: 5.9,
    volume24h: 1345678,
    high24h: 46.20,
    low24h: 41.80,
    marketCap: 44700000,
    circulatingSupply: 1000000,
    popularity: 89,
    isActive: true,
    tags: ['adventure', 'dreams', 'life']
  },
  {
    symbol: 'DISNEY001',
    text: 'All our dreams can come true, if we have the courage to pursue them.',
    author: 'Walt Disney',
    category: 'motivation',
    currentPrice: 58.15,
    change24h: 4.2,
    volume24h: 1789012,
    high24h: 59.80,
    low24h: 55.90,
    marketCap: 58150000,
    circulatingSupply: 1000000,
    popularity: 91,
    isActive: true,
    tags: ['dreams', 'courage', 'pursuit']
  },
  {
    symbol: 'TESLA001',
    text: 'Failure is an option here. If things are not failing, you are not innovating enough.',
    author: 'Elon Musk',
    category: 'innovation',
    currentPrice: 67.30,
    change24h: -0.8,
    volume24h: 2234567,
    high24h: 68.90,
    low24h: 66.20,
    marketCap: 67300000,
    circulatingSupply: 1000000,
    popularity: 94,
    isActive: true,
    tags: ['failure', 'innovation', 'risk']
  }
];

// Cryptocurrency symbols for demo trading
const cryptoSymbols = [
  {
    symbol: 'BTC/USDT',
    text: 'Bitcoin - Digital Gold',
    author: 'Satoshi Nakamoto',
    category: 'innovation',
    currentPrice: 65000.00,
    change24h: 3.2,
    volume24h: 28500000000,
    high24h: 67200.00,
    low24h: 62800.00,
    marketCap: 1280000000000,
    circulatingSupply: 19700000,
    popularity: 100,
    isActive: true,
    tags: ['bitcoin', 'crypto', 'digital-gold']
  },
  {
    symbol: 'ETH/USDT',
    text: 'Ethereum - World Computer',
    author: 'Vitalik Buterin',
    category: 'innovation',
    currentPrice: 3500.00,
    change24h: 2.8,
    volume24h: 15200000000,
    high24h: 3650.00,
    low24h: 3380.00,
    marketCap: 420000000000,
    circulatingSupply: 120000000,
    popularity: 95,
    isActive: true,
    tags: ['ethereum', 'smart-contracts', 'defi']
  },
  {
    symbol: 'BNB/USDT',
    text: 'Binance Coin - Exchange Token',
    author: 'Changpeng Zhao',
    category: 'innovation',
    currentPrice: 400.00,
    change24h: 1.5,
    volume24h: 2100000000,
    high24h: 410.00,
    low24h: 390.00,
    marketCap: 60000000000,
    circulatingSupply: 150000000,
    popularity: 85,
    isActive: true,
    tags: ['binance', 'exchange', 'utility']
  }
];

// Demo users for testing
const usersData = [
  {
    email: 'demo@quotetrader.com',
    username: 'demo',
    firstName: 'Demo',
    lastName: 'User',
    password: 'password123',
    role: 'user',
    isVerified: true,
    isActive: true,
    preferences: {
      theme: 'dark',
      currency: 'USD',
      language: 'en',
      notifications: {
        email: true,
        push: true,
        sms: false
      }
    }
  },
  {
    email: 'trader@quotetrader.com',
    username: 'trader',
    firstName: 'Pro',
    lastName: 'Trader',
    password: 'password123',
    role: 'user',
    isVerified: true,
    isActive: true,
    preferences: {
      theme: 'light',
      currency: 'USD',
      language: 'en',
      notifications: {
        email: true,
        push: true,
        sms: true
      }
    }
  },
  {
    email: 'admin@quotetrader.com',
    username: 'admin',
    firstName: 'Admin',
    lastName: 'User',
    password: 'admin123',
    role: 'admin',
    isVerified: true,
    isActive: true,
    preferences: {
      theme: 'dark',
      currency: 'USD',
      language: 'en',
      notifications: {
        email: true,
        push: true,
        sms: true
      }
    }
  }
];

async function connectToDatabase() {
  try {
    console.log('🔄 Connecting to MongoDB Atlas...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB Atlas successfully!');
    return true;
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    return false;
  }
}

async function clearDatabase() {
  try {
    console.log('🧹 Clearing existing data...');
    await Promise.all([
      User.deleteMany({}),
      Quote.deleteMany({}),
      Wallet.deleteMany({}),
      Order.deleteMany({}),
      Trade.deleteMany({}),
      Transaction.deleteMany({})
    ]);
    console.log('✅ Database cleared successfully!');
  } catch (error) {
    console.error('❌ Error clearing database:', error);
    throw error;
  }
}

async function seedUsers() {
  try {
    console.log('👥 Seeding users...');
    const users = [];
    
    for (const userData of usersData) {
      const hashedPassword = await bcrypt.hash(userData.password, 10);
      const user = new User({
        ...userData,
        password: hashedPassword
      });
      users.push(user);
    }
    
    await User.insertMany(users);
    console.log(`✅ Created ${users.length} users`);
    return users;
  } catch (error) {
    console.error('❌ Error seeding users:', error);
    throw error;
  }
}

async function seedQuotes() {
  try {
    console.log('💬 Seeding quotes...');
    const allQuotes = [...quotesData, ...cryptoSymbols];
    const savedQuotes = await Quote.insertMany(allQuotes);
    console.log(`✅ Created ${savedQuotes.length} quotes`);
    return savedQuotes; // Return saved quotes with _id fields
  } catch (error) {
    console.error('❌ Error seeding quotes:', error);
    throw error;
  }
}

async function seedWallets(users) {
  try {
    console.log('💰 Seeding wallets...');
    const wallets = [];
    
    for (const user of users) {
      // Create demo wallet with $100,000
      const demoWallet = new Wallet({
        userId: user._id,
        type: 'demo',
        balances: {
          USD: 100000,
          BTC: 0,
          ETH: 0,
          USDT: 0,
          USDC: 0
        },
        lockedBalances: {
          USD: 0,
          BTC: 0,
          ETH: 0,
          USDT: 0,
          USDC: 0
        },
        totalDeposited: 100000,
        totalWithdrawn: 0,
        totalTradingVolume: 0,
        isActive: true
      });
      
      // Create real wallet (empty)
      const realWallet = new Wallet({
        userId: user._id,
        type: 'real',
        balances: {
          USD: 0,
          BTC: 0,
          ETH: 0,
          USDT: 0,
          USDC: 0
        },
        lockedBalances: {
          USD: 0,
          BTC: 0,
          ETH: 0,
          USDT: 0,
          USDC: 0
        },
        totalDeposited: 0,
        totalWithdrawn: 0,
        totalTradingVolume: 0,
        isActive: true,
        addresses: {
          ethereum: `0x${Math.random().toString(16).substr(2, 40)}`,
          polygon: `0x${Math.random().toString(16).substr(2, 40)}`,
          bsc: `0x${Math.random().toString(16).substr(2, 40)}`
        }
      });
      
      wallets.push(demoWallet, realWallet);
    }
    
    await Wallet.insertMany(wallets);
    console.log(`✅ Created ${wallets.length} wallets`);
    return wallets;
  } catch (error) {
    console.error('❌ Error seeding wallets:', error);
    throw error;
  }
}

async function seedTransactions(users, wallets) {
  try {
    console.log('🔄 Seeding transactions...');
    const transactions = [];
    
    for (const user of users) {
      const demoWallet = wallets.find(w => w.userId.toString() === user._id.toString() && w.type === 'demo');
      
      if (demoWallet) {
        // Create initial demo deposit transaction
        const transaction = new Transaction({
          walletId: demoWallet._id,
          userId: user._id,
          type: 'deposit',
          amount: 100000,
        netAmount: 100000,
          asset: 'USD',
          status: 'completed',
          method: 'demo_credit',
          description: 'Initial demo wallet funding',
          metadata: {
            walletType: 'demo',
            initial: true
          }
        });
        transactions.push(transaction);
      }
    }
    
    await Transaction.insertMany(transactions);
    console.log(`✅ Created ${transactions.length} transactions`);
    return transactions;
  } catch (error) {
    console.error('❌ Error seeding transactions:', error);
    throw error;
  }
}

async function seedDemoOrders(users, quotes, wallets) {
  try {
    console.log('📋 Seeding demo orders...');
    const orders = [];
    
    // Create some demo orders for each user
    for (const user of users.slice(0, 2)) { // Only for demo and trader users
      const demoWallet = wallets.find(w => w.userId.toString() === user._id.toString() && w.type === 'demo');
      if (!demoWallet) continue;
      
      // Create 3-5 orders per user
      const orderCount = Math.floor(Math.random() * 3) + 3;
      
      for (let i = 0; i < orderCount; i++) {
        const quote = quotes[Math.floor(Math.random() * quotes.length)];
        const side = Math.random() > 0.5 ? 'buy' : 'sell';
        const quantity = Math.floor(Math.random() * 100) + 10;
        const price = quote.currentPrice * (0.95 + Math.random() * 0.1); // ±5% of current price
        
        // Ensure quote has _id field
        if (!quote || !quote._id) {
          console.warn(`Skipping order creation - quote missing _id:`, quote);
          continue;
        }
        
        const order = new Order({
          userId: user._id,
          quoteId: quote._id,
          type: Math.random() > 0.7 ? 'limit' : 'market',
          side,
          quantity,
          price,
          remainingQuantity: quantity,
          status: ['pending', 'filled', 'cancelled'][Math.floor(Math.random() * 3)],
          tradingMode: ['spot', 'futures', 'binary'][Math.floor(Math.random() * 3)],
          leverage: Math.random() > 0.7 ? Math.floor(Math.random() * 10) + 1 : 1,
          fees: {
            trading: price * quantity * 0.001, // 0.1% trading fee
            funding: 0,
            total: price * quantity * 0.001
          },
          source: 'web'
        });
        
        orders.push(order);
      }
    }
    
    await Order.insertMany(orders);
    console.log(`✅ Created ${orders.length} demo orders`);
    return orders;
  } catch (error) {
    console.error('❌ Error seeding demo orders:', error);
    throw error;
  }
}

async function seedDatabase() {
  const startTime = Date.now();
  
  try {
    console.log('🚀 Starting database seeding...\n');
    
    // Connect to database
    const connected = await connectToDatabase();
    if (!connected) {
      throw new Error('Failed to connect to database');
    }
    
    // Clear existing data
    await clearDatabase();
    
    // Seed data in order
    const users = await seedUsers();
    const quotes = await seedQuotes();
    const wallets = await seedWallets(users);
    const transactions = await seedTransactions(users, wallets);
    const orders = await seedDemoOrders(users, quotes, wallets);
    
    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;
    
    console.log('\n🎉 Database seeding completed successfully!');
    console.log('📊 Summary:');
    console.log(`   👥 Users: ${users.length}`);
    console.log(`   💬 Quotes: ${quotes.length}`);
    console.log(`   💰 Wallets: ${wallets.length}`);
    console.log(`   🔄 Transactions: ${transactions.length}`);
    console.log(`   📋 Orders: ${orders.length}`);
    console.log(`   ⏱️  Duration: ${duration}s`);
    
    // Close connection
    await mongoose.connection.close();
    console.log('\n✅ Database connection closed');
    
  } catch (error) {
    console.error('\n❌ Database seeding failed:', error);
    process.exit(1);
  }
}

// Run seeding if called directly
if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase, connectToDatabase };