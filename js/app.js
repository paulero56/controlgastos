// Control de Gastos — pantallas, acciones y arranque.
import * as St from './state.js';
import { money, formatNumber, allCurrencies, defaultFormat, getFormat, currencyName } from './currency.js';
import * as D from './dates.js';
import { evaluate, press, display as calcDisplay, hasOperator, trimNumber } from './calc.js';
import { icon, ui, ICON_KEYS, COLORS } from './icons.js';
import { donut, bars } from './charts.js';
import { saveFile, toCSV, compressImage, reminderICS, openICS } from './files.js';
import { $, $$, esc, openSheet, closeSheet, closeSheetOf, closeAllSheets, sheetEntryOf, confirmDialog, alertDialog, toast, keypadHTML, pinPadHTML } from './ui.js';
import { requestPersistence, isPersistent } from './db.js';
import * as Cloud from './cloud.js';

const { S } = St;
export const APP_VERSION = '1.1.0';

const today0 = D.todayISO();
const V = {
  tab: 'home',
  month: D.startOfMonth(today0),
  day: today0,
  list: { month: D.startOfMonth(today0), q: '', type: 'all', catId: null },
  rep: { period: 'month', anchor: today0, type: 'expense', from: D.startOfMonth(today0), to: today0, selCat: null, selBar: null }
};
let persisted = false;

/* ======================= Utilidades ======================= */

const TITLES = { home: 'Mis finanzas', list: 'Movimientos', reports: 'Reportes', more: 'Ajustes' };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
const safeColor = c => /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#78716c';
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const dec = () => getFormat().decimals;

function signed(t) { return (t.type === 'income' ? '+' : '−') + money(t.amount); }

function compact(v) {
  const f = getFormat();
  const strip = s => s.endsWith(f.decimalSep + '0') ? s.slice(0, -2) : s;
  if (v >= 1e6) return strip(formatNumber(v / 1e6, 1)) + 'M';
  if (v >= 1e4) return formatNumber(v / 1e3, 0) + 'k';
  if (v >= 1e3) return strip(formatNumber(v / 1e3, 1)) + 'k';
  return formatNumber(Math.round(v), 0);
}

function parseAmount(s) {
  s = String(s || '').trim().replace(/[\s ]/g, '');
  const neg = /^[-−]/.test(s);
  s = s.replace(/[^0-9.,]/g, '');
  if (getFormat().decimalSep === ',') s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  const v = parseFloat(s);
  return Number.isFinite(v) ? (neg ? -v : v) : NaN;
}
const amountInputValue = v => v ? trimNumber(Math.abs(v), dec()).replace('.', getFormat().decimalSep) : '';

function catIcon(c, cls = '') {
  return `<span class="cat-ico ${cls}" style="--c:${safeColor(c.color)}">${icon(c.icon)}</span>`;
}

function txRow(t, { showDate = false } = {}) {
  const c = St.cat(t.catId);
  const sub = [showDate ? D.dayLabel(t.date) : '', t.note].filter(Boolean).map(esc).join(' · ');
  return `<button type="button" class="tx-row" data-act="edit-tx" data-id="${esc(t.id)}">
    ${catIcon(c)}
    <span class="tx-main"><span class="tx-cat">${esc(c.name)}</span>${sub ? `<span class="tx-sub">${sub}</span>` : ''}</span>
    ${t.photos && t.photos.length ? `<span class="tx-flag" title="Con foto">${ui('camera', 'ui sm')}</span>` : ''}
    ${t.remId ? `<span class="tx-flag" title="Recurrente">${ui('repeat', 'ui sm')}</span>` : ''}
    <span class="tx-amt ${t.type === 'income' ? 'inc' : 'exp'}">${signed(t)}</span>
  </button>`;
}

function empty(title, text, btn = '') {
  return `<div class="empty"><div class="empty-art" aria-hidden="true">${ui('coin', 'ui xl')}</div><h3>${title}</h3><p>${text}</p>${btn}</div>`;
}

function daysBetween(a, b) { return Math.round((D.fromISO(b) - D.fromISO(a)) / 864e5); }

const photoURLs = new Map();
async function photoURL(id) {
  if (photoURLs.has(id)) return photoURLs.get(id);
  const b = await St.getPhoto(id);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  photoURLs.set(id, u);
  return u;
}

/* ======================= Navegación ======================= */

function switchTab(tab) {
  V.tab = tab;
  $$('.screen').forEach(s => { s.hidden = s.id !== 'screen-' + tab; });
  $$('.tab[data-tab]').forEach(b => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('is-active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#screen-title').textContent = TITLES[tab];
  document.getElementById('app').dataset.tab = tab;
  render();
  window.scrollTo(0, 0);
}

function render() {
  renderTopActions();
  if (V.tab === 'home') renderHome();
  else if (V.tab === 'list') renderList();
  else if (V.tab === 'reports') renderReports();
  else renderMore();
}

function syncChip() {
  const s = St.syncInfo();
  if (!s.uid || !s.live || s.online || Date.now() - liveSince < 4000) return '';
  return `<span class="sync-chip" title="Los cambios se guardan en el teléfono y se suben al conectarte">${ui('cloud', 'ui sm')}Sin conexión${s.pending ? ` · ${s.pending}` : ''}</span>`;
}

function renderTopActions() {
  const el = $('#topbar-actions');
  const t = D.todayISO();
  let h = syncChip();
  if (V.tab === 'home' && (V.day !== t || V.month !== D.startOfMonth(t))) h += '<button type="button" class="top-btn" data-act="go-today">Hoy</button>';
  else if (V.tab === 'reports') h += `<button type="button" class="top-btn" data-act="export-period" aria-label="Exportar periodo a CSV">${ui('share', 'ui')}<span>CSV</span></button>`;
  el.innerHTML = h;
}

/* ======================= Inicio ======================= */

function renderHome() {
  const el = $('#screen-home');
  const today = D.todayISO();
  const m = V.month, to = D.endOfMonth(m);
  const t = St.totals(St.txBetween(m, to));
  const bal = St.balanceTotal();
  const days = St.byDay(m, to);
  const grid = D.monthGrid(m, S.settings.weekStart);
  const dayTx = S.tx.filter(x => x.date === V.day);
  const dt = St.totals(dayTx);

  const cells = grid.flat().map(d => {
    const v = days.get(d);
    const out = D.monthKey(d) !== D.monthKey(m);
    const cls = ['day', out && 'out', d === today && 'today', d === V.day && 'sel'].filter(Boolean).join(' ');
    const label = D.longDate(d) + (v ? `: ingresos ${money(v.inc)}, gastos ${money(v.exp)}` : '');
    return `<button type="button" class="${cls}" data-act="pick-day" data-date="${d}" aria-label="${esc(label)}"${d === V.day ? ' aria-pressed="true"' : ''}>
      <span class="dn">${Number(d.slice(8))}</span>
      ${v && v.inc ? `<span class="di">${compact(v.inc)}</span>` : ''}
      ${v && v.exp ? `<span class="de">${compact(v.exp)}</span>` : ''}
    </button>`;
  }).join('');

  el.innerHTML = `
    <section class="hero">
      <div class="hero-bal">
        <span class="lbl">Saldo total</span>
        <strong class="big${bal < 0 ? ' neg' : ''}">${money(bal)}</strong>
      </div>
      <p class="hero-cap">Resumen de ${esc(D.monthLabel(m).toLowerCase())}</p>
      <div class="hero-row">
        <div><span class="lbl">Ingresos</span><b class="h-inc">${money(t.inc)}</b></div>
        <div><span class="lbl">Gastos</span><b class="h-exp">${money(t.exp)}</b></div>
        <div><span class="lbl">Balance</span><b>${money(t.net, { sign: 'always' })}</b></div>
      </div>
    </section>
    ${pendingCard()}
    <section class="card cal" aria-label="Calendario">
      <div class="cal-head">
        <button type="button" class="icon-btn" data-act="month-prev" aria-label="Mes anterior">${ui('chevL')}</button>
        <button type="button" class="cal-title" data-act="pick-month">${esc(D.monthLabel(m))}</button>
        <button type="button" class="icon-btn" data-act="month-next" aria-label="Mes siguiente">${ui('chevR')}</button>
      </div>
      <div class="cal-week" aria-hidden="true">${D.weekdayNames(S.settings.weekStart).map(n => `<span>${n}</span>`).join('')}</div>
      <div class="cal-grid" id="cal-grid">${cells}</div>
    </section>
    <section class="card day-card" aria-label="Movimientos del día">
      <header class="day-head">
        <div><h3>${esc(D.dayLabel(V.day))}</h3><span class="muted">${esc(D.longDate(V.day))}</span></div>
        <div class="day-tot">
          ${dt.inc ? `<span class="inc">+${money(dt.inc)}</span>` : ''}
          ${dt.exp ? `<span class="exp">−${money(dt.exp)}</span>` : ''}
        </div>
      </header>
      <div class="tx-list">${dayTx.length ? dayTx.map(x => txRow(x)).join('') : '<p class="day-empty">Sin movimientos este día.</p>'}</div>
      <button type="button" class="add-line" data-act="add-on-day">${ui('plus')}<span>Agregar en este día</span></button>
    </section>
    ${homeNotices()}`;
  bindCalendarSwipe();
}

function pendingCard() {
  let h = '';
  const pend = St.pendingReminders();
  if (pend.length) {
    h += `<section class="card due" aria-label="Pagos pendientes">
      <h3 class="card-title">${ui('bell', 'ui')} Pendientes</h3>
      ${pend.map(({ rem, date, extra }) => `
        <div class="due-row">
          ${catIcon(St.cat(rem.catId))}
          <div class="due-main"><b>${esc(rem.title)}</b><span>${esc(D.dayLabel(date))}${extra ? ` · y ${extra} más` : ''}</span></div>
          <span class="due-amt ${rem.type === 'income' ? 'inc' : 'exp'}">${money(rem.amount)}</span>
          <div class="due-btns">
            <button type="button" class="chip-btn" data-act="rem-skip" data-id="${esc(rem.id)}">Omitir</button>
            <button type="button" class="chip-btn is-primary" data-act="rem-pay" data-id="${esc(rem.id)}">Registrar</button>
          </div>
        </div>`).join('')}
    </section>`;
  }
  return h;
}

function homeNotices() {
  let h = '';
  if (isIOS && !isStandalone() && !S.settings.hideInstallHint) {
    h += `<div class="notice notice-install">
      <div>${ui('share', 'ui')}</div>
      <p><b>Instálala en tu iPhone.</b> Toca Compartir y luego <b>Agregar a inicio</b>. Así abre a pantalla completa y funciona sin internet.</p>
      <button type="button" class="icon-btn sm" data-act="hide-install" aria-label="Ocultar">${ui('close')}</button>
    </div>`;
  }
  const upc = St.upcomingReminders(7);
  if (upc.length) {
    h += `<section class="card upcoming" aria-label="Próximos pagos">
      <h3 class="card-title">${ui('repeat', 'ui')} Próximos 7 días</h3>
      ${upc.map(({ rem, date }) => `
        <button type="button" class="up-row" data-act="edit-rem" data-id="${esc(rem.id)}">
          ${catIcon(St.cat(rem.catId), 'sm')}
          <span class="up-main">${esc(rem.title)}<small>${esc(D.dayLabel(date))}${rem.auto ? ' · automático' : ''}</small></span>
          <span class="${rem.type === 'income' ? 'inc' : 'exp'}">${money(rem.amount)}</span>
        </button>`).join('')}
    </section>`;
  }
  const last = S.settings.lastBackup;
  if (!St.syncInfo().uid && S.tx.length >= 15 && (!last || daysBetween(last.slice(0, 10), D.todayISO()) > 30)) {
    h += `<div class="notice">
      <div>${ui('download', 'ui')}</div>
      <p><b>Haz un respaldo.</b> Tus datos viven solo en este teléfono. ${last ? 'Tu último respaldo fue hace más de un mes.' : 'Aún no tienes ninguno.'}</p>
      <button type="button" class="chip-btn is-primary" data-act="backup">Respaldar</button>
    </div>`;
  }
  return h;
}

function bindCalendarSwipe() {
  const g = $('#cal-grid');
  if (!g) return;
  let x0 = null, y0 = 0;
  g.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  g.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftMonth(dx < 0 ? 1 : -1);
  });
}

