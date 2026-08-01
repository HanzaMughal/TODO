/* ============================================================
   Glass Tasks — app.js
   Vanilla JS: state, rendering, gestures, sheets, theming.
   ============================================================ */
(() => {
'use strict';

/* ---------------- helpers ---------------- */
const $  = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
const clamp   = (v, a, b) => Math.min(b, Math.max(a, v));
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPRING  = 'cubic-bezier(0.32, 0.72, 0, 1)';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
  m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

const store = {
  get(k, fb) { try { const v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); } catch (e) { return fb; } },
  set(k, v)  { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
};

/* ---------------- state ---------------- */
const CATEGORIES = ['Work', 'Personal', 'Health', 'Errands'];

function seedTasks() {
  const day = 86400000, now = Date.now();
  const d = off => new Date(now + off).toISOString().slice(0, 10);
  return [
    { id: uid(), title: 'Design the Liquid Glass nav bar', notes: 'Specular highlight + collapse on scroll', priority: 'high',   category: 'Work',     due: d(0),     done: false, createdAt: now - 5000 },
    { id: uid(), title: 'Buy groceries',                   notes: 'Eggs, spinach, sourdough',                 priority: 'medium', category: 'Errands',  due: d(day),   done: false, createdAt: now - 4000 },
    { id: uid(), title: 'Ship the iOS 27 prototype',       notes: '',                                         priority: 'high',   category: 'Work',     due: d(2*day), done: false, createdAt: now - 3000 },
    { id: uid(), title: 'Read 20 pages of a book',         notes: '',                                         priority: 'low',    category: 'Personal', due: '',       done: false, createdAt: now - 2000 },
    { id: uid(), title: 'Morning run — 5k',                notes: '',                                         priority: 'low',    category: 'Health',   due: d(0),     done: true,  createdAt: now - 1000 }
  ];
}

const state = {
  tasks:    store.get('glasstasks.tasks', null) || seedTasks(),
  filter:   'all',
  search:   '',
  settings: Object.assign({ theme: 'system', glass: 60 }, store.get('glasstasks.settings', {})),
  editingId: null
};
const saveTasks    = () => store.set('glasstasks.tasks', state.tasks);
const saveSettings = () => store.set('glasstasks.settings', state.settings);

/* ---------------- element refs ---------------- */
const root           = document.documentElement;
const screenEl       = $('#screen');
const scrollView     = $('#scrollView');
const navbar         = $('#navbar');
const listEl         = $('#taskList');
const emptyEl        = $('#emptyState');
const emptyText      = $('#emptyText');
const fab            = $('#fab');
const scrim          = $('#scrim');
const morph          = $('#morph');
const taskSheet      = $('#taskSheet');
const settingsSheet  = $('#settingsSheet');
const sheetHeading   = $('#sheetHeading');
const titleInput     = $('#taskTitle');
const notesInput     = $('#taskNotes');
const dueInput       = $('#taskDue');
const saveBtn        = $('#saveBtn');
const priorityRow    = $('#priorityRow');
const categoryRow    = $('#categoryRow');
const searchInput    = $('#searchInput');
const clearSearchBtn = $('#clearSearch');
const glassSlider    = $('#glassSlider');
const glassValue     = $('#glassValue');
const gpBlur         = $('#gpBlur');

/* ---------------- theme + Liquid Glass intensity ---------------- */
const mqlDark = window.matchMedia('(prefers-color-scheme: dark)');
const effectiveTheme = () =>
  state.settings.theme === 'system' ? (mqlDark.matches ? 'dark' : 'light') : state.settings.theme;

function applyGlass() {
  const t    = clamp(state.settings.glass, 0, 100) / 100;
  const dark = effectiveTheme() === 'dark';
  const blur = 8 + t * 32;                 // 8px – 40px
  const a    = 0.35 + t * 0.35;            // fill alpha
  const rgb  = dark ? '40,40,44' : '255,255,255';
  root.style.setProperty('--glass-blur', blur.toFixed(1) + 'px');
  root.style.setProperty('--glass-saturate', Math.round(120 + t * 80) + '%');
  root.style.setProperty('--glass-fill', `rgba(${rgb},${a.toFixed(2)})`);
  root.style.setProperty('--glass-fill-strong', `rgba(${rgb},${Math.min(0.92, a + 0.18).toFixed(2)})`);
  glassValue.textContent = Math.round(state.settings.glass);
  gpBlur.textContent = Math.round(blur) + 'px blur';
}

function applyTheme() {
  root.dataset.theme = effectiveTheme();
  applyGlass(); // glass fill base color depends on theme
}
mqlDark.addEventListener('change', () => { if (state.settings.theme === 'system') applyTheme(); });

/* ---------------- rendering ---------------- */
const CHECK_SVG =
  '<svg viewBox="0 0 24 24" class="ck-svg" aria-hidden="true">' +
    '<circle class="ring" cx="12" cy="12" r="8.6"/>' +
    '<path class="ck" d="M8.3 12.5l2.4 2.4 4.9-5.3"/>' +
  '</svg>';

function fmtDue(due) {
  if (!due) return '';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(due + 'T00:00:00');
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0)  return 'Today';
  if (diff === 1)  return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function visibleTasks() {
  const q = state.search.trim().toLowerCase();
  return state.tasks
    .filter(t => state.filter === 'all' ? true : state.filter === 'active' ? !t.done : t.done)
    .filter(t => !q || t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q))
    .sort((a, b) => (a.done - b.done) || (b.createdAt - a.createdAt));
}

function taskHTML(t) {
  const due = fmtDue(t.due);
  const overdue = t.due && !t.done && new Date(t.due + 'T23:59:59') < new Date();
  return `
  <div class="task-item" data-id="${t.id}">
    <div class="task-actions" aria-hidden="true">
      <div class="action act-complete"><svg class="icon"><use href="#i-check-circle"/></svg><span>${t.done ? 'Undo' : 'Done'}</span></div>
      <div class="action act-delete"><svg class="icon"><use href="#i-trash"/></svg><span>Delete</span></div>
    </div>
    <div class="task-card glass${t.done ? ' done' : ''}" role="button" tabindex="0" aria-label="Edit task: ${esc(t.title)}">
      <button class="check-btn" type="button" aria-pressed="${t.done}" aria-label="${t.done ? 'Mark as not done' : 'Mark as done'}">${CHECK_SVG}<span class="fill" aria-hidden="true"></span></button>
      <div class="task-body">
        <div class="task-title">${esc(t.title)}</div>
        ${(due || t.category || t.notes) ? `<div class="task-meta">
          ${due ? `<span class="meta-date${overdue ? ' overdue' : ''}"><svg class="icon"><use href="#i-calendar"/></svg>${due}</span>` : ''}
          ${t.category ? `<span class="chip p-${t.priority}">${esc(t.category)}</span>` : ''}
          ${t.notes ? `<span class="meta-notes">${esc(t.notes)}</span>` : ''}
        </div>` : ''}
      </div>
      <button class="delete-btn glass" type="button" aria-label="Delete task: ${esc(t.title)}">
        <svg class="icon"><use href="#i-trash"/></svg>
      </button>
      <svg class="icon flag p-${t.priority}" aria-hidden="true"><use href="#i-flag"/></svg>
    </div>
  </div>`;
}

function render() {
  const tasks = visibleTasks();
  listEl.innerHTML = tasks.map(taskHTML).join('');
  emptyEl.hidden = tasks.length > 0;
  if (!tasks.length) {
    emptyText.textContent =
      state.search ? `No results for “${state.search}”.` :
      state.filter === 'done'   ? 'Nothing completed yet.' :
      state.filter === 'active' ? 'Nothing active — enjoy the calm.' :
      'No tasks yet — tap + to add one.';
  }
}

/* ---------------- list animations ---------------- */
function flipList(mutate) {
  if (REDUCED) { mutate(); return; }
  const before = new Map($$('.task-item', listEl).map(el => [el.dataset.id, el.getBoundingClientRect().top]));
  mutate();
  $$('.task-item', listEl).forEach(el => {
    const old = before.get(el.dataset.id);
    if (old == null) return;
    const dy = old - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) {
      el.animate(
        [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
        { duration: 380, easing: SPRING }
      );
    }
  });
}

function collapseOut(el, after) {
  if (REDUCED || !el.isConnected) { after(); return; }
  el.style.overflow = 'hidden';
  el.animate(
    [{ height: el.offsetHeight + 'px', marginBottom: '12px', opacity: 1 },
     { height: '0px', marginBottom: '0px', opacity: 0 }],
    { duration: 300, easing: SPRING, fill: 'forwards' }
  ).onfinish = after;
}

function animateInsert(id) {
  if (REDUCED) return;
  const el = listEl.querySelector(`.task-item[data-id="${id}"]`);
  if (!el) return;
  el.style.overflow = 'hidden';
  const h = el.offsetHeight;
  el.animate(
    [{ height: '0px', marginBottom: '0px', opacity: 0, transform: 'scale(.94)' },
     { height: h + 'px', marginBottom: '12px', opacity: 1, transform: 'scale(1)' }],
    { duration: 340, easing: SPRING }
  ).onfinish = () => { el.style.overflow = ''; };
}

/* ---------------- complete / delete ---------------- */
function toggleDone(id, itemEl) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;
  saveTasks();
  const card = itemEl.querySelector('.task-card');
  card.classList.toggle('done', t.done);
  card.querySelector('.check-btn').setAttribute('aria-pressed', String(t.done));
  itemEl.classList.add('tick');
  setTimeout(() => itemEl.classList.remove('tick'), 420);
  setTimeout(() => {
    if ((state.filter === 'active' && t.done) || (state.filter === 'done' && !t.done)) {
      collapseOut(itemEl, render);
    } else {
      flipList(render);
    }
  }, REDUCED ? 0 : 600);
}

