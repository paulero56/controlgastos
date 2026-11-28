// Gráficas ligeras: dona (SVG) y barras (HTML). Los textos que se insertan deben venir ya escapados.

function arcPath(cx, cy, r, a0, a1) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

// segments: [{id, value, color}] ; center: {top, main, sub} ya escapados
export function donut(segments, { selectedId = null, center = {} } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const cx = 100, cy = 100, r = 78, sw = 26;
  let paths = '';
  if (total <= 0) {
    paths = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${sw}"/>`;
  } else if (segments.length === 1) {
    const s = segments[0];
    paths = `<circle class="dseg" data-id="${s.id}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}"/>`;
  } else {
    const gap = segments.length > 1 ? 0.018 : 0;
    let a = -Math.PI / 2;
    for (const s of segments) {
      const span = (s.value / total) * Math.PI * 2;
      const a0 = a + gap / 2, a1 = a + Math.max(span - gap / 2, gap / 2 + 0.001);
      const sel = selectedId === s.id;
      const dim = selectedId && !sel;
      paths += `<path class="dseg${sel ? ' is-sel' : ''}" data-id="${s.id}" d="${arcPath(cx, cy, r, a0, a1)}" fill="none" stroke="${s.color}" stroke-width="${sel ? sw + 8 : sw}" opacity="${dim ? 0.35 : 1}"/>`;
      a += span;
    }
  }
  return `<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Gráfica de categorías">
    ${paths}
    <text x="100" y="84" text-anchor="middle" class="d-top">${center.top || ''}</text>
    <text x="100" y="108" text-anchor="middle" class="d-main">${center.main || ''}</text>
    <text x="100" y="128" text-anchor="middle" class="d-sub">${center.sub || ''}</text>
  </svg>`;
}

// series: [{key, label, inc, exp}] ; mode: 'both' | 'expense' | 'income'
export function bars(series, { mode = 'both', selectedKey = null, fmt = v => v } = {}) {
  const max = Math.max(1, ...series.map(s => Math.max(mode !== 'income' ? s.exp : 0, mode !== 'expense' ? s.inc : 0)));
  const many = series.length > 16;
  const cols = series.map((s, i) => {
    const showLabel = !many || i === 0 || i === series.length - 1 || (i + 1) % 5 === 0;
    const sel = selectedKey === s.key;
    const hInc = (s.inc / max) * 100, hExp = (s.exp / max) * 100;
    return `<button class="bar-col${sel ? ' is-sel' : ''}" data-key="${s.key}" aria-label="${s.label}: ingresos ${fmt(s.inc)}, gastos ${fmt(s.exp)}">
      <span class="bar-stack">
        ${mode !== 'expense' ? `<i class="bar inc" style="height:${hInc.toFixed(1)}%"></i>` : ''}
        ${mode !== 'income' ? `<i class="bar exp" style="height:${hExp.toFixed(1)}%"></i>` : ''}
      </span>
      <span class="bar-lbl">${showLabel ? s.label : ''}</span>
    </button>`;
  }).join('');
  return `<div class="bars${many ? ' is-dense' : ''}" style="--n:${series.length}">${cols}</div>`;
}
