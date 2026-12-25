// ============================================================================
// ALLYOU
// The second page of the app. Swipe sideways, or press a dot, to move between
// Open Brain and AllYou. They share a sign-in and nothing else.
//
// This file is public, so it holds no personal goals. The words come from the
// store that is passed in, which only the signed-in owner can read.
//
// A store has:  load() -> { plan, checks:[key], workouts:[{day, minutes}] }
//               add(key), remove(key)
// Check-off keys follow the iPhone app's, except that days here are padded
// (2026-12-05, not 2026-12-5) so they sort. Convert them when importing a backup.
// ============================================================================
const AllYou = (() => {
  const el = id => document.getElementById(id);
  const safe = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const ICONS = {
    calendar:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    goals:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    calories:'<path d="M4 10c0-4 4-6 8-6s8 2 8 6zM3.5 13.5c2 0 2 1.5 4 1.5s2.5-1.5 4.5-1.5 2.5 1.5 4.5 1.5 2-1.5 4-1.5M4 18h16c0 1.5-1 2-2 2H6c-1 0-2-.5-2-2z"/>',
    workouts:'<path d="M8 12h8M5.5 7.5v9M8 6v12M16 6v12M18.5 7.5v9M3 10.5v3M21 10.5v3"/>',
    people:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.5-4 3.5-6 7.5-6s7 2 7.5 6"/>',
  };
  const TABS = [['calendar','Calendar'],['goals','Goals'],['calories','Calories'],['workouts','Workouts'],['people','People']];
  let store, data, tab = 'goals', page = 'brain', ready = false, listening = false;
  const scrolls = { brain:0, allyou:0 };

  // ---- Moving between the two pages ---------------------------------------
  function go(next, animate = true){
    if (next === page && ready) return;
    scrolls[page] = scrollY;
    page = next;
    const on = next === 'allyou';
    el('app').style.display = on ? 'none' : 'block';
    el('allyou').hidden = !on;
    document.body.classList.toggle('on-allyou', on);
    const shown = el(on ? 'allyou' : 'app').querySelector(on ? '.ay-in' : 'header');
    if (animate){
      const c = on ? 'from-right' : 'from-left';
      shown.classList.remove(c); void shown.offsetWidth; shown.classList.add(c);
    }
    el('pageDots').querySelectorAll('button').forEach(b =>
      b.dataset.page === next ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    scrollTo(0, scrolls[next]);
    try { localStorage.setItem('ob_page', next); } catch {}
  }

  function listenForSwipes(){
    let x, y, from = null;
    addEventListener('touchstart', e => {
      from = e.touches.length === 1 && ready &&
        !e.target.closest('input,textarea,select,[data-own-swipe]') ? e.target : null;
      if (from){ x = e.touches[0].clientX; y = e.touches[0].clientY; }
    }, { passive:true });
    addEventListener('touchend', e => {
      if (!from) return;
      const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
      from = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      if (String(getSelection())) return;               // selecting text, not swiping
      go(dx < 0 ? 'allyou' : 'brain');
    }, { passive:true });
  }

  // ---- Goals ---------------------------------------------------------------
  function goalsPage(){
    const p = data.plan, now = new Date(), today = dayKey(now), keys = data.checks;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    const week = new Set([...Array(7)].map((_, i) =>
      dayKey(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))));
    const all = [...keys];
    const extras = (kind, thisWeek) => all.filter(k => k.startsWith(`goal.extra.${kind}|`) &&
      (!thisWeek || week.has(k.split('|')[1])));
    const total = kind => all.filter(k => k.startsWith(`goal.${kind}|`)).length + extras(kind).length;
    const long = data.workouts.filter(w => w.minutes >= 20);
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
    const check = (key, title, detail) => `<button class="ay-check" data-key="${safe(key)}" aria-pressed="${keys.has(key)}">
      <span class="ay-ring"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.5 3.5L13 5"/></svg></span>
      <span><span class="ay-name">${fill(title)}</span>${detail ? `<br><span class="ay-sub">${fill(detail)}</span>` : ''}</span></button>`;
    const steps = (kind, name) => `<button class="ay-step" data-less="${kind}" aria-label="Take one away from ${safe(name)}" ${extras(kind, true).length ? '' : 'disabled'}>&minus;</button>
      <button class="ay-step" data-more="${kind}" aria-label="Add one to ${safe(name)}">+</button>`;
    const bar = (n, goal) => `<div class="ay-bar"><i style="width:${Math.min(100, n / goal * 100)}%"></i></div>`;
    const count = (n, goal, unit = '') => `<span class="ay-count ${n >= goal ? 'met' : ''}">${n} of ${goal}${unit && ' ' + safe(unit)}</span>`;
    const row = g => g.goal
      ? `<div class="ay-item"><div class="ay-line"><span>${fill(g.title)}</span>${count(weekly[g.kind], g.goal)}${steps(g.kind, g.title)}</div>${bar(weekly[g.kind], g.goal)}<div class="ay-sub">${fill(g.detail)}</div></div>`
      : check(`goal.${g.kind}|${dated[g.kind]}`, g.title, g.detail);
    const area = a => `<div class="ay-item"><b>${safe(a.title)}</b>${a.lines.map(l => `<div class="ay-sub">${safe(l)}</div>`).join('')}${a.goal
      ? bar(sums[a.kind], a.goal) + `<div class="ay-line">${count(sums[a.kind], a.goal, a.unit)}${a.kind === 'gym' ? '' : steps(a.kind, a.unit)}</div>` : ''}</div>`;
    const card = (title, body) => body ? `<h2>${title}</h2><div class="ay-card">${body}</div>` : '';
    return '<h1>Goals</h1>' +
      card('Why', `<div class="ay-item"><b>${safe(p.why)}</b></div><div class="ay-item ay-sub">${safe(p.rule)}</div>`) +
      card('Today', p.today.map(row).join('')) +
      card('This Week', p.week.map(row).join('')) +
      card('This Month', p.month.map(row).join('')) +
      card('1–2 Years', p.areas.map(area).join('')) +
      card('Still to Plan', p.toPlan.map(a => `<div class="ay-item ay-line"><span>${safe(a.title)}</span><span class="ay-sub">${safe(a.when)}</span></div>`).join('')) +
      card('Action Items', p.actions.map(a => check(a.key, a.title)).join(''));
  }

  function draw(){
    const name = TABS.find(x => x[0] === tab)[1];
    el('ayPage').innerHTML = !data
      ? `<h1>${name}</h1><div class="ay-card"><div class="ay-item ay-sub">Loading…</div></div>`
      : data.failed
        ? `<h1>${name}</h1><div class="ay-card"><div class="ay-item">AllYou couldn't load. Check your connection, then try again.</div><button class="ay-check" data-retry>Try again</button></div>`
        : tab === 'goals' && !data.plan ? '<h1>Goals</h1><div class="ay-card"><div class="ay-item">Your goals haven\'t been added yet.</div></div>'
        : tab === 'goals' ? goalsPage()
        : `<h1>${name}</h1><div class="ay-card"><div class="ay-item"><b>${name} isn't here yet</b><div class="ay-sub">Keep using it in the AllYou app on your phone for now.</div></div></div>`;
    el('ayBar').querySelectorAll('button').forEach(b =>
      b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  }

  async function change(key, on){
    const put = yes => yes ? data.checks.add(key) : data.checks.delete(key);
    put(on); redraw();
    try { await store[on ? 'add' : 'remove'](key); el('ayNote').textContent = ''; }
    catch { put(!on); redraw(); el('ayNote').textContent = "That didn't save. Check your connection and try again."; }
  }
  // Redrawing replaces the buttons, so put the keyboard focus back where it was.
  function redraw(){
    const a = document.activeElement, d = a?.closest?.('#ayPage') && a.dataset;
    draw();
    if (d) for (const k of ['key','more','less']) if (d[k])
      el('ayPage').querySelector(`[data-${k}="${CSS.escape(d[k])}"]`)?.focus({ preventScroll:true });
  }

  async function load(){
    data = null; draw();
    try { const d = await store.load(); data = { ...d, checks:new Set(d.checks) }; }
    catch { data = { failed:true }; }
    draw();
  }

  function build(){
    document.body.insertAdjacentHTML('beforeend', `<div id="allyou" hidden><div class="ay-in"><button class="mini themeBtn" type="button" aria-label="Switch between light and dark" title="Switch between light and dark"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg></button><div id="ayPage"></div><p id="ayNote" class="ay-sub" role="status" style="margin:12px 14px"></p></div>
      <div id="ayBar" role="navigation" aria-label="AllYou"><div>${TABS.map(([id, name]) => `<button data-tab="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${name}</button>`).join('')}</div></div></div>
      <div id="pageDots" role="navigation" aria-label="Pages"><button data-page="brain" aria-label="Open Brain" aria-current="page"><i></i></button><button data-page="allyou" aria-label="AllYou"><i></i></button></div>`);
    el('pageDots').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.page); };
    el('ayBar').onclick = e => { const b = e.target.closest('button'); if (b){ tab = b.dataset.tab; draw(); scrollTo(0, 0); } };
    el('ayPage').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const { key, more, less } = b.dataset, today = dayKey(new Date());
      if ('retry' in b.dataset) return load();
      if (key) return change(key, !data.checks.has(key));
      if (more) return change(`goal.extra.${more}|${today}|${crypto.randomUUID()}`, true);
      if (less){
        const now = new Date(), start = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()));
        const mine = [...data.checks].filter(k => k.startsWith(`goal.extra.${less}|`) && k.split('|')[1] >= start).sort();
        if (mine.length) change(mine.at(-1), false);
      }
    };
    if (listening) return;
    listening = true;
    listenForSwipes();
    // A new day starts fresh when the app is reopened.
    document.addEventListener('visibilitychange', () => { if (ready && !document.hidden && data && !data.failed) redraw(); });
  }

  return {
    start(s){
      if (ready) return;
      store = s; build(); ready = true; load();
      let last; try { last = localStorage.getItem('ob_page'); } catch {}
      if (last === 'allyou') go('allyou', false);
    },
    // Signed out: take everything personal off the screen.
    stop(){
      if (!ready) return;
      ready = false; data = null; page = 'brain';
      el('allyou').remove(); el('pageDots').remove();
      document.body.classList.remove('on-allyou');
    },
    get showing(){ return ready && page === 'allyou'; },
  };
})();
