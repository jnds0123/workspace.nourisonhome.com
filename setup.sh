#!/bin/bash
# Nourison IT Helpdesk - Setup Script
# Run this on the server to set up the full application
# Usage: bash setup.sh

set -e

HELPDESK_DIR="/home/jmallari/workspace"

echo "=== Nourison IT Helpdesk Setup ==="
echo ""

# --- 1. Check prerequisites ---
echo "[1/8] Checking prerequisites..."
command -v node >/dev/null 2>&1 || { echo "Node.js is required. Install via: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs"; exit 1; }
command -v psql >/dev/null 2>&1 || { echo "PostgreSQL is required. Install via: sudo apt install -y postgresql postgresql-contrib"; exit 1; }
command -v nginx >/dev/null 2>&1 || { echo "Nginx is required. Install via: sudo apt install -y nginx"; exit 1; }
command -v pm2 >/dev/null 2>&1 || { echo "PM2 is required. Install via: sudo npm install -g pm2"; exit 1; }
echo "  Prerequisites OK"

# --- 2. Install backend dependencies ---
echo "[2/8] Installing backend dependencies..."
cd "$HELPDESK_DIR/backend"
npm install --production
echo "  Backend dependencies installed"

# --- 3. Install frontend dependencies and build ---
echo "[3/8] Installing frontend dependencies..."
cd "$HELPDESK_DIR/frontend"
npm install
echo "[4/8] Building frontend..."
npm run build
echo "  Frontend built successfully"

# --- 4. PostgreSQL setup ---
echo "[5/8] Setting up PostgreSQL database..."
echo "  Please enter your desired PostgreSQL password for the 'helpdesk' user:"
read -s DB_PASSWORD

sudo -u postgres psql -c "CREATE USER helpdesk WITH PASSWORD '$DB_PASSWORD';" 2>/dev/null || echo "  User 'helpdesk' already exists"
sudo -u postgres psql -c "CREATE DATABASE helpdesk OWNER helpdesk;" 2>/dev/null || echo "  Database 'helpdesk' already exists"
sudo -u postgres psql -d helpdesk -c "CREATE EXTENSION IF NOT EXISTS pgcrypto;" 2>/dev/null

echo "  Running migrations..."
PGPASSWORD="$DB_PASSWORD" psql -h localhost -U helpdesk -d helpdesk -f "$HELPDESK_DIR/backend/src/db/migrations/001_initial_schema.sql"
PGPASSWORD="$DB_PASSWORD" psql -h localhost -U helpdesk -d helpdesk -f "$HELPDESK_DIR/backend/src/db/migrations/002_seed_data.sql"
PGPASSWORD="$DB_PASSWORD" psql -h localhost -U helpdesk -d helpdesk -f "$HELPDESK_DIR/backend/src/db/migrations/003_ticket_fields.sql"
echo "  Database migrations completed"

# --- 5. Create .env file ---
echo "[6/8] Creating backend .env file..."
JWT_SECRET=$(openssl rand -base64 48)
REFRESH_SECRET=$(openssl rand -base64 48)

cat > "$HELPDESK_DIR/backend/.env" <<EOF
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=helpdesk
DB_USER=helpdesk
DB_PASSWORD=$DB_PASSWORD

# JWT
JWT_SECRET=$JWT_SECRET
JWT_EXPIRES_IN=8h
REFRESH_TOKEN_SECRET=$REFRESH_SECRET
REFRESH_TOKEN_EXPIRES_IN=7d

# Microsoft 365 / Azure AD - FILL IN THESE VALUES
AZURE_TENANT_ID=YOUR_TENANT_ID_HERE
AZURE_CLIENT_ID=YOUR_CLIENT_ID_HERE

# Server
PORT=3001
NODE_ENV=production
FRONTEND_URL=http://$(hostname -I | awk '{print $1}')

# File uploads
UPLOAD_DIR=$HELPDESK_DIR/uploads
MAX_FILE_SIZE_MB=25
EOF

echo "  .env file created at $HELPDESK_DIR/backend/.env"
echo "  *** IMPORTANT: Edit the .env file and set AZURE_TENANT_ID and AZURE_CLIENT_ID ***"

# --- 6. Nginx configuration ---
echo "[7/8] Configuring Nginx..."
sudo cp "$HELPDESK_DIR/nginx/helpdesk.conf" /etc/nginx/sites-available/helpdesk
sudo ln -sf /etc/nginx/sites-available/helpdesk /etc/nginx/sites-enabled/helpdesk
sudo rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true
sudo nginx -t && sudo systemctl reload nginx
echo "  Nginx configured and reloaded"

# --- 7. PM2 setup ---
echo "[8/8] Starting application with PM2..."
cd "$HELPDESK_DIR"
pm2 start ecosystem.config.js
pm2 save
pm2 startup systemd -u $USER --hp $HOME 2>/dev/null | tail -1 | sudo bash 2>/dev/null || true

echo ""
echo "=== Setup Complete! ==="
echo ""
echo "Application URL: http://$(hostname -I | awk '{print $1}')"
echo ""
echo "NEXT STEPS:"
echo "1. Edit $HELPDESK_DIR/backend/.env and set:"
echo "   AZURE_TENANT_ID=<your-tenant-id>"
echo "   AZURE_CLIENT_ID=<your-client-id>"
echo ""
echo "2. Edit $HELPDESK_DIR/frontend/.env.local and set:"
echo "   VITE_AZURE_CLIENT_ID=<your-client-id>"
echo "   VITE_AZURE_TENANT_ID=<your-tenant-id>"
echo "   VITE_REDIRECT_URI=http://$(hostname -I | awk '{print $1}')/auth/callback"
echo "   Then rebuild: cd $HELPDESK_DIR/frontend && npm run build"
echo ""
echo "3. Register your Azure App at https://portal.azure.com:"
echo "   - Create App Registration"
echo "   - Add Redirect URI: http://$(hostname -I | awk '{print $1}')/auth/callback"
echo "   - Platform: Single-page application"
echo "   - API permissions: openid, profile, email, User.Read"
echo ""
echo "4. Add your first admin agent to the database:"
echo "   psql -h localhost -U helpdesk -d helpdesk"
echo "   INSERT INTO agents (email, display_name, role) VALUES ('your@email.com', 'Your Name', 'admin');"
echo ""
echo "5. Restart the API after updating .env:"
echo "   pm2 restart helpdesk-api"
