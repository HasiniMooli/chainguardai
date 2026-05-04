#!/bin/bash
# ============================================================
# ChainGuard AI - Automated Setup Script
# ============================================================
set -e

echo ""
echo "╔════════════════════════════════════════╗"
echo "║      ChainGuard AI - Setup Script      ║"
echo "╚════════════════════════════════════════╝"
echo ""

# Check prerequisites
command -v node >/dev/null 2>&1 || { echo "❌ Node.js is required but not installed."; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "❌ npm is required but not installed."; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "❌ PostgreSQL (psql) is required but not installed."; exit 1; }

echo "✓ Prerequisites checked"

# Prompt for DB credentials
read -p "PostgreSQL username [postgres]: " DB_USER
DB_USER=${DB_USER:-postgres}

read -s -p "PostgreSQL password: " DB_PASS
echo ""

read -p "Database name [chainguard]: " DB_NAME
DB_NAME=${DB_NAME:-chainguard}

read -p "PostgreSQL host [localhost]: " DB_HOST
DB_HOST=${DB_HOST:-localhost}

read -p "PostgreSQL port [5432]: " DB_PORT
DB_PORT=${DB_PORT:-5432}

echo ""
echo "📦 Setting up database..."

# Create database
PGPASSWORD=$DB_PASS psql -h $DB_HOST -p $DB_PORT -U $DB_USER -c "CREATE DATABASE $DB_NAME;" 2>/dev/null || echo "  (Database may already exist)"

# Run schema
PGPASSWORD=$DB_PASS psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f "$(dirname "$0")/database/schema.sql"
echo "✓ Database schema and triggers created"

# Setup backend .env
echo ""
echo "⚙️  Configuring backend..."
cat > "$(dirname "$0")/backend/.env" <<EOF
PORT=5000
NODE_ENV=development
DB_HOST=$DB_HOST
DB_PORT=$DB_PORT
DB_NAME=$DB_NAME
DB_USER=$DB_USER
DB_PASSWORD=$DB_PASS
JWT_SECRET=chainguard_$(openssl rand -hex 32)
JWT_EXPIRES_IN=8h
UPLOAD_DIR=uploads
MAX_FILE_SIZE=52428800
FRONTEND_URL=http://localhost:3000
EOF
echo "✓ Backend .env created"

# Install backend dependencies
echo ""
echo "📦 Installing backend dependencies..."
cd "$(dirname "$0")/backend"
npm install
mkdir -p uploads
echo "✓ Backend dependencies installed"

# Install frontend dependencies
echo ""
echo "📦 Installing frontend dependencies..."
cd "$(dirname "$0")/frontend"
npm install
echo "✓ Frontend dependencies installed"

cd "$(dirname "$0")"

echo ""
echo "╔════════════════════════════════════════════╗"
echo "║         Setup Complete! 🎉                 ║"
echo "╠════════════════════════════════════════════╣"
echo "║                                            ║"
echo "║  Start backend:  cd backend && npm start   ║"
echo "║  Start frontend: cd frontend && npm start  ║"
echo "║                                            ║"
echo "║  Backend:  http://localhost:5000           ║"
echo "║  Frontend: http://localhost:3000           ║"
echo "║                                            ║"
echo "║  Demo Credentials:                         ║"
echo "║  admin / Admin@123                         ║"
echo "║  officer_jane / Admin@123                  ║"
echo "║  analyst_alice / Admin@123                 ║"
echo "║                                            ║"
echo "╚════════════════════════════════════════════╝"
