#!/bin/bash
# Deploy Prompt Factory to yesbooster.app/prompt-factory
# Server: 207.180.234.253

SERVER="207.180.234.253"
REMOTE_PATH="/www/wwwroot/yesbooster.app/prompt-factory"
USER="root"  # Altere para seu usuário SSH se não for root

echo "🚀 Deploying Prompt Factory to yesbooster.app/prompt-factory..."

# 1. Create remote directory
ssh $USER@$SERVER "mkdir -p $REMOTE_PATH"

# 2. Upload dist files
scp -r ./dist/* $USER@$SERVER:$REMOTE_PATH/

echo "✅ Files uploaded to $REMOTE_PATH"
echo ""
echo "📋 IMPORTANTE: Configure o Nginx no servidor."
echo "   Execute no servidor: sudo nano /etc/nginx/sites-available/yesbooster.app"
echo "   Adicione o bloco 'location /prompt-factory' conforme nginx-prompt-factory.conf"
echo "   Depois: sudo nginx -t && sudo systemctl reload nginx"
