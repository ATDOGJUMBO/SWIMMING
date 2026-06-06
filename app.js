/* =============================================
   🌊 OVERNIGHT SWIM PARTY – APP LOGIC
   ============================================= */

(function () {
  'use strict';

  // ─── STATE ────────────────────────────────────────────────
  const STATE_KEY = 'swimPartyRSVPs_v2';

  let currentYear, currentMonth;
  let selectedDates = new Set();   // ISO date strings for current user session
  let rsvps = loadRSVPs();         // [{name, emoji, dates: [], note, id}]

  // ─── INIT ─────────────────────────────────────────────────
  (function init() {
    const now = new Date();
    currentYear  = now.getFullYear();
    currentMonth = now.getMonth();

    buildCalendar();
    renderAttendees();
    bindEvents();
  })();

  // ─── PERSISTENCE ──────────────────────────────────────────
  function loadRSVPs() {
    try {
      return JSON.parse(localStorage.getItem(STATE_KEY)) || [];
    } catch {
      return [];
    }
  }

  function saveRSVPs() {
    localStorage.setItem(STATE_KEY, JSON.stringify(rsvps));
  }

  // ─── CALENDAR ─────────────────────────────────────────────
  function buildCalendar() {
    const grid     = document.getElementById('calendar-grid');
    const label    = document.getElementById('cal-month-year');
    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay  = new Date(currentYear, currentMonth + 1, 0);
    const today    = new Date();
    today.setHours(0, 0, 0, 0);

    label.textContent = firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    grid.innerHTML = '';

    // Popularity map: ISO date → [emoji array]
    const popularityMap = {};
    rsvps.forEach(r => {
      r.dates.forEach(d => {
        if (!popularityMap[d]) popularityMap[d] = [];
        popularityMap[d].push(r.emoji);
      });
    });

    // Empty cells before first day
    for (let i = 0; i < firstDay.getDay(); i++) {
      const empty = document.createElement('div');
      empty.className = 'cal-day cal-empty';
      grid.appendChild(empty);
    }

    // Day cells
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const date    = new Date(currentYear, currentMonth, d);
      const iso     = toISO(date);
      const isPast  = date < today;
      const isToday = date.getTime() === today.getTime();

      const cell = document.createElement('div');
      cell.className = 'cal-day';
      cell.dataset.iso = iso;
      cell.textContent = d;
      cell.setAttribute('role', 'button');
      cell.setAttribute('tabindex', isPast ? '-1' : '0');
      cell.setAttribute('aria-label', `${date.toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric'})}${selectedDates.has(iso) ? ' – selected' : ''}`);

      if (isPast)  cell.classList.add('cal-past');
      if (isToday) cell.classList.add('cal-today');
      if (selectedDates.has(iso)) cell.classList.add('cal-selected');

      const attendeesOnDay = popularityMap[iso];
      if (attendeesOnDay && attendeesOnDay.length > 0) {
        cell.classList.add('cal-popular');
        const avatars = document.createElement('div');
        avatars.className = 'cal-avatars';
        avatars.setAttribute('aria-hidden', 'true');
        // Show up to 3 avatars
        attendeesOnDay.slice(0, 3).forEach(emoji => {
          const s = document.createElement('span');
          s.textContent = emoji;
          avatars.appendChild(s);
        });
        cell.appendChild(avatars);
      }

      if (!isPast) {
        cell.addEventListener('click', () => toggleDate(iso, cell));
        cell.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleDate(iso, cell);
          }
        });
      }

      grid.appendChild(cell);
    }
  }

  function toggleDate(iso, cell) {
    if (selectedDates.has(iso)) {
      selectedDates.delete(iso);
      cell.classList.remove('cal-selected');
      cell.setAttribute('aria-label', cell.getAttribute('aria-label').replace(' – selected', ''));
    } else {
      selectedDates.add(iso);
      cell.classList.add('cal-selected');
    }
    renderSelectedDates();
  }

  // ─── SELECTED DATES DISPLAY ───────────────────────────────
  function renderSelectedDates() {
    const container = document.getElementById('selected-dates-display');
    container.innerHTML = '';

    if (selectedDates.size === 0) {
      container.innerHTML = '<span class="no-dates-msg">← Click dates on the calendar</span>';
      return;
    }

    const sorted = [...selectedDates].sort();
    sorted.forEach(iso => {
      const tag = document.createElement('div');
      tag.className = 'date-tag';
      tag.innerHTML = `${formatDateShort(iso)} <span class="remove">✕</span>`;
      tag.title = 'Click to remove';
      tag.addEventListener('click', () => {
        selectedDates.delete(iso);
        // Deselect in calendar if visible
        const cell = document.querySelector(`.cal-day[data-iso="${iso}"]`);
        if (cell) cell.classList.remove('cal-selected');
        renderSelectedDates();
      });
      container.appendChild(tag);
    });
  }

  // ─── EMOJI PICKER ─────────────────────────────────────────
  function bindEvents() {
    // Emoji pick
    document.querySelectorAll('.emoji-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.emoji-opt').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        document.getElementById('selected-emoji').value = btn.dataset.emoji;
      });
    });

    // Month navigation
    document.getElementById('prev-month').addEventListener('click', () => {
      currentMonth--;
      if (currentMonth < 0) { currentMonth = 11; currentYear--; }
      buildCalendar();
    });

    document.getElementById('next-month').addEventListener('click', () => {
      currentMonth++;
      if (currentMonth > 11) { currentMonth = 0; currentYear++; }
      buildCalendar();
    });

    // Form submit
    document.getElementById('rsvp-form').addEventListener('submit', handleSubmit);
  }

  // ─── FORM SUBMIT ──────────────────────────────────────────
  function handleSubmit(e) {
    e.preventDefault();

    const name  = document.getElementById('name-input').value.trim();
    const emoji = document.getElementById('selected-emoji').value;
    const note  = document.getElementById('note-input').value.trim();
    const dates = [...selectedDates].sort();

    if (!name) {
      shakeElement(document.getElementById('name-input'));
      return;
    }

    if (dates.length === 0) {
      shakeElement(document.getElementById('calendar-card'));
      showToast('Please select at least one date on the calendar! 📅', '⚠️');
      return;
    }

    // Check if same name already submitted → update
    const existing = rsvps.find(r => r.name.toLowerCase() === name.toLowerCase() && r.emoji === emoji);
    if (existing) {
      existing.dates = [...new Set([...existing.dates, ...dates])];
      existing.note  = note || existing.note;
    } else {
      rsvps.push({ id: Date.now(), name, emoji, dates, note });
    }

    saveRSVPs();
    renderAttendees();
    buildCalendar(); // Refresh to show new popularity dots

    // Reset form
    document.getElementById('rsvp-form').reset();
    document.getElementById('selected-emoji').value = '🐬';
    document.querySelectorAll('.emoji-opt').forEach(b => b.classList.remove('selected'));
    document.querySelector('.emoji-opt[data-emoji="🐬"]').classList.add('selected');
    selectedDates.clear();
    renderSelectedDates();

    showToast(`${emoji} ${name}, you're on the list! See you at the pool! 🏊`, '🎉');

    // Scroll to attendees
    setTimeout(() => {
      document.getElementById('attendees').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 800);
  }

  // ─── ATTENDEES RENDER ─────────────────────────────────────
  function renderAttendees() {
    const grid   = document.getElementById('attendees-grid');
    const noMsg  = document.getElementById('no-attendees-msg');

    // Remove old cards (keep no-msg)
    grid.querySelectorAll('.attendee-card').forEach(c => c.remove());

    if (rsvps.length === 0) {
      noMsg.style.display = 'block';
      return;
    }

    noMsg.style.display = 'none';

    // Sort by name
    const sorted = [...rsvps].sort((a, b) => a.name.localeCompare(b.name));

    sorted.forEach((r, idx) => {
      const card = document.createElement('div');
      card.className = 'attendee-card';
      card.style.animationDelay = `${idx * 0.07}s`;
      card.innerHTML = `
        <div class="attendee-header">
          <div class="attendee-emoji">${r.emoji}</div>
          <div>
            <div class="attendee-name">${escapeHTML(r.name)}</div>
            ${r.note ? `<div class="attendee-note">"${escapeHTML(r.note)}"</div>` : ''}
          </div>
        </div>
        <div class="attendee-dates">
          ${r.dates.slice(0, 6).map(d => `<span class="attendee-date-badge">${formatDateShort(d)}</span>`).join('')}
          ${r.dates.length > 6 ? `<span class="attendee-date-badge">+${r.dates.length - 6} more</span>` : ''}
        </div>
      `;
      grid.appendChild(card);
    });
  }

  // ─── TOAST ────────────────────────────────────────────────
  let toastTimeout;
  function showToast(msg, icon = '🎉') {
    clearTimeout(toastTimeout);
    const toast  = document.getElementById('success-toast');
    const msgEl  = document.getElementById('toast-msg');
    const iconEl = toast.querySelector('.toast-icon');
    msgEl.textContent  = msg;
    iconEl.textContent = icon;
    toast.classList.add('show');
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 4000);
  }

  // ─── HELPERS ──────────────────────────────────────────────
  function toISO(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDateShort(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function shakeElement(el) {
    el.style.animation = 'none';
    el.offsetHeight; // reflow
    el.style.animation = 'shake 0.4s ease';
    el.addEventListener('animationend', () => { el.style.animation = ''; }, { once: true });
  }

  // Inject shake keyframe dynamically
  const shakeStyle = document.createElement('style');
  shakeStyle.textContent = `
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      15%, 45%, 75% { transform: translateX(-6px); }
      30%, 60%, 90% { transform: translateX(6px); }
    }
  `;
  document.head.appendChild(shakeStyle);

})();