function deleteTask(id, itemEl) {
  itemEl.classList.add('tick'); // haptic-style visual pulse
  state.tasks = state.tasks.filter(t => t.id !== id);
  saveTasks();
  setTimeout(() => collapseOut(itemEl, render), REDUCED ? 0 : 120);
}

/* ---------------- click / keyboard ---------------- */
let suppressClick = false;

listEl.addEventListener('click', e => {
  if (suppressClick) { suppressClick = false; return; }
  const deleteBtn = e.target.closest('.delete-btn');
  const checkBtn = e.target.closest('.check-btn');
  const card = e.target.closest('.task-card');
  if (deleteBtn) {
    const item = deleteBtn.closest('.task-item');
    deleteTask(item.dataset.id, item);
  } else if (checkBtn) {
    const item = checkBtn.closest('.task-item');
    toggleDone(item.dataset.id, item);
  } else if (card) {
    openTaskSheet(card.closest('.task-item').dataset.id);
  }
});

listEl.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('task-card')) {
    e.preventDefault();
    openTaskSheet(e.target.closest('.task-item').dataset.id);
  }
});

/* ---------------- swipe gestures (mouse + touch) ---------------- */
const REVEAL = 96;
let swipe = null;

listEl.addEventListener('pointerdown', e => {
  const card = e.target.closest('.task-card');
  if (!card || e.button > 0) return;
  swipe = { card, item: card.closest('.task-item'), x0: e.clientX, y0: e.clientY, dx: 0, active: false, id: e.pointerId };
});

