/* ==========================================================================
   LOCK IN — Frontend Application
   Handles Room Creation, WebSocket + BroadcastChannel Real-Time Sync,
   Touch/Mouse Drag-Paint Grid, Heatmap Rendering, Interval Intersection,
   QR Code Modal, WhatsApp Invite, and RFC 5545 .ics Export.
   ========================================================================== */

(() => {
  'use strict';

  // --- DOM Elements ---
  const landingView = document.getElementById('landing-view');
  const roomView = document.getElementById('room-view');

  // Landing elements
  const createRoomForm = document.getElementById('create-room-form');
  const eventTitleInput = document.getElementById('event-title');
  const hostNameInput = document.getElementById('host-name-input');
  const presetChips = document.getElementById('preset-chips');
  const startDateInput = document.getElementById('start-date');
  const daysSelector = document.getElementById('days-selector');
  const startHourSelect = document.getElementById('start-hour');
  const endHourSelect = document.getElementById('end-hour');
  const durationSelector = document.getElementById('duration-selector');
  const joinRoomForm = document.getElementById('join-room-form');
  const joinCodeInput = document.getElementById('join-code-input');
  const joinNameInput = document.getElementById('join-name-input');

  // Room header elements
  const backHomeBtn = document.getElementById('back-home-btn');
  const roomCodeBadge = document.getElementById('room-code-badge');
  const roomDurationBadge = document.getElementById('room-duration-badge');
  const syncStatusPill = document.getElementById('sync-status-pill');
  const roomTitleDisplay = document.getElementById('room-title-display');
  const simulateDemoBtn = document.getElementById('simulate-demo-btn');
  const copyWhatsappBtn = document.getElementById('copy-whatsapp-btn');
  const showQrBtn = document.getElementById('show-qr-btn');

  // Toolbar & Grid elements
  const currentUserNameEl = document.getElementById('current-user-name');
  const changeNameBtn = document.getElementById('change-name-btn');
  const switchUserBtn = document.getElementById('switch-user-btn');
  const layerTabs = document.querySelectorAll('.layer-tab');
  const paintBtns = document.querySelectorAll('.paint-btn');
  const availabilityGrid = document.getElementById('availability-grid');

  // Sidebar elements
  const targetDurationPill = document.getElementById('target-duration-pill');
  const lockedBanner = document.getElementById('locked-banner');
  const lockedSlotDetails = document.getElementById('locked-slot-details');
  const downloadIcsBtn = document.getElementById('download-ics-btn');
  const copyAnnouncementBtn = document.getElementById('copy-announcement-btn');
  const unlockSlotBtn = document.getElementById('unlock-slot-btn');
  const leaderboardList = document.getElementById('leaderboard-list');
  const exportFallbackActions = document.getElementById('export-fallback-actions');
  const quickIcsBtn = document.getElementById('quick-ics-btn');

  const inspectorTime = document.getElementById('inspector-time');
  const inspectorBody = document.getElementById('inspector-body');
  const participantCountEl = document.getElementById('participant-count');
  const participantsList = document.getElementById('participants-list');

  // Modals & Toast
  const nameModal = document.getElementById('name-modal');
  const modalRoomCode = document.getElementById('modal-room-code');
  const nameForm = document.getElementById('name-form');
  const displayNameInput = document.getElementById('display-name-input');

  const qrModal = document.getElementById('qr-modal');
  const qrRoomCode = document.getElementById('qr-room-code');
  const qrSvgContainer = document.getElementById('qr-svg-container');
  const qrShareUrl = document.getElementById('qr-share-url');
  const qrCopyUrlBtn = document.getElementById('qr-copy-url-btn');
  const closeQrBtn = document.getElementById('close-qr-btn');
  const aboutModal = document.getElementById('about-modal');
  const landingAboutBtn = document.getElementById('landing-about-btn');
  const roomAboutBtn = document.getElementById('room-about-btn');
  const closeAboutBtn = document.getElementById('close-about-btn');
  const toastEl = document.getElementById('toast');

  // --- App State ---
  let selectedDays = 5;
  let selectedDuration = 60;
  let currentRoom = null;
  let ws = null;
  let wsReconnectTimer = null;
  let bc = null;

  let participantId = sessionStorage.getItem('lockin_tab_participant_id');
  if (!participantId) {
    participantId = 'u_' + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem('lockin_tab_participant_id', participantId);
  }
  let displayName = sessionStorage.getItem('lockin_tab_display_name') || '';
  let nameModalMode = 'join'; // 'join' | 'rename' | 'switch'

  let activeLayer = 'unified'; // 'unified' | 'mine' | 'group'
  let paintMode = 1;           // 1 (Free) | 0.5 (If Needed) | 0 (Erase)
  let mySlots = {};            // { 'YYYY-MM-DD|blockIdx': 1 | 0.5 }
  let filterParticipantId = null;
  let topSlots = [];

  // Drag-paint state
  let isPainting = false;
  let paintedThisDrag = new Set();
  let saveDebounceTimer = null;
  let toastTimer = null;

  // --- Initialization ---
  function init() {
    populateHourSelects();
    setDefaultStartDate();
    setupLandingListeners();
    setupRoomListeners();
    setupSyncChannel();
    routeFromUrl();
    window.addEventListener('popstate', routeFromUrl);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 2600);
  }

  function formatHourLabel(hour24) {
    const ampm = hour24 >= 12 ? 'PM' : 'AM';
    const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${String(h12).padStart(2, '0')}:00 ${ampm}`;
  }

  function formatBlockTime(startHour, blockIdx) {
    const totalMinutes = startHour * 60 + blockIdx * 30;
    const h24 = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
  }

  function formatDurationLabel(mins) {
    if (mins === 30) return '30 MIN';
    if (mins === 60) return '1 HR';
    if (mins === 90) return '1.5 HR';
    if (mins === 120) return '2 HR';
    return `${mins} MIN`;
  }

  function formatDateHeader(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dow = dt.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    const monDay = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
    return { dow, monDay };
  }

  function populateHourSelects() {
    startHourSelect.innerHTML = '';
    endHourSelect.innerHTML = '';
    for (let h = 6; h <= 23; h++) {
      const opt1 = new Option(formatHourLabel(h), h);
      const opt2 = new Option(formatHourLabel(h), h);
      startHourSelect.add(opt1);
      endHourSelect.add(opt2);
    }
    startHourSelect.value = '8';
    endHourSelect.value = '22';
  }

  function setDefaultStartDate() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    startDateInput.value = `${yyyy}-${mm}-${dd}`;
  }

  function buildDateArray(startDateStr, count) {
    const [y, m, d] = startDateStr.split('-').map(Number);
    const dates = [];
    for (let i = 0; i < count; i++) {
      const dt = new Date(y, m - 1, d + i);
      const yy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      dates.push(`${yy}-${mm}-${dd}`);
    }
    return dates;
  }

  // --- Routing ---
  function routeFromUrl() {
    const path = window.location.pathname;
    const match = path.match(/^\/r\/([A-Za-z0-9]{4,8})\/?$/);
    if (match) {
      loadRoom(match[1].toUpperCase());
    } else {
      showLanding();
    }
  }

  function showLanding() {
    if (ws) {
      ws.close();
      ws = null;
    }
    currentRoom = null;
    roomView.classList.add('hidden');
    landingView.classList.remove('hidden');
    document.title = 'LOCK IN — Group Availability Heatmap & Best-Slot Finder';
  }

  // --- Landing Event Listeners ---
  function setupLandingListeners() {
    presetChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      eventTitleInput.value = chip.dataset.title;
      presetChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
    });

    daysSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      selectedDays = Number(btn.dataset.days);
      daysSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });

    durationSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      selectedDuration = Number(btn.dataset.duration);
      durationSelector.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });

    createRoomForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = eventTitleInput.value.trim();
      const startHour = Number(startHourSelect.value);
      const endHour = Number(endHourSelect.value);

      if (!title) {
        showToast('Enter an event title first.');
        return;
      }
      if (endHour <= startHour) {
        showToast('Window end must be after window start.');
        return;
      }

      const dates = buildDateArray(startDateInput.value, selectedDays);
      const hostNameVal = hostNameInput ? hostNameInput.value.trim().slice(0, 32) : '';
      if (hostNameVal) {
        displayName = hostNameVal;
        sessionStorage.setItem('lockin_tab_display_name', displayName);
      }

      try {
        const res = await fetch('/api/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            dates,
            startHour,
            endHour,
            durationMinutes: selectedDuration,
            hostName: displayName || 'Host'
          })
        });
        if (!res.ok) throw new Error('Failed to create room');
        const room = await res.json();
        saveRoomLocal(room);
        history.pushState({}, '', `/r/${room.id}`);
        enterRoom(room);
        if (displayName) {
          syncMyAvailability();
        }
        showToast(`ROOM ${room.id} FORGED! SHARE THE LINK.`);
      } catch (err) {
        showToast('Error creating room. Is the server running?');
      }
    });

    joinRoomForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = joinCodeInput.value.trim().toUpperCase();
      if (code.length < 4) {
        showToast('Enter a valid 6-character room code.');
        return;
      }
      const joinNameVal = joinNameInput ? joinNameInput.value.trim().slice(0, 32) : '';
      if (joinNameVal) {
        participantId = 'u_' + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem('lockin_tab_participant_id', participantId);
        displayName = joinNameVal;
        sessionStorage.setItem('lockin_tab_display_name', displayName);
      }
      history.pushState({}, '', `/r/${code}`);
      loadRoom(code);
    });
  }

  // --- Room Loading & Real-Time Sync ---
  function setupSyncChannel() {
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('lockin_room_sync');
      bc.onmessage = (event) => {
        const msg = event.data;
        if (msg && msg.type === 'ROOM_UPDATED' && currentRoom && msg.room.id === currentRoom.id) {
          applyRoomState(msg.room);
        }
      };
    }

    window.addEventListener('storage', (e) => {
      if (currentRoom && e.key === `lockin_room_${currentRoom.id}` && e.newValue) {
        try {
          applyRoomState(JSON.parse(e.newValue));
        } catch (_) {}
      }
    });
  }

  function saveRoomLocal(room) {
    try {
      localStorage.setItem(`lockin_room_${room.id}`, JSON.stringify(room));
    } catch (_) {}
  }

  function broadcastLocalSync(room) {
    saveRoomLocal(room);
    if (bc) {
      bc.postMessage({ type: 'ROOM_UPDATED', room });
    }
  }

  async function loadRoom(code) {
    try {
      const res = await fetch(`/api/rooms/${code}`);
      if (!res.ok) {
        showToast(`Room "${code}" not found.`);
        history.replaceState({}, '', '/');
        showLanding();
        return;
      }
      const room = await res.json();
      enterRoom(room);
    } catch (err) {
      // Fallback to localStorage if offline
      const cached = localStorage.getItem(`lockin_room_${code}`);
      if (cached) {
        enterRoom(JSON.parse(cached));
      } else {
        showToast('Unable to load room.');
        showLanding();
      }
    }
  }

  function enterRoom(room) {
    landingView.classList.add('hidden');
    roomView.classList.remove('hidden');
    applyRoomState(room);
    connectWebSocket(room.id);

    if (!displayName) {
      openNameModal('join');
    } else {
      // If joining via Landing "Join Room" bar with a name, check if that name already exists in room
      const existing = findParticipantByName(displayName);
      if (existing && existing.id !== participantId) {
        participantId = existing.id;
        sessionStorage.setItem('lockin_tab_participant_id', participantId);
        mySlots = { ...existing.slots };
        renderGrid();
      } else if (!existing) {
        syncMyAvailability();
      }
      currentUserNameEl.textContent = displayName;
    }
  }

  function findParticipantByName(name) {
    if (!currentRoom || !currentRoom.participants) return null;
    const norm = name.trim().toLowerCase();
    return Object.values(currentRoom.participants).find(
      (p) => p.name && p.name.trim().toLowerCase() === norm
    ) || null;
  }

  function connectWebSocket(roomCode) {
    if (ws) ws.close();
    if (wsReconnectTimer) clearTimeout(wsReconnectTimer);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/?room=${roomCode}`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      syncStatusPill.textContent = '● LIVE SYNC';
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ROOM_UPDATED' && msg.room) {
          saveRoomLocal(msg.room);
          applyRoomState(msg.room);
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      syncStatusPill.textContent = '○ RECONNECTING...';
      if (currentRoom && currentRoom.id === roomCode) {
        wsReconnectTimer = setTimeout(() => connectWebSocket(roomCode), 2500);
      }
    };
  }

  function applyRoomState(room) {
    currentRoom = room;
    document.title = `${room.title} (${room.id}) — LOCK IN`;
    roomCodeBadge.textContent = `CODE: ${room.id}`;
    roomDurationBadge.textContent = `TARGET: ${formatDurationLabel(room.durationMinutes)}`;
    targetDurationPill.textContent = `${formatDurationLabel(room.durationMinutes)} WINDOW`;
    roomTitleDisplay.textContent = room.title;

    // Load my slots from server room if not currently mid-drag
    if (!isPainting) {
      const me = room.participants && room.participants[participantId];
      mySlots = me ? { ...me.slots } : {};
    }

    renderParticipants();
    computeAndRenderLeaderboard();
    renderGrid();
  }

  // --- Room Listeners ---
  function setupRoomListeners() {
    backHomeBtn.addEventListener('click', () => {
      history.pushState({}, '', '/');
      showLanding();
    });

    changeNameBtn.addEventListener('click', () => openNameModal('rename'));
    if (switchUserBtn) {
      switchUserBtn.addEventListener('click', () => openNameModal('switch'));
    }

    nameForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = displayNameInput.value.trim();
      if (!val) return;
      const newName = val.slice(0, 32);

      if (nameModalMode === 'switch' || nameModalMode === 'join') {
        const existing = findParticipantByName(newName);
        if (existing) {
          participantId = existing.id;
          mySlots = { ...existing.slots };
        } else {
          participantId = 'u_' + Math.random().toString(36).slice(2, 10);
          mySlots = {};
        }
        sessionStorage.setItem('lockin_tab_participant_id', participantId);
      }

      displayName = newName;
      sessionStorage.setItem('lockin_tab_display_name', displayName);
      currentUserNameEl.textContent = displayName;
      nameModal.classList.add('hidden');
      syncMyAvailability();
      renderGrid();
    });

    // Layer tabs
    layerTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        activeLayer = tab.dataset.layer;
        layerTabs.forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        renderGrid();
      });
    });

    // Paint modes
    paintBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        paintMode = Number(btn.dataset.mode);
        paintBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Simulate Demo Crowd
    simulateDemoBtn.addEventListener('click', async () => {
      if (!currentRoom) return;
      try {
        const res = await fetch(`/api/rooms/${currentRoom.id}/demo`, { method: 'POST' });
        if (!res.ok) throw new Error();
        const updated = await res.json();
        broadcastLocalSync(updated);
        applyRoomState(updated);
        showToast('4 DEMO PARTICIPANTS ADDED! WATCH THE HEATMAP.');
      } catch (_) {
        showToast('Failed to simulate demo crowd.');
      }
    });

    // Copy WhatsApp Invite
    copyWhatsappBtn.addEventListener('click', () => {
      if (!currentRoom) return;
      const url = `${window.location.origin}/r/${currentRoom.id}`;
      const msg =
        `🔥 *LOCK IN: ${currentRoom.title}*\n` +
        `Stop the group chat chaos—paint when you're free (takes 10 sec, zero login):\n` +
        `👉 ${url}\n` +
        `Room Code: *${currentRoom.id}*`;
      copyText(msg, 'WHATSAPP INVITE COPIED!');
    });

    // QR Modal
    showQrBtn.addEventListener('click', async () => {
      if (!currentRoom) return;
      const url = `${window.location.origin}/r/${currentRoom.id}`;
      qrRoomCode.textContent = currentRoom.id;
      qrShareUrl.value = url;
      qrSvgContainer.innerHTML = '<span class="mono-label">GENERATING QR...</span>';
      qrModal.classList.remove('hidden');
      try {
        const res = await fetch(`/api/qr?text=${encodeURIComponent(url)}`);
        qrSvgContainer.innerHTML = await res.text();
      } catch (_) {
        qrSvgContainer.innerHTML = '<span class="mono-label">QR UNAVAILABLE</span>';
      }
    });

    closeQrBtn.addEventListener('click', () => qrModal.classList.add('hidden'));
    qrModal.addEventListener('click', (e) => {
      if (e.target === qrModal) qrModal.classList.add('hidden');
    });

    qrCopyUrlBtn.addEventListener('click', () => {
      copyText(qrShareUrl.value, 'ROOM LINK COPIED!');
    });

    // About Modal
    const openAbout = () => aboutModal && aboutModal.classList.remove('hidden');
    const closeAbout = () => aboutModal && aboutModal.classList.add('hidden');
    if (landingAboutBtn) landingAboutBtn.addEventListener('click', openAbout);
    if (roomAboutBtn) roomAboutBtn.addEventListener('click', openAbout);
    if (closeAboutBtn) closeAboutBtn.addEventListener('click', closeAbout);
    if (aboutModal) {
      aboutModal.addEventListener('click', (e) => {
        if (e.target === aboutModal) closeAbout();
      });
    }

    // Locked slot actions
    unlockSlotBtn.addEventListener('click', () => lockSlot(null));
    downloadIcsBtn.addEventListener('click', () => {
      if (currentRoom && currentRoom.lockedSlot) {
        downloadIcsFile(currentRoom.lockedSlot);
      }
    });
    quickIcsBtn.addEventListener('click', () => {
      if (topSlots.length > 0) {
        downloadIcsFile(topSlots[0]);
      }
    });
    copyAnnouncementBtn.addEventListener('click', () => {
      if (!currentRoom || !currentRoom.lockedSlot) return;
      const s = currentRoom.lockedSlot;
      const msg =
        `🔒 *LOCKED IN: ${currentRoom.title}*\n` +
        `📅 *${s.dateLabel}*\n` +
        `⏰ *${s.timeLabel}*\n` +
        `👥 *${s.summaryLabel}*\n` +
        `See you there!`;
      copyText(msg, 'FINAL ANNOUNCEMENT COPIED!');
    });

    // Global pointerup to end drag-painting cleanly
    window.addEventListener('pointerup', finishPainting);
    window.addEventListener('pointercancel', finishPainting);

    // Touch & mouse continuous drag-paint via elementFromPoint
    availabilityGrid.addEventListener('pointermove', (e) => {
      if (!isPainting) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell = el && el.closest('.grid-cell');
      if (cell) {
        paintCellElement(cell);
      }
    });
  }

  function openNameModal(mode = 'join') {
    nameModalMode = mode;
    if (currentRoom) {
      modalRoomCode.textContent = currentRoom.id;
    }
    const modalHeading = nameModal.querySelector('.card-heading');
    if (modalHeading) {
      modalHeading.textContent =
        mode === 'switch' ? 'JOIN / SWITCH USER' :
        mode === 'rename' ? 'RENAME YOURSELF' : 'WHO ARE YOU?';
    }
    displayNameInput.value = mode === 'switch' ? '' : (displayName || '');
    nameModal.classList.remove('hidden');
    setTimeout(() => displayNameInput.focus(), 50);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(successMsg));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(successMsg);
    }
  }

  // --- Drag-Paint Logic ---
  function startPainting(cell, e) {
    if (!displayName) {
      openNameModal();
      return;
    }
    e.preventDefault();
    if (e.target.releasePointerCapture) {
      try { e.target.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    isPainting = true;
    paintedThisDrag.clear();
    paintCellElement(cell);
  }

  function paintCellElement(cell) {
    const key = cell.dataset.key;
    if (!key || paintedThisDrag.has(key)) return;
    paintedThisDrag.add(key);

    if (paintMode === 0) {
      delete mySlots[key];
    } else {
      mySlots[key] = paintMode;
    }

    // Optimistic local update
    if (currentRoom) {
      if (!currentRoom.participants) currentRoom.participants = {};
      currentRoom.participants[participantId] = {
        id: participantId,
        name: displayName,
        slots: { ...mySlots },
        updatedAt: new Date().toISOString()
      };
      renderParticipants();
      computeAndRenderLeaderboard();
      renderGrid();
      inspectSlot(key);
    }
  }

  function finishPainting() {
    if (!isPainting) return;
    isPainting = false;
    paintedThisDrag.clear();
    scheduleAvailabilitySync();
  }

  function scheduleAvailabilitySync() {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(syncMyAvailability, 120);
  }

  async function syncMyAvailability() {
    if (!currentRoom || !displayName) return;
    try {
      const res = await fetch(`/api/rooms/${currentRoom.id}/availability`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId,
          name: displayName,
          slots: mySlots
        })
      });
      if (res.ok) {
        const updated = await res.json();
        broadcastLocalSync(updated);
      }
    } catch (_) {
      // Offline fallback: still broadcast locally
      broadcastLocalSync(currentRoom);
    }
  }

  // --- Grid Rendering ---
  function renderGrid() {
    if (!currentRoom) return;
    const { dates, startHour, endHour, participants = {}, lockedSlot } = currentRoom;
    const totalBlocks = (endHour - startHour) * 2;
    const participantArr = Object.values(participants);
    const totalPeople = participantArr.length;

    availabilityGrid.style.gridTemplateColumns = `76px repeat(${dates.length}, minmax(74px, 1fr))`;

    const frag = document.createDocumentFragment();

    // Top-left corner
    const corner = document.createElement('div');
    corner.className = 'grid-corner';
    corner.textContent = 'TIME';
    frag.appendChild(corner);

    // Day headers
    dates.forEach((dStr) => {
      const { dow, monDay } = formatDateHeader(dStr);
      const header = document.createElement('div');
      header.className = 'grid-day-header';
      header.innerHTML = `<div class="day-dow">${dow}</div><div class="day-date">${monDay}</div>`;
      frag.appendChild(header);
    });

    // Rows (30-min blocks)
    for (let b = 0; b < totalBlocks; b++) {
      const isHourStart = b % 2 === 0;
      const isHourEnd = b % 2 === 1;

      const timeLabel = document.createElement('div');
      timeLabel.className = `grid-time-label ${isHourEnd ? 'hour-mark' : ''}`;
      timeLabel.textContent = isHourStart ? formatBlockTime(startHour, b) : '';
      frag.appendChild(timeLabel);

      dates.forEach((dStr) => {
        const key = `${dStr}|${b}`;
        const cell = document.createElement('div');
        cell.className = `grid-cell ${isHourEnd ? 'hour-end' : ''}`;
        cell.dataset.key = key;

        // Calculate overlap score
        let score = 0;
        let freeCount = 0;
        let maybeCount = 0;
        participantArr.forEach((p) => {
          const val = p.slots ? p.slots[key] : 0;
          if (val === 1) {
            score += 1;
            freeCount++;
          } else if (val === 0.5) {
            score += 0.5;
            maybeCount++;
          }
        });

        const myVal = mySlots[key] || 0;

        if (activeLayer === 'mine') {
          if (myVal === 1) {
            cell.classList.add('mine-only-free');
            cell.textContent = 'IN';
          } else if (myVal === 0.5) {
            cell.classList.add('mine-only-maybe');
            cell.textContent = '0.5';
          }
        } else {
          // Heatmap coloring ('unified' or 'group')
          if (score > 0 && totalPeople > 0) {
            const ratio = score / totalPeople;
            if (ratio >= 0.999) {
              cell.classList.add('heat-locked');
            } else if (ratio > 0.5) {
              cell.classList.add('heat-hot');
            } else {
              cell.classList.add('heat-warm');
            }
            const displayScore = Number.isInteger(score) ? score : score.toFixed(1);
            cell.textContent = `${displayScore}/${totalPeople}`;
          }

          if (activeLayer === 'unified' && myVal > 0) {
            const marker = document.createElement('span');
            marker.className = `my-marker ${myVal === 1 ? 'free' : 'maybe'}`;
            cell.appendChild(marker);
          }
        }

        // Participant Filter Highlight
        if (filterParticipantId && participants[filterParticipantId]) {
          const pVal = participants[filterParticipantId].slots?.[key] || 0;
          if (pVal > 0) {
            cell.classList.add('cell-highlighted');
          } else {
            cell.classList.add('cell-dimmed');
          }
        }

        // Highlight locked winning slot
        if (
          lockedSlot &&
          lockedSlot.date === dStr &&
          b >= lockedSlot.startBlock &&
          b < lockedSlot.endBlock
        ) {
          cell.classList.add('cell-locked-win');
        }

        // Pointer events for drag-paint & inspection
        cell.addEventListener('pointerdown', (e) => startPainting(cell, e));
        cell.addEventListener('pointerenter', () => {
          if (!isPainting) inspectSlot(key);
        });
        cell.addEventListener('click', () => inspectSlot(key));

        frag.appendChild(cell);
      });
    }

    availabilityGrid.innerHTML = '';
    availabilityGrid.appendChild(frag);
  }

  // --- Cell Inspector ---
  function inspectSlot(key) {
    if (!currentRoom) return;
    const [dStr, bStr] = key.split('|');
    const bIdx = Number(bStr);
    const { dow, monDay } = formatDateHeader(dStr);
    const startLabel = formatBlockTime(currentRoom.startHour, bIdx);
    const endLabel = formatBlockTime(currentRoom.startHour, bIdx + 1);

    inspectorTime.textContent = `${dow} ${monDay} • ${startLabel}–${endLabel}`;

    const participants = Object.values(currentRoom.participants || {});
    if (participants.length === 0) {
      inspectorBody.innerHTML = '<p class="inspector-empty">No participants yet. Paint slots or click "Simulate Demo Crowd".</p>';
      return;
    }

    const inList = [];
    const maybeList = [];
    const outList = [];

    participants.forEach((p) => {
      const val = p.slots?.[key] || 0;
      if (val === 1) inList.push(p.name);
      else if (val === 0.5) maybeList.push(p.name);
      else outList.push(p.name);
    });

    const totalAvail = inList.length + maybeList.length;
    let html = `<div class="inspector-stat">${totalAvail}/${participants.length} AVAILABLE</div>`;

    if (inList.length) {
      html += `<div class="pill-group-label">WHO'S IN (${inList.length})</div><div class="pill-row">`;
      html += inList.map((n) => `<span class="mini-pill in">${escapeHtml(n)}</span>`).join('');
      html += `</div>`;
    }
    if (maybeList.length) {
      html += `<div class="pill-group-label">IF NEEDED (${maybeList.length})</div><div class="pill-row">`;
      html += maybeList.map((n) => `<span class="mini-pill maybe">${escapeHtml(n)}</span>`).join('');
      html += `</div>`;
    }
    if (outList.length) {
      html += `<div class="pill-group-label">WHO'S OUT (${outList.length})</div><div class="pill-row">`;
      html += outList.map((n) => `<span class="mini-pill out">${escapeHtml(n)}</span>`).join('');
      html += `</div>`;
    }

    inspectorBody.innerHTML = html;
  }

  // --- Participants & Essential Toggle ---
  function renderParticipants() {
    if (!currentRoom) return;
    const participants = Object.values(currentRoom.participants || {});
    const essentialSet = new Set(currentRoom.essentialIds || []);
    participantCountEl.textContent = participants.length;

    if (participants.length === 0) {
      participantsList.innerHTML = '<span class="mono-label" style="color: var(--terracotta);">Waiting for crowd...</span>';
      return;
    }

    participantsList.innerHTML = '';
    participants.forEach((p) => {
      const wrap = document.createElement('div');
      wrap.className = `participant-pill-wrap ${filterParticipantId === p.id ? 'filtered' : ''}`;

      const nameBtn = document.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'p-name-btn';
      nameBtn.textContent = p.id === participantId ? `${p.name} (YOU)` : p.name;
      nameBtn.title = 'Click to highlight only this person on the grid';
      nameBtn.addEventListener('click', () => {
        filterParticipantId = filterParticipantId === p.id ? null : p.id;
        renderParticipants();
        renderGrid();
      });

      const starBtn = document.createElement('button');
      starBtn.type = 'button';
      const isEss = essentialSet.has(p.id);
      starBtn.className = `p-star-btn ${isEss ? 'essential' : ''}`;
      starBtn.textContent = isEss ? '★' : '☆';
      starBtn.title = isEss ? 'Essential person (click to unmark)' : 'Mark as Essential Person';
      starBtn.addEventListener('click', () => toggleEssential(p.id, !isEss));

      wrap.appendChild(nameBtn);
      wrap.appendChild(starBtn);
      participantsList.appendChild(wrap);
    });
  }

  async function toggleEssential(pId, essential) {
    if (!currentRoom) return;
    try {
      const res = await fetch(`/api/rooms/${currentRoom.id}/essential`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId: pId, essential })
      });
      if (res.ok) {
        const updated = await res.json();
        broadcastLocalSync(updated);
        applyRoomState(updated);
      }
    } catch (_) {}
  }

  // --- Contiguous Interval-Intersection Engine (Top 3 Optimal Slots) ---
  function computeAndRenderLeaderboard() {
    if (!currentRoom) return;
    const { dates, startHour, endHour, durationMinutes, participants = {}, essentialIds = [], lockedSlot } = currentRoom;

    // Render locked banner if finalized
    if (lockedSlot) {
      lockedBanner.classList.remove('hidden');
      lockedSlotDetails.textContent = `${lockedSlot.dateLabel} • ${lockedSlot.timeLabel} (${lockedSlot.summaryLabel})`;
    } else {
      lockedBanner.classList.add('hidden');
    }

    const participantArr = Object.values(participants);
    const totalPeople = participantArr.length;
    if (totalPeople === 0) {
      topSlots = [];
      leaderboardList.innerHTML = '<p class="inspector-empty">Paint your availability or click "Simulate Demo Crowd" to calculate the Top 3 optimal slots.</p>';
      exportFallbackActions.classList.add('hidden');
      return;
    }

    const neededBlocks = Math.max(1, Math.round(durationMinutes / 30));
    const totalBlocks = (endHour - startHour) * 2;
    const essentialSet = new Set(essentialIds);
    const candidates = [];

    dates.forEach((dStr) => {
      for (let startB = 0; startB <= totalBlocks - neededBlocks; startB++) {
        let essentialFailed = false;
        let score = 0;
        let fullCount = 0;
        const inNames = [];
        const maybeNames = [];

        for (const p of participantArr) {
          let minVal = 1;
          for (let b = startB; b < startB + neededBlocks; b++) {
            const v = p.slots?.[`${dStr}|${b}`] || 0;
            if (v < minVal) minVal = v;
          }
          if (essentialSet.has(p.id) && minVal === 0) {
            essentialFailed = true;
            break;
          }
          if (minVal === 1) {
            score += 1;
            fullCount++;
            inNames.push(p.name);
          } else if (minVal === 0.5) {
            score += 0.5;
            maybeNames.push(p.name);
          }
        }

        if (essentialFailed || score === 0) continue;

        const pct = Math.round((score / totalPeople) * 100);
        const { dow, monDay } = formatDateHeader(dStr);
        const startT = formatBlockTime(startHour, startB);
        const endT = formatBlockTime(startHour, startB + neededBlocks);

        candidates.push({
          date: dStr,
          startBlock: startB,
          endBlock: startB + neededBlocks,
          score,
          fullCount,
          totalPeople,
          pct,
          dateLabel: `${dow}, ${monDay}`,
          timeLabel: `${startT} – ${endT}`,
          summaryLabel: `${Number.isInteger(score) ? score : score.toFixed(1)}/${totalPeople} (${pct}%)`,
          inNames,
          maybeNames
        });
      }
    });

    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.fullCount !== a.fullCount) return b.fullCount - a.fullCount;
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startBlock - b.startBlock;
    });

    // Pick Top 3 distinct non-overlapping (or minimally overlapping) windows
    const picked = [];
    for (const cand of candidates) {
      const overlapsPicked = picked.some(
        (p) => p.date === cand.date && !(cand.endBlock <= p.startBlock || cand.startBlock >= p.endBlock)
      );
      if (!overlapsPicked) {
        picked.push(cand);
        if (picked.length === 3) break;
      }
    }
    topSlots = picked;

    if (topSlots.length === 0) {
      leaderboardList.innerHTML = '<p class="inspector-empty">No contiguous window satisfies all participants & essential filters yet.</p>';
      exportFallbackActions.classList.add('hidden');
      return;
    }

    leaderboardList.innerHTML = '';
    topSlots.forEach((slot, idx) => {
      const card = document.createElement('div');
      card.className = `slot-rank-card ${idx === 0 ? 'rank-1' : ''}`;
      card.innerHTML = `
        <div class="slot-rank-top">
          <span class="rank-badge">#${idx + 1} ${idx === 0 ? 'LOCKED IN' : 'CONTENDER'}</span>
          <span class="slot-pct">${slot.summaryLabel}</span>
        </div>
        <div class="slot-when">${slot.dateLabel} • ${slot.timeLabel}</div>
        <div class="slot-meta">IN: ${slot.inNames.join(', ') || 'None'}${slot.maybeNames.length ? ` | IF NEEDED: ${slot.maybeNames.join(', ')}` : ''}</div>
      `;

      const actionsRow = document.createElement('div');
      actionsRow.className = 'slot-actions-row';

      const lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.className = 'btn btn-primary btn-sm';
      const isThisLocked =
        lockedSlot &&
        lockedSlot.date === slot.date &&
        lockedSlot.startBlock === slot.startBlock &&
        lockedSlot.endBlock === slot.endBlock;
      lockBtn.textContent = isThisLocked ? '✓ FINALIZED' : '🔒 FINALIZE & LOCK';
      lockBtn.addEventListener('click', () => lockSlot(slot));

      const icsBtn = document.createElement('button');
      icsBtn.type = 'button';
      icsBtn.className = 'btn btn-cream btn-sm';
      icsBtn.textContent = '.ICS';
      icsBtn.title = 'Download Calendar Invite';
      icsBtn.addEventListener('click', () => downloadIcsFile(slot));

      actionsRow.appendChild(lockBtn);
      actionsRow.appendChild(icsBtn);
      card.appendChild(actionsRow);
      leaderboardList.appendChild(card);
    });

    exportFallbackActions.classList.remove('hidden');
  }

  async function lockSlot(slot) {
    if (!currentRoom) return;
    try {
      const res = await fetch(`/api/rooms/${currentRoom.id}/lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockedSlot: slot })
      });
      if (res.ok) {
        const updated = await res.json();
        broadcastLocalSync(updated);
        applyRoomState(updated);
        showToast(slot ? 'SLOT LOCKED IN! READY TO EXPORT .ICS.' : 'SLOT UNLOCKED.');
      }
    } catch (_) {
      showToast('Failed to update locked slot.');
    }
  }

  // --- RFC 5545 .ics Calendar Export ---
  function toIcsTimestamp(dateStr, startHour, blockIdx) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const totalMins = startHour * 60 + blockIdx * 30;
    const hh = Math.floor(totalMins / 60);
    const mm = totalMins % 60;
    return `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`;
  }

  function downloadIcsFile(slot) {
    if (!currentRoom || !slot) return;
    const dtStart = toIcsTimestamp(slot.date, currentRoom.startHour, slot.startBlock);
    const dtEnd = toIcsTimestamp(slot.date, currentRoom.startHour, slot.endBlock);
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const uid = `lockin-${currentRoom.id}-${slot.date}-${slot.startBlock}@heatslot.local`;

    const desc = [
      `Scheduled via LOCK IN (Room ${currentRoom.id})`,
      `Overlap: ${slot.summaryLabel}`,
      `Confirmed In: ${slot.inNames.join(', ') || 'None'}`,
      slot.maybeNames.length ? `If Needed: ${slot.maybeNames.join(', ')}` : ''
    ]
      .filter(Boolean)
      .join('\\n');

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LOCK IN//HEATSLOT//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `SUMMARY:${currentRoom.title}`,
      `DESCRIPTION:${desc}`,
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentRoom.title.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}_${slot.date}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('DOWNLOADED .ICS CALENDAR INVITE!');
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  init();
})();
