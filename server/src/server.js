const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { createServer } = require('http');
const { Server } = require('socket.io');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const tradingRoutes = require('./routes/trading');
const aiTradingRoutes = require('./routes/aiTrading');
const walletRoutes = require('./routes/wallet');
const adminRoutes = require('./routes/admin');
const notificationRoutes = require('./routes/notifications');
const kycRoutes = require('./routes/kyc');
// Aggregator routes
const aggregatorRoutes = require('./routes/aggregator');

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5000",
    credentials: true,
  },
});

// ✅ Use the new MarketDataService
// const MarketDataService = require('./services/marketDataService');
// const marketDataService = new MarketDataService();
// marketDataService.initialize(); // connect to Bybit/OKX/MEXC WS
// app.locals.marketDataService = marketDataService;


// ✅ Use the new MarketDataService with symbols
const MarketDataService = require('./services/marketDataService');

// Define your trading symbols
const spotSymbols = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT'];
const futuresSymbols = ['BTC/USDT', 'ETH/USDT', 'BNB/USDT', 'SOL/USDT'];

const marketDataService = new MarketDataService({ 
  spotSymbols, 
  futuresSymbols 
});

marketDataService.initialize();
app.locals.marketDataService = marketDataService;

// ✅ Step 2: Forward events to Socket.IO
marketDataService.on('spot_price_update', (data) => {
  io.emit('spot_price_update', data);
});

marketDataService.on('futures_price_update', (data) => {
  io.emit('futures_price_update', data);
});





// ❌ REMOVE the old customApiService
// const customApiService = require('./services/customApiService');
// const websocketService = require('./services/websocketService');
// customApiService.initialize();
// websocketService.initializeConnections();

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5000",
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Database connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ Connected to MongoDB Atlas'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Make io available to routes
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/trading', tradingRoutes);
app.use('/api/ai-trading', aiTradingRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', require('./routes/adminWithdrawals'));
app.use('/api/notifications', notificationRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/wallet-enhanced', require('./routes/walletEnhanced'));
app.use('/api/wallet-transfers', require('./routes/walletTransfers'));

// New admin system routes
app.use('/api/organizations', require('./routes/organizations'));
app.use('/api/invitations', require('./routes/invitations'));
app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/risk-policies', require('./routes/riskPolicies'));
app.use('/api/whitelist', require('./routes/whitelist'));
app.use('/api/admin/actions', require('./routes/adminActions'));
app.use('/api/admin/user-permissions', require('./routes/userPermissions'));
app.use('/api/admin/user-management', require('./routes/userManagement'));
app.use('/api/trade-limits', require('./routes/tradeLimits'));
app.use('/api/special-access', require('./routes/specialAccess'));
app.use('/api/wallet-fees', require('./routes/walletFees'));

// Funded account payment system
app.use('/api/funded-account', require('./routes/fundedAccount'));

// Enhanced platform management routes
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/admin', require('./routes/admin/risk'));
app.use('/api/admin/financial', require('./routes/admin/financial'));
app.use('/api/admin/monitoring', require('./routes/admin/monitoring'));

// Aggregator API (market data endpoints)
app.use('/', aggregatorRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

// Socket.IO connection handling
const { socketHandlers } = require('./socket/socketHandlers');
socketHandlers(io);

// Start deposit monitoring service
const depositMonitorService = require('./services/depositMonitorService');
depositMonitorService.start();

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : {},
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/api/health`);
});

module.exports = { app, io };