listEl.addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x0;
  const dy = e.clientY - swipe.y0;
  if (!swipe.active) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipe.active = true;
      try { swipe.card.setPointerCapture(e.pointerId); } catch (err) {}
      swipe.card.classList.add('swiping');
    } else if (Math.abs(dy) > 12) {
      swipe = null; // vertical scroll wins
      return;
    } else return;
  }
  let x = dx;
  if (Math.abs(x) > REVEAL) x = Math.sign(x) * (REVEAL + (Math.abs(x) - REVEAL) * 0.25); // rubber-band
  swipe.dx = x;
  swipe.card.style.transform = `translateX(${x}px)`;
  swipe.item.classList.toggle('show-delete', x < -8);
  swipe.item.classList.toggle('show-complete', x > 8);
});

function endSwipe(e) {
  if (!swipe || (e && e.pointerId !== swipe.id)) return;
  const s = swipe; swipe = null;
  if (!s.active) return;
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 350);

  const w = s.item.offsetWidth;
  const card = s.card;
  card.classList.remove('swiping');
  card.classList.add('snapping');
  const cleanup = () => {
    card.classList.remove('snapping');
    card.style.transform = '';
    card.style.opacity = '';
    s.item.classList.remove('show-delete', 'show-complete');
  };

  if (s.dx < -w * 0.35) {                          // delete
    card.style.transform = `translateX(${-w - 60}px)`;
    card.style.opacity = '0';
    setTimeout(() => { cleanup(); deleteTask(s.item.dataset.id, s.item); }, REDUCED ? 0 : 200);
  } else if (s.dx > w * 0.35) {                    // complete / undo
    card.style.transform = 'translateX(0)';
    setTimeout(cleanup, 320);
    toggleDone(s.item.dataset.id, s.item);
  } else {                                         // snap back
    card.style.transform = 'translateX(0)';
    setTimeout(cleanup, 320);
  }
}
listEl.addEventListener('pointerup', endSwipe);
listEl.addEventListener('pointercancel', endSwipe);

