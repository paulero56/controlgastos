// Componentes de interfaz: hojas inferiores, diálogos, avisos, teclado calculadora y teclado PIN.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Hojas (bottom sheets) ---------- */

const stack = [];

export function openSheet({ title, body = '', left, right, cls = '', full = false, onClose } = {}) {
  const root = document.getElementById('sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop" data-sheet-close></div>
    <div class="sheet${full ? ' is-full' : ''} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-grab" aria-hidden="true"></div>
      <header class="sheet-head">
        <div class="sh-side">${left ?? '<button type="button" class="txt-btn" data-sheet-close>Cerrar</button>'}</div>
        <h2>${esc(title)}</h2>
        <div class="sh-side sh-right">${right ?? ''}</div>
      </header>
      <div class="sheet-body">${body}</div>
    </div>`;
  root.appendChild(wrap);
  const entry = { wrap, onClose };
  stack.push(entry);
  document.body.classList.add('has-sheet');
  wrap.addEventListener('click', e => {
    if (e.target.closest('[data-sheet-close]')) { e.preventDefault(); closeSheet(entry); }
  });
  enableSwipeClose(wrap, entry);
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('is-open')));
  return wrap.querySelector('.sheet');
}

export function closeSheet(entry = stack[stack.length - 1]) {
  if (!entry) return;
  const i = stack.indexOf(entry);
  if (i < 0) return;
  stack.splice(i, 1);
  const { wrap } = entry;
  wrap.classList.remove('is-open');
  const done = () => wrap.remove();
  if (reduceMotion()) done(); else setTimeout(done, 260);
  if (!stack.length) document.body.classList.remove('has-sheet');
  if (entry.onClose) entry.onClose();
}

export function closeAllSheets() { while (stack.length) closeSheet(stack[stack.length - 1]); }
export function sheetEntryOf(el) { return stack.find(s => s.wrap.contains(el)); }
export function closeSheetOf(el) { const e = sheetEntryOf(el); if (e) closeSheet(e); }
export function sheetCount() { return stack.length; }

function enableSwipeClose(wrap, entry) {
  const sheet = wrap.querySelector('.sheet');
  const handles = [wrap.querySelector('.sheet-grab'), wrap.querySelector('.sheet-head')];
  let y0 = null, dy = 0;
  const start = e => {
    if (e.target.closest('button, input, select, textarea')) return;
    y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none';
  };
  const move = e => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  };
  const end = () => {
    if (y0 === null) return;
    sheet.style.transition = ''; sheet.style.transform = '';
    if (dy > 110) closeSheet(entry);
    y0 = null;
  };
  handles.forEach(h => {
    h.addEventListener('touchstart', start, { passive: true });
    h.addEventListener('touchmove', move, { passive: true });
    h.addEventListener('touchend', end);
    h.addEventListener('touchcancel', end);
  });
}

/* ---------- Diálogos ---------- */

export function confirmDialog({ title, message = '', ok = 'Aceptar', cancel = 'Cancelar', danger = false, typeToConfirm = null, extra = '' }) {
  return new Promise(resolve => {
    const root = document.getElementById('sheet-root');
    const wrap = document.createElement('div');
    wrap.className = 'dialog-wrap';
    wrap.innerHTML = `
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t">
        <h2 id="dlg-t">${esc(title)}</h2>
        ${message ? `<p>${esc(message)}</p>` : ''}
        ${extra}
        ${typeToConfirm ? `<input class="field-input dlg-input" autocomplete="off" autocapitalize="characters" placeholder="Escribe ${esc(typeToConfirm)}" aria-label="Escribe ${esc(typeToConfirm)} para confirmar">` : ''}
        <div class="dialog-btns">
          ${cancel ? `<button type="button" class="dlg-btn" data-r="0">${esc(cancel)}</button>` : ''}
          <button type="button" class="dlg-btn is-strong${danger ? ' is-danger' : ''}" data-r="1" ${typeToConfirm ? 'disabled' : ''}>${esc(ok)}</button>
        </div>
      </div>`;
    root.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('is-open'));
    const input = wrap.querySelector('.dlg-input');
    const okBtn = wrap.querySelector('[data-r="1"]');
    if (input) {
      input.addEventListener('input', () => { okBtn.disabled = input.value.trim().toUpperCase() !== typeToConfirm; });
      setTimeout(() => input.focus(), 50);
    }
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-r]');
      if (!b || b.disabled) return;
      const result = b.dataset.r === '1';
      const value = wrap.querySelector('select, input:not(.dlg-input)')?.value;
      wrap.remove();
      resolve(result ? (value !== undefined ? { ok: true, value } : true) : false);
    });
  });
}

export function alertDialog(title, message) { return confirmDialog({ title, message, ok: 'Entendido', cancel: null }); }

/* ---------- Avisos ---------- */

let toastTimer = null;
export function toast(msg, { action, onAction, ms = 3500 } = {}) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="toast-btn">${esc(action)}</button>` : ''}`;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('is-on'));
  clearTimeout(toastTimer);
  const hide = () => { el.classList.remove('is-on'); setTimeout(() => { el.hidden = true; }, 250); };
  if (action) el.querySelector('.toast-btn').onclick = () => { clearTimeout(toastTimer); hide(); onAction && onAction(); };
  toastTimer = setTimeout(hide, ms);
}

/* ---------- Teclado calculadora ---------- */

export function keypadHTML(decimalSep, { saveLabel = 'Guardar' } = {}) {
  const k = (key, label, cls = '') => `<button type="button" class="key ${cls}" data-key="${key}" aria-label="${esc(ariaKey(key, label))}">${label}</button>`;
  return `<div class="keypad" role="group" aria-label="Calculadora">
    ${k('C', 'C', 'k-fn')}${k('/', '÷', 'k-op')}${k('*', '×', 'k-op')}${k('back', '<svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>', 'k-fn')}
    ${k('7', '7')}${k('8', '8')}${k('9', '9')}${k('-', '−', 'k-op')}
    ${k('4', '4')}${k('5', '5')}${k('6', '6')}${k('+', '+', 'k-op')}
    ${k('1', '1')}${k('2', '2')}${k('3', '3')}${k('=', '=', 'k-op')}
    ${k('0', '0', 'k-zero')}${k('.', esc(decimalSep))}${k('save', esc(saveLabel), 'k-save')}
  </div>`;
}

function ariaKey(key, label) {
  return { C: 'Borrar todo', back: 'Borrar', '/': 'Dividir', '*': 'Multiplicar', '-': 'Restar', '+': 'Sumar', '=': 'Igual', '.': 'Decimal' }[key] || (key === 'save' ? label : key);
}

/* ---------- Teclado PIN ---------- */

export function pinPadHTML() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];
  return keys.map(k => k === ''
    ? '<span></span>'
    : `<button type="button" class="pin-key" data-pin="${k}" aria-label="${k === 'back' ? 'Borrar' : k}">${k === 'back' ? '<svg viewBox="0 0 24 24"><path d="M9 6h11v12H9l-6-6z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>' : k}</button>`).join('');
}

export function haptic() { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* iOS no vibra desde la web */ } }
