# LOCK IN — Group Availability Heatmap & Best-Slot Finder

**LOCK IN** is a zero-login, real-time group availability heatmap and optimal time-slot finder built to eliminate endless WhatsApp group-chat back-and-forth when scheduling lab sessions, project syncs, hackathons, or turf matches.

Styled with a bold retro-editorial hot-sauce packaging aesthetic (Warm Vintage Cream `#EFE6D8`, Deep Espresso `#5C2E27` / `#3D1C17`, Fiery Vermilion `#DC3B1E`, and Terracotta `#A85542`), it pairs instant room links and QR sharing with smooth mouse/touch drag-painting and a contiguous interval-intersection engine.

---

## Screenshots

### Zero-Login Instant Room Creation
![LOCK IN Landing Page](docs/screenshots/landing.png)

### Interactive Drag-Paint Heatmap, Cell Inspector & Top 3 Optimal Slots
![LOCK IN Room Heatmap](docs/screenshots/room-heatmap.png)

---

## Features

- **Zero-Login Room Creation:** Pick a title (or use 1-click presets like *Lab Prep*, *Project Sync*, *Turf Match*, *Hackathon Sprint*), choose a 3–7 day window, daily hours, and target slot duration (`30 min`, `1 hr`, `1.5 hr`, `2 hr`) to forge a shareable `/r/CODE` link and 6-character Room Code.
- **1-Click Sharing:** Copy a ready-to-paste **WhatsApp Invite** or open the **QR Code Modal** (generated locally as SVG) for instant phone joining.
- **Touch & Mouse Drag-Paint Grid:** Click or touch and drag smoothly across 30-minute blocks using **Paint Free (`1`)**, **If Needed (`0.5`)**, and **Erase (`0`)** modes.
- **3-Tier Overlap Heat Scale:**
  1. **WARM** — 1–2 people free
  2. **HOT AS HELL** — Majority free
  3. **LOCKED IN** — 100% overlap / Peak slot
- **Cell Inspector & Participant Filters:** Hover or tap any block to see exact headcount (`Who's In`, `If Needed`, `Who's Out`). Click participant pills to isolate their schedule or toggle `★` (*Essential Person*) to require their availability.
- **Top 3 Optimal Slots & `.ics` Calendar Export:** Automatically ranks the top 3 contiguous windows matching your target duration, lets the host **Finalize & Lock** the winning slot, **Copy Final Announcement**, and **Download `.ics`** (RFC 5545) calendar invites.
- **Real-Time Multi-Device & Multi-Tab Sync:** Powered by WebSockets + REST API (`server.js`) alongside `BroadcastChannel` + `localStorage` fallback.

---

## How to Use

1. **Create a Room:**
   - Enter an **Event Title** (or click a preset chip).
   - Pick your **Start Date**, **Days to Scan (3–7)**, **Daily Window**, and **Target Slot Duration**.
   - Click **FORGE ROOM LINK →**.
2. **Invite Your Group:**
   - Click **Copy WhatsApp Invite** to paste the link and 6-character room code into your group chat, or click **QR Code** so people nearby can scan and join on their phones.
   - *(Optional)* Click **⚡ Simulate Demo Crowd** in the header to populate 4 sample participants and watch the heatmap calculate live.
3. **Paint Your Availability:**
   - Enter your **Display Name** (saved locally—no password or email).
   - Drag across the 30-minute grid cells to paint when you are **Free** or **If Needed (0.5)**.
4. **Lock In & Export:**
   - Check the **Top 3 Optimal Slots** leaderboard in the sidebar (mark key teammates with `★` if they are mandatory).
   - Click **🔒 Finalize & Lock** on the winning slot, then click **Download .ics Invite** or **Copy Announcement**.

---

## Local Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended)

### Run Locally
```bash
git clone https://github.com/adithya-prakash/lock-in.git
cd lock-in
npm install
npm start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Project Structure

```text
lock-in/
├── server.js              # Express + WebSocket server, JSON persistence, local SVG QR endpoint
├── package.json
├── docs/screenshots/      # README screenshots
└── public/
    ├── index.html         # Landing split-panel & Room bento-grid views
    ├── css/styles.css     # Retro-editorial design system & responsive grid styles
    └── js/app.js          # Drag-paint UX, heatmap engine, interval intersection, .ics export
```
