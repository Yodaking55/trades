const mongoose = require('mongoose');
const Quote = require('../models/Quote');

const quotes = [
  {
    symbol: 'ELON001',
    text: 'The future belongs to those who believe in the beauty of their dreams',
    author: 'Elon Musk',
    category: 'inspiration',
    currentPrice: 125.50,
    isActive: true,
    popularity: 95,
    volume24h: 1500000
  },
  {
    symbol: 'GATES001', 
    text: 'Success is a lousy teacher. It seduces smart people into thinking they cannot fail',
    author: 'Bill Gates',
    category: 'business',
    currentPrice: 98.75,
    isActive: true,
    popularity: 88,
    volume24h: 1200000
  },
  {
    symbol: 'BEZOS001',
    text: 'I knew that if I failed I wouldnt regret that, but I knew the one thing I might regret is not trying',
    author: 'Jeff Bezos', 
    category: 'entrepreneurship',
    currentPrice: 156.30,
    isActive: true,
    popularity: 92,
    volume24h: 1800000
  },
  {
    symbol: 'STEVE001',
    text: 'Innovation distinguishes between a leader and a follower',
    author: 'Steve Jobs',
    category: 'innovation',
    currentPrice: 189.40,
    isActive: true,
    popularity: 98,
    volume24h: 2100000
  },
  {
    symbol: 'WARREN001',
    text: 'Risk comes from not knowing what you are doing',
    author: 'Warren Buffett',
    category: 'investing',
    currentPrice: 234.80,
    isActive: true,
    popularity: 96,
    volume24h: 1900000
  },
  {
    symbol: 'BTC/USDT',
    text: 'Bitcoin: A Peer-to-Peer Electronic Cash System',
    author: 'Satoshi Nakamoto',
    category: 'crypto',
    currentPrice: 67890.45,
    isActive: true,
    popularity: 100,
    volume24h: 3500000
  },
  {
    symbol: 'ETH/USDT',
    text: 'The next-generation smart contract and decentralized application platform',
    author: 'Vitalik Buterin',
    category: 'crypto',
    currentPrice: 3456.78,
    isActive: true,
    popularity: 94,
    volume24h: 2800000
  }
];

async function createQuotes() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');
    
    // Clear existing quotes
    await Quote.deleteMany({});
    console.log('Cleared existing quotes');
    
    // Create new quotes
    const createdQuotes = await Quote.insertMany(quotes);
    console.log(`Created ${createdQuotes.length} quotes`);
    
    // Display created quotes
    createdQuotes.forEach(quote => {
      console.log(`✅ ${quote.symbol}: ${quote.text.substring(0, 50)}... - $${quote.currentPrice}`);
    });
    
    process.exit(0);
  } catch (error) {
    console.error('Error creating quotes:', error);
    process.exit(1);
  }
}

createQuotes();