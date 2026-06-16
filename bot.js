cat > bot.js << 'EOF'
import makeWASocket, { DisconnectReason } from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import pino from 'pino'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import readline from 'readline'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const logger = pino()

const credentialsPath = path.join(__dirname, 'credentials')
if (!fs.existsSync(credentialsPath)) {
  fs.mkdirSync(credentialsPath, { recursive: true })
}

const configPath = path.join(__dirname, 'config.json')

function loadConfig() {
  if (fs.existsSync(configPath)) {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'))
  }
  return {
    ownerNumber: '254706519089',
    botName: 'Eliud Lesta',
    prefix: '.'
  }
}

function saveConfig(config) {
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2))
}

function getUserInput(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    })
    rl.question(prompt, (answer) => {
      rl.close()
      resolve(answer)
    })
  })
}

async function startBot() {
  let config = loadConfig()

  if (!config.ownerNumber) {
    console.log('\n🔐 First time setup required!\n')
    const ownerNumber = await getUserInput('Enter your WhatsApp number (with country code, e.g., 1234567890): ')
    config.ownerNumber = ownerNumber.replace(/[^0-9]/g, '') + '@s.whatsapp.net'
    saveConfig(config)
    console.log('✅ Owner number saved!\n')
  }

  const sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    printQRInTerminal: true,
    auth: {
      creds: (() => {
        try {
          return JSON.parse(fs.readFileSync(path.join(credentialsPath, 'creds.json'), 'utf8'))
        } catch {
          return {}
        }
      })(),
      keys: (() => {
        try {
          return JSON.parse(fs.readFileSync(path.join(credentialsPath, 'keys.json'), 'utf8'))
        } catch {
          return {}
        }
      })()
    }
  })

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update
    
    if (qr) {
      console.log('\n📱 Scan QR Code OR wait for approval message on your phone\n')
    }
    
    if (connection === 'close') {
      if ((lastDisconnect?.error)?.output?.statusCode !== DisconnectReason.loggedOut) {
        console.log('Reconnecting...')
        startBot()
      } else {
        console.log('Connection closed. User logged out.')
      }
    } else if (connection === 'open') {
      console.log('\n✅ Bot connected successfully!')
      console.log(`📱 Owner: ${config.ownerNumber}`)
      console.log('Waiting for messages...\n')
    }
  })

  sock.ev.on('messages.upsert', async (m) => {
    const msg = m.messages[0]
    if (!msg.message || msg.key.fromMe) return

    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || ''
    const sender = msg.key.remoteJid
    const isOwner = sender === config.ownerNumber

    console.log(`📨 Message from ${sender} (Owner: ${isOwner}): ${text}`)

    if (!isOwner && text.toLowerCase() !== 'approve') {
      const ownerText = `🔔 New message from ${sender.split('@')[0]}\n\nMessage: "${text}"\n\nReply with "approve <number>" to allow, or "block <number>" to block.`
      await sock.sendMessage(config.ownerNumber, { text: ownerText })
      
      const notifyText = `⏳ Your request has been sent to the owner. Please wait for approval.`
      await sock.sendMessage(sender, { text: notifyText })
      return
    }

    if (isOwner) {
      if (text.toLowerCase().startsWith('approve ')) {
        const targetNumber = text.substring(8).trim().replace(/[^0-9]/g, '') + '@s.whatsapp.net'
        const approved = `✅ You have been approved! The bot will now respond to your messages.`
        await sock.sendMessage(targetNumber, { text: approved })
        await sock.sendMessage(config.ownerNumber, { text: `✅ Approved: ${targetNumber}` })
        return
      }

      if (text.toLowerCase().startsWith('block ')) {
        const targetNumber = text.substring(6).trim().replace(/[^0-9]/g, '') + '@s.whatsapp.net'
        const blocked = `❌ You have been blocked by the owner.`
        await sock.sendMessage(targetNumber, { text: blocked })
        await sock.sendMessage(config.ownerNumber, { text: `❌ Blocked: ${targetNumber}` })
        return
      }

      if (text.toLowerCase() === 'users') {
        const usersFile = path.join(__dirname, 'approved_users.json')
        let users = {}
        if (fs.existsSync(usersFile)) {
          users = JSON.parse(fs.readFileSync(usersFile, 'utf8'))
        }
        const userList = Object.keys(users).length > 0 ? Object.keys(users).join('\n') : 'No approved users yet'
        await sock.sendMessage(config.ownerNumber, { text: `👥 Approved Users:\n${userList}` })
        return
      }

      if (text.toLowerCase() === 'status') {
        const uptime = Math.floor(process.uptime())
        const hours = Math.floor(uptime / 3600)
        const minutes = Math.floor((uptime % 3600) / 60)
        await sock.sendMessage(config.ownerNumber, { text: `📊 Bot Status:\n✅ Connected\n⏱️ Uptime: ${hours}h ${minutes}m` })
        return
      }

      if (text.toLowerCase() === 'help') {
        const helpText = `🤖 Owner Commands:\napprove <number>\nblock <number>\nusers\nstatus\nhelp`
        await sock.sendMessage(config.ownerNumber, { text: helpText })
        return
      }
    }

    const usersFile = path.join(__dirname, 'approved_users.json')
    let approvedUsers = {}
    if (fs.existsSync(usersFile)) {
      approvedUsers = JSON.parse(fs.readFileSync(usersFile, 'utf8'))
    }

    if (!isOwner && !approvedUsers[sender]) {
      const waitText = `⏳ You are not approved yet. Please wait for the owner to approve your request.`
      await sock.sendMessage(sender, { text: waitText })
      return
    }

    approvedUsers[sender] = { approvedAt: new Date().toISOString() }
    fs.writeFileSync(usersFile, JSON.stringify(approvedUsers, null, 2))

    if (text.toLowerCase() === 'hello') {
      await sock.sendMessage(sender, { text: '👋 Hello! How can I help you?' })
    } else if (text.toLowerCase() === 'help') {
      await sock.sendMessage(sender, {
        text: `Available commands:\n1. hello - Say hello\n2. help - Show commands\n3. time - Get time\n4. ping - Test bot\n5. about - About bot`
      })
    } else if (text.toLowerCase() === 'time') {
      const currentTime = new Date().toLocaleString()
      await sock.sendMessage(sender, { text: `⏰ Current time: ${currentTime}` })
    } else if (text.toLowerCase() === 'ping') {
      await sock.sendMessage(sender, { text: '🏓 Pong! Bot is alive!' })
    } else if (text.toLowerCase() === 'about') {
      await sock.sendMessage(sender, { text: `🤖 WhatsApp Bot\n\nBuilt with Baileys on Termux.\n\nType 'help' for commands.` })
    } else {
      await sock.sendMessage(sender, { text: `You said: ${text}\n\nType 'help' for available commands.` })
    }
  })

  sock.ev.on('creds.update', () => {
    const creds = sock.authState.creds
    const keys = sock.authState.keys

    fs.writeFileSync(
      path.join(credentialsPath, 'creds.json'),
      JSON.stringify(creds, null, 2)
    )
    fs.writeFileSync(
      path.join(credentialsPath, 'keys.json'),
      JSON.stringify(keys, null, 2)
    )
  })
}

startBot().catch(err => {
  console.error('Error:', err)
  process.exit(1)
})
EOF
