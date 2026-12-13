(function () {
  const me = document.currentScript;
  const BASE = me && me.src ? me.src.replace(/[^/]*$/, '') : '';
  let root = document.getElementById('hn-archive');
  if (!root) { root = document.createElement('div'); root.id = 'hn-archive'; me.parentNode.insertBefore(root, me); }
  root.classList.add('hna');
  if (!document.querySelector('link[data-hna]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'archive.css'; l.dataset.hna = '1'; document.head.appendChild(l); }
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = (d) => { const [y, m, dd] = d.split('-'); return `${MONTHS[+m - 1]} ${+dd}, ${y}`; };
  const pad = (n, w) => String(n).padStart(w, '0');
  const img = (p, k) => `${BASE}img/${k}/${p.id}.jpg`;
  const uniq = (a) => [...new Set(a.filter(Boolean))].sort();
  const elapsed = (from, to) => {
    const a = new Date(from), b = new Date(to);
    let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--;
    if (m <= 0) { const d = Math.round((b - a) / 864e5); return d <= 0 ? 'T+0' : `T+${d}d`; }
    return 'T+' + (m >= 12 ? Math.floor(m / 12) + 'y ' : '') + (m % 12) + 'm';
  };

  const span = (from, to) => {
    const a = new Date(from + 'T00:00'), b = new Date(to + 'T00:00');
    let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--;
    if (m < 1) return Math.max(1, Math.round((b - a) / 864e5)) + ' DAYS';
    return [m >= 12 ? Math.floor(m / 12) + ' YR' : '', m % 12 ? (m % 12) + ' MO' : ''].filter(Boolean).join(' ');
  };
  let D = null, T = {}, byTree = {};
  const F = { species:new Set(), style:new Set(), tree:new Set(), year:new Set(), work:new Set() };
  let viewer = null; // { list, i }

  fetch(BASE + 'data.json').then((r) => r.json()).then((d) => {
    D = d;
    for (const t of d.trees) { T[t.id] = t; byTree[t.id] = []; }
    for (const p of d.photos) byTree[p.tree].push(p);
    window.addEventListener('hashchange', render);
    document.addEventListener('keydown', (e) => { if (!viewer) return; if (e.key === 'Escape') { viewer = null; drawViewer(); } if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1); });
    render();
  }).catch(() => { root.innerHTML = '<div class="hna-main"><div class="hna-empty">Archive data could not be loaded.</div></div>'; });

  const route = () => { const h = location.hash.replace(/^#\/?/, ''); const [a, b] = h.split('/'); return a === 'specimen' && b ? { v:'tree', code:decodeURIComponent(b) } : a === 'records' ? { v:'records' } : { v:'index' }; };
  const speciesOf = (t) => t.common || t.species;
  const treeOK = (t) => (!F.species.size || F.species.has(speciesOf(t))) && (!F.style.size || F.style.has(t.style)) && (!F.tree.size || F.tree.has(t.id));
  const photoOK = (p) => treeOK(T[p.tree]) && (!F.year.size || F.year.has(p.date.slice(0, 4))) && (!F.work.size || p.work.some((w) => F.work.has(w)));

  function chips(key, label, values, text = (v) => v) {
    if (values.length < 2 && !F[key].size) return '';
    return `<div class="hna-label">${label}</div><div class="hna-chips">${values.map((v) => `<button class="hna-chip ${F[key].has(v) ? 'on' : ''}" data-f="${key}" data-v="${esc(v)}">${esc(text(v))}</button>`).join('')}</div>`;
  }
  function countBar(n, noun, keys) {
    const active = keys.some((k) => F[k].size);
    return `<div class="hna-count"><span>${pad(n, 3)} ${noun}${n === 1 ? '' : 'S'}${active ? ' / FILTERED' : ''}</span>${active ? '<button data-clear>CLEAR FILTERS</button>' : ''}</div>`;
  }

  function render() {
    const r = route();
    const years = uniq(D.photos.map((p) => p.date.slice(0, 4)));
    root.innerHTML = `
      <div class="hna-tb">
        <div><div class="hna-k">Archive</div><div class="hna-v">Humanature / Bonsai Progression</div></div>
        <div><div class="hna-k">Specimens</div><div class="hna-v m">${pad(D.trees.length, 3)}</div></div>
        <div><div class="hna-k">Records</div><div class="hna-v m">${pad(D.photos.length, 4)}</div></div>
        <div><div class="hna-k">Period</div><div class="hna-v m">${years.length ? years[0] + '–' + years[years.length - 1] : '—'}</div></div>
      </div>
      <div class="hna-main">${r.v === 'tree' ? treeView(r.code) : r.v === 'records' ? recordsView() : indexView()}</div>`;
    root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { const s = F[b.dataset.f], v = b.dataset.v; s.has(v) ? s.delete(v) : s.add(v); render(); });
    root.querySelectorAll('[data-clear]').forEach((b) => b.onclick = () => { Object.values(F).forEach((s) => s.clear()); render(); });
    root.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => { const i = currentList.findIndex((p) => p.id === b.dataset.open); viewer = i >= 0 ? { list:currentList, i } : { list:[D.photos.find((p) => p.id === b.dataset.open)], i:0 }; drawViewer(); });
  }

  let currentList = [];
  function indexView() {
    const trees = D.trees.filter(treeOK);
    return countBar(trees.length, 'SPECIMEN', []) +
      (trees.length ? `<div class="hna-grid">${trees.map((t) => {
        const ps = byTree[t.id], last = ps[ps.length - 1];
        return `<a class="hna-card" href="#/specimen/${encodeURIComponent(t.code)}"><div class="im"><img loading="lazy" src="${img(last, 'thumbs')}" alt="${esc(t.code)}"></div>
          <div class="cap"><div><div class="code">${esc(t.name || t.code)}</div><div class="sub">${t.species ? '<i>' + esc(t.species) + '</i>' : esc(t.common)}</div></div>
          <div>${pad(ps.length, 3)} REC<br>${ps[0].date.slice(0, 4)}–${last.date.slice(0, 4)}</div></div></a>`;
      }).join('')}</div>` : '<div class="hna-empty">No specimens match these filters.</div>');
  }

  function recordsView() {
    const list = D.photos.filter(photoOK).slice().reverse();
    currentList = list;
    return chips('tree', 'Specimen', D.trees.map((t) => t.id), (id) => T[id].code) + chips('species', 'Species', uniq(D.trees.map(speciesOf))) +
      chips('style', 'Style', uniq(D.trees.map((t) => t.style))) + chips('year', 'Year', uniq(D.photos.map((p) => p.date.slice(0, 4)))) +
      chips('work', 'Work', D.workTypes.filter((w) => D.photos.some((p) => p.work.includes(w)))) +
      countBar(list.length, 'RECORD', ['tree', 'species', 'style', 'year', 'work']) +
      (list.length ? `<div class="hna-grid sm">${list.map((p) => `<button class="hna-card" data-open="${p.id}"><div class="im"><img loading="lazy" src="${img(p, 'thumbs')}" alt=""></div>
        <div class="cap"><div><div class="code">${esc(T[p.tree].code)}</div><div class="sub">${fmt(p.date)}</div></div></div></button>`).join('')}</div>` : '<div class="hna-empty">No records match these filters.</div>');
  }

  function treeView(code) {
    const t = D.trees.find((x) => x.code === code);
    if (!t) return '<div class="hna-empty">Specimen not found.</div>';
    const all = byTree[t.id];
    const list = all.filter((p) => !F.work.size || p.work.some((w) => F.work.has(w)));
    currentList = list.slice().reverse();
    const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
    // First and latest record side by side; photos marked as detail shots are skipped.
    const whole = all.filter((p) => !p.detail), pool = whole.length >= 2 ? whole : all;
    const first = pool[0], latest = pool[pool.length - 1];
    const fig = (label, p) => `<figure><figcaption><b>${label} · ${fmt(p.date).toUpperCase()}</b><span>${esc((p.location || '').toUpperCase()) || '&nbsp;'}</span></figcaption><button class="ph" data-open="${p.id}"><img src="${img(p, 'web')}" alt=""></button></figure>`;
    const compare = pool.length >= 2 && first.date !== latest.date
      ? `<div class="hna-compare">${fig('FIRST RECORD', first)}<div class="mid"><span>ELAPSED</span><b>${span(first.date, latest.date)}</b><span>→</span></div>${fig('LATEST RECORD', latest)}</div>` : '';
    let html = '', year = '';
    for (const p of list.slice().reverse()) {
      const y = p.date.slice(0, 4);
      const mark = y !== year ? `<span class="hna-year">${y} · ${pad(list.filter((x) => x.date.startsWith(y)).length, 2)} REC</span>` : '';
      year = y;
      html += `<button class="hna-rec" data-open="${p.id}">${mark}<div class="hd"><span>${fmt(p.date).toUpperCase()}</span><span class="loc">${esc((p.location || '').toUpperCase()) || '&nbsp;'}</span></div>
        <div class="im"><img loading="lazy" src="${img(p, 'thumbs')}" alt=""></div>
        ${p.work.length || p.notes ? `<div class="ft">${p.work.map((w) => `<span class="hna-tag">${esc(w)}</span>`).join('')}${p.notes ? `<p>${esc(p.notes)}</p>` : ''}</div>` : ''}</button>`;
    }
    if (html) html = `<div class="hna-tl">${html}</div>`;
    return `<a class="hna-back" href="#/">← All trees</a>
      <div class="hna-sheet">
        <div class="hna-spec"><h1>${esc(t.name || t.code)}</h1><dl>
          ${row('Code', esc(t.code))}${row('Common', esc(t.common))}${row('Species', t.species ? '<i>' + esc(t.species) + '</i>' : '')}${row('Style', esc(t.style))}
          ${row('Acquired', esc(t.acquired))}${row('Records', pad(all.length, 3))}${row('Observed', fmt(all[0].date) + ' →<br>' + fmt(all[all.length - 1].date))}
          </dl>${t.notes ? `<div class="notes">${esc(t.notes)}</div>` : ''}</div>
        <div>${compare}${chips('work', 'Filter by work', D.workTypes.filter((w) => all.some((p) => p.work.includes(w))))}
          ${F.work.size ? countBar(list.length, 'RECORD', ['work']) : '<div style="height:18px"></div>'}
          ${html || '<div class="hna-empty">No records match.</div>'}</div>
      </div>`;
  }

  function move(d) { const n = viewer.i + d; if (n >= 0 && n < viewer.list.length) { viewer.i = n; drawViewer(); } }
  function drawViewer() {
    let v = document.querySelector('.hna-veil');
    if (!viewer) { if (v) v.remove(); return; }
    if (!v) { v = document.createElement('div'); v.className = 'hna hna-veil'; v.style.minHeight = '0'; v.style.background = 'rgba(0,0,0,.5)'; document.body.appendChild(v); }
    const p = viewer.list[viewer.i], t = T[p.tree];
    const f = (k, val) => `<div class="hna-f"><span>${k}</span><div>${val || '—'}</div></div>`;
    v.innerHTML = `<div class="hna-box">
      <header><h2>Photo / <span>${p.id}</span></h2><button data-m="-1" ${viewer.i === 0 ? 'disabled' : ''}>←</button><button data-m="1" ${viewer.i === viewer.list.length - 1 ? 'disabled' : ''}>→</button><button data-x>✕</button></header>
      <div class="pic"><img src="${img(p, 'web')}" alt=""></div>
      <div class="info">
        ${f('Specimen', `<a href="#/specimen/${encodeURIComponent(t.code)}" data-x style="text-decoration:underline">${esc(t.name || t.code)}</a>`)}
        ${f('Species', esc(t.common) + (t.species ? ` <i>(${esc(t.species)})</i>` : ''))}
        ${f('Style', esc(t.style))}
        <div class="hna-two">${f('Date', fmt(p.date))}${f('Location', esc(p.location))}</div>
        ${f('Work', p.work.map((w) => `<span class="hna-tag">${esc(w)}</span>`).join(''))}
        ${f('Caption / notes', esc(p.notes))}
      </div></div>`;
    v.onclick = (e) => { if (e.target === v || e.target.closest('[data-x]')) { viewer = null; drawViewer(); } const m = e.target.closest('[data-m]'); if (m) move(+m.dataset.m); };
    v.scrollTop = 0;
  }
})();
