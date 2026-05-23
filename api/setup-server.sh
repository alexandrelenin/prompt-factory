#!/bin/bash
# Setup Prompt Factory API on VPS
# Run this on the server: bash setup-server.sh

echo "📦 Installing Node.js dependencies..."
cd /www/wwwroot/yesbooster.app/prompt-factory-api
npm install

echo "🔧 Creating .env file..."
if [ ! -f .env ]; then
  echo "OPENAI_API_KEY=" > .env
  echo "PORT=3050" >> .env
  echo "⚠️  IMPORTANT: Edit .env and add your OpenAI API key!"
  echo "   nano /www/wwwroot/yesbooster.app/prompt-factory-api/.env"
fi

echo "🚀 Setting up systemd service..."
cat > /etc/systemd/system/prompt-factory-api.service << 'EOF'
[Unit]
Description=Prompt Factory API
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/www/wwwroot/yesbooster.app/prompt-factory-api
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable prompt-factory-api
systemctl start prompt-factory-api

echo "✅ API service created and started on port 3050"
echo "   Status: systemctl status prompt-factory-api"
echo "   Logs: journalctl -u prompt-factory-api -f"
