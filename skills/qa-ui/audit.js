// qa-ui audit: checagens mensuráveis no DOM da tela atual.
// Rode como EXPRESSÃO no browser. Se a ferramenta exige função (chrome-devtools evaluate_script,
// Playwright browser_evaluate), envie `() => ` + este conteúdo.
// Retorna { url, viewport, resumo, issues }. É heurístico: confirme no screenshot antes de reportar.
(() => {
  const MAX_PER_TYPE = 15, MAX_ELS = 6000;
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const issues = [], counts = {}, rects = new Map();
  const cs = e => getComputedStyle(e);
  const R = e => rects.get(e) || (rects.set(e, e.getBoundingClientRect()), rects.get(e));
  const txt = e => (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const sel = el => {
    if (el.id) return '#' + CSS.escape(el.id);
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && e !== document.body && parts.length < 4; e = e.parentElement) {
      if (e.id) { parts.unshift('#' + CSS.escape(e.id)); break; }
      let p = e.tagName.toLowerCase() + [...e.classList].slice(0, 2).map(c => '.' + CSS.escape(c)).join('');
      const sib = e.parentElement ? [...e.parentElement.children].filter(c => c.tagName === e.tagName) : [];
      if (sib.length > 1) p += `:nth-of-type(${sib.indexOf(e) + 1})`;
      parts.unshift(p);
    }
    return parts.join(' > ');
  };
  const add = (type, sev, el, detail) => {
    counts[type] = (counts[type] || 0) + 1;
    if (counts[type] <= MAX_PER_TYPE) issues.push({ type, sev, el: el ? sel(el) : null, detail });
  };
  const visible = e => {
    const r = R(e);
    return r.width >= 2 && r.height >= 2 && (e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true);
  };
  const ownText = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());

  const els = [...document.body.querySelectorAll('*')].slice(0, MAX_ELS)
    .filter(e => e instanceof HTMLElement && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|BR)$/.test(e.tagName));
  const vis = els.filter(visible);

  // 1. Layout vazando da viewport
  const de = document.documentElement;
  if (de.scrollWidth > vw + 1) add('scroll-horizontal', 'alto', null, `página rola na horizontal (${de.scrollWidth}px > ${vw}px)`);
  const insideScroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (cs(p).overflowX !== 'visible') return true; return false; };
  const leaks = new Set(vis.filter(e => { const r = R(e); return ((r.right > vw + 1 && r.left < vw) || (r.left < -1 && r.right > 0)) && !insideScroller(e); }));
  leaks.forEach(e => { if (!leaks.has(e.parentElement)) add('vaza-viewport', 'medio', e, `left=${Math.round(R(e).left)} right=${Math.round(R(e).right)} viewport=${vw}`); });

  // 2. Texto cortado / transbordando
  for (const e of vis) {
    if (!ownText(e)) continue;
    const s = cs(e);
    const clipX = /hidden|clip/.test(s.overflowX), clipY = /hidden|clip/.test(s.overflowY);
    const overX = e.scrollWidth > e.clientWidth + 1, overY = e.scrollHeight > e.clientHeight + 2;
    if ((clipX && overX) || (clipY && overY)) {
      const clamp = s.getPropertyValue('-webkit-line-clamp');
      if (s.textOverflow === 'ellipsis' || (clamp && clamp !== 'none')) { if (!e.closest('[title]')) add('truncado-sem-title', 'baixo', e, txt(e)); }
      else add('texto-cortado', 'medio', e, txt(e));
    } else if (!clipX && !clipY && s.display !== 'inline' && (e.scrollWidth > e.clientWidth + 6 || e.scrollHeight > e.clientHeight + 6)) add('texto-transbordando', 'medio', e, txt(e));
  }

  // 3. Imagens
  document.querySelectorAll('img').forEach(i => {
    if (i.complete && i.naturalWidth === 0 && i.getAttribute('src')) add('imagem-quebrada', 'alto', i, i.currentSrc || i.src);
    else if (!i.hasAttribute('alt') && visible(i)) add('img-sem-alt', 'baixo', i, i.currentSrc || i.src);
  });

  // 4. Elementos interativos: nome acessível, alvo, cobertos, sobrepostos
  const INTER = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=radio],[role=switch],[role=menuitem],[role=combobox],[tabindex]:not([tabindex="-1"])';
  // Diálogo aberto: o fundo fica atrás do overlay de propósito; mede só o que está no diálogo.
  const modal = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(visible).pop();
  const noEscopo = e => !modal || modal.contains(e);
  const inter = [...document.querySelectorAll(INTER)].filter(visible).filter(noEscopo);
  const accName = e => {
    const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => id && document.getElementById(id)?.textContent).join(' ');
    const field = /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName);
    return [e.getAttribute('aria-label'), by, e.labels && [...e.labels].map(l => l.textContent).join(' '),
      field ? (/^(submit|button|reset)$/.test(e.type) ? e.value : '') : e.textContent,
      e.title, [...e.querySelectorAll('img[alt]')].map(i => i.alt).join(' ')].filter(Boolean).join(' ').trim();
  };
  const fixedish = e => { for (let p = e; p; p = p.parentElement) if (/fixed|sticky/.test(cs(p).position)) return true; return false; };
  for (const e of inter) {
    if (!e.closest('[aria-hidden="true"]') && !accName(e)) add('sem-nome-acessivel', 'medio', e, e.outerHTML.slice(0, 120));
    const r = R(e);
    const inlineLink = e.tagName === 'A' && cs(e).display === 'inline';
    if (!inlineLink && !e.labels?.length && (r.width < 24 || r.height < 24))
      add('alvo-pequeno', vw < 768 ? 'medio' : 'baixo', e, `${Math.round(r.width)}x${Math.round(r.height)}px (mín. 24x24)`);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx > 0 && cy > 0 && cx < vw && cy < vh) {
      const top = document.elementFromPoint(cx, cy);
      if (top && top !== e && !e.contains(top) && !top.contains(e) && ![...(e.labels || [])].some(l => l.contains(top)))
        add('coberto', 'alto', e, `centro coberto por ${sel(top)}`);
    }
  }
  // Controle cortado por um ancestral com overflow hidden/clip (o botão some pela metade e
  // nada rola para mostrá-lo). Container com scroll (auto/scroll) não conta.
  for (const e of inter) {
    const r = R(e);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = cs(p), cx = /hidden|clip/.test(s.overflowX), cy = /hidden|clip/.test(s.overflowY);
      if (!cx && !cy) continue;
      const q = R(p);
      const fora = (cx && (r.right > q.right + 1 || r.left < q.left - 1)) || (cy && (r.bottom > q.bottom + 1 || r.top < q.top - 1));
      if (fora) { add('cortado-por-container', 'alto', e, `"${txt(e) || accName(e)}" passa da borda de ${sel(p)} (overflow ${s.overflowX}/${s.overflowY})`); break; }
    }
  }

  // Texto (status, rótulo, metadado) por baixo de um controle: o overlap entre interativos
  // não pega quando só um dos dois é clicável.
  const textos = vis.filter(e => ownText(e) && noEscopo(e) && !e.closest(INTER) && !fixedish(e)).slice(0, 400);
  // ponytail: 400 textos x 300 interativos; suficiente para uma tela
  for (const t of textos) for (const e of inter.slice(0, 300)) {
    if (fixedish(e) || e.contains(t) || t.contains(e) || [...(e.labels || [])].some(l => l.contains(t))) continue;
    const a = R(t), b = R(e);
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 4 && h > 4) { add('texto-sob-controle', 'alto', t, `"${txt(t)}" sob ${sel(e)} (${Math.round(w)}x${Math.round(h)}px)`); break; }
  }

  // Anel de foco empilhado: ring + outline (ou ring sem desligar o outline do navegador /
  // da rede de segurança global) desenham dois anéis. Lido das classes utilitárias.
  const FOCO = /^(focus|focus-visible|focus-within):/;
  for (const e of inter) {
    const cl = [...e.classList];
    const fv = cl.filter(c => FOCO.test(c));
    const ring = fv.some(c => /:ring(-\d|-\[|$)/.test(c));
    const outlineLarg = fv.some(c => /:outline(-\d|-\[\d|$)/.test(c));
    const outlineOff = cl.some(c => /(^|:)outline-(none|hidden)$/.test(c));
    if (ring && (outlineLarg || !outlineOff))
      add('foco-empilhado', 'medio', e, `${outlineLarg ? 'ring + outline' : 'ring sem outline-none'} no foco: ${fv.join(' ')}`);
  }

  // ponytail: O(n²) limitado a 300 interativos; suficiente para uma tela
  const ov = inter.slice(0, 300).filter(e => !fixedish(e));
  for (let i = 0; i < ov.length; i++) for (let j = i + 1; j < ov.length; j++) {
    const a = R(ov[i]), b = R(ov[j]);
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 4 && h > 4 && !ov[i].contains(ov[j]) && !ov[j].contains(ov[i]))
      add('sobreposicao', 'alto', ov[i], `sobrepõe ${sel(ov[j])} (${Math.round(w)}x${Math.round(h)}px)`);
  }

  // 5. Contraste (WCAG AA). Canvas normaliza qualquer formato de cor (rgb, oklch, color()).
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = c => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const blend = ([r, g, b, a], [r2, g2, b2]) => [r * a + r2 * (1 - a), g * a + g2 * (1 - a), b * a + b2 * (1 - a), 1];
  const bgMemo = new Map();
  const bgOf = e => {
    if (!e) return [255, 255, 255, 1];
    if (bgMemo.has(e)) return bgMemo.get(e);
    const s = cs(e);
    let v = null; // imagem/gradiente no fundo: não dá para medir
    if (s.backgroundImage === 'none') {
      const c = rgba(s.backgroundColor);
      if (c[3] >= 1) v = c; else { const under = bgOf(e.parentElement); v = under && blend(c, under); }
    }
    bgMemo.set(e, v);
    return v;
  };
  const lum = ([r, g, b]) => { const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  for (const e of vis) {
    if (!ownText(e) || e.closest(':disabled,[aria-disabled="true"]')) continue;
    const s = cs(e), bg = bgOf(e);
    if (!bg) continue;
    const fg = blend(rgba(s.color), bg);
    const size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
    const [hi, lo] = [lum(fg), lum(bg)].sort((m, n) => n - m), cr = (hi + 0.05) / (lo + 0.05), min = large ? 3 : 4.5;
    const rotuloCaixaAlta = s.textTransform === 'uppercase' && +s.fontWeight >= 600 && cr >= 3;
    if (cr < min && !rotuloCaixaAlta) add('contraste-baixo', 'medio', e, `${cr.toFixed(2)}:1 (mín ${min}) ${s.color} sobre rgb(${bg.slice(0, 3).map(Math.round)}) — "${txt(e)}"`);
  }

  // 6. Conteúdo inválido na tela (bug de dado/binding)
  const BAD = /\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b|lorem ipsum|\{\{[^}]*\}\}/i;
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    const t = n.textContent.trim(), p = n.parentElement;
    if (!t || !p || /^(SCRIPT|STYLE|NOSCRIPT|CODE|PRE|TEXTAREA)$/.test(p.tagName) || !visible(p)) continue;
    const m = t.match(BAD);
    if (m) add('conteudo-invalido', /undefined|NaN|object|Invalid/i.test(m[0]) ? 'alto' : 'medio', p, `"${m[0]}" em "${t.slice(0, 80)}"`);
    else if (/^[a-z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+){2,}$/.test(t) && !/\.(com|br|net|org|io|gov)(\.|$)/.test(t)) add('chave-i18n-crua', 'medio', p, t);
  }
  document.querySelectorAll('input,textarea').forEach(i => { if (/^(undefined|null|NaN|\[object Object\])$/.test(i.value)) add('conteudo-invalido', 'alto', i, `valor "${i.value}"`); });

  // 7. Composição
  // Campo sozinho: grade de formulário com 2+ colunas cuja última linha tem um campo só
  // (4 campos em 3 colunas = 3 + 1). Item que ocupa a largura toda é intencional.
  const CAMPO = 'input:not([type=hidden]),select,textarea,[role=combobox],[role=checkbox],[role=switch]';
  for (const g of vis) {
    if (!noEscopo(g) || !/grid/.test(cs(g).display)) continue;
    const cols = cs(g).gridTemplateColumns.split(' ').filter(Boolean).length;
    const filhos = [...g.children].filter(c => visible(c) && c.querySelector(CAMPO));
    if (cols < 2 || filhos.length < 2 || filhos.length !== [...g.children].filter(visible).length) continue;
    const linhas = new Map();
    for (const c of filhos) { const k = Math.round(R(c).top); linhas.set(k, (linhas.get(k) || 0) + 1); }
    const ult = [...linhas.entries()].sort((a, b) => a[0] - b[0]).pop();
    const ultimo = filhos[filhos.length - 1];
    if (linhas.size > 1 && ult[1] === 1 && R(ultimo).width < R(g).width * 0.9)
      add('campo-sozinho', 'medio', ultimo, `${filhos.length} campos em ${cols} colunas: a última linha tem um só ("${txt(ultimo).slice(0, 40)}") — troque o nº de colunas (ex.: 4 campos → 2×2 ou 4 colunas) ou faça o campo ocupar a linha`);
  }
  // Ações quebradas: no desktop, botões irmãos numa faixa flex-wrap caindo em linhas
  // diferentes (cabeçalho, barra de versão, rodapé de formulário). Uma linha só.
  if (vw >= 1024) for (const f of vis) {
    if (!noEscopo(f) || cs(f).flexWrap !== 'wrap' || !/flex/.test(cs(f).display)) continue;
    const botoes = [...f.children].filter(c => visible(c) && c.matches('button,a[href],[role=button]'));
    if (botoes.length < 2) continue;
    const tops = new Set(botoes.map(b => Math.round(R(b).top / 8)));
    if (tops.size > 1) add('acoes-quebradas', 'medio', f, `${botoes.length} ações em ${tops.size} linhas a ${vw}px: ${botoes.map(txt).join(' | ').slice(0, 80)}`);
  }

  // 8. IDs duplicados
  const ids = {};
  document.querySelectorAll('[id]').forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; });
  Object.entries(ids).filter(([, n]) => n > 1).forEach(([id, n]) => add('id-duplicado', 'baixo', null, `#${id} ×${n}`));

  const order = { critico: 0, alto: 1, medio: 2, baixo: 3 };
  issues.sort((a, b) => order[a.sev] - order[b.sev]);
  return { url: location.href, viewport: `${vw}x${vh}`, resumo: counts, issues };
})()
