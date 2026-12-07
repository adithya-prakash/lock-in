const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

let rooms = {};
try {
  if (fs.existsSync(DATA_FILE)) {
    rooms = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  }
} catch (err) {
  console.error('Failed to load rooms.json, starting fresh:', err.message);
  rooms = {};
}

let saveTimeout = null;
function persistRooms() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    try {
      fs.writeFileSync(DATA_FILE, JSON.stringify(rooms, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist rooms.json:', err.message);
    }
  }, 150);
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return rooms[code] ? generateRoomCode() : code;
}

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Map roomCode -> Set<WebSocket>
const roomClients = new Map();

wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const roomCode = (url.searchParams.get('room') || '').toUpperCase();
  if (!roomCode) {
    ws.close();
    return;
  }

  if (!roomClients.has(roomCode)) {
    roomClients.set(roomCode, new Set());
  }
  roomClients.get(roomCode).add(ws);

  ws.on('close', () => {
    const clients = roomClients.get(roomCode);
    if (clients) {
      clients.delete(ws);
      if (clients.size === 0) {
        roomClients.delete(roomCode);
      }
    }
  });
});

function broadcastRoomUpdate(roomCode) {
  const room = rooms[roomCode];
  if (!room) return;
  const clients = roomClients.get(roomCode);
  if (!clients) return;
  const payload = JSON.stringify({ type: 'ROOM_UPDATED', room });
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}

// Create a new room
app.post('/api/rooms', (req, res) => {
  const { title, dates, startHour, endHour, durationMinutes, hostName } = req.body;
  if (!title || !Array.isArray(dates) || dates.length < 1) {
    return res.status(400).json({ error: 'Title and at least one date are required.' });
  }

  const code = generateRoomCode();
  const room = {
    id: code,
    title: String(title).trim().slice(0, 80),
    dates: dates.slice(0, 7),
    startHour: Number.isFinite(Number(startHour)) ? Number(startHour) : 8,
    endHour: Number.isFinite(Number(endHour)) ? Number(endHour) : 22,
    durationMinutes: Number(durationMinutes) || 60,
    hostName: hostName ? String(hostName).trim().slice(0, 40) : 'Host',
    createdAt: new Date().toISOString(),
    participants: {},
    essentialIds: [],
    lockedSlot: null
  };

  rooms[code] = room;
  persistRooms();
  res.status(201).json(room);
});

// Get room by ID
app.get('/api/rooms/:id', (req, res) => {
  const code = req.params.id.toUpperCase();
  const room = rooms[code];
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.json(room);
});

// Upsert participant availability
app.post('/api/rooms/:id/availability', (req, res) => {
  const code = req.params.id.toUpperCase();
  const room = rooms[code];
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const { participantId, name, slots } = req.body;
  if (!participantId || !name) {
    return res.status(400).json({ error: 'participantId and name are required.' });
  }

  const cleanSlots = {};
  if (slots && typeof slots === 'object') {
    for (const [key, val] of Object.entries(slots)) {
      if (val === 1 || val === 0.5) {
        cleanSlots[key] = val;
      }
    }
  }

  room.participants[participantId] = {
    id: participantId,
    name: String(name).trim().slice(0, 32),
    slots: cleanSlots,
    updatedAt: new Date().toISOString()
  };

  persistRooms();
  broadcastRoomUpdate(code);
  res.json(room);
});

// Toggle essential participant
app.post('/api/rooms/:id/essential', (req, res) => {
  const code = req.params.id.toUpperCase();
  const room = rooms[code];
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const { participantId, essential } = req.body;
  if (!participantId) {
    return res.status(400).json({ error: 'participantId is required.' });
  }

  const set = new Set(room.essentialIds || []);
  if (essential) {
    set.add(participantId);
  } else {
    set.delete(participantId);
  }
  room.essentialIds = Array.from(set);

  persistRooms();
  broadcastRoomUpdate(code);
  res.json(room);
});

// Lock or unlock a winning slot
app.post('/api/rooms/:id/lock', (req, res) => {
  const code = req.params.id.toUpperCase();
  const room = rooms[code];
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  room.lockedSlot = req.body.lockedSlot || null;
  persistRooms();
  broadcastRoomUpdate(code);
  res.json(room);
});

// Populate demo crowd (4 realistic participants)
app.post('/api/rooms/:id/demo', (req, res) => {
  const code = req.params.id.toUpperCase();
  const room = rooms[code];
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const demoPeople = [
    { id: 'demo_arjun', name: 'Arjun', bias: 0 },
    { id: 'demo_maya', name: 'Maya', bias: 1 },
    { id: 'demo_rohan', name: 'Rohan', bias: 2 },
    { id: 'demo_zara', name: 'Zara', bias: 3 }
  ];

  const totalBlocks = (room.endHour - room.startHour) * 2;
  const midBlock = Math.floor(totalBlocks * 0.55);

  demoPeople.forEach((person, pIdx) => {
    const slots = {};
    room.dates.forEach((dateStr, dIdx) => {
      // Everyone overlaps on a prime evening/afternoon window on day 0 or day 1
      const primeDay = dIdx === 0 || dIdx === Math.min(1, room.dates.length - 1);
      if (primeDay) {
        for (let b = Math.max(0, midBlock - 1); b < Math.min(totalBlocks, midBlock + 4); b++) {
          slots[`${dateStr}|${b}`] = (pIdx === 3 && b === midBlock + 3) ? 0.5 : 1;
        }
      }
      // Staggered secondary availability
      const offset = (pIdx * 3 + dIdx * 2) % Math.max(1, totalBlocks - 4);
      for (let b = offset; b < Math.min(totalBlocks, offset + 4); b++) {
        if (!slots[`${dateStr}|${b}`]) {
          slots[`${dateStr}|${b}`] = (b % 3 === 0) ? 0.5 : 1;
        }
      }
    });

    room.participants[person.id] = {
      id: person.id,
      name: person.name,
      slots,
      updatedAt: new Date().toISOString()
    };
  });

  persistRooms();
  broadcastRoomUpdate(code);
  res.json(room);
});

// Generate SVG QR Code locally
app.get('/api/qr', async (req, res) => {
  const text = req.query.text;
  if (!text) {
    return res.status(400).send('Missing text parameter');
  }
  try {
    const svg = await QRCode.toString(String(text), {
      type: 'svg',
      margin: 1,
      color: {
        dark: '#3D1C17',
        light: '#EFE6D8'
      }
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.send(svg);
  } catch (err) {
    res.status(500).send('QR generation failed');
  }
});

// SPA fallback for /r/:id
app.get('/r/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

server.listen(PORT, () => {
  console.log(`LOCK IN server running at http://localhost:${PORT}`);
});