/* ---------------- nav bar collapse on scroll (continuous) ---------------- */
let ticking = false;
scrollView.addEventListener('scroll', () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    navbar.style.setProperty('--navp', clamp((scrollView.scrollTop - 6) / 42, 0, 1).toFixed(3));
    ticking = false;
  });
}, { passive: true });

/* ---------------- segmented controls (sliding indicator) ---------------- */
function initSegmented(el, initial, onChange) {
  const btns = $$('button', el);
  const ind = $('.seg-indicator', el);
  let index = initial;
  function move(i, animate = true, fire = true) {
    index = i;
    btns.forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
    if (!animate || REDUCED) ind.style.transition = 'none';
    ind.style.width = btns[i].offsetWidth + 'px';
    ind.style.transform = `translateX(${btns[i].offsetLeft}px)`;
    if (!animate || REDUCED) requestAnimationFrame(() => { ind.style.transition = ''; });
    if (fire) onChange(btns[i].dataset.value, i);
  }
  btns.forEach((b, i) => b.addEventListener('click', () => move(i)));
  window.addEventListener('resize', () => move(index, false, false));
  requestAnimationFrame(() => move(index, false, false));
  return { move };
}

initSegmented($('#filterSeg'), 0, v => { state.filter = v; render(); });
initSegmented($('#appearanceSeg'),
  Math.max(0, ['light', 'dark', 'system'].indexOf(state.settings.theme)),
  v => { state.settings.theme = v; saveSettings(); applyTheme(); });

/* ---------------- search ---------------- */
searchInput.addEventListener('input', () => {
  state.search = searchInput.value;
  clearSearchBtn.hidden = !searchInput.value;
  render();
});
clearSearchBtn.addEventListener('click', () => {
  searchInput.value = '';
  state.search = '';
  clearSearchBtn.hidden = true;
  render();
  searchInput.focus();
});

/* ---------------- chips ---------------- */
let selectedPriority = 'medium';
let selectedCategory = null;

function buildChips() {
  priorityRow.innerHTML = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]
    .map(([v, l]) => `<button type="button" class="chip-btn p-${v}" data-value="${v}">${l}</button>`).join('');
  categoryRow.innerHTML = CATEGORIES
    .map(c => `<button type="button" class="chip-btn" data-value="${c}">${c}</button>`).join('');
}
function markChips(row, value) {
  $$('.chip-btn', row).forEach(b => b.classList.toggle('selected', b.dataset.value === value));
}
priorityRow.addEventListener('click', e => {
  const b = e.target.closest('.chip-btn'); if (!b) return;
  selectedPriority = b.dataset.value;
  markChips(priorityRow, selectedPriority);
});
categoryRow.addEventListener('click', e => {
  const b = e.target.closest('.chip-btn'); if (!b) return;
  selectedCategory = selectedCategory === b.dataset.value ? null : b.dataset.value;
  markChips(categoryRow, selectedCategory);
});