function shiftMonth(n) {
  V.month = D.addMonths(V.month, n);
  const t = D.todayISO();
  V.day = D.monthKey(t) === D.monthKey(V.month) ? t : V.month;
  render();
}

/* ======================= Movimientos ======================= */

function renderList() {
  const el = $('#screen-list');
  if (!el.dataset.ready) {
    el.innerHTML = `
      <div class="list-tools">
        <div class="month-nav" id="list-nav">
          <button type="button" class="icon-btn" data-act="list-prev" aria-label="Mes anterior">${ui('chevL')}</button>
          <button type="button" class="mn-title" data-act="list-today" id="list-month"></button>
          <button type="button" class="icon-btn" data-act="list-next" aria-label="Mes siguiente">${ui('chevR')}</button>
        </div>
        <label class="search">${ui('search')}<input type="search" id="list-q" placeholder="Buscar en todo el historial" autocomplete="off" enterkeyhint="search" aria-label="Buscar movimientos"></label>
        <div class="seg" id="list-type" role="group" aria-label="Tipo">
          <button type="button" data-act="list-type" data-v="all">Todos</button>
          <button type="button" data-act="list-type" data-v="expense">Gastos</button>
          <button type="button" data-act="list-type" data-v="income">Ingresos</button>
        </div>
      </div>
      <div id="list-body"></div>`;
    el.dataset.ready = '1';
    $('#list-q').addEventListener('input', e => { V.list.q = e.target.value; renderListBody(); });
  }
  renderListBody();
}

function renderListBody() {
  const q = norm(V.list.q.trim());
  $('#list-month').textContent = D.monthLabel(V.list.month);
  $('#list-nav').classList.toggle('is-off', !!q);
  $$('#list-type button').forEach(b => b.classList.toggle('is-on', b.dataset.v === V.list.type));

  let items = q ? S.tx.slice() : St.txBetween(V.list.month, D.endOfMonth(V.list.month));
  if (V.list.type !== 'all') items = items.filter(t => t.type === V.list.type);
  if (V.list.catId) items = items.filter(t => t.catId === V.list.catId);
  if (q) items = items.filter(t => norm(t.note).includes(q) || norm(St.cat(t.catId).name).includes(q) || formatNumber(t.amount).includes(q));
  const t = St.totals(items);

  const groups = new Map();
  items.forEach(x => { if (!groups.has(x.date)) groups.set(x.date, []); groups.get(x.date).push(x); });

  const chip = V.list.catId ? `<div class="filter-chip">${catIcon(St.cat(V.list.catId), 'xs')}<span>${esc(St.cat(V.list.catId).name)}</span><button type="button" data-act="list-clear-cat" aria-label="Quitar filtro">${ui('close', 'ui sm')}</button></div>` : '';

  $('#list-body').innerHTML = `
    ${chip}
    ${q ? `<p class="muted pad">${items.length} resultado${items.length === 1 ? '' : 's'} en todo el historial</p>` : ''}
    <div class="sum-strip">
      <div><span>Ingresos</span><b class="inc">${money(t.inc)}</b></div>
      <div><span>Gastos</span><b class="exp">${money(t.exp)}</b></div>
      <div><span>Balance</span><b>${money(t.net, { sign: 'always' })}</b></div>
    </div>
    ${items.length ? [...groups].map(([date, list]) => {
      const gt = St.totals(list);
      return `<section class="group-day">
        <header><span>${esc(D.dayLabel(date))}</span><span class="${gt.net >= 0 ? 'inc' : 'exp'}">${money(gt.net, { sign: 'always' })}</span></header>
        <div class="card tx-list">${list.map(x => txRow(x)).join('')}</div>
      </section>`;
    }).join('') : empty(q ? 'Sin resultados' : 'Nada por aquí', q ? 'Prueba con otra palabra o monto.' : 'No hay movimientos en este mes con estos filtros.', q ? '' : '<button type="button" class="btn" data-act="add">Agregar movimiento</button>')}`;
}

/* ======================= Reportes ======================= */

function repRange() {
  const r = V.rep, ws = S.settings.weekStart;
  if (r.period === 'week') {
    const from = D.startOfWeek(r.anchor, ws), to = D.addDays(from, 6);
    return { from, to, unit: 'day', label: `${D.shortDate(from)} – ${D.shortDate(to)}` };
  }
  if (r.period === 'month') {
    const from = D.startOfMonth(r.anchor);
    return { from, to: D.endOfMonth(from), unit: 'day', label: D.monthLabel(from) };
  }
  if (r.period === 'year') {
    const y = r.anchor.slice(0, 4);
    return { from: `${y}-01-01`, to: `${y}-12-31`, unit: 'month', label: y };
  }
  let from = r.from, to = r.to;
  if (from > to) [from, to] = [to, from];
  return { from, to, unit: daysBetween(from, to) > 62 ? 'month' : 'day', label: `${D.shortDate(from)} – ${D.shortDate(to)}` };
}

function renderReports() {
  const el = $('#screen-reports');
  const r = V.rep;
  const { from, to, unit, label } = repRange();
  const list = St.txBetween(from, to);
  const t = St.totals(list);
  const cats = St.byCategory(from, to, r.type);
  const total = r.type === 'expense' ? t.exp : t.inc;
  const today = D.todayISO();
  const elapsed = from > today ? 0 : daysBetween(from, to < today ? to : today) + 1;
  const sel = cats.find(c => c.cat.id === r.selCat) || null;
  if (!sel) r.selCat = null;

  const center = sel
    ? { top: esc(sel.cat.name.length > 16 ? sel.cat.name.slice(0, 15) + '…' : sel.cat.name), main: esc(money(sel.value, { compact: sel.value >= 1e6 })), sub: `${Math.round((sel.value / total) * 100)}%` }
    : { top: r.type === 'expense' ? 'Gastos' : 'Ingresos', main: esc(money(total, { compact: total >= 1e6 })), sub: `${list.filter(x => x.type === r.type).length} movimientos` };

  const ser = St.series(from, to, unit).map(s => ({
    ...s,
    label: unit === 'month' ? D.monthShort(s.key + '-01') : (r.period === 'week' ? D.weekdayNames(S.settings.weekStart)[daysBetween(from, s.key)] : String(Number(s.key.slice(8))))
  }));
  const selBar = ser.find(s => s.key === r.selBar);

  el.innerHTML = `
    <div class="rep-tools">
      <div class="seg" role="group" aria-label="Periodo">
        ${[['week', 'Semana'], ['month', 'Mes'], ['year', 'Año'], ['custom', 'Rango']].map(([v, l]) => `<button type="button" data-act="rep-period" data-v="${v}" class="${r.period === v ? 'is-on' : ''}">${l}</button>`).join('')}
      </div>
      ${r.period === 'custom' ? `
        <div class="range">
          <label>Desde<input type="date" class="field-input" id="rep-from" value="${r.from}"></label>
          <label>Hasta<input type="date" class="field-input" id="rep-to" value="${r.to}"></label>
        </div>` : `
        <div class="month-nav">
          <button type="button" class="icon-btn" data-act="rep-prev" aria-label="Anterior">${ui('chevL')}</button>
          <button type="button" class="mn-title" data-act="rep-now">${esc(label)}</button>
          <button type="button" class="icon-btn" data-act="rep-next" aria-label="Siguiente">${ui('chevR')}</button>
        </div>`}
    </div>
    <div class="stats">
      <div class="stat"><span>Ingresos</span><b class="inc">${money(t.inc)}</b></div>
      <div class="stat"><span>Gastos</span><b class="exp">${money(t.exp)}</b></div>
      <div class="stat"><span>Balance</span><b>${money(t.net, { sign: 'always' })}</b></div>
      <div class="stat"><span>Gasto diario promedio</span><b>${elapsed ? money(t.exp / elapsed) : '—'}</b></div>
    </div>
    <section class="card">
      <h3 class="card-title">Por categoría</h3>
      <div class="seg seg-type-sm" role="group" aria-label="Tipo de reporte">
        <button type="button" data-act="rep-type" data-v="expense" class="${r.type === 'expense' ? 'is-on' : ''}">Gastos</button>
        <button type="button" data-act="rep-type" data-v="income" class="${r.type === 'income' ? 'is-on' : ''}">Ingresos</button>
      </div>
      ${cats.length ? `
        <div class="donut-wrap" id="donut">${donut(cats.map(c => ({ id: c.cat.id, value: c.value, color: safeColor(c.cat.color) })), { selectedId: r.selCat, center })}</div>
        <div class="cat-bars">
          ${cats.map(c => {
            const pct = total ? (c.value / total) * 100 : 0;
            return `<button type="button" class="cb-row${r.selCat === c.cat.id ? ' is-sel' : ''}" data-act="rep-cat" data-id="${esc(c.cat.id)}">
              ${catIcon(c.cat, 'sm')}
              <span class="cb-main">
                <span class="cb-top"><span class="cb-name">${esc(c.cat.name)}</span><span class="cb-val">${money(c.value)}</span></span>
                <span class="cb-track"><i style="width:${pct.toFixed(1)}%;background:${safeColor(c.cat.color)}"></i></span>
                <span class="cb-sub">${c.count} mov. · ${pct < 1 && pct > 0 ? '<1' : Math.round(pct)}%</span>
              </span>
            </button>`;
          }).join('')}
        </div>` : empty('Sin datos', `No hay ${r.type === 'expense' ? 'gastos' : 'ingresos'} en este periodo.`)}
    </section>
    <section class="card">
      <h3 class="card-title">Por ${unit === 'day' ? 'día' : 'mes'}</h3>
      <div class="legend"><span><i class="inc"></i>Ingresos</span><span><i class="exp"></i>Gastos</span></div>
      ${bars(ser, { selectedKey: r.selBar, fmt: v => esc(money(v)) })}
      <p class="bar-info">${selBar
        ? `<b>${esc(unit === 'month' ? D.monthLabel(selBar.key + '-01') : D.dayLabel(selBar.key))}</b> · <span class="inc">+${money(selBar.inc)}</span> · <span class="exp">−${money(selBar.exp)}</span>`
        : 'Toca una barra para ver el detalle.'}</p>
    </section>`;

  if (r.period === 'custom') {
    $('#rep-from').addEventListener('change', e => { if (e.target.value) { r.from = e.target.value; r.selBar = null; renderReports(); } });
    $('#rep-to').addEventListener('change', e => { if (e.target.value) { r.to = e.target.value; r.selBar = null; renderReports(); } });
  }
  const dn = $('#donut');
  if (dn) dn.addEventListener('click', e => {
    const seg = e.target.closest('.dseg[data-id]');
    r.selCat = seg && r.selCat !== seg.dataset.id ? seg.dataset.id : null;
    renderReports();
  });
  const b = el.querySelector('.bars');
  if (b) b.addEventListener('click', e => {
    const col = e.target.closest('.bar-col');
    if (!col) return;
    r.selBar = r.selBar === col.dataset.key ? null : col.dataset.key;
    renderReports();
  });
}

