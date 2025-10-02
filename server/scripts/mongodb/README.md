# MongoDB Scripts for QuoteTrader Platform

This directory contains all MongoDB-related scripts for the QuoteTrader platform. These scripts replace all previous PostgreSQL functionality and provide a complete MongoDB-native solution.

## 📁 Script Directory Structure

```
mongodb/
├── 000_mongodb_health_check.js          # Database health verification
├── 001_create_platform_wallet_system.js # Platform wallet setup
├── 002_create_blockchain_wallet_system.js # Blockchain integration
├── 003_create_withdrawal_system.js      # Withdrawal management
├── 004_create_trading_statistics.js     # Analytics and statistics
├── 005_create_kyc_system.js             # KYC verification system
├── 006_create_notifications_system.js   # Notification management
├── backup_mongodb.js                    # Database backup utility
├── createQuotes.js                      # Quote data seeding
├── migrate-postgres-to-mongodb.js       # PostgreSQL migration
├── run_all_mongodb_scripts.js           # Master script runner
├── seedDatabase.js                      # Initial data seeding
├── setup_complete_database.js           # Complete setup orchestrator
├── testConnection.js                    # Connection testing
└── 999_cleanup_and_maintenance.js       # Maintenance utilities
```

## 🚀 Quick Start

### Run All Scripts (Recommended)
```bash
cd server
node scripts/mongodb/run_all_mongodb_scripts.js
```

### Individual Script Commands
```bash
# Health check only
node scripts/mongodb/run_all_mongodb_scripts.js healthCheck

# Complete database setup
node scripts/mongodb/run_all_mongodb_scripts.js setupDatabase

# Maintenance and cleanup
node scripts/mongodb/run_all_mongodb_scripts.js maintenance

# Database backup
node scripts/mongodb/backup_mongodb.js
```

## 📋 Script Descriptions

### Core Setup Scripts

**000_mongodb_health_check.js**
- Tests MongoDB Atlas connectivity
- Verifies database performance
- Checks collection accessibility
- Validates index configurations

**setup_complete_database.js**
- Master orchestrator for complete setup
- Runs all setup scripts in correct order
- Creates all collections and indexes
- Seeds initial data

**run_all_mongodb_scripts.js**
- Ultimate master script
- Runs health check + setup + maintenance
- Provides CLI interface for individual scripts

### System Feature Scripts

**001_create_platform_wallet_system.js**
- Multi-currency wallet support (USD, BTC, ETH, USDT, USDC)
- Demo and real wallet types
- Atomic balance operations
- Transaction logging and validation
- Platform configuration management

**002_create_blockchain_wallet_system.js**
- Multi-network support (Ethereum, BSC, Polygon, Solana, Tron)
- Deposit address generation and tracking
- Blockchain transaction monitoring
- Network-specific configurations
- Confirmation tracking

**003_create_withdrawal_system.js**
- Multi-stage withdrawal workflow
- Withdrawal limits and validation
- Whitelisted address management
- Security verification requirements
- Audit trail and status history

**004_create_trading_statistics.js**
- User performance tracking
- Market statistics and analytics
- Platform-wide metrics
- Real-time calculations
- Ranking systems

**005_create_kyc_system.js**
- Multi-tier KYC verification
- Identity document management
- Enhanced due diligence (EDD)
- Risk-based compliance
- Regulatory reporting

**006_create_notifications_system.js**
- Multi-channel delivery (email, push, SMS, in-app)
- Template management system
- User preference controls
- Delivery tracking and analytics
- Price alert notifications

### Utility Scripts

**seedDatabase.js**
- Creates test users with various roles
- Seeds 13+ trading quotes with real-time prices
- Initializes demo wallets with $100,000 balance
- Creates sample orders and transactions

**migrate-postgres-to-mongodb.js**
- Migrates data from PostgreSQL to MongoDB
- Handles data transformation and validation
- Maintains referential integrity
- Creates user mappings

**backup_mongodb.js**
- Complete database backup to JSON files
- Creates restore scripts automatically
- Backup metadata and summaries
- Versioned backup directories

**999_cleanup_and_maintenance.js**
- Removes orphaned records
- Updates collection statistics
- Optimizes indexes
- Cleans old notification data

## ⚙️ Configuration

### Environment Variables Required
```bash
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/quotetrader
```

### Database Collections Created

| Collection | Purpose |
|------------|---------|
| `users` | User accounts and authentication |
| `profiles` | User profiles and preferences |
| `wallets` | Demo and real money wallets |
| `quotes` | Trading quotes and prices |
| `orders` | Trading orders and executions |
| `trades` | Completed trade records |
| `transactions` | Financial transaction history |
| `notifications` | User notifications |
| `aibots` | AI trading bot configurations |
| `aibotperformances` | AI bot performance metrics |
| `aibottrades` | AI bot trading history |
| `platformconfigs` | Platform configuration |
| `depositaddresses` | Blockchain deposit addresses |
| `withdrawalrequests` | Withdrawal requests |
| `tradingstatistics` | User trading analytics |
| `marketstatistics` | Market performance data |
| `kycprofiles` | KYC verification data |
| `notificationtemplates` | Notification templates |
| `pricealerts` | User price alerts |

## 🔧 Troubleshooting

### Common Issues

**Connection Errors**
```bash
# Run health check to diagnose
node scripts/mongodb/000_mongodb_health_check.js
```

**Missing Collections**
```bash
# Run complete setup
node scripts/mongodb/setup_complete_database.js
```

**Orphaned Data**
```bash
# Run maintenance cleanup
node scripts/mongodb/999_cleanup_and_maintenance.js
```

**Data Migration Issues**
```bash
# Re-run PostgreSQL migration
node scripts/mongodb/migrate-postgres-to-mongodb.js
```

### Performance Optimization

1. **Index Optimization**: Scripts automatically create optimal indexes
2. **Data Cleanup**: Regular maintenance removes orphaned records
3. **Statistics Updates**: Keep analytics current with maintenance script
4. **Connection Pooling**: MongoDB Atlas handles this automatically

## 📊 Monitoring

### Health Metrics
- Connection latency
- Query performance
- Collection accessibility
- Index efficiency

### Maintenance Tasks
- Orphaned record cleanup
- Statistics refresh
- Old data archival
- Index optimization

## 🔐 Security Features

- **Data Encryption**: MongoDB Atlas encryption at rest and in transit
- **Access Control**: Role-based user permissions
- **Audit Logging**: Complete transaction and activity tracking
- **Compliance**: KYC verification and regulatory reporting

## 🎯 Best Practices

1. **Run health checks regularly**: Use `000_mongodb_health_check.js`
2. **Backup before major changes**: Use `backup_mongodb.js`
3. **Monitor performance**: Regular maintenance with `999_cleanup_and_maintenance.js`
4. **Keep statistics current**: Run analytics updates periodically
5. **Test connections**: Verify connectivity before deployments

## 📞 Support

For issues with these scripts:
1. Check MongoDB Atlas connectivity
2. Verify environment variables
3. Run health check for diagnostics
4. Review script logs for specific errors
5. Ensure sufficient database permissions

---

*All scripts are designed to be idempotent and safe to run multiple times.*