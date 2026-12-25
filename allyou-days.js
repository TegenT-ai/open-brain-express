// ============================================================================
// ALLYOU: CALENDAR
// Today's list, the month and week, the daily checklist, and the weekly review.
// What it saves:
//   event     { title, start, end, allDay, location, notes, repeat, repeatEnd, skipped, people }
//   template  { title, location, notes, allDay, time, minutes }
//   habit     { name, weekdays, order }        weekdays: 1 is Sunday, 7 is Saturday
//   phone     id is "calendar"   { synced, events }   from the iPhone's Calendar app, view only
//   check     id is "<habit or event>|<day>", the same list Goals uses
// Times are written as local clock time ("2026-12-05T15:00"), so a repeating
// event stays at 3 PM when the clocks change.
// ============================================================================
(() => {
  const { el, safe, pad, today, toDate, addDays, daysBetween, fmt, num, uid, sum, ring, card, fact, all, get, has, put, commit, toggleCheck, sheet, ask,
    field, area, select, toggle, many, whole, row, button, remove, mover, refresh, actions } = AllYou.kit;
  const REPEATS = [['never','Never'],['daily','Every Day'],['weekdays','Every Weekday'],['weekly','Every Week'],['biweekly','Every 2 Weeks'],['monthly','Every Month'],['yearly','Every Year']];
  const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d, i) => [i + 1, d]);
  let view = 'today', focus = null;                    // focus: the day the month or week is around
  const near = () => focus ?? today();
  const weekday = d => toDate(d).getDay() + 1;
  const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; };
  const minutesAt = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const plus = (stamp, mins) => { const n = minutesAt(stamp.slice(11)) + mins, left = ((n % 1440) + 1440) % 1440; return `${addDays(stamp.slice(0, 10), Math.floor(n / 1440))}T${pad(Math.floor(left / 60))}:${pad(left % 60)}`; };
  const length = (a, b) => daysBetween(a.slice(0, 10), b.slice(0, 10)) * 1440 + minutesAt(b.slice(11)) - minutesAt(a.slice(11));

  // ---- Which events fall on a day ---------------------------------------------
  function falls(e, day, first){
    if (e.repeat !== 'never' && e.repeatEnd && day > e.repeatEnd) return false;
    switch (e.repeat){
      case 'daily': return true;
      case 'weekdays': return ![1, 7].includes(weekday(day));
      case 'weekly': return weekday(day) === weekday(first);
      case 'biweekly': return daysBetween(first, day) % 14 === 0;
      case 'monthly': return day.slice(8) === first.slice(8);
      case 'yearly': return day.slice(5) === first.slice(5);
      default: return day === first;
    }
  }
  function on(e, day){
    const first = e.start.slice(0, 10); let last = e.end.slice(0, 10);
    // Something ending exactly at midnight doesn't touch the next day
    if (!e.allDay && e.end > e.start && e.end.endsWith('T00:00')) last = addDays(last, -1);
    const span = Math.max(daysBetween(first, last), 0);
    for (let i = 0; i <= span; i++){
      const base = addDays(day, -i);
      if (base < first) break;
      if (falls(e, base, first) && !e.skipped.includes(base)) return { id:`${e.id}|${base}`, event:e, day:base, last:addDays(base, span), end:addDays(base, daysBetween(first, e.end.slice(0, 10))) + e.end.slice(10) };
    }
    return null;
  }
  const order = (a, b) => b.event.allDay - a.event.allDay || a.day.localeCompare(b.day) || a.event.start.slice(11).localeCompare(b.event.start.slice(11)) || a.event.title.localeCompare(b.event.title);
  // Events the iPhone sent. They look like AllYou's own, but can only be changed on the phone.
  const phoneEvents = () => (get('phone', 'calendar')?.events ?? []).map(e => ({ notes:'', repeat:'never', repeatEnd:null, skipped:[], people:[], ...e, phone:true }));
  const everything = () => [...all('event'), ...phoneEvents()];
  const find = id => get('event', id) ?? phoneEvents().find(e => e.id === id);
  function phoneNote(){
    const s = get('phone', 'calendar')?.synced; if (!s) return '';
    const d = s.slice(0, 10), t = today();
    return `<p class="ay-foot">iPhone calendar last updated ${d === t ? 'today' : d === addDays(t, -1) ? 'yesterday' : fmt(d, { month:'short', day:'numeric' })} at ${clock(s.slice(11))}.</p>`;
  }
  const events = (day, list = everything()) => list.map(e => on(e, day)).filter(Boolean).sort(order);
  const timeText = e => e.allDay ? 'All day' : `${clock(e.start.slice(11))} – ${clock(e.end.slice(11))}`;
  const eventRow = o => row('event', o.id, o.event.title, [timeText(o.event), safe(o.event.location)].filter(Boolean).join(' · '));

  // ---- Today --------------------------------------------------------------------
  const habits = () => all('habit').sort((a, b) => a.order - b.order);
  const tick = (id, name, detail = '') => `<button type="button" class="ay-check" data-do="check" data-id="${safe(id)}" aria-pressed="${has('check', id)}">${ring}<span><span class="ay-name">${safe(name)}</span>${detail ? `<br><span class="ay-sub">${detail}</span>` : ''}</span></button>`;
  const head = (title, right = '') => `<div class="ay-head"><h2>${title}</h2>${right}</div>`;
  function todayView(){
    const d = today(), list = habits(), due = list.filter(h => h.weekdays.includes(weekday(d))), found = events(d), done = l => l.filter(id => has('check', id)).length;
    const people = AllYou.people.due(d), notes = AllYou.people.notePrompts(d, day => events(day));
    return head('Daily Checklist', list.length ? button('habitList', 'Edit', '', 'aria-label="Edit daily checklist"') : '') +
      card('', !list.length ? button('habitEdit', '+ Add to Your Checklist') : due.map(h => tick(`${h.id}|${d}`, h.name)).join('') || '<div class="ay-item ay-sub">Nothing on the checklist today</div>', due.length ? `${done(due.map(h => `${h.id}|${d}`))} of ${due.length} done` : '') +
      head(fmt(d)) + card('', (found.map(o => `<div class="ay-food"><button type="button" class="ay-pick" data-do="check" data-id="${safe(o.id)}" aria-pressed="${has('check', o.id)}" aria-label="${safe(o.event.title)} done">${ring}</button>${eventRow(o)}</div>`).join('') || '<div class="ay-item ay-sub">Nothing scheduled</div>') + button('eventEdit', '+ New Event', `|${d}`), found.length ? `${done(found.map(o => o.id))} of ${found.length} done` : '') +
      notes + people + card('', button('review', 'Your Weekly Review'));
  }

  // ---- Month and week --------------------------------------------------------------
  const LANES = 4;
  function monthView(){
    const m = near().slice(0, 7), first = `${m}-01`, lead = weekday(first) - 1, next = toDate(first); next.setMonth(next.getMonth() + 1);
    const days = Math.round((next - toDate(first)) / 864e5), weeks = Math.ceil((lead + days) / 7), list = everything(), t = today();
    const week = w => {
      const dates = [...Array(7)].map((_, i) => addDays(first, w * 7 + i - lead)), daily = dates.map(d => events(d, list)), bars = new Map();
      // Join each event's days into one bar, longest first, stacked so none overlap
      daily.forEach((os, c) => os.forEach(o => { const b = bars.get(o.id); b ? b.to = c : bars.set(o.id, { o, from:c, to:c }); }));
      const placed = [];
      for (const b of [...bars.values()].sort((a, b) => (b.to - b.from) - (a.to - a.from) || order(a.o, b.o))){
        b.lane = 0; while (placed.some(p => p.lane === b.lane && p.from <= b.to && b.from <= p.to)) b.lane++;
        placed.push(b);
      }
      const over = dates.map((_, c) => placed.some(b => b.lane >= LANES && b.from <= c && c <= b.to));
      const fits = b => b.lane < LANES - 1 || b.lane === LANES - 1 && !over.slice(b.from, b.to + 1).some(Boolean);
      return `<div class="ay-week">${dates.map((d, c) => `<button type="button" class="ay-day ${d.startsWith(m) ? '' : 'out'}" style="grid-column:${c + 1}" data-do="day" data-id="${d}" ${d === t ? 'aria-current="date"' : ''} aria-label="${fmt(d)}${daily[c].length ? ': ' + safe(daily[c].map(o => o.event.title).join(', ')) : ''}"><span>${+d.slice(8)}</span></button>`).join('')}
        ${placed.filter(fits).map(b => `<span class="ay-event ${b.o.event.phone ? 'phone' : ''}" aria-hidden="true" style="grid-column:${b.from + 1}/${b.to + 2};grid-row:${b.lane + 2}">${safe(b.o.event.title)}</span>`).join('')}
        ${over.map((x, c) => x ? `<span class="ay-more" aria-hidden="true" style="grid-column:${c + 1};grid-row:${LANES + 1}">+${placed.filter(b => b.from <= c && c <= b.to && !fits(b)).length}</span>` : '').join('')}</div>`;
    };
    return mover('monthBy', fmt(first, { month:'long', year:'numeric' }), false, 'month') + `<div class="ay-card ay-month"><div class="ay-letters" aria-hidden="true">${'SMTWTFS'.split('').map(x => `<span>${x}</span>`).join('')}</div>${[...Array(weeks)].map((_, w) => week(w)).join('')}</div>
      <div class="ay-card">${button('eventEdit', '+ New Event', `|${focus ?? t}`)}${near().slice(0, 7) === t.slice(0, 7) ? '' : button('calToday', 'Back to Today')}</div>`;
  }
  function weekView(){
    const start = addDays(near(), 1 - weekday(near())), dates = [...Array(7)].map((_, i) => addDays(start, i)), s = { month:'short', day:'numeric' }, list = everything();
    return mover('weekBy', `${fmt(start, s)} – ${fmt(dates[6], s)}`, false, 'week') + dates.map(d => head(`${fmt(d, { weekday:'long', ...s })}${d === today() ? ' · Today' : ''}`, button('eventEdit', '+', `|${d}`, `aria-label="Add event on ${fmt(d)}"`)) +
      card('', events(d, list).map(eventRow).join('') || '<div class="ay-item ay-sub">Nothing scheduled</div>')).join('') + (dates.includes(today()) ? '' : card('', button('calToday', 'Back to Today')));
  }
  const page = () => `<div class="ay-seg" role="group" aria-label="Calendar view">${[['today','Today'],['month','Month'],['week','Week']].map(([id, t]) => `<button type="button" data-do="calView" data-id="${id}" aria-pressed="${view === id}">${t}</button>`).join('')}</div>` +
    (view === 'today' ? todayView() : view === 'month' ? monthView() : weekView()) + phoneNote();

  // ---- One event --------------------------------------------------------------------
  function showEvent(key){
    const [id, day] = key.split('|');
    sheet(() => {
      const e = find(id), o = e && on(e, day); if (!o) return null;
      const people = e.people.map(p => get('person', p)).filter(Boolean), until = e.allDay || o.last !== o.day ? o.last : o.day;
      return { title:'Event', right:e.phone ? '' : button('eventEdit', 'Edit', `${id}|`), body:card('', `<div class="ay-item"><b>${safe(e.title)}</b><div class="ay-sub">${fmt(o.day)}${until !== o.day ? ` – ${fmt(until)}` : ''}<br>${timeText(e)}</div></div>`) +
        card('Location', e.location && `<a class="ay-act" target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(e.location)}">${safe(e.location)}</a>`) +
        card('Description', e.notes && `<div class="ay-item ay-text">${safe(e.notes)}</div>`) + card('Repeats', e.repeat !== 'never' && `<div class="ay-item">${REPEATS.find(r => r[0] === e.repeat)[1]}${e.repeatEnd ? ` until ${fmt(e.repeatEnd, { month:'short', day:'numeric', year:'numeric' })}` : ''}</div>`) +
        card('People', people.map(p => row('person', p.id, AllYou.people.name(p))).join('')) + (e.phone ? '<p class="ay-foot">From your iPhone\'s Calendar app. Change or delete it there.</p>' : remove('eventDelete', 'Delete Event', key)) };
    });
  }
  function editEvent(key){
    const [id, day] = key.split('|'), e = id ? get('event', id) : null, now = new Date(), d = day || today();
    // A new event starts at the next full hour today, or 9 AM on another day
    const hour = d === today() ? now.getHours() + 1 : 9, start = e?.start ?? plus(`${d}T00:00`, hour * 60), end = e?.end ?? plus(start, 60);
    const known = AllYou.people.sorted(), templates = all('template').sort((a, b) => a.title.localeCompare(b.title));
    const s = sheet(() => ({ title:e ? 'Edit Event' : 'New Event', body:(!e && templates.length ? `<div class="ay-card">${button('templates', 'Use a Template')}</div>` : '') +
      `<div class="ay-card">${field('Name', 'title', e?.title, 'placeholder="Event name"' + (e ? '' : ' data-first'))}${field('Place', 'location', e?.location, 'placeholder="Address or place"')}</div>
      <div class="ay-card">${toggle('All day', 'allDay', e?.allDay).replace('<input ', '<input data-type="eventTime" ')}
        ${field('Starts', 'startDay', start.slice(0, 10), 'type="date" data-type="eventTime"')}<div class="ay-clock">${field('At', 'startTime', start.slice(11), 'type="time" data-type="eventTime"')}</div>
        ${field('Ends', 'endDay', end.slice(0, 10), 'type="date" data-type="eventTime"')}<div class="ay-clock">${field('At', 'endTime', end.slice(11), 'type="time" data-type="eventTime"')}</div></div>
      <div class="ay-card">${select('Repeat', 'repeat', REPEATS, e?.repeat ?? 'never', 'data-type="eventTime"')}<div class="ay-until">${toggle('End repeat', 'ends', !!e?.repeatEnd, 'ayUntil')}<div id="ayUntil" ${e?.repeatEnd ? '' : 'hidden'}>${field('Last day', 'repeatEnd', e?.repeatEnd ?? start.slice(0, 10), 'type="date"')}</div></div></div>${e && e.repeat !== 'never' ? '<p class="ay-foot">Changes apply to every repeat of this event.</p>' : ''}
      ${known.length ? `<details class="ay-card" ${e?.people.length ? 'open' : ''}><summary>People</summary>${many('people', known.map(p => [p.id, AllYou.people.name(p)]), e?.people ?? [])}</details>` : ''}
      <div class="ay-card">${area('Description', 'notes', e?.notes, 'Add details')}</div><div class="ay-card">${toggle('Save as a template', 'keep', false)}</div><p class="ay-foot">Keeps the name, place and time ready for next time.</p>` }),
    { onSave(v){
      if (!v.title) return 'Give the event a name.';
      if (!v.startDay || !v.endDay || !v.allDay && (!v.startTime || !v.endTime)) return 'Choose when it starts and ends.';
      const from = `${v.startDay}T${v.allDay ? '00:00' : v.startTime}`, to = `${v.endDay}T${v.allDay ? '00:00' : v.endTime}`;
      if (to < from) return 'It ends before it starts. Check the times.';
      const until = v.repeat !== 'never' && v.ends ? v.repeatEnd : null;
      if (until !== null && (!until || until < v.startDay)) return 'The last day needs to be on or after the first.';
      const record = { skipped:[], ...e, id:e?.id ?? uid(), title:v.title, start:from, end:to, allDay:v.allDay, location:v.location, notes:v.notes, repeat:v.repeat, repeatEnd:until, people:v.people ?? e?.people ?? [] };
      return commit([['event', record], ...(v.keep ? [['template', { id:uid(), title:v.title, location:v.location, notes:v.notes, allDay:v.allDay, time:from.slice(11), minutes:length(from, to) }]] : [])]);
    } });
    const part = n => s.box.querySelector(`[name=${n}]`), stamp = w => `${part(w + 'Day').value}T${part(w + 'Time').value || '00:00'}`;
    let was = start;
    const tidy = () => { s.box.querySelectorAll('.ay-clock').forEach(x => x.hidden = part('allDay').checked); s.box.querySelector('.ay-until').hidden = part('repeat').value === 'never'; };
    const setEnd = t => { part('endDay').value = t.slice(0, 10); part('endTime').value = t.slice(11); };
    s.typed = i => {
      // Keep the event's length when its start moves
      if (i.name.startsWith('start') && part('startDay').value && part('endDay').value && part('startTime').value){ const now = stamp('start'); setEnd(plus(stamp('end'), length(was, now))); was = now; }
      tidy();
    };
    s.apply = t => { for (const k of ['title','location','notes']) part(k).value = t[k]; part('allDay').checked = t.allDay; part('startTime').value = t.time; was = stamp('start'); setEnd(plus(was, t.minutes)); tidy(); };
    tidy();
  }

  // ---- Checklist and review ------------------------------------------------------------
  const daysText = w => w.length === 7 ? 'Every day' : w.join() === '2,3,4,5,6' ? 'Weekdays' : w.map(d => DAYS[d - 1][1].slice(0, 3)).join(', ');
  function editHabit(id){
    const h = id ? get('habit', id) : null;
    sheet(() => ({ title:h ? 'Edit Item' : 'New Item', body:`<div class="ay-card">${field('Name', 'name', h?.name, 'placeholder="Stretch, read, take vitamins" data-first')}</div><h2>Days</h2><div class="ay-card">${many('weekdays', DAYS, h?.weekdays ?? [1, 2, 3, 4, 5, 6, 7])}</div>${h ? remove('habitDelete', 'Delete Item', h.id) : ''}` }),
      { onSave:v => !v.name ? 'Give it a name.' : !v.weekdays.length ? 'Choose at least one day.' : put('habit', { id:h?.id ?? uid(), name:v.name, weekdays:v.weekdays.map(Number), order:h?.order ?? Math.max(-1, ...habits().map(x => x.order)) + 1 }) });
  }
  const checksOf = id => all('check').filter(c => c.id.startsWith(id + '|')).map(c => ['check', c.id]);

  function review(end){
    const days = [...Array(7)].map((_, i) => addDays(end, i - 6)), g = { calories:2000, protein:100, ...get('setting', 'nutrition') }, inWeek = d => d >= days[0] && d <= end;
    const byDay = new Map(); for (const f of all('food')) if (inWeek(f.day)){ const x = byDay.get(f.day) ?? { calories:0, protein:0 }; x.calories += f.calories * f.qty; x.protein += f.protein * f.qty; byDay.set(f.day, x); }
    const food = [...byDay.values()], mean = k => Math.floor(sum(food, x => x[k]) / food.length), water = all('water').filter(w => inWeek(w.id) && w.ounces > 0);
    const gym = all('workout').filter(w => !w.hidden && inWeek(w.day)), burned = sum(gym, w => w.calories), weights = all('weight').filter(w => inWeek(w.id)).sort((a, b) => a.id.localeCompare(b.id));
    const change = weights.length > 1 ? Math.round((weights.at(-1).pounds - weights[0].pounds) * 10) / 10 : null, none = t => `<div class="ay-item ay-sub">${t}</div>`;
    const list = habits().map(h => {
      const set = days.filter(d => h.weekdays.includes(weekday(d))), done = d => has('check', `${h.id}|${d}`); let streak = 0;
      // Today doesn't break a streak before it's done
      for (let i = 0; i < 366; i++){ const d = addDays(end, -i); if (!h.weekdays.includes(weekday(d))) continue; if (done(d)) streak++; else if (d !== today()) break; }
      return set.length ? `<div class="ay-item ay-line"><span>${safe(h.name)}${streak > 1 ? `<br><span class="ay-sub">${streak}-day streak</span>` : ''}</span><span class="ay-sub">${set.filter(done).length} of ${set.length}</span></div>` : '';
    }).join(''), s = { month:'short', day:'numeric' };
    return { title:'Weekly Review', body:mover('reviewBy', `${fmt(days[0], s)} – ${fmt(end, s)}`, end >= today(), 'week') +
      card('Food', food.length ? fact('Days logged', `${food.length} of 7`) + fact('Average calories', `${num(mean('calories'))} of ${num(g.calories)}`) + fact('Average protein', `${mean('protein')} of ${g.protein} g`) + fact('Days at protein goal', `${food.filter(x => x.protein >= g.protein).length} of 7`) +
        (water.length ? fact('Average water', `${Math.floor(sum(water, w => w.ounces) / water.length)} oz`) : '') : none('No food logged')) +
      card('Workouts', gym.length ? fact('Workouts', gym.length) + fact('Time', `${num(sum(gym, w => w.minutes))} min`) + (burned ? fact('Calories burned', num(burned)) : '') : none('No workouts')) +
      card('Weight', weights.length ? fact('Latest', `${weights.at(-1).pounds} lb`) + (change === null ? '' : fact('Change', `${change > 0 ? '+' : ''}${change} lb`)) : none('No weight logged')) +
      card('Checklist', list, 'Counts every scheduled day, even ones from before you added the item.') };
  }

  const go = d => { focus = d === today() ? null : d; refresh(); };
  // Swiping moves through Today, Month and Week. Before Today, it goes back to Open Brain.
  function swipe(by){
    const views = ['today','month','week'], next = views[views.indexOf(view) + by];
    if (next){ view = next; refresh(); }
    return !!next;
  }
  AllYou.tab('calendar', { draw:page, swipe, stop(){ focus = null; view = 'today'; }, actions:{
    calView({ id }){ view = id; refresh(); },
    calToday: () => go(today()),
    weekBy: ({ id }) => go(addDays(near(), 7 * id)),
    monthBy({ id }){ const d = toDate(near().slice(0, 7) + '-01'); d.setMonth(d.getMonth() + +id); const first = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; go(first.slice(0, 7) === today().slice(0, 7) ? today() : first); },
    day: ({ id }) => sheet(() => ({ title:fmt(id), body:card('', (events(id).map(eventRow).join('') || '<div class="ay-item ay-sub">Nothing scheduled</div>') + button('eventEdit', '+ Add Event', `|${id}`)) })),
    event: ({ id }) => showEvent(id),
    eventEdit: ({ id }) => editEvent(id),
    async eventDelete({ id:key }, _, s){
      const [id, day] = key.split('|'), e = get('event', id), again = e.repeat !== 'never';
      const pick = await ask(`Delete ${e.title}?`, again ? 'This event repeats.' : 'This can\'t be undone.', again ? [{ id:'day', label:'Delete This Day Only', bad:true }, { id:'all', label:'Delete All Repeats', bad:true }] : [{ id:'all', label:'Delete Event', bad:true }]);
      if (pick === 'day') await put('event', { ...e, skipped:[...e.skipped, day] });
      if (pick === 'all') await commit([], [['event', id], ...checksOf(id)]);
    },
    templates: (_, __, owner) => { const s = sheet(() => ({ title:'Templates', body:card('', all('template').sort((a, b) => a.title.localeCompare(b.title)).map(t => `<div class="ay-food">${row('templateUse', t.id, t.title, t.allDay ? 'All day' : `${clock(t.time)}, ${t.minutes} min`)}<button type="button" class="ay-link bad" data-do="templateDelete" data-id="${t.id}" aria-label="Delete template ${safe(t.title)}">✕</button></div>`).join('') || '<div class="ay-item ay-sub">No templates left</div>') })); s.use = t => { owner.apply(t); s.close(); }; },
    templateUse: ({ id }, _, s) => s.use(get('template', id)),
    async templateDelete({ id }){ if (await ask('Delete this template?', 'Events you made from it stay.', [{ id:'yes', label:'Delete Template', bad:true }])) commit([], [['template', id]]); },
    habitList: () => sheet(() => { const l = habits(); return { title:'Daily Checklist', body:card('', l.map((h, i) => `<div class="ay-food">${row('habitEdit', h.id, h.name, daysText(h.weekdays))}<button type="button" class="ay-link" data-do="habitMove" data-id="${h.id}|-1" aria-label="Move ${safe(h.name)} up" ${i ? '' : 'disabled'}>↑</button><button type="button" class="ay-link" data-do="habitMove" data-id="${h.id}|1" aria-label="Move ${safe(h.name)} down" ${i < l.length - 1 ? '' : 'disabled'}>↓</button></div>`).join('') + button('habitEdit', '+ Add Item')) }; }),
    habitEdit: ({ id }) => editHabit(id),
    habitMove({ id:key }){ const [id, by] = key.split('|'), l = habits(), i = l.findIndex(h => h.id === id); [l[i], l[i + +by]] = [l[i + +by], l[i]]; commit(l.map((h, order) => ['habit', { ...h, order }])); },
    async habitDelete({ id }, _, s){ if (await ask('Delete this item?', 'Its check marks go too.', [{ id:'yes', label:'Delete Item', bad:true }]) && await commit([], [['habit', id], ...checksOf(id)])) s.close(); },
    review(){ let end = today(); const s = sheet(() => review(end)); s.by = n => { const d = addDays(end, 7 * n); end = d > today() ? today() : d; s.render(); }; },
    reviewBy: ({ id }, _, s) => s.by(id),
  }, typing:{ eventTime: (i, s) => s.typed(i) } });
})();