/* ---------------- sheets (open / close / drag-to-dismiss) ---------------- */
let openSheetEl = null;

function showScrim() {
  scrim.hidden = false;
  requestAnimationFrame(() => scrim.classList.add('visible'));
}
function hideScrim() {
  scrim.classList.remove('visible');
  setTimeout(() => { scrim.hidden = true; scrim.style.opacity = ''; }, REDUCED ? 0 : 320);
}
scrim.addEventListener('click', () => { if (openSheetEl) closeSheet(openSheetEl); });

function openSheet(sheet, { morphFromFab = false } = {}) {
  if (openSheetEl) return;
  openSheetEl = sheet;
  clearTimeout(sheet._hideTimer);
  showScrim();

  if (morphFromFab && !REDUCED) {
    // Shared-element morph: FAB rect → sheet rect
    const screenRect = screenEl.getBoundingClientRect();
    const fr = fab.getBoundingClientRect();
    sheet.hidden = false;
    sheet.classList.add('open', 'instant');
    sheet.style.visibility = 'hidden';
    const sr = sheet.getBoundingClientRect();
    sheet.classList.remove('open', 'instant');
    sheet.style.visibility = '';

    const from = { left: fr.left - screenRect.left, top: fr.top - screenRect.top, w: fr.width, h: fr.height };
    const to   = { left: sr.left - screenRect.left, top: sr.top - screenRect.top, w: sr.width, h: sr.height };

    morph.hidden = false;
    Object.assign(morph.style, {
      left: from.left + 'px', top: from.top + 'px',
      width: from.w + 'px', height: from.h + 'px', borderRadius: '30px'
    });
    fab.classList.add('fab-hidden');

    morph.animate([
      { left: from.left + 'px', top: from.top + 'px', width: from.w + 'px', height: from.h + 'px', borderRadius: '30px' },
      { left: to.left + 'px',   top: to.top + 'px',   width: to.w + 'px',   height: to.h + 'px',   borderRadius: '36px' }
    ], { duration: 400, easing: SPRING, fill: 'forwards' }).onfinish = () => {
      sheet.classList.add('open', 'instant');
      requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.remove('instant')));
      morph.hidden = true;
    };
  } else {
    sheet.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.add('open')));
  }
}

function closeSheet(sheet) {
  if (!sheet) return;
  openSheetEl = null;
  hideScrim();
  sheet.classList.remove('open', 'dragging');
  sheet.style.transform = '';
  if (sheet === taskSheet) setTimeout(() => fab.classList.remove('fab-hidden'), 100);
  sheet._hideTimer = setTimeout(() => { sheet.hidden = true; }, REDUCED ? 0 : 430);
}

$$('.sheet').forEach(sheet => {
  const zone = $('.sheet-grab', sheet);
  let drag = null;
  zone.addEventListener('pointerdown', e => {
    drag = { y0: e.clientY, dy: 0, id: e.pointerId };
    try { zone.setPointerCapture(e.pointerId); } catch (err) {}
    sheet.classList.add('dragging');
  });
  zone.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    let dy = e.clientY - drag.y0;
    dy = dy > 0 ? dy : dy * 0.2; // resistance when pulling up
    drag.dy = dy;
    sheet.style.transform = `translateY(${dy}px)`;
    scrim.style.opacity = String(1 - clamp(dy / sheet.offsetHeight, 0, 0.9));
  });
  const end = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const dy = drag.dy; drag = null;
    sheet.classList.remove('dragging');
    if (dy > sheet.offsetHeight * 0.3) closeSheet(sheet);
    else { sheet.style.transform = ''; scrim.style.opacity = ''; }
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && openSheetEl) closeSheet(openSheetEl);
});

