#!/bin/bash

# QuoteTrader Database Seeding Script
# This script tests the MongoDB connection and seeds the database with initial data

echo "🚀 QuoteTrader Database Setup"
echo "=============================="

# Test MongoDB connection first
echo "🔄 Testing MongoDB connection..."
if node src/scripts/testConnection.js; then
    echo "✅ MongoDB connection successful!"
    
    # Ask user if they want to seed the database
    echo ""
    echo "📝 Ready to seed the database with initial data:"
    echo "   👥 Demo users (demo@quotetrader.com, trader@quotetrader.com, admin@quotetrader.com)"
    echo "   💬 Sample quotes and crypto symbols for trading"
    echo "   💰 Demo wallets with $100,000 virtual balance"
    echo "   📋 Sample orders and transactions"
    echo ""
    
    read -p "🤔 Do you want to proceed with seeding? (y/N): " choice
    case "$choice" in 
        y|Y|yes|YES ) 
            echo "🌱 Starting database seeding..."
            node src/scripts/seedDatabase.js
            if [ $? -eq 0 ]; then
                echo ""
                echo "🎉 Database seeding completed successfully!"
                echo ""
                echo "📋 Login Credentials:"
                echo "   Demo User: demo@quotetrader.com / password123"
                echo "   Trader:    trader@quotetrader.com / password123"
                echo "   Admin:     admin@quotetrader.com / admin123"
                echo ""
                echo "💡 The demo wallets have $100,000 virtual balance for testing."
                echo "🚀 You can now start the server with: npm run dev"
            else
                echo "❌ Database seeding failed!"
                exit 1
            fi
            ;;
        * ) 
            echo "⏭️  Skipping database seeding."
            echo "💡 You can run this script again later or use: npm run seed"
            ;;
    esac
else
    echo "❌ MongoDB connection failed!"
    echo ""
    echo "💡 Please check:"
    echo "   1. MongoDB Atlas Network Access settings"
    echo "   2. Add 0.0.0.0/0 to IP whitelist (for development)"
    echo "   3. Verify MONGODB_URI in .env file"
    echo "   4. Wait 2-3 minutes after updating IP whitelist"
    echo ""
    exit 1
fi