function shiftReport(n) {
  const r = V.rep;
  r.anchor = r.period === 'week' ? D.addDays(r.anchor, 7 * n) : r.period === 'month' ? D.addMonths(D.startOfMonth(r.anchor), n) : D.addMonths(r.anchor, 12 * n);
  r.selBar = null; r.selCat = null;
  renderReports();
}

function openCategoryTx(catId) {
  const { from, to, label } = repRange();
  const c = St.cat(catId);
  const list = St.txBetween(from, to).filter(t => t.catId === catId && t.type === V.rep.type);
  const sh = openSheet({
    title: c.name,
    body: `<p class="muted pad">${esc(label)} · ${list.length} movimiento${list.length === 1 ? '' : 's'} · ${money(St.totals(list)[V.rep.type === 'income' ? 'inc' : 'exp'])}</p>
      <div class="card tx-list">${list.map(t => txRow(t, { showDate: true })).join('')}</div>
      <button type="button" class="btn btn-ghost" data-act="list-by-cat" data-id="${esc(catId)}">Ver en Movimientos</button>`
  });
  return sh;
}

async function exportPeriod() {
  const { from, to } = repRange();
  const list = St.txBetween(from, to).slice().reverse();
  if (!list.length) { toast('No hay movimientos en este periodo'); return; }
  const rows = [['Fecha', 'Tipo', 'Categoría', 'Monto', 'Moneda', 'Nota']].concat(list.map(t => [t.date, t.type === 'income' ? 'Ingreso' : 'Gasto', St.cat(t.catId).name, t.amount.toFixed(dec()), S.settings.currency, t.note || '']));
  const r = await saveFile(new Blob([toCSV(rows)], { type: 'text/csv' }), `movimientos_${from}_${to}.csv`);
  if (r !== 'cancelled') toast('CSV listo');
}

/* ======================= Agregar / editar movimiento ======================= */

function lastCatFor(type) {
  const t = S.tx.find(x => x.type === type && S.catMap.has(x.catId));
  return t ? t.catId : (St.catsOf(type)[0] || {}).id || null;
}

function openTxSheet({ tx = null, type, date, amount, catId } = {}) {
  const editing = !!tx;
  const f = getFormat();
  const st = {
    type: tx ? tx.type : (type || 'expense'),
    expr: tx ? trimNumber(tx.amount, f.decimals) : (amount ? trimNumber(amount, f.decimals) : ''),
    catId: tx ? tx.catId : (catId || null),
    date: tx ? tx.date : (date || D.todayISO()),
    note: tx ? (tx.note || '') : '',
    photos: tx ? [...(tx.photos || [])] : [],
    added: [], removed: [], repeat: 'none', saved: false
  };
  if (!st.catId) st.catId = lastCatFor(st.type);

  const sheet = openSheet({
    title: editing ? 'Editar' : 'Nuevo',
    full: true,
    cls: 'tx-sheet',
    left: '<button type="button" class="txt-btn" data-sheet-close>Cancelar</button>',
    right: '<button type="button" class="txt-btn is-strong" data-x="save">Guardar</button>',
    body: `
      <div class="tx-form">
        <div class="seg seg-type" role="group" aria-label="Tipo">
          <button type="button" data-x="type" data-v="expense">Gasto</button>
          <button type="button" data-x="type" data-v="income">Ingreso</button>
        </div>
        <div class="amount-box" aria-live="polite">
          <div class="amount-expr"></div>
          <div class="amount-val"></div>
        </div>
        <div class="tx-scroll">
          <div class="cat-picker" role="listbox" aria-label="Categoría"></div>
          <div class="form-rows card">
            <label class="frow">${ui('cal', 'ui row-ico')}<span class="frow-lbl">Fecha</span><input type="date" class="field-date" value="${st.date}" required></label>
            <label class="frow">${ui('edit', 'ui row-ico')}<input type="text" class="field-note" placeholder="Nota (opcional)" maxlength="140" enterkeyhint="done" value="${esc(st.note)}"></label>
            <div class="frow photo-row">${ui('camera', 'ui row-ico')}
              <div class="photo-strip"></div>
              <label class="photo-add">${ui('plus', 'ui sm')}<span>Foto</span><input type="file" accept="image/*" class="field-photo" hidden></label>
            </div>
            ${editing ? '' : `<label class="frow">${ui('repeat', 'ui row-ico')}<span class="frow-lbl">Repetir</span>
              <select class="field-repeat">
                <option value="none">No</option><option value="daily">Cada día</option><option value="weekly">Cada semana</option>
                <option value="monthly">Cada mes</option><option value="yearly">Cada año</option>
              </select></label>`}
          </div>
          ${editing ? '<button type="button" class="btn btn-danger" data-x="delete">Eliminar movimiento</button>' : ''}
        </div>
        ${keypadHTML(f.decimalSep)}
      </div>`,
    onClose: () => { if (!st.saved) St.purgePhotos(st.added); document.removeEventListener('keydown', onKey); }
  });

  const form = sheet.querySelector('.tx-form');
  const drawType = () => {
    form.dataset.type = st.type;
    $$('[data-x="type"]', form).forEach(b => b.classList.toggle('is-on', b.dataset.v === st.type));
  };
  const drawAmount = () => {
    const v = evaluate(st.expr);
    $('.amount-expr', form).textContent = hasOperator(st.expr) ? calcDisplay(st.expr, f.decimalSep) : '';
    const out = $('.amount-val', form);
    out.textContent = Number.isFinite(v) ? money(v) : 'Error';
    out.classList.toggle('is-zero', !st.expr);
  };
  const drawCats = () => {
    const list = St.catsOf(st.type);
    if (!list.some(c => c.id === st.catId)) st.catId = lastCatFor(st.type);
    $('.cat-picker', form).innerHTML = list.map(c => `
      <button type="button" class="cat-chip${c.id === st.catId ? ' is-on' : ''}" data-x="cat" data-id="${esc(c.id)}" role="option" aria-selected="${c.id === st.catId}">
        ${catIcon(c)}<span>${esc(c.name)}</span>
      </button>`).join('') + `<button type="button" class="cat-chip cat-new" data-x="newcat"><span class="cat-ico">${ui('plus', 'ui')}</span><span>Nueva</span></button>`;
  };
  const drawPhotos = async () => {
    const strip = $('.photo-strip', form);
    strip.innerHTML = st.photos.map((id, i) => `<span class="ph"><button type="button" class="ph-img" data-x="view" data-i="${i}" aria-label="Ver foto ${i + 1}"><img alt=""></button><button type="button" class="ph-del" data-x="rmphoto" data-i="${i}" aria-label="Quitar foto">${ui('close', 'ui')}</button></span>`).join('');
    const imgs = $$('img', strip);
    for (let i = 0; i < st.photos.length; i++) { const u = await photoURL(st.photos[i]); if (u && imgs[i]) imgs[i].src = u; }
  };
  drawType(); drawAmount(); drawCats(); drawPhotos();

  const key = k => {
    if (k === 'save') { save(); return; }
    st.expr = press(st.expr, k, f.decimals);
    drawAmount();
  };

  async function save() {
    if (hasOperator(st.expr)) { st.expr = press(st.expr, '=', f.decimals); drawAmount(); }
    const amount = evaluate(st.expr);
    if (!Number.isFinite(amount) || amount <= 0) { shake($('.amount-box', form)); toast('Escribe un monto mayor a cero'); return; }
    if (!st.catId) { shake($('.cat-picker', form)); toast('Elige una categoría'); return; }
    st.date = $('.field-date', form).value || D.todayISO();
    st.note = $('.field-note', form).value.trim();
    const repeat = editing ? 'none' : $('.field-repeat', form).value;
    const rec = await St.saveTx({ ...(tx || {}), type: st.type, amount, catId: st.catId, date: st.date, note: st.note, photos: st.photos });
    if (st.removed.length) St.purgePhotos(st.removed);
    if (repeat !== 'none') {
      await St.saveRem({ type: st.type, title: st.note || St.cat(st.catId).name, amount, catId: st.catId, freq: repeat, interval: 1, start: st.date, k: 1, auto: false });
    }
    st.saved = true;
    closeSheetOf(sheet);
    V.day = rec.date; V.month = D.startOfMonth(rec.date);
    render();
    toast(`${st.type === 'income' ? 'Ingreso' : 'Gasto'} ${editing ? 'actualizado' : 'guardado'}${repeat !== 'none' ? ' · recordatorio creado' : ''}`);
  }

  sheet.addEventListener('click', async e => {
    const k = e.target.closest('[data-key]');
    if (k) { key(k.dataset.key); return; }
    const x = e.target.closest('[data-x]');
    if (!x) return;
    const a = x.dataset.x;
    if (a === 'type') { st.type = x.dataset.v; drawType(); drawCats(); }
    else if (a === 'cat') { st.catId = x.dataset.id; drawCats(); }
    else if (a === 'newcat') { openCatEditor({ type: st.type, onSaved: c => { st.catId = c.id; drawCats(); } }); }
    else if (a === 'save') save();
    else if (a === 'view') openViewer(st.photos, Number(x.dataset.i));
    else if (a === 'rmphoto') {
      const [id] = st.photos.splice(Number(x.dataset.i), 1);
      if (st.added.includes(id)) { st.added = st.added.filter(p => p !== id); St.purgePhotos([id]); } else st.removed.push(id);
      drawPhotos();
    } else if (a === 'delete') {
      const ok = await confirmDialog({ title: '¿Eliminar este movimiento?', message: `${St.cat(tx.catId).name} · ${signed(tx)}`, ok: 'Eliminar', danger: true });
      if (!ok) return;
      st.saved = true;
      const removed = await St.deleteTx(tx.id);
      closeSheetOf(sheet);
      render();
      let undone = false;
      toast('Movimiento eliminado', {
        action: 'Deshacer', ms: 6000,
        onAction: async () => { undone = true; await St.saveTx(removed); render(); }
      });
      setTimeout(() => { if (!undone) St.purgePhotos(removed.photos); }, 6500);
    }
  });

  $('.field-photo', form).addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const blob = await compressImage(file);
      const id = await St.savePhoto(blob);
      st.photos.push(id); st.added.push(id);
      drawPhotos();
    } catch (err) { toast(err.message || 'No se pudo agregar la foto'); }
  });

  function onKey(e) {
    if (!document.body.contains(sheet)) return;
    if (e.target.matches('input, select, textarea')) return;
    const map = { Enter: 'save', Backspace: 'back', Escape: null, ',': '.', 'x': '*' };
    let k = e.key in map ? map[e.key] : e.key;
    if (e.key === 'Escape') { closeSheetOf(sheet); return; }
    if (/^[0-9.+\-*/=]$/.test(k) || k === 'back' || k === 'save') { e.preventDefault(); key(k); }
  }
  document.addEventListener('keydown', onKey);
}