/* ---------------- task sheet: open / save ---------------- */
function openTaskSheet(id = null) {
  state.editingId = id;
  const t = id ? state.tasks.find(x => x.id === id) : null;
  sheetHeading.textContent = t ? 'Edit Task' : 'New Task';
  saveBtn.textContent = t ? 'Save' : 'Add Task';
  titleInput.value = t ? t.title : '';
  notesInput.value = t ? (t.notes || '') : '';
  dueInput.value = t ? (t.due || '') : '';
  selectedPriority = t ? t.priority : 'medium';
  selectedCategory = t ? (t.category || null) : null;
  markChips(priorityRow, selectedPriority);
  markChips(categoryRow, selectedCategory);
  openSheet(taskSheet, { morphFromFab: !id });
  setTimeout(() => titleInput.focus({ preventScroll: true }), REDUCED ? 0 : 400);
}

$('#taskForm').addEventListener('submit', e => {
  e.preventDefault();
  const title = titleInput.value.trim();
  if (!title) {
    titleInput.classList.add('shake');
    setTimeout(() => titleInput.classList.remove('shake'), 450);
    titleInput.focus();
    return;
  }
  const data = {
    title,
    notes: notesInput.value.trim(),
    due: dueInput.value || '',
    priority: selectedPriority,
    category: selectedCategory
  };
  if (state.editingId) {
    Object.assign(state.tasks.find(x => x.id === state.editingId), data);
    saveTasks();
    closeSheet(taskSheet);
    flipList(render);
  } else {
    const t = Object.assign({ id: uid(), done: false, createdAt: Date.now() }, data);
    state.tasks.push(t);
    saveTasks();
    closeSheet(taskSheet);
    render();
    animateInsert(t.id);
  }
  state.editingId = null;
});

$('#cancelBtn').addEventListener('click', () => closeSheet(taskSheet));
fab.addEventListener('click', () => openTaskSheet(null));
$('#settingsBtn').addEventListener('click', () => openSheet(settingsSheet));
$('#settingsDone').addEventListener('click', () => closeSheet(settingsSheet));

/* ---------------- Liquid Glass intensity slider ---------------- */
glassSlider.addEventListener('input', () => {
  state.settings.glass = +glassSlider.value;
  applyGlass();
  saveSettings();
});

/* ---------------- specular highlight tracking ---------------- */
let lastGlass = null;
screenEl.addEventListener('pointermove', e => {
  const g = e.target.closest ? e.target.closest('.glass') : null;
  if (lastGlass && lastGlass !== g) {
    lastGlass.style.removeProperty('--mx');
    lastGlass.style.removeProperty('--my');
    lastGlass = null;
  }
  if (g) {
    const r = g.getBoundingClientRect();
    const mx = clamp(((e.clientX - r.left) / r.width  - 0.5) * 14, -8, 8);
    const my = clamp(((e.clientY - r.top)  / r.height - 0.5) * 14, -8, 8);
    g.style.setProperty('--mx', mx.toFixed(1) + 'px');
    g.style.setProperty('--my', my.toFixed(1) + 'px');
    lastGlass = g;
  }
});
window.addEventListener('deviceorientation', e => {
  if (e.gamma == null || e.beta == null) return;
  screenEl.style.setProperty('--mx', (clamp(e.gamma / 45, -1, 1) * 8).toFixed(1) + 'px');
  screenEl.style.setProperty('--my', (clamp((e.beta - 45) / 45, -1, 1) * 8).toFixed(1) + 'px');
});

/* ---------------- status bar clock ---------------- */
const timeEl = $('#statusTime');
function tickClock() {
  timeEl.textContent = new Date()
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .replace(/\s?[AP]M/i, '');
}
tickClock();
setInterval(tickClock, 20000);

/* ---------------- init ---------------- */
buildChips();
applyTheme();
glassSlider.value = state.settings.glass;
applyGlass();
render();

})();