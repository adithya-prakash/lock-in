# LOCK IN — Group Availability Heatmap & Best-Slot Finder

**LOCK IN** is a zero-login, real-time group availability heatmap and optimal time-slot finder built to eliminate endless WhatsApp group-chat back-and-forth when scheduling lab sessions, project syncs, hackathons, or turf matches.

Styled with a bold retro-editorial hot-sauce packaging aesthetic (Warm Vintage Cream `#EFE6D8`, Deep Espresso `#5C2E27` / `#3D1C17`, Fiery Vermilion `#DC3B1E`, and Terracotta `#A85542`), it pairs instant room links and QR sharing with smooth mouse/touch drag-painting and a contiguous interval-intersection engine.

---

## Step-by-Step Workflow

### Step 1: Forge a Heatmap Room (Zero Login)
Open the app, pick an event title (or click a 1-click preset chip like **Turf Match**, **Lab Prep**, **Project Sync**, or **Hackathon Sprint**), select a **3–7 day** range, daily time window, and target slot duration (`30 min`, `1 hr`, `1.5 hr`, `2 hr`), then click **FORGE ROOM LINK →**.

![Step 1 — Room Creation](docs/screenshots/step1-create-room.png)

---

### Step 2: Enter Your Display Name (No Password or Email)
Anyone opening the room link simply enters their **Display Name**. It is persisted in `localStorage` so they can return and edit their availability anytime without creating an account.

![Step 2 — Display Name Modal](docs/screenshots/step2-display-name.png)

---

### Step 3: Share via WhatsApp Invite or Live QR Code
Share the generated `/r/CODE` link and 6-character Room Code using **Copy WhatsApp Invite** (formatted ready to paste) or click **▣ QR CODE** so friends in the same room can scan and join instantly on their phones.

![Step 3 — QR Code Invite Modal](docs/screenshots/step3-qr-invite.png)

---

### Step 4: Drag-Paint Availability & Watch the Heatmap Heat Up
Click or touch and drag smoothly across 30-minute cells to paint **Free (`1`)**, **If Needed (`0.5`)**, or **Erase (`0`)**. The **3-Tier Overlap Heat Scale** (`WARM` → `HOT AS HELL` → `LOCKED IN`) updates in real time across all connected tabs and devices.
*(Tip: Use **⚡ Simulate Demo Crowd** in the header to test with 4 realistic staggered schedules immediately.)*

![Step 4 — Drag-Paint and Group Heatmap](docs/screenshots/step4-heatmap-paint.png)

---

### Step 5: Inspect Any Block & Filter Essential Teammates
Hover or tap any 30-minute block to view the **Cell Inspector** breakdown (**Exact Count**, **Who's In**, **If Needed**, and **Who's Out**). Click any participant pill to highlight only their schedule, or toggle **★** to mark them as an **Essential Person** required for the winning slot.

![Step 5 — Cell Inspector and Essential Filter](docs/screenshots/step5-inspector-filter.png)

---

### Step 6: Finalize, Lock In & Export `.ics` Calendar Invite
The **Top 3 Optimal Slots** engine automatically ranks contiguous windows matching your target duration. Click **🔒 Finalize & Lock** on the winning slot to reveal the **LOCKED IN!** banner, then **Download `.ics` Invite** (RFC 5545) or **Copy Announcement** for WhatsApp/Discord.

![Step 6 — Finalize and Export](docs/screenshots/step6-locked-export.png)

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
├── docs/screenshots/      # Step-by-step workflow screenshots
└── public/
    ├── index.html         # Landing split-panel & Room bento-grid views
    ├── css/styles.css     # Retro-editorial design system & responsive grid styles
    └── js/app.js          # Drag-paint UX, heatmap engine, interval intersection, .ics export
```