function shake(el) {
  if (!el) return;
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
}

async function openViewer(ids, start = 0) {
  const wrap = document.createElement('div');
  wrap.className = 'viewer';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', 'Fotos');
  wrap.innerHTML = `<button type="button" class="viewer-close" aria-label="Cerrar">${ui('close')}</button>
    <div class="viewer-track">${ids.map((_, i) => `<figure><img alt="Foto ${i + 1} de ${ids.length}"></figure>`).join('')}</div>
    ${ids.length > 1 ? `<p class="viewer-count">${ids.length} fotos · desliza</p>` : ''}`;
  document.body.appendChild(wrap);
  const imgs = $$('img', wrap);
  for (let i = 0; i < ids.length; i++) { const u = await photoURL(ids[i]); if (u) imgs[i].src = u; }
  const track = $('.viewer-track', wrap);
  track.scrollLeft = track.clientWidth * start;
  wrap.addEventListener('click', e => { if (e.target.closest('.viewer-close') || e.target === track || e.target.tagName === 'FIGURE') wrap.remove(); });
}

/* ======================= Calculadora ======================= */

function calcNumber(v, f) {
  let out = formatNumber(v, 6);
  if (out.includes(f.decimalSep)) out = out.replace(/0+$/, '').replace(new RegExp('\\' + f.decimalSep + '$'), '');
  return out;
}

function openCalculator() {
  const f = getFormat();
  let expr = '';
  const sheet = openSheet({
    title: 'Calculadora', cls: 'calc-sheet',
    body: `<div class="calc">
      <div class="amount-box"><div class="amount-expr"></div><div class="amount-val is-zero"></div></div>
      ${keypadHTML(f.decimalSep, { saveLabel: 'Usar' })}
      <p class="muted center">“Usar” abre un movimiento nuevo con este monto.</p>
    </div>`
  });
  const draw = () => {
    const v = evaluate(expr);
    $('.amount-expr', sheet).textContent = hasOperator(expr) ? calcDisplay(expr, f.decimalSep) : '';
    $('.amount-val', sheet).textContent = Number.isFinite(v) ? calcNumber(v, f) : 'Error';
    $('.amount-val', sheet).classList.toggle('is-zero', !expr);
  };
  draw();
  sheet.addEventListener('click', e => {
    const k = e.target.closest('[data-key]');
    if (!k) return;
    if (k.dataset.key === 'save') {
      const v = evaluate(expr);
      if (!Number.isFinite(v) || v === 0) { toast('Primero calcula un monto'); return; }
      closeSheetOf(sheet);
      openTxSheet({ amount: Math.abs(v), type: 'expense' });
      return;
    }
    expr = press(expr, k.dataset.key, 6);
    draw();
  });
}

/* ======================= Categorías ======================= */

function openCatManager(type = 'expense') {
  let cur = type;
  const sheet = openSheet({
    title: 'Categorías', full: true,
    right: `<button type="button" class="txt-btn is-strong" data-y="new">Nueva</button>`,
    body: `<div class="seg" role="group" aria-label="Tipo">
        <button type="button" data-y="type" data-v="expense">Gastos</button>
        <button type="button" data-y="type" data-v="income">Ingresos</button>
      </div>
      <div class="card cat-list"></div>
      <p class="muted pad">Toca una categoría para cambiar su nombre, ícono o color. Usa las flechas para ordenarlas.</p>`
  });
  const draw = () => {
    $$('[data-y="type"]', sheet).forEach(b => b.classList.toggle('is-on', b.dataset.v === cur));
    const list = St.catsOf(cur);
    $('.cat-list', sheet).innerHTML = list.map((c, i) => {
      const n = S.tx.filter(t => t.catId === c.id).length;
      return `<div class="cat-item">
        <button type="button" class="cat-item-main" data-y="edit" data-id="${esc(c.id)}">${catIcon(c)}<span>${esc(c.name)}</span><small>${n} mov.</small></button>
        <button type="button" class="icon-btn sm" data-y="up" data-id="${esc(c.id)}" aria-label="Subir" ${i === 0 ? 'disabled' : ''}><svg class="ui" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button>
        <button type="button" class="icon-btn sm" data-y="down" data-id="${esc(c.id)}" aria-label="Bajar" ${i === list.length - 1 ? 'disabled' : ''}><svg class="ui" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      </div>`;
    }).join('');
  };
  draw();
  sheet.addEventListener('click', async e => {
    const y = e.target.closest('[data-y]');
    if (!y || y.disabled) return;
    const a = y.dataset.y;
    if (a === 'type') { cur = y.dataset.v; draw(); }
    else if (a === 'new') openCatEditor({ type: cur, onSaved: () => { draw(); render(); } });
    else if (a === 'edit') openCatEditor({ cat: St.cat(y.dataset.id), onSaved: () => { draw(); render(); } });
    else if (a === 'up' || a === 'down') { await St.moveCat(y.dataset.id, a === 'up' ? -1 : 1); draw(); }
  });
}

