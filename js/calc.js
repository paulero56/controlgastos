// Calculadora segura (sin eval). La expresión usa '.' como decimal y + - * / como operadores.

const OPS = { '+': 1, '-': 1, '*': 2, '/': 2 };

function tokenize(expr) {
  const tokens = [];
  let num = '';
  for (const ch of expr) {
    if (/[0-9.]/.test(ch)) { num += ch; continue; }
    if (ch in OPS) {
      if (num) { tokens.push(parseFloat(num)); num = ''; }
      else if (ch === '-' && (tokens.length === 0 || typeof tokens[tokens.length - 1] === 'string')) { num = '-'; continue; }
      tokens.push(ch);
    }
  }
  if (num && num !== '-') tokens.push(parseFloat(num));
  while (tokens.length && typeof tokens[tokens.length - 1] === 'string') tokens.pop();
  return tokens;
}

export function evaluate(expr) {
  const tokens = tokenize(expr || '');
  if (!tokens.length) return 0;
  const out = [], ops = [];
  const apply = () => {
    const op = ops.pop(); const b = out.pop(); const a = out.pop();
    if (a === undefined || b === undefined) { out.push(a ?? b ?? 0); return; }
    out.push(op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : (b === 0 ? NaN : a / b));
  };
  for (const t of tokens) {
    if (typeof t === 'number') { if (Number.isNaN(t)) return NaN; out.push(t); continue; }
    while (ops.length && OPS[ops[ops.length - 1]] >= OPS[t]) apply();
    ops.push(t);
  }
  while (ops.length) apply();
  const r = out.pop();
  return Number.isFinite(r) ? Math.round(r * 1e8) / 1e8 : NaN;
}

export function hasOperator(expr) { return /[0-9.][+\-*/]/.test(expr || ''); }

// Aplica una tecla del teclado a la expresión y devuelve la nueva expresión.
export function press(expr, key, maxDecimals = 2) {
  expr = expr || '';
  const last = expr.slice(-1);
  const currentNum = (expr.match(/[0-9.]*$/) || [''])[0];
  switch (key) {
    case 'C': return '';
    case 'back': return expr.slice(0, -1);
    case '=': {
      const v = evaluate(expr);
      if (!Number.isFinite(v)) return expr;
      return trimNumber(v, maxDecimals);
    }
    case '.':
      if (currentNum.includes('.')) return expr;
      return expr + (currentNum === '' ? '0.' : '.');
    case '+': case '-': case '*': case '/':
      if (expr === '') return key === '-' ? '' : '';
      if (last in OPS) return expr.slice(0, -1) + key;
      if (last === '.') return expr.slice(0, -1) + key;
      return expr + key;
    default: {
      if (!/^[0-9]$/.test(key)) return expr;
      const dot = currentNum.indexOf('.');
      if (dot >= 0 && currentNum.length - dot - 1 >= maxDecimals) return expr;
      if (currentNum.replace('.', '').length >= 12) return expr;
      if (currentNum === '0') return expr.slice(0, -1) + key;
      return expr + key;
    }
  }
}

export function trimNumber(v, maxDecimals) {
  const s = (Math.round(v * 10 ** maxDecimals) / 10 ** maxDecimals).toFixed(maxDecimals);
  return maxDecimals ? s.replace(/\.?0+$/, '') : s;
}

// Texto para mostrar la expresión con el separador decimal elegido y signos legibles.
export function display(expr, decimalSep) {
  return (expr || '').replace(/\./g, decimalSep).replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/([+−×÷])/g, ' $1 ');
}
