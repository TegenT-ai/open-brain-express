// ============================================================================
// ALLYOU
// One of the apps on the home screen (home.js). Swipe sideways, or use the row at
// the bottom, to move between Home, Open Brain and AllYou. Open Brain and AllYou
// share a sign-in and nothing else.
//
// This file holds what every tab shares: moving around, saving, and pop-up
// sheets, plus the Goals tab. The other tabs are in allyou-*.js, and each adds
// itself with AllYou.tab(). These files are public, so they hold no personal
// details. Everything personal comes from the store, which only the signed-in
// owner can read.
//
// A store has:  load() -> [{ kind, id, data }]
//               save(puts:[{ kind, id, data }], removes:[{ kind, id }])
// Days are written padded (2026-12-05) so they sort. The iPhone app's aren't,
// so convert them when importing a backup.
// ============================================================================
const AllYou = (() => {
  const el = id => document.getElementById(id);
  const safe = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const toDate = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => dayKey(new Date());
  const addDays = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return dayKey(d); };
  const utc = day => Date.UTC(...day.split('-').map((n, i) => i === 1 ? n - 1 : +n));
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const fmt = (day, opts = { weekday:'long', month:'long', day:'numeric' }) =>
    (typeof day === 'string' ? toDate(day) : new Date(day)).toLocaleDateString('en-US', opts);
  const num = n => Number(n).toLocaleString('en-US');
  const uid = () => crypto.randomUUID();
  const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
  const ring = '<span class="ay-ring"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 5"/></svg></span>';
  const card = (title, body, foot = '') => body ? `${title ? `<h2>${title}</h2>` : ''}<div class="ay-card">${body}</div>${foot ? `<p class="ay-foot">${foot}</p>` : ''}` : '';
  const fact = (label, value) => `<div class="ay-item ay-line"><span>${safe(label)}</span><span class="ay-sub">${safe(value)}</span></div>`;
  const ICONS = {
    calendar:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    goals:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    calories:'<path d="M4 10c0-4 4-6 8-6s8 2 8 6zM3.5 13.5c2 0 2 1.5 4 1.5s2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5 2-1.5 4-1.5M4 18h16c0 1.5-1 2-2 2H6c-1 0-2-.5-2-2z"/>',
    workouts:'<path d="M8 12h8M5.5 7.5v9M8 6v12M16 6v12M18.5 7.5v9M3 10.5v3M21 10.5v3"/>',
    people:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.5-4 3.5-6 7.5-6s7 2 7.5 6"/>',
  };
  const TABS = [['calendar','Calendar'],['goals','Goals'],['calories','Calories'],['workouts','Workouts'],['people','People']];
  const tabs = {}, actions = {}, typing = {};
  let store, items = null, failed = false, tab = 'calendar', page = 'brain', ready = false, listening = false;
  let version = 0, waiting = 0, queue = Promise.resolve(), sheets = [];
  const PAGES = { home:'home', brain:'app', allyou:'allyou' }, order = Object.keys(PAGES), scrolls = {};

  // ---- Moving between the pages --------------------------------------------
  function slide(shown, right, animate = true){
    shown.classList.remove('from-right', 'from-left');
    if (animate){ void shown.offsetWidth; shown.classList.add(right ? 'from-right' : 'from-left'); }
  }
  function go(next, animate = true){
    if (next === page) return;
    const right = order.indexOf(next) > order.indexOf(page);
    scrolls[page] = scrollY;
    page = next;
    if (next === 'home') el('home').innerHTML = Home.draw();
    el('app').style.display = next === 'brain' ? 'block' : 'none';
    el('home').hidden = next !== 'home';
    el('allyou').hidden = next !== 'allyou';
    document.body.classList.toggle('on-allyou', next === 'allyou');
    // Slide the content only: moving AllYou itself would carry its bottom bar along
    slide(el(PAGES[next]).querySelector({ home:'.hm-in', brain:'header', allyou:'.ay-in' }[next]), right, animate);
    el('pageDots').querySelectorAll('button').forEach(b =>
      b.dataset.page === next ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    scrollTo(0, scrolls[next] ?? 0);
  }

  function listenForSwipes(){
    let x, y, from = null;
    addEventListener('touchstart', e => {
      from = e.touches.length === 1 && ready &&
        !e.target.closest('input,textarea,select,dialog,[data-own-swipe]') ? e.target : null;
      if (from){ x = e.touches[0].clientX; y = e.touches[0].clientY; }
    }, { passive:true });
    addEventListener('touchend', e => {
      if (!from) return;
      const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y, onBar = !!from.closest('#ayBar');
      from = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      if (String(getSelection())) return;               // selecting text, not swiping
      const by = dx < 0 ? 1 : -1;
      // In AllYou, a swipe moves within the tab if it can, then to the next tab. On the bottom bar it always changes tabs.
      if (page === 'allyou'){
        const near = TABS[TABS.findIndex(x => x[0] === tab) + by];
        const moved = !onBar && items && tabs[tab].swipe?.(by) || near && (pick(near[0]), scrollTo(0, 0), true);
        if (moved) return slide(el('ayPage'), by > 0);
      }
      const next = order[order.indexOf(page) + by];
      if (next) go(next);
    }, { passive:true });
  }

  // ---- What's saved --------------------------------------------------------
  const bucket = kind => { if (!items.has(kind)) items.set(kind, new Map()); return items.get(kind); };
  const all = kind => items ? [...bucket(kind)].map(([id, data]) => ({ ...data, id })) : [];
  const get = (kind, id) => { const d = items && bucket(kind).get(id); return d ? { ...structuredClone(d), id } : null; };
  const has = (kind, id) => !!items && bucket(kind).has(id);
  const sort = rows => { const m = new Map(); for (const r of rows){ if (!m.has(r.kind)) m.set(r.kind, new Map()); m.get(r.kind).set(r.id, r.data ?? {}); } return m; };

  // Shows the change right away, then saves it. Saves go one at a time and in
  // order, so quick taps can't overwrite each other. If one fails, it's undone.
  async function commit(puts, removes = []){
    if (!items) return false;
    const mine = items, undo = [], from = store;
    puts = puts.map(([kind, { id, ...data }]) => ({ kind, id, data:structuredClone(data) }));
    removes = removes.map(([kind, id]) => ({ kind, id }));
    for (const { kind, id, data } of [...puts, ...removes]){
      const b = bucket(kind);
      undo.push([b, id, b.get(id), data]);
      data ? b.set(id, data) : b.delete(id);
    }
    version++; waiting++; refresh();
    const job = queue.then(() => from.save(puts, removes));
    queue = job.catch(() => {});
    try { await job; if (items === mine) say(''); return true; }
    catch {
      if (items === mine){
        for (const [b, id, old, now] of undo) if (b.get(id) === now) old ? b.set(id, old) : b.delete(id);
        refresh(); say("That didn't save. Check your connection and try again.");
      }
      return false;
    }
    finally { waiting--; }
  }
  const put = (kind, record) => commit([[kind, record]]);
  const toggleCheck = id => has('check', id) ? commit([], [['check', id]]) : put('check', { id });
  function say(text){ document.querySelectorAll('#allyou .ay-note').forEach(n => n.textContent = text); }

  // ---- Sheets: the pop-up screens -------------------------------------------
  // draw() returns { title, body, save?, left?, right? }, or null once what it
  // shows is gone. A sheet with onSave is a form: it keeps what's typed, and
  // stays open if saving fails. onSave returns a message when something's missing.
  function sheet(draw, { onSave, still = !!onSave, full, onClose } = {}){
    const box = document.createElement('dialog');
    box.className = 'ay-sheet' + (full ? ' full' : '');
    el('allyou').append(box);
    const s = { box, still, close(){ box.close(); }, render(){
      const v = draw(s);
      if (!v){ if (box.open) box.close(); else { sheets = sheets.filter(x => x !== s); box.remove(); } return; }
      const top = box.querySelector('.ay-body')?.scrollTop ?? 0, spot = focusSpot(box), note = box.querySelector('.ay-note')?.textContent ?? '';
      box.setAttribute('aria-label', v.title);
      box.innerHTML = `<form novalidate autocomplete="off"><header><button type="button" class="ay-link" data-do="close">${v.left ?? (onSave ? 'Cancel' : 'Done')}</button><h3>${safe(v.title)}</h3>${
        onSave ? `<button class="ay-link strong">${v.save ?? 'Save'}</button>` : v.right ?? '<span></span>'}</header>
        <div class="ay-body"><p class="ay-note" role="status">${safe(note)}</p>${v.body}</div>${v.bottom ?? ''}</form>`;
      box.querySelector('.ay-body').scrollTop = top;
      restoreFocus(box, spot);
    } };
    box.addEventListener('submit', async e => {
      e.preventDefault();
      if (!onSave || s.busy) return;
      s.busy = true;
      const result = await onSave(values(box), s);
      s.busy = false;
      if (typeof result === 'string'){ box.querySelector('.ay-note').textContent = result; box.querySelector('.ay-body').scrollTop = 0; }
      else if (result !== false) box.close();
    });
    box.addEventListener('click', e => { if (e.target === box && !still) box.close(); });
    box.addEventListener('close', () => { sheets = sheets.filter(x => x !== s); box.remove(); onClose?.(); });
    sheets.push(s); s.render();
    if (box.isConnected && !box.open) box.showModal();
    box.querySelector('[data-first]')?.focus();
    return s;
  }
  function values(box){
    const out = {};
    for (const i of box.querySelectorAll('[name]')){
      if (i.dataset.many !== undefined){ (out[i.name] ??= []); if (i.checked) out[i.name].push(i.value); }
      else out[i.name] = i.type === 'checkbox' ? i.checked : i.value.trim();
    }
    return out;
  }
  // Asks before anything that can't be undone. Gives back the choice, or undefined.
  function ask(title, detail, choices){
    return new Promise(done => {
      let picked;
      const s = sheet(() => ({ title, left:'Cancel', body:`<p class="ay-sub ay-ask">${safe(detail)}</p>${choices.map((c, i) => `<button type="button" class="ay-big ${c.bad ? 'bad' : ''}" data-choice="${i}">${safe(c.label)}</button>`).join('')}` }),
        { still:true, onClose:() => done(picked) });
      s.box.classList.add('small');
      s.box.addEventListener('click', e => { const b = e.target.closest('[data-choice]'); if (b){ picked = choices[b.dataset.choice].id; s.close(); } });
    });
  }

  // Form pieces
  const field = (label, name, value = '', attrs = '') => `<label class="ay-field"><span>${safe(label)}</span><input name="${name}" value="${safe(value)}" ${attrs}></label>`;
  const area = (label, name, value = '', hint = '') => `<label class="ay-field tall"><span>${safe(label)}</span><textarea name="${name}" rows="3" placeholder="${safe(hint)}">${safe(value)}</textarea></label>`;
  const select = (label, name, options, value, attrs = '') => `<label class="ay-field"><span>${safe(label)}</span><select name="${name}" ${attrs}>${options.map(([v, t]) => `<option value="${safe(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${safe(t)}</option>`).join('')}</select></label>`;
  // `shows` is the id of a part that appears only while this is on
  const toggle = (label, name, on, shows = '') => `<label class="ay-field"><span>${safe(label)}</span><input type="checkbox" name="${name}" ${on ? 'checked' : ''} ${shows && `data-shows="${shows}"`}></label>`;
  const many = (name, options, chosen) => options.map(([v, t]) => `<label class="ay-field"><span>${safe(t)}</span><input type="checkbox" data-many name="${name}" value="${safe(v)}" ${chosen.map(String).includes(String(v)) ? 'checked' : ''}></label>`).join('');
  const NUMBER = 'inputmode="numeric" placeholder="0"', DECIMAL = 'inputmode="decimal" placeholder="0"';
  const whole = text => text === '' ? 0 : /^\d{1,6}$/.test(text) ? +text : null;   // null when it isn't a whole number
  const row = (action, id, title, detail = '', right = '') => `<button type="button" class="ay-row" data-do="${action}" data-id="${safe(id)}"><span class="ay-grow"><span>${safe(title)}</span>${detail ? `<span class="ay-sub">${detail}</span>` : ''}</span>${right}<span class="ay-go" aria-hidden="true">›</span></button>`;
  const button = (action, label, id = '', extra = '') => `<button type="button" class="ay-act" data-do="${action}" data-id="${safe(id)}" ${extra}>${safe(label)}</button>`;
  const remove = (action, label, id) => `<div class="ay-card"><button type="button" class="ay-act bad" data-do="${action}" data-id="${safe(id)}">${safe(label)}</button></div>`;
  const mover = (action, title, atEnd = false, name = 'day') => `<div class="ay-mover"><button type="button" data-do="${action}" data-id="-1" aria-label="Previous ${name}">‹</button><b>${safe(title)}</b><button type="button" data-do="${action}" data-id="1" aria-label="Next ${name}" ${atEnd ? 'disabled' : ''}>›</button></div>`;
  const goalBar = (label, text, value, goal, color) => `<div class="ay-goal"><div class="ay-line"><span>${label}</span><span class="ay-sub">${text}</span></div><div class="ay-bar"><i style="width:${Math.min(100, value / Math.max(goal, 1) * 100)}%;background:var(${color})"></i></div></div>`;

  // A small chart. points: [{ day, value }], oldest first. Bars start from zero.
  function chart(points, { bars, goal, from, to, label }){
    const W = 320, H = 130, L = 36, B = 18, vals = points.map(p => p.value).concat(goal ?? []);
    let lo = bars ? 0 : Math.min(...vals), hi = Math.max(...vals);
    if (hi === lo){ hi += 1; if (!bars) lo -= 1; }
    if (!bars){ const room = (hi - lo) * .12; lo -= room; hi += room; }
    from ??= points[0].day; to ??= points.at(-1).day;
    const span = Math.max(daysBetween(from, to), 1), inset = bars ? 5 : 8;
    const x = d => L + inset + daysBetween(from, d) / span * (W - L - inset * 2), y = v => 8 + (hi - v) / (hi - lo) * (H - B - 8);
    const short = { month:'short', day:'numeric' }, tick = v => num(Math.round(v * 10) / 10);
    return `<svg class="ay-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${safe(label)}">
      ${[lo, (lo + hi) / 2, hi].map(v => `<path class="grid" d="M${L} ${y(v)}H${W}"/><text x="${L - 5}" y="${y(v) + 3}" text-anchor="end">${bars ? tick(Math.round(v)) : tick(v)}</text>`).join('')}
      ${goal ? `<path class="goal" d="M${L} ${y(goal)}H${W}"/>` : ''}
      ${bars ? points.map(p => `<rect x="${x(p.day) - 3.5}" y="${y(p.value)}" width="7" height="${y(0) - y(p.value)}" rx="1.5"/>`).join('')
        : `<polyline points="${points.map(p => `${x(p.day)},${y(p.value)}`).join(' ')}"/>${points.map(p => `<circle cx="${x(p.day)}" cy="${y(p.value)}" r="3"/>`).join('')}`}
      <text x="${L}" y="${H - 3}">${fmt(from, short)}</text><text x="${W}" y="${H - 3}" text-anchor="end">${fmt(to, short)}</text></svg>`;
  }

  // ---- Goals ---------------------------------------------------------------
  function goalsPage(){
    const p = get('plan', 'main'), now = new Date(), today = dayKey(now), keys = new Set(all('check').map(c => c.id));
    if (!p) return card('', '<div class="ay-item">Your goals haven\'t been added yet.</div>');
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const week = new Set([...Array(7)].map((_, i) =>
      dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))));
    const marks = [...keys];
    const extras = (kind, thisWeek) => marks.filter(k => k.startsWith(`goal.extra.${kind}|`) &&
      (!thisWeek || week.has(k.split('|')[1])));
    const total = kind => marks.filter(k => k.startsWith(`goal.${kind}|`)).length + extras(kind).length;
    const long = all('workout').filter(w => !w.hidden && w.minutes >= 20);
    const sums = {
      psalm: total('psalm'), track: total('track'),
      gym: long.filter(w => w.day >= p.start).length + extras('gym').length,
    };
    const weekly = {
      gym: long.filter(w => week.has(w.day)).length + extras('gym', true).length,
      bed: [...week].filter(d => keys.has(`goal.bed|${d}`)).length + extras('bed', true).length,
    };
    const dated = { psalm:today, bed:today, memo:dayKey(start), track:`${now.getFullYear()}-${now.getMonth() + 1}` };
    const fill = s => safe(s)
      .replace('{psalm}', Math.min(sums.psalm + (keys.has(`goal.psalm|${today}`) ? 0 : 1), 150))
      .replace('{month}', now.toLocaleDateString('en-US', { month:'long' }));
    const check = (key, title, detail) => `<button class="ay-check" data-do="check" data-id="${safe(key)}" aria-pressed="${keys.has(key)}">
      ${ring}
      <span><span class="ay-name">${fill(title)}</span>${detail ? `<br><span class="ay-sub">${fill(detail)}</span>` : ''}</span></button>`;
    const steps = (kind, name) => `<button class="ay-step" data-do="less" data-id="${kind}" aria-label="Take one away from ${safe(name)}" ${extras(kind, true).length ? '' : 'disabled'}>&minus;</button>
      <button class="ay-step" data-do="more" data-id="${kind}" aria-label="Add one to ${safe(name)}">+</button>`;
    const bar = (n, goal) => `<div class="ay-bar"><i style="width:${Math.min(100, n / goal * 100)}%"></i></div>`;
    const count = (n, goal, unit = '') => `<span class="ay-count ${n >= goal ? 'met' : ''}">${n} of ${goal}${unit && ' ' + safe(unit)}</span>`;
    const row = g => g.goal
      ? `<div class="ay-item"><div class="ay-line"><span>${fill(g.title)}</span>${count(weekly[g.kind], g.goal)}${steps(g.kind, g.title)}</div>${bar(weekly[g.kind], g.goal)}<div class="ay-sub">${fill(g.detail)}</div></div>`
      : check(`goal.${g.kind}|${dated[g.kind]}`, g.title, g.detail);
    const area = a => `<div class="ay-item"><b>${safe(a.title)}</b>${a.lines.map(l => `<div class="ay-sub">${safe(l)}</div>`).join('')}${a.goal
      ? bar(sums[a.kind], a.goal) + `<div class="ay-line">${count(sums[a.kind], a.goal, a.unit)}${a.kind === 'gym' ? '' : steps(a.kind, a.unit)}</div>` : ''}</div>`;
    return card('Why', `<div class="ay-item"><b>${safe(p.why)}</b></div><div class="ay-item ay-sub">${safe(p.rule)}</div>`) +
      card('Today', p.today.map(row).join('')) +
      card('This Week', p.week.map(row).join('')) +
      card('This Month', p.month.map(row).join('')) +
      card('1–2 Years', p.areas.map(area).join('')) +
      card('Still to Plan', p.toPlan.map(a => `<div class="ay-item ay-line"><span>${safe(a.title)}</span><span class="ay-sub">${safe(a.when)}</span></div>`).join('')) +
      card('Action Items', p.actions.map(a => check(a.key, a.title)).join(''));
  }

  tabs.goals = { draw:goalsPage };
  Object.assign(actions, {
    check: ({ id }) => toggleCheck(id),
    more: ({ id }) => put('check', { id:`goal.extra.${id}|${today()}|${uid()}` }),
    less({ id }){
      const start = addDays(today(), -new Date().getDay());
      const mine = all('check').map(c => c.id).filter(k => k.startsWith(`goal.extra.${id}|`) && k.split('|')[1] >= start).sort();
      if (mine.length) commit([], [['check', mine.at(-1)]]);
    },
    close: (_, __, s) => s?.close(),
    retry: () => load(),
  });

  // ---- Drawing and tapping -------------------------------------------------
  function draw(){
    const name = TABS.find(x => x[0] === tab)[1];
    el('ayPage').innerHTML = `<h1>${name}</h1>` + (failed
      ? card('', `<div class="ay-item">AllYou couldn't load. Check your connection, then try again.</div>${button('retry', 'Try again')}`)
      : !items ? card('', '<div class="ay-item ay-sub">Loading…</div>') : tabs[tab].draw());
    el('ayBar').querySelectorAll('button').forEach(b =>
      b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  }
  const pick = name => { tab = name; draw(); tabs[tab].open?.(); };
  // Redrawing replaces the buttons, so put the keyboard focus back where it was.
  function focusSpot(root){
    const a = document.activeElement;
    if (!a || !root.contains(a)) return null;
    if (a.dataset.do) return `[data-do="${CSS.escape(a.dataset.do)}"][data-id="${CSS.escape(a.dataset.id ?? '')}"]`;
    return a.id ? '#' + CSS.escape(a.id) : null;
  }
  const restoreFocus = (root, spot) => { if (spot) root.querySelector(spot)?.focus({ preventScroll:true }); };
  function refresh(){
    if (!ready) return;
    const spot = focusSpot(el('ayPage')); draw(); restoreFocus(el('ayPage'), spot);
    for (const s of [...sheets]) if (!s.still) s.render();
  }

  async function load(){
    const from = store;
    items = null; failed = false; draw();
    try { const rows = await from.load(); if (store !== from || !ready) return; items = sort(rows); }
    catch { if (store !== from || !ready) return; failed = true; }
    refresh();
  }
  // Coming back to the app picks up anything changed on another device.
  async function reload(){
    if (!ready || !items) return;
    refresh();
    if (waiting) return;
    const from = store, v = version;
    try { const rows = await from.load(); if (ready && store === from && v === version){ items = sort(rows); refresh(); } } catch {}
  }

  function build(){
    document.body.insertAdjacentHTML('beforeend', `<div id="home" hidden></div><div id="allyou" hidden><div class="ay-in"><button class="mini themeBtn" type="button" aria-label="Switch between light and dark" title="Switch between light and dark"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg></button><div id="ayPage"></div><p id="ayNote" class="ay-sub ay-note" role="status"></p></div>
      <div id="ayBar" role="navigation" aria-label="AllYou"><div>${TABS.map(([id, name]) => `<button data-tab="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${name}</button>`).join('')}</div></div></div>
      <div id="pageDots" role="navigation" aria-label="Pages"><button data-page="home" aria-label="${Home.title()}">${Home.icon}</button><button data-page="brain" aria-label="Open Brain" aria-current="page"><i></i></button><button data-page="allyou" aria-label="AllYou"><i></i></button></div>`);
    el('pageDots').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.page); };
    el('home').onclick = e => { if (e.target.closest('[data-term]')) return Terms.open(); const b = e.target.closest('[data-open]'); if (b){ if (b.dataset.open === 'allyou') pick('calendar'); scrolls[b.dataset.open] = 0; go(b.dataset.open); } };   // the tile always starts on Calendar
    el('ayBar').onclick = e => { const b = e.target.closest('button'); if (b){ pick(b.dataset.tab); scrollTo(0, 0); } };
    const root = el('allyou'), owner = t => sheets.find(s => s.box.contains(t));
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-do]');
      if (b && !b.disabled) actions[b.dataset.do](b.dataset, b, owner(b));
    });
    root.addEventListener('input', e => { const f = e.target.dataset.type; if (f) typing[f](e.target, owner(e.target)); });
    root.addEventListener('change', e => { const id = e.target.dataset.shows; if (id) el(id).hidden = !e.target.checked; });
    if (listening) return;
    listening = true;
    listenForSwipes();
    document.addEventListener('visibilitychange', () => { if (document.hidden || !ready) return; if (page === 'home') el('home').innerHTML = Home.draw(); reload(); });
  }

  return {
    start(s){
      if (ready) return;
      store = s; build(); ready = true; load();
      go('home', false);
    },
    // Signed out: take everything personal off the screen.
    stop(){
      if (!ready) return;
      ready = false; items = null; page = 'brain'; tab = 'calendar'; sheets = [];
      for (const t of Object.values(tabs)) t.stop?.();
      for (const id of ['home', 'allyou', 'pageDots']) el(id).remove();
      document.body.classList.remove('on-allyou');
    },
    get running(){ return ready; },
    // Adds a tab: swipe(1 or -1) can move within the tab, and returns true if it did.
    // draw() returns its page, and actions run when something with a
    // matching data-do is tapped. typing runs as someone types in a data-type box.
    tab(name, { actions:a = {}, typing:t = {}, ...rest }){ tabs[name] = rest; Object.assign(actions, a); Object.assign(typing, t); },
    kit:{ el, safe, pad, dayKey, toDate, today, addDays, daysBetween, fmt, num, uid, sum, ring, card, fact, all, get, has, put, commit, toggleCheck, say,
      sheet, ask, field, area, select, toggle, many, NUMBER, DECIMAL, whole, row, button, remove, mover, goalBar, chart, refresh, actions },
  };
})();
