# whatsapp-baileys-bot-
cat > README.md << 'EOF'
# WhatsApp Baileys Bot with Owner Approval

WhatsApp chatbot with automatic owner approval system. Runs on Termux without needing QR code scanning every time.

## Features
✅ Auto-approval system (send request to owner)
✅ Persistent authentication 
✅ Owner commands to manage users
✅ Runs on Termux (Android)

## How It Works

1. First run: Scan QR code OR wait for approval message
2. New users: Bot sends approval request to owner
3. Owner approves: User can chat
4. Bot responds: To approved users only

## Owner Commands

- `approve <number>` - Approve a contact
- `block <number>` - Block a contact  
- `users` - List approved users
- `status` - Bot status
- `help` - Show commands

## User Commands

- `hello` - Say hello
- `help` - Show commands
- `time` - Get current time
- `ping` - Test bot
- `about` - About bot

## Quick Start

```bash
pkg update && pkg upgrade -y
pkg install nodejs git -y
git clone https://github.com/dark-end5/whatsapp-baileys-bot
cd whatsapp-baileys-bot
npm install
npm start