function openCatEditor({ cat = null, type = 'expense', onSaved } = {}) {
  const st = cat ? { ...cat } : { type, name: '', icon: type === 'income' ? 'coins' : 'tag', color: COLORS[Math.floor(Math.random() * COLORS.length)] };
  if (!ICON_KEYS.includes(st.icon)) st.icon = 'dots';
  const sheet = openSheet({
    title: 'Categoría', full: true,
    left: '<button type="button" class="txt-btn" data-sheet-close>Cancelar</button>',
    right: '<button type="button" class="txt-btn is-strong" data-z="save">Guardar</button>',
    body: `
      <div class="cat-preview"></div>
      <label class="field"><span>Nombre</span><input type="text" class="field-input" id="cat-name" maxlength="32" value="${esc(st.name)}" placeholder="Ej. Gimnasio" autocomplete="off"></label>
      ${cat ? '' : `<div class="seg" role="group" aria-label="Tipo"><button type="button" data-z="type" data-v="expense">Gasto</button><button type="button" data-z="type" data-v="income">Ingreso</button></div>`}
      <h4 class="sub-h">Ícono</h4>
      <div class="icon-grid">${ICON_KEYS.map(k => `<button type="button" class="icon-opt" data-z="icon" data-v="${k}" aria-label="${k}">${icon(k)}</button>`).join('')}</div>
      <h4 class="sub-h">Color</h4>
      <div class="color-grid">${COLORS.map(c => `<button type="button" class="color-opt" data-z="color" data-v="${c}" style="--c:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
      ${cat ? '<button type="button" class="btn btn-danger" data-z="delete">Eliminar categoría</button>' : ''}`
  });
  const draw = () => {
    $('.cat-preview', sheet).innerHTML = `${catIcon(st, 'lg')}<b>${esc($('#cat-name', sheet).value || 'Nueva categoría')}</b><span class="muted">${st.type === 'income' ? 'Ingreso' : 'Gasto'}</span>`;
    $$('[data-z="icon"]', sheet).forEach(b => b.classList.toggle('is-on', b.dataset.v === st.icon));
    $$('[data-z="color"]', sheet).forEach(b => b.classList.toggle('is-on', b.dataset.v === st.color));
    $$('[data-z="type"]', sheet).forEach(b => b.classList.toggle('is-on', b.dataset.v === st.type));
    $$('.icon-opt', sheet).forEach(b => b.style.setProperty('--c', safeColor(st.color)));
  };
  draw();
  $('#cat-name', sheet).addEventListener('input', draw);
  if (!cat) setTimeout(() => $('#cat-name', sheet).focus(), 300);
  sheet.addEventListener('click', async e => {
    const z = e.target.closest('[data-z]');
    if (!z) return;
    const a = z.dataset.z;
    if (a === 'icon') { st.icon = z.dataset.v; draw(); }
    else if (a === 'color') { st.color = z.dataset.v; draw(); }
    else if (a === 'type') { st.type = z.dataset.v; draw(); }
    else if (a === 'save') {
      st.name = $('#cat-name', sheet).value.trim();
      if (!st.name) { shake($('#cat-name', sheet)); toast('Escribe un nombre'); return; }
      const dup = S.cats.find(c => c.type === st.type && c.id !== st.id && norm(c.name) === norm(st.name));
      if (dup) { toast('Ya existe una categoría con ese nombre'); return; }
      const saved = await St.saveCat(st);
      closeSheetOf(sheet);
      onSaved && onSaved(saved);
      toast('Categoría guardada');
    } else if (a === 'delete') {
      const others = St.catsOf(cat.type).filter(c => c.id !== cat.id);
      if (!others.length) { alertDialog('No se puede eliminar', 'Debe quedar al menos una categoría de este tipo.'); return; }
      const used = St.catUsage(cat.id);
      const res = await confirmDialog({
        title: `¿Eliminar “${cat.name}”?`,
        message: used ? `Tiene ${used} movimiento(s) o recordatorio(s). Elige a qué categoría pasarlos:` : 'Esta categoría no tiene movimientos.',
        extra: used ? `<select class="field-input">${others.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>` : '',
        ok: 'Eliminar', danger: true
      });
      if (!res) return;
      await St.deleteCat(cat.id, used ? res.value : others[0].id);
      closeSheetOf(sheet);
      onSaved && onSaved(null);
      toast('Categoría eliminada');
    }
  });
}

/* ======================= Recordatorios ======================= */

function openRemManager() {
  const sheet = openSheet({
    title: 'Recordatorios', full: true,
    right: '<button type="button" class="txt-btn is-strong" data-r="new">Nuevo</button>',
    body: `<p class="muted pad">Pagos y cobros que se repiten: renta, luz, sueldo, suscripciones. La app te los recuerda al abrirla o los registra sola si activas “Automático”.</p>
      <div class="rem-list"></div>`
  });
  const draw = () => {
    const list = S.rems.slice().sort((a, b) => St.nextDate(a).localeCompare(St.nextDate(b)));
    $('.rem-list', sheet).innerHTML = list.length ? `<div class="card">${list.map(r => `
      <button type="button" class="rem-row" data-r="edit" data-id="${esc(r.id)}">
        ${catIcon(St.cat(r.catId))}
        <span class="rem-main"><b>${esc(r.title)}</b><small>${esc(D.freqText(r.freq, r.interval))} · próximo ${esc(D.dayLabel(St.nextDate(r)).toLowerCase())}</small></span>
        <span class="rem-side"><span class="${r.type === 'income' ? 'inc' : 'exp'}">${money(r.amount)}</span>${!r.active ? '<em class="badge">Pausado</em>' : r.auto ? '<em class="badge is-auto">Automático</em>' : ''}</span>
      </button>`).join('')}</div>` : empty('Sin recordatorios', 'Crea uno para no olvidar tus pagos fijos.', '<button type="button" class="btn" data-r="new">Crear recordatorio</button>');
  };
  draw();
  sheet.addEventListener('click', e => {
    const r = e.target.closest('[data-r]');
    if (!r) return;
    if (r.dataset.r === 'new') openRemEditor({ onSaved: () => { draw(); render(); } });
    if (r.dataset.r === 'edit') openRemEditor({ rem: S.rems.find(x => x.id === r.dataset.id), onSaved: () => { draw(); render(); } });
  });
}

function openRemEditor({ rem = null, onSaved } = {}) {
  const st = rem ? { ...rem } : { type: 'expense', title: '', amount: 0, catId: lastCatFor('expense'), freq: 'monthly', interval: 1, start: D.todayISO(), k: 0, auto: false, active: true, note: '' };
  const next = rem ? St.nextDate(rem) : st.start;
  const sheet = openSheet({
    title: 'Recordatorio', full: true,
    left: '<button type="button" class="txt-btn" data-sheet-close>Cancelar</button>',
    right: '<button type="button" class="txt-btn is-strong" data-q="save">Guardar</button>',
    body: `
      <div class="seg seg-type" role="group" aria-label="Tipo">
        <button type="button" data-q="type" data-v="expense">Pago (gasto)</button>
        <button type="button" data-q="type" data-v="income">Cobro (ingreso)</button>
      </div>
      <label class="field"><span>Nombre</span><input type="text" class="field-input" id="rem-title" maxlength="60" placeholder="Ej. Renta, Netflix, Luz" value="${esc(st.title)}"></label>
      <label class="field"><span>Monto (${esc(getFormat().symbol)})</span><input type="text" inputmode="decimal" class="field-input" id="rem-amount" placeholder="0" value="${esc(amountInputValue(st.amount))}"></label>
      <label class="field"><span>Categoría</span><select class="field-input" id="rem-cat"></select></label>
      <div class="field-pair">
        <label class="field"><span>Se repite</span><select class="field-input" id="rem-freq">
          ${Object.entries(D.FREQ_LABEL).map(([k, l]) => `<option value="${k}"${st.freq === k ? ' selected' : ''}>${l}</option>`).join('')}
        </select></label>
        <label class="field"><span>Cada</span><input type="number" inputmode="numeric" min="1" max="99" class="field-input" id="rem-int" value="${st.interval || 1}"></label>
      </div>
      <label class="field"><span>Próxima fecha</span><input type="date" class="field-input" id="rem-date" value="${next}"></label>
      <div class="card toggles">
        <label class="toggle-row"><span><b>Automático</b><small>Registra el movimiento solo, en su fecha.</small></span><input type="checkbox" class="switch" id="rem-auto"${st.auto ? ' checked' : ''}></label>
        <label class="toggle-row"><span><b>Activo</b><small>Desactívalo para pausarlo sin borrarlo.</small></span><input type="checkbox" class="switch" id="rem-active"${st.active ? ' checked' : ''}></label>
      </div>
      <button type="button" class="btn btn-ghost" data-q="ics">${ui('bell', 'ui')} Agregar al Calendario del iPhone</button>
      <p class="muted pad">El Calendario te avisará con una notificación a las 9:00 de cada fecha, aunque la app esté cerrada.</p>
      ${rem ? '<button type="button" class="btn btn-danger" data-q="delete">Eliminar recordatorio</button>' : ''}`
  });
  const drawType = () => {
    $$('[data-q="type"]', sheet).forEach(b => b.classList.toggle('is-on', b.dataset.v === st.type));
    sheet.querySelector('.seg-type').dataset.type = st.type;
    const cats = St.catsOf(st.type);
    if (!cats.some(c => c.id === st.catId)) st.catId = lastCatFor(st.type);
    $('#rem-cat', sheet).innerHTML = cats.map(c => `<option value="${esc(c.id)}"${c.id === st.catId ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
  };
  drawType();
  $('#rem-cat', sheet).addEventListener('change', e => { st.catId = e.target.value; });

  const collect = () => {
    st.title = $('#rem-title', sheet).value.trim();
    st.amount = parseAmount($('#rem-amount', sheet).value);
    st.catId = $('#rem-cat', sheet).value;
    st.freq = $('#rem-freq', sheet).value;
    st.interval = Math.max(1, Math.min(99, parseInt($('#rem-int', sheet).value, 10) || 1));
    st.auto = $('#rem-auto', sheet).checked;
    st.active = $('#rem-active', sheet).checked;
    const d = $('#rem-date', sheet).value || D.todayISO();
    if (!rem || d !== next || st.freq !== rem.freq || st.interval !== rem.interval) { st.start = d; st.k = 0; }
    if (!st.title) { shake($('#rem-title', sheet)); toast('Escribe un nombre'); return false; }
    if (!Number.isFinite(st.amount) || st.amount <= 0) { shake($('#rem-amount', sheet)); toast('Escribe un monto válido'); return false; }
    st.amount = Math.abs(st.amount);
    return true;
  };

  sheet.addEventListener('click', async e => {
    const q = e.target.closest('[data-q]');
    if (!q) return;
    const a = q.dataset.q;
    if (a === 'type') { st.type = q.dataset.v; drawType(); }
    else if (a === 'save') {
      if (!collect()) return;
      const auto = st.auto;
      await St.saveRem(st);
      const made = auto ? await St.processAutoReminders() : 0;
      closeSheetOf(sheet);
      onSaved && onSaved();
      render();
      toast(made ? `Recordatorio guardado · ${made} movimiento(s) registrados` : 'Recordatorio guardado');
    } else if (a === 'ics') {
      if (!collect()) return;
      openICS(reminderICS(st, St.nextDate(st), money(st.amount)), `recordatorio-${norm(st.title).replace(/[^a-z0-9]+/g, '-')}.ics`);
    } else if (a === 'delete') {
      const ok = await confirmDialog({ title: '¿Eliminar recordatorio?', message: 'Los movimientos que ya registró se conservan.', ok: 'Eliminar', danger: true });
      if (!ok) return;
      await St.deleteRem(rem.id);
      closeSheetOf(sheet);
      onSaved && onSaved();
      render();
      toast('Recordatorio eliminado');
    }
  });
}

/* ======================= Moneda y formato ======================= */

function openCurrency() {
  const all = allCurrencies();
  const sheet = openSheet({
    title: 'Moneda y formato', full: true,
    body: `
      <div class="money-preview"><span class="muted">Así se verán tus montos</span><b id="cur-prev"></b></div>
      <div class="card fmt">
        <label class="field-row"><span>Símbolo</span><input type="text" class="field-input sm" id="fmt-symbol" maxlength="5" autocomplete="off"></label>
        <div class="field-row"><span>Posición</span><div class="seg seg-sm" data-fmt="symbolPos"><button type="button" data-v="before">Antes</button><button type="button" data-v="after">Después</button></div></div>
        <label class="field-row"><span>Espacio entre símbolo y número</span><input type="checkbox" class="switch" id="fmt-space"></label>
        <div class="field-row"><span>Separador decimal</span><div class="seg seg-sm" data-fmt="decimalSep"><button type="button" data-v=".">Punto</button><button type="button" data-v=",">Coma</button></div></div>
        <div class="field-row"><span>Separador de miles</span><div class="seg seg-sm" data-fmt="groupSep"><button type="button" data-v=",">Coma</button><button type="button" data-v=".">Punto</button><button type="button" data-v=" ">Espacio</button><button type="button" data-v="">Ninguno</button></div></div>
        <div class="field-row"><span>Decimales</span><div class="seg seg-sm" data-fmt="decimals"><button type="button" data-v="0">0</button><button type="button" data-v="1">1</button><button type="button" data-v="2">2</button><button type="button" data-v="3">3</button></div></div>
      </div>
      <h4 class="sub-h">Moneda · ${all.length} disponibles</h4>
      <label class="search">${ui('search')}<input type="search" id="cur-q" placeholder="Buscar: peso, dólar, EUR…" autocomplete="off"></label>
      <div class="card cur-list" id="cur-list"></div>`
  });
  const draw = () => {
    const s = S.settings;
    $('#cur-prev', sheet).textContent = money(1234567.891);
    $('#fmt-symbol', sheet).value = s.symbol;
    $('#fmt-space', sheet).checked = !!s.space;
    $$('[data-fmt]', sheet).forEach(g => $$('button', g).forEach(b => b.classList.toggle('is-on', b.dataset.v === String(s[g.dataset.fmt]))));
  };
  const drawList = () => {
    const q = norm($('#cur-q', sheet).value);
    const list = all.filter(c => !q || norm(c.name).includes(q) || norm(c.code).includes(q) || c.symbol === $('#cur-q', sheet).value);
    $('#cur-list', sheet).innerHTML = list.map(c => `
      <button type="button" class="cur-row${c.code === S.settings.currency ? ' is-on' : ''}" data-cur="${c.code}">
        <span class="cur-sym">${esc(c.symbol)}</span><span class="cur-name">${esc(c.name)}</span><span class="cur-code">${c.code}</span>
        ${c.code === S.settings.currency ? ui('check', 'ui') : ''}
      </button>`).join('') || '<p class="muted pad">Sin resultados.</p>';
  };
  draw(); drawList();
  $('#cur-q', sheet).addEventListener('input', drawList);
  $('#fmt-symbol', sheet).addEventListener('input', async e => { if (e.target.value.trim()) { await St.saveSettings({ symbol: e.target.value.trim() }); $('#cur-prev', sheet).textContent = money(1234567.891); } });
  $('#fmt-space', sheet).addEventListener('change', async e => { await St.saveSettings({ space: e.target.checked }); draw(); });
  sheet.addEventListener('click', async e => {
    const segBtn = e.target.closest('[data-fmt] button');
    if (segBtn) {
      const key = segBtn.closest('[data-fmt]').dataset.fmt;
      let v = segBtn.dataset.v;
      const patch = { [key]: key === 'decimals' ? Number(v) : v };
      if (key === 'decimalSep' && S.settings.groupSep === v) patch.groupSep = v === ',' ? '.' : ',';
      if (key === 'groupSep' && S.settings.decimalSep === v) patch.decimalSep = v === ',' ? '.' : ',';
      await St.saveSettings(patch);
      draw();
      return;
    }
    const row = e.target.closest('[data-cur]');
    if (row) {
      await St.saveSettings(defaultFormat(row.dataset.cur));
      draw(); drawList();
      toast(`Moneda: ${currencyName(row.dataset.cur)}`);
    }
  });
  sheetEntryOf(sheet).onClose = () => render();
}

/* ======================= PIN ======================= */

async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}:control-gastos`);
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (const b of data) { h ^= b; h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16);
}

async function checkPin(pin) {
  const p = S.settings.pin;
  return !!p && (await hashPin(pin, p.salt)) === p.hash;
}

function drawDots(el, n, error = false) {
  $$('i', el).forEach((d, i) => d.classList.toggle('on', i < n));
  el.classList.toggle('is-error', error);
}

function pinPrompt(title, subtitle = '') {
  return new Promise(resolve => {
    let buf = '', done = false;
    const sheet = openSheet({
      title: 'Código PIN', cls: 'pin-sheet',
      body: `<div class="pin-box"><h3>${esc(title)}</h3><p class="muted">${esc(subtitle) || '&nbsp;'}</p>
        <div class="pin-dots"><i></i><i></i><i></i><i></i></div>
        <div class="pin-pad">${pinPadHTML()}</div></div>`,
      onClose: () => { if (!done) resolve(null); }
    });
    const dots = $('.pin-dots', sheet);
    sheet.addEventListener('click', e => {
      const k = e.target.closest('[data-pin]');
      if (!k) return;
      if (k.dataset.pin === 'back') buf = buf.slice(0, -1); else if (buf.length < 4) buf += k.dataset.pin;
      drawDots(dots, buf.length);
      if (buf.length === 4) { done = true; setTimeout(() => { closeSheetOf(sheet); resolve(buf); }, 150); }
    });
  });
}

async function setupPin() {
  const a = await pinPrompt('Crea un PIN de 4 dígitos', 'Lo pediremos al abrir la app.');
  if (!a) return false;
  const b = await pinPrompt('Confirma tu PIN');
  if (!b) return false;
  if (a !== b) { await alertDialog('Los PIN no coinciden', 'Inténtalo de nuevo.'); return false; }
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join('');
  await St.saveSettings({ pin: { salt, hash: await hashPin(a, salt) } });
  toast('PIN activado');
  return true;
}

async function verifyCurrentPin() {
  const p = await pinPrompt('Ingresa tu PIN actual');
  if (!p) return false;
  if (await checkPin(p)) return true;
  await alertDialog('PIN incorrecto', 'No coincide con tu PIN actual.');
  return false;
}

function openPinSettings() {
  if (!S.settings.pin) { setupPin().then(render); return; }
  const sheet = openSheet({
    title: 'Código PIN',
    body: `<div class="card">
        <button type="button" class="row" data-p="change">${ui('lock', 'ui row-ico')}<span class="row-lbl">Cambiar PIN</span>${ui('chevR', 'ui row-chev')}</button>
        <label class="row"><span class="row-ico-sp">${ui('cal', 'ui row-ico')}</span><span class="row-lbl">Pedir PIN</span>
          <select class="row-select" id="lock-after">
            <option value="0">Siempre al volver</option><option value="60">Después de 1 minuto</option><option value="300">Después de 5 minutos</option><option value="-1">Solo al abrir la app</option>
          </select></label>
      </div>
      <button type="button" class="btn btn-danger" data-p="off">Desactivar PIN</button>`
  });
  $('#lock-after', sheet).value = String(S.settings.lockAfter ?? 0);
  $('#lock-after', sheet).addEventListener('change', e => St.saveSettings({ lockAfter: Number(e.target.value) }));
  sheet.addEventListener('click', async e => {
    const p = e.target.closest('[data-p]');
    if (!p) return;
    if (p.dataset.p === 'change') { if (await verifyCurrentPin()) await setupPin(); }
    if (p.dataset.p === 'off') {
      if (await verifyCurrentPin()) { await St.saveSettings({ pin: null }); closeSheetOf(sheet); render(); toast('PIN desactivado'); }
    }
  });
}

const lock = { buf: '', fails: 0, until: 0, hiddenAt: 0, on: false };

function showLock() {
  lock.on = true; lock.buf = '';
  $('#lock').hidden = false;
  document.body.classList.add('is-locked');
  $('#lock-msg').innerHTML = '&nbsp;';
  drawDots($('#lock-dots'), 0);
}
function hideLock() {
  lock.on = false;
  $('#lock').hidden = true;
  document.body.classList.remove('is-locked');
}

async function onLockKey(k) {
  if (Date.now() < lock.until) return;
  if (k === 'back') lock.buf = lock.buf.slice(0, -1); else if (lock.buf.length < 4) lock.buf += k;
  drawDots($('#lock-dots'), lock.buf.length);
  if (lock.buf.length < 4) return;
  const ok = await checkPin(lock.buf);
  if (ok) { lock.fails = 0; hideLock(); return; }
  lock.fails++;
  lock.buf = '';
  const dots = $('#lock-dots');
  drawDots(dots, 4, true); shake(dots);
  setTimeout(() => drawDots(dots, 0), 450);
  if (lock.fails >= 5) {
    lock.until = Date.now() + 30000;
    $('#lock-msg').textContent = 'Demasiados intentos. Espera 30 segundos.';
    setTimeout(() => { $('#lock-msg').innerHTML = '&nbsp;'; lock.fails = 0; }, 30000);
  } else $('#lock-msg').textContent = 'PIN incorrecto';
}

async function forgotPin() {
  if (St.syncInfo().uid && !Cloud.isReady()) {
    await alertDialog('Necesitas internet', 'Conéctate y vuelve a intentarlo: cerrarás sesión y entrarás con tu correo y contraseña. Tus datos siguen en tu cuenta.');
    return;
  }
  if (St.syncInfo().uid) {
    const out = await confirmDialog({
      title: '¿Olvidaste tu PIN?',
      message: 'Cierra sesión y vuelve a entrar con tu correo y contraseña. Tus datos siguen guardados en tu cuenta.',
      ok: 'Cerrar sesión'
    });
    if (out) await Cloud.signOut();
    return;
  }
  const ok = await confirmDialog({
    title: '¿Olvidaste tu PIN?',
    message: 'Por seguridad el PIN no se puede recuperar. Puedes borrar todos los datos de la app y empezar de nuevo; si tienes un respaldo, podrás restaurarlo después.',
    ok: 'Borrar todo', danger: true, typeToConfirm: 'BORRAR'
  });
  if (!ok) return;
  await St.resetAll();
  hideLock();
  switchTab('home');
  openOnboarding();
}

/* ======================= Ajustes ======================= */

function renderMore() {
  const s = S.settings;
  const row = (act, ico, label, value = '', opts = {}) => `<button type="button" class="row${opts.danger ? ' is-danger' : ''}" data-act="${act}">${ui(ico, 'ui row-ico')}<span class="row-lbl">${label}</span><span class="row-val">${value}</span>${opts.chev === false ? '' : ui('chevR', 'ui row-chev')}</button>`;
  const last = s.lastBackup ? D.dayLabel(s.lastBackup.slice(0, 10)).toLowerCase() : 'nunca';
  const si = St.syncInfo();
  const user = Cloud.isReady() ? Cloud.currentUser() : null;
  const syncText = !si.live ? 'Conectando…' : !si.online ? (si.pending ? `${si.pending} por subir` : 'Sin conexión') : si.pending ? `Subiendo ${si.pending}…` : 'Al día';
  const account = !Cloud.isConfigured() ? '' : `
    <div class="group"><h3>Cuenta</h3><div class="card">
      <div class="row">${ui('user', 'ui row-ico')}<span class="row-lbl">Correo</span><span class="row-val">${esc(user ? user.email : '—')}</span></div>
      <div class="row">${ui('cloud', 'ui row-ico')}<span class="row-lbl">Nube</span><span class="row-val${si.live && si.online && !si.pending ? ' inc' : ''}">${esc(syncText)}</span></div>
      ${row('sign-out', 'logout', 'Cerrar sesión', '', { danger: true, chev: false })}
    </div></div>`;
  $('#screen-more').innerHTML = `
    ${account}
    <div class="group"><h3>General</h3><div class="card">
      ${row('open-currency', 'coin', 'Moneda y formato', `${esc(s.currency)} · ${esc(money(1234.5))}`)}
      <div class="row">${ui('week', 'ui row-ico')}<span class="row-lbl">Inicio de semana</span>
        <div class="seg seg-sm"><button type="button" data-act="week-start" data-v="1" class="${s.weekStart === 1 ? 'is-on' : ''}">Lunes</button><button type="button" data-act="week-start" data-v="0" class="${s.weekStart === 0 ? 'is-on' : ''}">Domingo</button></div></div>
      ${row('initial-balance', 'wallet', 'Saldo inicial', esc(money(s.initialBalance || 0)))}
      <div class="row">${ui('moon', 'ui row-ico')}<span class="row-lbl">Apariencia</span>
        <div class="seg seg-sm">${[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([v, l]) => `<button type="button" data-act="theme" data-v="${v}" class="${s.theme === v ? 'is-on' : ''}">${l}</button>`).join('')}</div></div>
    </div></div>

    <div class="group"><h3>Organiza</h3><div class="card">
      ${row('open-cats', 'tag', 'Categorías', String(S.cats.length))}
      ${row('open-rems', 'repeat', 'Recordatorios y pagos fijos', String(S.rems.length))}
      ${row('open-calc', 'calc', 'Calculadora')}
    </div></div>

    <div class="group"><h3>Seguridad</h3><div class="card">
      ${row('open-pin', 'lock', 'Código PIN', s.pin ? 'Activado' : 'Desactivado')}
    </div></div>

    <div class="group"><h3>Tus datos</h3><div class="card">
      ${row('backup', 'download', 'Crear respaldo', `Último: ${esc(last)}`)}
      <label class="row" for="restore-file">${ui('upload', 'ui row-ico')}<span class="row-lbl">Restaurar respaldo</span><span class="row-val"></span>${ui('chevR', 'ui row-chev')}<input type="file" id="restore-file" accept="application/json,.json" hidden></label>
      ${row('export-all', 'share', 'Exportar todo a CSV', `${S.tx.length} mov.`)}
      ${row('reset', 'trash', 'Borrar todos los datos', '', { danger: true })}
    </div>
    <p class="muted pad">${si.uid ? 'Tus datos se guardan en tu cuenta y se sincronizan entre tus dispositivos. También quedan en este teléfono para usarlos sin internet.' : (persisted || isPersistent() ? 'Tus datos se guardan solo en este dispositivo, no en la nube.' : 'Este navegador no permite guardar datos: lo que registres se perderá al cerrar.') + ' Haz respaldos y guárdalos en Archivos o iCloud Drive.'}</p></div>

    ${isIOS && !isStandalone() ? `<div class="notice notice-install"><div>${ui('share', 'ui')}</div><p><b>Instálala:</b> en Safari toca Compartir → <b>Agregar a inicio</b>.</p></div>` : ''}
    <p class="muted center foot">Control de Gastos · versión ${APP_VERSION}</p>`;
  const f = $('#restore-file');
  f.addEventListener('change', async () => {
    const file = f.files && f.files[0];
    f.value = '';
    if (file) restoreFrom(file);
  });
}

async function editInitialBalance() {
  const res = await confirmDialog({
    title: 'Saldo inicial',
    message: 'Cuánto dinero tenías al empezar a usar la app. Se suma a tus ingresos y gastos para calcular el saldo total.',
    extra: `<input type="text" inputmode="decimal" class="field-input" value="${esc(S.settings.initialBalance ? trimNumber(S.settings.initialBalance, dec()).replace('.', getFormat().decimalSep) : '')}" placeholder="0" aria-label="Saldo inicial">`,
    ok: 'Guardar'
  });
  if (!res) return;
  const v = parseAmount(res.value);
  await St.saveSettings({ initialBalance: Number.isFinite(v) ? v : 0 });
  render();
}

async function backup() {
  const hasPhotos = S.tx.some(t => t.photos && t.photos.length);
  let include = false;
  if (hasPhotos) {
    const r = await confirmDialog({
      title: 'Crear respaldo',
      message: '¿Incluir las fotos de recibos? El archivo será más pesado.',
      extra: '<select class="field-input"><option value="yes">Sí, con fotos</option><option value="no">No, solo datos</option></select>',
      ok: 'Crear respaldo'
    });
    if (!r) return;
    include = r.value === 'yes';
  }
  const data = await St.exportBackup(include);
  const name = `respaldo-gastos-${D.todayISO()}.json`;
  const res = await saveFile(new Blob([JSON.stringify(data)], { type: 'application/json' }), name);
  if (res === 'cancelled') return;
  await St.saveSettings({ lastBackup: new Date().toISOString() });
  render();
  toast('Respaldo creado. Guárdalo en Archivos o iCloud Drive.');
}

async function restoreFrom(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { alertDialog('Archivo no válido', 'No se pudo leer el archivo. Elige un respaldo .json de esta app.'); return; }
  let info;
  try { info = St.validateBackup(data); } catch (e) { alertDialog('Archivo no válido', e.message); return; }
  const ok = await confirmDialog({
    title: '¿Restaurar este respaldo?',
    message: `Contiene ${info.tx} movimientos, ${info.cats} categorías, ${info.rems} recordatorios y ${info.photos} fotos. Reemplazará todo lo que hay ahora en la app${St.syncInfo().uid ? ' y en tu cuenta' : ''}.`,
    ok: 'Restaurar', danger: true
  });
  if (!ok) return;
  try {
    await St.importBackup(data);
    applyTheme();
    V.month = D.startOfMonth(D.todayISO()); V.day = D.todayISO();
    switchTab('home');
    toast('Respaldo restaurado');
  } catch (e) { alertDialog('No se pudo restaurar', e.message); }
}

async function exportAll() {
  if (!S.tx.length) { toast('Todavía no hay movimientos'); return; }
  const list = S.tx.slice().reverse();
  const rows = [['Fecha', 'Tipo', 'Categoría', 'Monto', 'Moneda', 'Nota']].concat(list.map(t => [t.date, t.type === 'income' ? 'Ingreso' : 'Gasto', St.cat(t.catId).name, t.amount.toFixed(dec()), S.settings.currency, t.note || '']));
  const r = await saveFile(new Blob([toCSV(rows)], { type: 'text/csv' }), `movimientos-${D.todayISO()}.csv`);
  if (r !== 'cancelled') toast('CSV listo');
}

async function resetData() {
  const ok = await confirmDialog({
    title: '¿Borrar todos los datos?',
    message: St.syncInfo().uid
      ? 'Se eliminarán movimientos, fotos, categorías y recordatorios de tu cuenta, en todos tus dispositivos. No se puede deshacer. Si quieres conservarlos, crea un respaldo antes.'
      : 'Se eliminarán movimientos, fotos, categorías, recordatorios y ajustes. No se puede deshacer. Si quieres conservarlos, crea un respaldo antes.',
    ok: 'Borrar todo', danger: true, typeToConfirm: 'BORRAR'
  });
  if (!ok) return;
  await St.resetAll();
  hideLock();
  applyTheme();
  V.month = D.startOfMonth(D.todayISO()); V.day = D.todayISO();
  switchTab('home');
  toast('Datos borrados');
  openOnboarding();
}

function applyTheme() {
  const t = S.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}

/* ======================= Bienvenida ======================= */

function openOnboarding() {
  const all = allCurrencies();
  const s = S.settings;
  const sheet = openSheet({
    title: 'Bienvenido', full: true, cls: 'onb',
    left: '',
    body: `
      <div class="onb-hero"><img src="icons/icon-192.png" alt="" width="72" height="72"><h3>Control de gastos y dinero</h3>
        <p>Registra ingresos y gastos, ve tu calendario y tus reportes. Todo se guarda en tu teléfono y funciona sin internet.</p></div>
      <label class="field"><span>Tu moneda</span><select class="field-input" id="onb-cur">
        ${all.map(c => `<option value="${c.code}"${c.code === s.currency ? ' selected' : ''}>${esc(c.name)} (${esc(c.symbol)})</option>`).join('')}
      </select></label>
      <div class="field"><span>La semana empieza el</span><div class="seg" id="onb-week"><button type="button" data-v="1" class="${s.weekStart === 1 ? 'is-on' : ''}">Lunes</button><button type="button" data-v="0" class="${s.weekStart === 0 ? 'is-on' : ''}">Domingo</button></div></div>
      <label class="field"><span>¿Cuánto dinero tienes hoy? (opcional)</span><input type="text" inputmode="decimal" class="field-input" id="onb-bal" placeholder="0"></label>
      <button type="button" class="btn" data-o="start">Empezar</button>
      <button type="button" class="btn btn-ghost" data-o="sample">Probar con datos de ejemplo</button>`
  });
  let week = s.weekStart;
  sheet.addEventListener('click', async e => {
    const w = e.target.closest('#onb-week button');
    if (w) { week = Number(w.dataset.v); $$('#onb-week button', sheet).forEach(b => b.classList.toggle('is-on', b === w)); return; }
    const o = e.target.closest('[data-o]');
    if (!o) return;
    o.disabled = true;
    const code = $('#onb-cur', sheet).value;
    await St.saveSettings({ ...defaultFormat(code), weekStart: week, onboarded: true });
    const bal = parseAmount($('#onb-bal', sheet).value);
    if (Number.isFinite(bal)) await St.saveSettings({ initialBalance: bal });
    if (o.dataset.o === 'sample') { await St.seedSample(); await St.processAutoReminders(); }
    closeSheetOf(sheet);
    render();
    toast(o.dataset.o === 'sample' ? 'Datos de ejemplo cargados. Bórralos en Ajustes cuando quieras.' : 'Listo. Toca + para registrar tu primer movimiento.');
  });
}

/* ======================= Acciones globales ======================= */

const ACT = {
  'go-today': () => { V.day = D.todayISO(); V.month = D.startOfMonth(V.day); render(); },
  'month-prev': () => shiftMonth(-1),
  'month-next': () => shiftMonth(1),
  'pick-month': () => { V.month = D.startOfMonth(D.todayISO()); V.day = D.todayISO(); render(); },
  'pick-day': el => {
    V.day = el.dataset.date;
    if (D.monthKey(V.day) !== D.monthKey(V.month)) V.month = D.startOfMonth(V.day);
    render();
  },
  'add-on-day': () => openTxSheet({ date: V.day }),
  add: () => openTxSheet({ date: V.tab === 'home' ? V.day : D.todayISO() }),
  'edit-tx': el => { const t = S.tx.find(x => x.id === el.dataset.id); if (t) openTxSheet({ tx: t }); },
  'hide-install': async () => { await St.saveSettings({ hideInstallHint: true }); render(); },
  'rem-pay': async el => {
    const r = S.rems.find(x => x.id === el.dataset.id); if (!r) return;
    await St.registerOccurrence(r, true); render();
    toast(`${r.title} registrado`);
  },
  'rem-skip': async el => {
    const r = S.rems.find(x => x.id === el.dataset.id); if (!r) return;
    await St.registerOccurrence(r, false); render();
    toast('Omitido hasta la próxima fecha');
  },
  'edit-rem': el => { const r = S.rems.find(x => x.id === el.dataset.id); if (r) openRemEditor({ rem: r, onSaved: render }); },
  'list-prev': () => { V.list.month = D.addMonths(V.list.month, -1); renderListBody(); },
  'list-next': () => { V.list.month = D.addMonths(V.list.month, 1); renderListBody(); },
  'list-today': () => { V.list.month = D.startOfMonth(D.todayISO()); renderListBody(); },
  'list-type': el => { V.list.type = el.dataset.v; renderListBody(); },
  'list-clear-cat': () => { V.list.catId = null; renderListBody(); },
  'list-by-cat': el => {
    closeSheetOf(el);
    V.list.catId = el.dataset.id; V.list.type = 'all'; V.list.q = '';
    const { from } = repRange();
    V.list.month = D.startOfMonth(from);
    const q = $('#list-q'); if (q) q.value = '';
    switchTab('list');
  },
  'rep-period': el => { V.rep.period = el.dataset.v; V.rep.selBar = null; V.rep.selCat = null; renderReports(); },
  'rep-prev': () => shiftReport(-1),
  'rep-next': () => shiftReport(1),
  'rep-now': () => { V.rep.anchor = D.todayISO(); V.rep.selBar = null; renderReports(); },
  'rep-type': el => { V.rep.type = el.dataset.v; V.rep.selCat = null; renderReports(); },
  'rep-cat': el => { V.rep.selCat = el.dataset.id; renderReports(); openCategoryTx(el.dataset.id); },
  'export-period': exportPeriod,
  'open-currency': openCurrency,
  'week-start': async el => { await St.saveSettings({ weekStart: Number(el.dataset.v) }); render(); },
  'initial-balance': editInitialBalance,
  theme: async el => { await St.saveSettings({ theme: el.dataset.v }); applyTheme(); render(); },
  'open-cats': () => openCatManager(),
  'open-rems': openRemManager,
  'open-calc': openCalculator,
  'open-pin': openPinSettings,
  backup,
  'export-all': exportAll,
  reset: resetData,
  'sign-out': signOutFlow
};

function bindGlobal() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACT[el.dataset.act];
    if (fn) fn(el, e);
  });
  $$('.tab[data-tab]').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('#tab-add').addEventListener('click', () => ACT.add());
  $('#lock-pad').innerHTML = pinPadHTML();
  $('#lock-pad').addEventListener('click', e => { const k = e.target.closest('[data-pin]'); if (k) onLockKey(k.dataset.pin); });
  $('#lock-forgot').addEventListener('click', forgotPin);
  document.addEventListener('keydown', e => {
    if (!lock.on) return;
    if (/^[0-9]$/.test(e.key)) onLockKey(e.key);
    if (e.key === 'Backspace') onLockKey('back');
  });

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      lock.hiddenAt = Date.now();
      if (S.settings.pin) document.body.classList.add('is-private');
      return;
    }
    document.body.classList.remove('is-private');
    const s = S.settings;
    if (s.pin && !lock.on && s.lockAfter >= 0 && Date.now() - lock.hiddenAt >= s.lockAfter * 1000) showLock();
    const made = await St.processAutoReminders();
    render();
    if (made) toast(`${made} movimiento(s) recurrente(s) registrados`);
  });
}

/* ======================= Service worker ======================= */

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Hay una nueva versión', { action: 'Actualizar', ms: 15000, onAction: () => w.postMessage('skipWaiting') });
        }
      });
    });
  }).catch(() => { /* sin modo sin conexión */ });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

/* ======================= Cuenta y nube ======================= */

let liveSince = 0;
let renderTimer = null;
let autoTimer = null;
let warnedRules = false;
let startingFor = null;
let authUnsub = null;

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 40);
}

function scheduleAuto() {
  clearTimeout(autoTimer);
  autoTimer = setTimeout(async () => {
    const made = await St.processAutoReminders();
    if (made) { render(); toast(`${made} movimiento(s) recurrente(s) registrados`); }
  }, 300);
}

function onSyncEvent(what) {
  if (what && what.error) {
    const msg = String(what.error.code || what.error.message || '');
    if (/permission/i.test(msg) && !warnedRules) {
      warnedRules = true;
      alertDialog('Firebase rechazó el acceso', 'Faltan las reglas de la base de datos (paso 4 del README). Tus cambios quedan guardados en este teléfono y se subirán cuando se corrija.');
    }
    return;
  }
  if (what === 'live') { liveSince = Date.now(); scheduleAuto(); setTimeout(scheduleRender, 4200); }
  if (what === 'rems') scheduleAuto();
  scheduleRender();
}

async function connectCloud() {
  try {
    await Cloud.init();
  } catch (e) {
    if (!St.syncInfo().uid) showAuth({ offline: true });
    window.addEventListener('online', connectCloud, { once: true });
    return;
  }
  if (!authUnsub) authUnsub = Cloud.onAuth(user => { if (user) onSignedIn(user); else onSignedOut(); });
}

async function confirmMerge(n) {
  return !!(await confirmDialog({
    title: 'Datos en este teléfono',
    message: `Este teléfono tiene ${n} movimiento(s) que no están en tu cuenta. ¿Quieres agregarlos a tu cuenta?`,
    ok: 'Agregar', cancel: 'Descartar'
  }));
}

async function onSignedIn(user) {
  hideAuth();
  if (startingFor === user.uid) return;
  startingFor = user.uid;
  try {
    await St.startCloud(user.uid, { confirmMerge });
  } catch (e) {
    startingFor = null;
    if (e.message === 'offline') {
      toast('Sin conexión. Tu cuenta se cargará al conectarte.', { ms: 5000 });
      window.addEventListener('online', () => onSignedIn(user), { once: true });
    } else alertDialog('No se pudo cargar tu cuenta', e.message);
    return;
  }
  render();
  if (!S.settings.onboarded) openOnboarding();
}

async function onSignedOut() {
  startingFor = null;
  if (St.syncInfo().uid) {
    await St.signOutLocal();
    closeAllSheetsSafe();
    hideLock();
    applyTheme();
    V.month = D.startOfMonth(D.todayISO()); V.day = D.todayISO();
    switchTab('home');
  }
  showAuth();
}

function closeAllSheetsSafe() { closeAllSheets(); $$('.dialog-wrap, .viewer').forEach(el => el.remove()); }

async function signOutFlow() {
  const pending = St.syncInfo().pending;
  const ok = await confirmDialog({
    title: '¿Cerrar sesión?',
    message: pending
      ? `Hay ${pending} cambio(s) que todavía no se suben a la nube y se perderán. Conéctate a internet antes de salir.`
      : 'Tus datos siguen guardados en tu cuenta. Se quitarán de este teléfono hasta que vuelvas a entrar.',
    ok: 'Cerrar sesión', danger: !!pending
  });
  if (ok) await Cloud.signOut();
}

const AUTH_TEXT = {
  signin: { title: 'Entra a tu cuenta', sub: 'Tus gastos se guardan en la nube y los ves en todos tus dispositivos.', btn: 'Entrar', sw: '¿No tienes cuenta? Crea una' },
  signup: { title: 'Crea tu cuenta', sub: 'Usa tu correo y una contraseña de al menos 6 caracteres.', btn: 'Crear cuenta', sw: '¿Ya tienes cuenta? Entra' },
  reset: { title: 'Recupera tu contraseña', sub: 'Te enviaremos un correo con un enlace para crear una nueva.', btn: 'Enviar correo', sw: 'Volver' }
};
let authMode = 'signin';

function setAuthMode(m) {
  authMode = m;
  const t = AUTH_TEXT[m];
  $('#auth-title').textContent = t.title;
  $('#auth-sub').textContent = t.sub;
  $('#auth-submit').textContent = t.btn;
  $('#auth-switch').textContent = t.sw;
  $('#auth-pass-wrap').hidden = m === 'reset';
  $('#auth-forgot').hidden = m !== 'signin';
  $('#auth-pass').autocomplete = m === 'signup' ? 'new-password' : 'current-password';
  $('#auth-msg').textContent = '';
  $('#auth-msg').classList.remove('is-ok');
}

function showAuth({ offline = false } = {}) {
  $('#auth').hidden = false;
  document.body.classList.add('is-auth');
  setAuthMode(authMode);
  if (offline) $('#auth-msg').textContent = 'Necesitas internet para entrar la primera vez.';
}

function hideAuth() {
  $('#auth').hidden = true;
  document.body.classList.remove('is-auth');
}

function bindAuth() {
  $('#auth-switch').addEventListener('click', () => setAuthMode(authMode === 'signin' ? 'signup' : 'signin'));
  $('#auth-forgot').addEventListener('click', () => setAuthMode('reset'));
  $('#auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#auth-email').value.trim();
    const pass = $('#auth-pass').value;
    const msg = $('#auth-msg');
    msg.classList.remove('is-ok');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Escribe un correo válido.'; shake($('#auth-email')); return; }
    if (authMode !== 'reset' && pass.length < 6) { msg.textContent = 'La contraseña debe tener al menos 6 caracteres.'; shake($('#auth-pass')); return; }
    const btn = $('#auth-submit');
    btn.disabled = true;
    msg.textContent = '';
    try {
      if (!Cloud.isReady()) await Cloud.init();
      if (!authUnsub) authUnsub = Cloud.onAuth(user => { if (user) onSignedIn(user); else onSignedOut(); });
      if (authMode === 'signin') await Cloud.signIn(email, pass);
      else if (authMode === 'signup') await Cloud.signUp(email, pass);
      else {
        await Cloud.resetPassword(email);
        setAuthMode('signin');
        msg.textContent = 'Listo. Revisa tu correo (y la carpeta de spam) para crear una contraseña nueva.';
        msg.classList.add('is-ok');
      }
      $('#auth-pass').value = '';
    } catch (err) {
      msg.textContent = err && err.code ? Cloud.authErrorText(err) : 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
    } finally {
      btn.disabled = false;
    }
  });
}

/* ======================= Arranque ======================= */

async function boot() {
  try {
    await St.load();
  } catch (e) {
    document.body.innerHTML = `<p style="padding:24px;font:16px system-ui">No se pudieron cargar tus datos: ${esc(e.message)}</p>`;
    return;
  }
  applyTheme();
  bindGlobal();
  bindAuth();
  St.onSync(onSyncEvent);
  const cloud = Cloud.isConfigured();
  if (S.settings.pin && (!cloud || St.syncInfo().uid)) showLock();
  switchTab('home');
  document.body.classList.add('is-ready');
  registerSW();
  requestPersistence().then(p => { persisted = p; });
  if (cloud) {
    connectCloud();
    return;
  }
  const made = await St.processAutoReminders();
  if (made) { render(); toast(`${made} movimiento(s) recurrente(s) registrados`); }
  if (!S.settings.onboarded) openOnboarding();
}

boot();
