// ============================================================================
// ALLYOU: WORKOUTS
// What it saves:
//   workout   { name, day, start, minutes, calories, source, session, hidden }
//   session   { name, routine, start, end, items, restEnd, restSeconds }   the sets behind a workout
//   routine   { name, order, items }
//   exercise  { name, equipment, muscle, force }      ones made by hand
// Weights and reps are kept as typed, and either may be blank. Times are in
// milliseconds. An item is { id, exercise, rest, sets:[{ id, weight, reps, done }] }.
//
// exercises.json comes from Free Exercise DB (public domain). bodymap.json is
// from react-native-body-highlighter (MIT License, kept inside that file).
// ============================================================================
(() => {
  const { el, safe, pad, dayKey, today, toDate, fmt, num, uid, sum, ring, card, fact, all, get, put, commit, sheet, ask, field, select,
    NUMBER, DECIMAL, whole, row, button, remove, mover, chart, refresh } = AllYou.kit;
  const LEGS = ['quadriceps','hamstrings','glutes','calves','adductors','abductors'];
  const MUSCLES = ['chest','shoulders','triceps','biceps','forearms','lats','middle back','lower back','traps','abdominals',...LEGS,'neck'];
  const PARTS = { chest:['chest'], shoulders:['deltoids'], triceps:['triceps'], biceps:['biceps'], forearms:['forearm'], lats:['upper-back'], 'middle back':['upper-back'], 'lower back':['lower-back'],
    traps:['trapezius'], abdominals:['abs','obliques'], quadriceps:['quadriceps'], hamstrings:['hamstring'], glutes:['gluteal'], abductors:['gluteal'], calves:['calves'], adductors:['adductors'], neck:['neck'] };
  const EQUIPMENT = ['barbell','dumbbell','cable','machine','body only','kettlebells','bands','e-z curl bar','other'];
  const REST = [0,30,45,60,75,90,105,120,150,180,210,240,300], PLATES = [45,35,25,10,5,2.5];
  const caps = s => s.replace(/(^|[\s-])\w/g, c => c.toUpperCase());
  const muscleName = m => m === 'abdominals' ? 'Abs' : m === 'quadriceps' ? 'Quads' : caps(m);
  const clock = s => s > 0 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : 'Off';
  const short = { month:'short', day:'numeric' }, plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
  const pounds = n => String(Math.round(n * 10) / 10);
  let month = null, library = null, body = null, trouble = false, loading = null;

  // ---- The exercise list, fetched the first time Workouts opens --------------
  function open(){
    loading ??= Promise.all(['exercises.json','bodymap.json'].map(f => fetch(f).then(r => { if (!r.ok) throw 0; return r.json(); })))
      .then(([list, map]) => { library = new Map(list.map(e => [e.id, e])); body = map; trouble = false; })
      .catch(() => { trouble = true; loading = null; }).then(refresh);
    return loading;
  }
  const own = e => ({ id:`custom:${e.id}`, name:e.name, equipment:e.equipment, force:e.force, primary:[e.muscle], secondary:[], how:[] });
  const customs = () => all('exercise').map(own).sort((a, b) => a.name.localeCompare(b.name));
  function exercise(id){
    if (id.startsWith('custom:')){ const e = get('exercise', id.slice(7)); if (e) return own(e); }
    return library?.get(id) ?? { id, name:library ? 'Deleted Exercise' : 'Loading…', primary:[], secondary:[], how:[] };
  }
  const about = e => [e.equipment && caps(e.equipment), e.primary.map(muscleName).join(', ')].filter(Boolean).join(' · ');
  const kindOf = e => e.primary.some(m => LEGS.includes(m)) ? 'Legs' : e.primary.every(m => m === 'abdominals') ? null : { push:'Push', pull:'Pull' }[e.force] ?? null;

  // ---- Numbers ---------------------------------------------------------------
  const heavy = s => { const n = Number(String(s.weight).replace(',', '.')); return n > 0 ? n : null; };
  const reps = s => /^\d+$/.test(s.reps) && +s.reps > 0 ? +s.reps : null;
  const counts = s => s.done && reps(s) !== null;
  const setText = s => reps(s) === null ? '' : heavy(s) === null ? `${reps(s)} reps` : `${pounds(heavy(s))} lb × ${reps(s)}`;
  const finished = () => all('session').filter(s => s.end).sort((a, b) => b.start - a.start);
  const minutes = s => Math.max(Math.round(((s.end ?? Date.now()) - s.start) / 6e4), 1);
  function recordOf(id, sessions){
    const r = { heaviest:null, at:new Map(), most:null };
    for (const s of sessions) for (const i of s.items) if (i.exercise === id) for (const x of i.sets) if (counts(x)){
      const w = heavy(x), n = reps(x);
      if (w === null) r.most = Math.max(r.most ?? 0, n);
      else { r.heaviest = Math.max(r.heaviest ?? 0, w); r.at.set(w, Math.max(r.at.get(w) ?? 0, n)); }
    }
    return r;
  }
  function lastSets(id, before = Infinity){
    for (const s of finished()) if (s.start < before){ const done = s.items.find(i => i.exercise === id)?.sets.filter(counts); if (done?.length) return done; }
    return [];
  }
  // Compared with every earlier workout. The first time doing an exercise doesn't count.
  function newRecords(session){
    const before = finished().filter(s => s.id !== session.id && s.start < session.start), out = [];
    for (const id of new Set(session.items.map(i => i.exercise))){
      const old = recordOf(id, before), now = recordOf(id, [session]), name = exercise(id).name;
      if (old.heaviest !== null && now.heaviest > old.heaviest) out.push(`${name}: heaviest weight, ${pounds(now.heaviest)} lb`);
      for (const [w, n] of [...now.at].sort((a, b) => b[0] - a[0])) if (old.at.has(w) && n > old.at.get(w)) out.push(`${name}: rep PR, ${pounds(w)} lb × ${n}`);
      if (old.most !== null && now.most > old.most) out.push(`${name}: most reps, ${now.most}`);
    }
    return out;
  }
  // Muscles an exercise only helps with count as half a set
  function muscleSets(sessions, helpers){
    const t = {};
    for (const s of sessions) for (const i of s.items){
      const n = i.sets.filter(counts).length, e = exercise(i.exercise);
      if (n){ for (const m of e.primary) t[m] = (t[m] ?? 0) + n; if (helpers) for (const m of e.secondary) t[m] = (t[m] ?? 0) + n / 2; }
    }
    return Object.entries(t).sort((a, b) => b[1] - a[1]);
  }
  function label(s){
    const done = s.items.filter(i => i.sets.some(counts)).map(i => exercise(i.exercise)), hit = new Set(done.map(kindOf));
    return ['Push','Pull','Legs'].filter(k => hit.has(k)).join(' + ') || (done.some(e => e.primary.includes('abdominals')) ? 'Core' : 'Workout');
  }
  const muscleText = s => muscleSets([s]).map(([m, n], i) => `${muscleName(m)} ${n}${i ? '' : n === 1 ? ' set' : ' sets'}`).join(' · ');

  function figure(sets){
    if (!body) return `<div class="ay-body-map ay-sub">${trouble ? 'The muscle map couldn\'t load.' : 'Loading…'}</div>`;
    const shade = {};
    for (const [m, n] of sets) for (const p of PARTS[m] ?? []) shade[p] = (shade[p] ?? 0) + n;
    const most = Math.max(...Object.values(shade), 0), skin = ['head','hands','feet','ankles','knees'];
    return `<div class="ay-body-map" aria-hidden="true">${[body.front, body.back].map(({ bounds:[x, y, r, b], parts }) => `<svg viewBox="${x} ${y} ${r - x} ${b - y}">${parts.map(p =>
      `<path class="${p.slug === 'hair' ? 'hair' : skin.includes(p.slug) ? 'skin' : ''}" d="${p.d}"/>${shade[p.slug] ? `<path class="hit" style="fill-opacity:${.22 + .78 * shade[p.slug] / most}" d="${p.d}"/>` : ''}`).join('')}</svg>`).join('')}</div>`;
  }

  // ---- The page --------------------------------------------------------------
  const monthNow = () => month ?? today().slice(0, 7);
  const inMonth = m => finished().filter(s => dayKey(new Date(s.start)).startsWith(m));
  const monthTitle = m => fmt(m + '-01', { month:'long', year:'numeric' });
  function page(){
    const m = monthNow(), going = all('session').find(s => !s.end), sessions = inMonth(m), sets = muscleSets(sessions, true);
    const routines = all('routine').sort((a, b) => a.order - b.order), log = all('workout').filter(w => !w.hidden).sort((a, b) => b.start - a.start);
    const names = r => r.items.length ? r.items.slice(0, 4).map(i => safe(exercise(i.exercise).name)).join(', ') + (r.items.length > 4 ? '…' : '') : 'No exercises yet';
    return (trouble ? card('', `<div class="ay-item">The exercise list couldn't load. Check your connection.</div>${button('gymRetry', 'Try again')}`) : '') +
      `${mover('gymMonth', monthTitle(m), m >= today().slice(0, 7), 'month')}<div class="ay-card"><button type="button" class="ay-map" data-do="monthStats" data-id="${m}" aria-label="${monthTitle(m)} workout stats">${figure(sets)}
        <span class="ay-sub">${sessions.length ? 'Stronger red means more sets. Tap for this month\'s stats.' : 'No workouts with sets this month. Tap for stats.'}</span></button></div>` +
      (going ? card('Workout in Progress', row('gymResume', going.id, going.name, `Started ${new Date(going.start).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' })} · ${minutes(going)} min`, '<b>Resume</b>')) : '') +
      card('Routines', routines.map(r => row('routine', r.id, r.name, names(r))).join('') + button('routineEdit', '+ New Routine') + button('gymStart', 'Start Empty Workout', '', going ? 'disabled' : '')) +
      card('Tools', button('gymProgress', 'Exercise Progress') + button('plates', 'Plate Calculator') + button('workoutEdit', 'Log Another Kind of Workout')) +
      card('History', log.slice(0, 100).map(w => {
        const s = w.session && get('session', w.session);
        const facts = [fmt(w.day, { weekday:'short', ...short }), `${w.minutes} min`, w.calories > 0 && `${num(w.calories)} cal`].filter(Boolean).join(' · ');
        return row(s ? 'session' : 'workoutEdit', s ? s.id : w.id, s ? `${w.name} · ${label(s)}` : w.name, `${facts}${s ? `<br>${safe(muscleText(s))}` : w.source ? `<br>${safe(w.source)}` : ''}`);
      }).join('') || '<div class="ay-item ay-sub">No workouts yet</div>');
  }

  function monthStats(m){
    const sessions = inMonth(m), logged = all('workout').filter(w => !w.hidden && w.day.startsWith(m)), mins = sum(logged, w => w.minutes), sets = muscleSets(sessions), labels = sessions.map(label);
    return { title:monthTitle(m), body:card('', fact('Workouts', logged.length) + fact('Time', mins >= 60 ? `${Math.floor(mins / 60)} hr ${mins % 60} min` : `${mins} min`) + fact('Sets', sum(sessions, s => sum(s.items, i => i.sets.length)))) +
      (sessions.length ? card('Days', ['Push','Pull','Legs'].map(k => fact(k, labels.filter(l => l.includes(k)).length)).join('')) + card('Muscles', `<div class="ay-item">${figure(sets)}</div>` + sets.map(([x, n]) => fact(muscleName(x), plural(n, 'set'))).join(''), 'Counts each exercise\'s main muscles.') : '') +
      '<p class="ay-foot">Body drawing from react-native-body-highlighter, MIT License. Exercise list from Free Exercise DB.</p>' };
  }

  function details(id){
    const e = exercise(id), sessions = finished(), r = recordOf(id, sessions);
    const past = sessions.map(s => ({ day:dayKey(new Date(s.start)), sets:s.items.filter(i => i.exercise === id).flatMap(i => i.sets).filter(counts) })).filter(p => p.sets.length);
    const weighted = past.some(p => p.sets.some(s => heavy(s) !== null)), unit = weighted ? 'lb' : 'reps', best = new Map();
    for (const p of past) for (const s of p.sets){
      const v = weighted ? heavy(s) : reps(s), old = best.get(p.day);
      if (v !== null && (!old || v > old.value || v === old.value && reps(s) > old.reps)) best.set(p.day, { day:p.day, value:v, reps:reps(s), text:setText(s) });
    }
    const points = [...best.values()].sort((a, b) => a.day.localeCompare(b.day)), first = points[0], last = points.at(-1), diff = last ? last.value - first.value : 0;
    return { title:e.name, body:card('', fact('Muscles', e.primary.map(muscleName).join(', ')) + (e.secondary.length ? fact('Also works', e.secondary.map(muscleName).join(', ')) : '') + (e.equipment ? fact('Equipment', caps(e.equipment)) : '')) +
      (points.length > 1 ? card('Progress', `<div class="ay-item"><b>${weighted ? 'Heaviest set each workout' : 'Most reps each workout'}</b>${chart(points, { label:`${e.name}, latest ${last.text}` })}
        <div class="ay-sub">${diff ? `${diff > 0 ? 'Up' : 'Down'} ${pounds(Math.abs(diff))} ${unit} since ${fmt(first.day, short)}` : `Same as ${fmt(first.day, short)}`}. Latest: ${last.text}.</div></div>`) : '') +
      card('Personal Records', (r.heaviest !== null ? fact('Heaviest weight', `${pounds(r.heaviest)} lb`) : '') + (r.most !== null ? fact('Most reps', r.most) : '') +
        [...r.at].sort((a, b) => b[0] - a[0]).slice(0, 10).map(([w, n]) => fact(`Most reps at ${pounds(w)} lb`, n)).join('') || '<div class="ay-item ay-sub">None yet. Finish a workout with this exercise to set one.</div>') +
      card('History', past.slice(0, 30).map(p => `<div class="ay-item">${fmt(p.day, { weekday:'short', ...short, year:'numeric' })}<div class="ay-sub">${p.sets.map(setText).join(', ')}</div></div>`).join('')) +
      card('How To', e.how.map((t, i) => `<div class="ay-item ay-sub">${i + 1}. ${safe(t)}</div>`).join('')) };
  }

  function progressList(){
    const seen = new Map();
    for (const s of finished()) for (const id of new Set(s.items.filter(i => i.sets.some(counts)).map(i => i.exercise))){ const x = seen.get(id); x ? x.n++ : seen.set(id, { n:1, last:s.start }); }
    return { title:'Exercise Progress', body:card('', [...seen].map(([id, x]) => {
      const r = recordOf(id, finished()), best = r.heaviest !== null ? `${pounds(r.heaviest)} lb` : `${r.most} reps`;
      return row('exercise', id, exercise(id).name, `${plural(x.n, 'workout')} · last ${fmt(x.last, short)}`, `<b>${best}</b>`);
    }).join('') || '<div class="ay-item ay-sub">Finish a workout to start tracking your progress.</div>') };
  }

  function plates(){
    const bars = [45,35,25,15,0];
    let bar = get('setting', 'bar')?.pounds ?? 45, total = '';
    const work = () => {
      const w = Number(total.replace(',', '.'));
      if (!total || !(w >= 0)) return '';
      if (w < bar) return card('Each Side', `<div class="ay-item ay-sub">That's less than the ${bar} lb bar.</div>`);
      if (w > 1000) return card('Each Side', '<div class="ay-item ay-sub">Enter a weight up to 1,000 lb.</div>');
      const side = []; let rest = (w - bar) / 2;
      for (const p of PLATES) while (rest >= p - .001){ side.push(p); rest -= p; }
      return card('Each Side', (side.length ? `<div class="ay-plates" aria-hidden="true"><i class="bar"></i>${side.map(p => `<i style="height:${{ 45:112, 35:98, 25:84, 10:66, 5:52 }[p] ?? 40}px;width:${{ 45:20, 35:18, 25:16, 10:13, 5:11 }[p] ?? 9}px"></i>`).join('')}<i class="bar"></i></div>` + PLATES.filter(p => side.includes(p)).map(p => fact(`${p} lb`, `× ${side.filter(x => x === p).length}`)).join('') : '<div class="ay-item">Just the bar.</div>') +
        (rest > .001 ? `<div class="ay-item ay-sub">${pounds(rest * 2)} lb can't be made with standard plates, so this loads ${pounds(w - rest * 2)} lb.</div>` : ''));
    };
    const s = sheet(() => ({ title:'Plate Calculator', body:`<div class="ay-card">${field('Total weight (lb)', 'total', total, DECIMAL + ' data-first data-type="plates"')}${select('Bar', 'bar', bars.map(b => [b, b ? `${b} lb` : 'None']), bar, 'data-type="plates"')}</div><div id="ayPlates">${work()}</div>` }), { still:true });
    s.typed = i => {
      if (i.name === 'bar'){ bar = +i.value; put('setting', { id:'bar', pounds:bar }); } else total = i.value.trim();
      el('ayPlates').innerHTML = work();
    };
  }

  // ---- Picking and making exercises -------------------------------------------
  function pick(done){
    let q = '', muscle = '', chosen = [];
    const list = () => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean), start = q.toLowerCase().trim();
      const found = [...customs(), ...(library?.values() ?? [])].filter(e => (!muscle || e.primary.includes(muscle)) && (words.length === 0 || (t => words.every(w => t.includes(w)))([e.name, e.was, e.equipment, ...e.primary].join(' ').toLowerCase())));
      // While searching, everyday exercises and names starting with the search come first
      const rank = e => e.common ? 0 : e.name.toLowerCase().startsWith(start) ? 1 : 2;
      if (start) found.sort((a, b) => rank(a) - rank(b));
      return `<h2>${library ? plural(found.length, 'exercise') : trouble ? 'The list couldn\'t load' : 'Loading…'}</h2><div class="ay-card">${found.slice(0, 80).map(e => `<div class="ay-food"><button type="button" class="ay-pick plain" data-do="pickOne" data-id="${safe(e.id)}" aria-pressed="${chosen.includes(e.id)}">${ring}<span class="ay-grow"><span>${safe(e.name)}</span><span class="ay-sub">${safe(about(e))}</span></span></button>
        <button type="button" class="ay-link" data-do="exercise" data-id="${safe(e.id)}" aria-label="About ${safe(e.name)}">Info</button></div>`).join('') || '<div class="ay-item ay-sub">No exercises found</div>'}</div>${found.length > 80 ? '<p class="ay-foot">Showing the first 80. Search to narrow it down.</p>' : ''}`;
    };
    const s = sheet(() => ({ title:'Add Exercises', save:'Add', body:`<div class="ay-card">${field('Search', 'q', q, 'type="search" placeholder="lateral raise cable" data-type="pickSearch" data-first')}${select('Muscle', 'muscle', [['', 'All Muscles'], ...MUSCLES.map(m => [m, muscleName(m)])], muscle, 'data-type="pickSearch"')}${button('exerciseNew', '+ Create Exercise')}</div><div id="ayFound">${list()}</div>` }),
      { onSave(){ if (!chosen.length) return 'Tap the exercises you want first.'; done(chosen); } });
    const update = () => { if (el('ayFound')) el('ayFound').innerHTML = list(); const b = s.box.querySelector('header .strong'); if (b) b.textContent = chosen.length ? `Add (${chosen.length})` : 'Add'; };
    s.typed = i => { i.name === 'q' ? q = i.value : muscle = i.value; update(); };
    s.toggle = id => { chosen = chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]; update(); };
    if (!library) open().then(update);
  }
  function makeExercise(owner){
    sheet(() => ({ title:'Create Exercise', body:`<div class="ay-card">${field('Name', 'name', '', 'placeholder="Lateral Raise (Machine)" data-first')}${select('Equipment', 'equipment', EQUIPMENT.map(e => [e, caps(e)]), 'dumbbell')}${select('Main muscle', 'muscle', MUSCLES.map(m => [m, muscleName(m)]), 'chest')}
      ${select('Type', 'force', [['push','Push'],['pull','Pull'],['','Neither']], 'push')}</div><p class="ay-foot">Push moves weight away from you, like a press. Pull brings it toward you, like a row or curl. Leg muscles always count toward Legs.</p>` }),
    { async onSave(v){
      if (!v.name) return 'Give it a name.';
      const id = uid(), ok = await put('exercise', { id, name:v.name, equipment:v.equipment, muscle:v.muscle, force:LEGS.includes(v.muscle) ? '' : v.force });
      if (ok) owner?.toggle?.(`custom:${id}`);
      return ok;
    } });
  }

  // ---- Lists of exercises with sets, shared by routines and live workouts ------
  const blankSets = () => [1, 2, 3].map(() => ({ id:uid(), weight:'', reps:'' }));
  const restSelect = i => `<label class="ay-rest">Rest <select data-type="gymRest" data-item="${i.id}">${[...new Set([...REST, i.rest])].sort((a, b) => a - b).map(s => `<option value="${s}" ${s === i.rest ? 'selected' : ''}>${clock(s)}</option>`).join('')}</select></label>`;
  const itemHead = (i, n, last) => `<div class="ay-ex"><button type="button" class="ay-link strong" data-do="exercise" data-id="${safe(i.exercise)}">${safe(exercise(i.exercise).name)}</button>${restSelect(i)}
    <span class="ay-ex-tools"><button type="button" class="ay-link" data-do="gymMove" data-id="${i.id}|-1" aria-label="Move up" ${n ? '' : 'disabled'}>↑</button><button type="button" class="ay-link" data-do="gymMove" data-id="${i.id}|1" aria-label="Move down" ${last ? 'disabled' : ''}>↓</button><button type="button" class="ay-link bad" data-do="gymDrop" data-id="${i.id}" aria-label="Remove exercise">✕</button></span></div>`;
  const setBox = (s, k, n) => `<input data-type="gymSet" data-set="${s.id}" data-key="${k}" value="${safe(s[k])}" placeholder="0" inputmode="${k === 'weight' ? 'decimal' : 'numeric'}" aria-label="Set ${n} ${k === 'weight' ? 'weight in pounds' : 'reps'}">`;
  // Gives a sheet the pieces both screens need. `items` returns the list being changed.
  function setTools(s, items, changed){
    const itemOf = id => items().find(i => i.id === id), withSet = id => items().find(i => i.sets.some(x => x.id === id));
    Object.assign(s, {
      typedSet(i){ const x = withSet(i.dataset.set)?.sets.find(x => x.id === i.dataset.set); if (x){ x[i.dataset.key] = i.value.trim(); changed(false); const c = i.closest('.ay-set').querySelector('[data-do=setDone]'); if (c) c.disabled = !x.done && reps(x) === null; } },
      typedRest(i){ itemOf(i.dataset.item).rest = +i.value; changed(false); },
      addSet(id){ const list = itemOf(id).sets, last = list.at(-1); list.push({ id:uid(), weight:last?.weight ?? '', reps:last?.reps ?? '' }); changed(true); },
      dropSet(id){ const i = withSet(id); i.sets = i.sets.filter(x => x.id !== id); changed(true); },
      move(id, by){ const l = items(), n = l.findIndex(i => i.id === id); [l[n], l[n + by]] = [l[n + by], l[n]]; changed(true); },
      drop(id){ const l = items(); l.splice(l.findIndex(i => i.id === id), 1); changed(true); },
    });
    return s;
  }

  function editRoutine(id, onDelete){
    const old = id ? get('routine', id) : null, draft = old ?? { id:uid(), name:'', order:Math.max(-1, ...all('routine').map(r => r.order)) + 1, items:[] };
    const s = setTools(sheet(() => ({ title:old ? 'Edit Routine' : 'New Routine', body:`<div class="ay-card">${field('Name', 'name', draft.name, `placeholder="Push Day" data-type="routineName" ${old ? '' : 'data-first'}`)}</div>` +
      draft.items.map((i, n) => `<div class="ay-card">${itemHead(i, n, n === draft.items.length - 1)}${i.sets.map((x, k) => `<div class="ay-set plan"><span>${k + 1}</span>${setBox(x, 'weight', k + 1)}<span class="ay-sub">lb</span>${setBox(x, 'reps', k + 1)}<span class="ay-sub">reps</span><button type="button" class="ay-link" data-do="setDrop" data-id="${x.id}" aria-label="Delete set ${k + 1}">✕</button></div>`).join('')}${button('setAdd', '+ Add Set', i.id)}</div>`).join('') +
      `<div class="ay-card">${button('gymPick', '+ Add Exercises')}</div>${old ? remove('routineDelete', 'Delete Routine', old.id) : ''}` }),
    { onSave:() => draft.name.trim() ? put('routine', { ...draft, name:draft.name.trim() }) : 'Give the routine a name.' }), () => draft.items, again => { if (again) s.render(); });
    s.typedName = v => draft.name = v;
    s.addPicked = ids => { draft.items.push(...ids.map(x => ({ id:uid(), exercise:x, rest:90, sets:blankSets() }))); s.render(); };
    s.deleted = () => { s.close(); onDelete?.(); };
  }

  // ---- A live workout ---------------------------------------------------------
  // Last time's numbers fill in first. A blank set borrows from the set above it.
  function fill(id, planned){
    const last = lastSets(id); let weight = '', r = '';
    return planned.map((p, i) => { weight = p.weight || weight; r = p.reps || r; return { id:uid(), weight:last[i]?.weight ?? weight, reps:last[i]?.reps ?? r, done:false }; });
  }
  async function start(id){
    const going = all('session').find(s => !s.end);
    if (going) return train(going.id);
    const r = id ? get('routine', id) : null, s = { id:uid(), name:r?.name ?? 'Workout', routine:r?.id ?? null, start:Date.now(), end:null, restEnd:null, restSeconds:0,
      items:(r?.items ?? []).map(i => ({ id:uid(), exercise:i.exercise, rest:i.rest, sets:fill(i.exercise, i.sets) })) };
    if (await put('session', s)) train(s.id);
  }
  let sound = null;
  function ding(){
    navigator.vibrate?.([200, 100, 200]);
    if (!sound) return;
    [0, .25].forEach(t => { const o = sound.createOscillator(), g = sound.createGain(), at = sound.currentTime + t; o.frequency.value = 880; g.gain.setValueAtTime(.3, at); g.gain.exponentialRampToValueAtTime(.001, at + .22); o.connect(g).connect(sound.destination); o.start(at); o.stop(at + .23); });
  }
  function train(id){
    const now = get('session', id); let timer, later, awake;
    if (!now) return;
    const keep = () => { clearTimeout(later); later = null; return put('session', now); };
    const soon = () => { clearTimeout(later); later = setTimeout(keep, 800); };
    const flush = () => { if (document.hidden){ if (later) keep(); } else stayOn(); };
    // Keeps the screen from locking, since the rest timer can only sound while the app is open
    const stayOn = () => navigator.wakeLock?.request('screen').then(l => { if (s.box.isConnected) awake = l; else l.release(); }).catch(() => {});
    const rest = () => { const left = Math.ceil(((now.restEnd ?? 0) - Date.now()) / 1000); return left > 0 ? left : 0; };
    const s = setTools(sheet(() => ({ title:now.name, left:'Minimize', right:'<button type="button" class="ay-link strong" data-do="trainFinish">Finish</button>', body:
      `<div class="ay-card"><div class="ay-item ay-line"><span>Time</span><b id="ayTime"></b></div>${fact('Sets done', sum(now.items, i => i.sets.filter(x => x.done).length))}</div>` +
      now.items.map((i, n) => { const last = lastSets(i.exercise, now.start); return `<div class="ay-card">${itemHead(i, n, n === now.items.length - 1)}<div class="ay-set ay-sub" aria-hidden="true"><span>Set</span><span>Previous</span><span>lb</span><span>Reps</span><span></span><span></span></div>${i.sets.map((x, k) => `<div class="ay-set ${x.done ? 'done' : ''}"><span>${k + 1}</span><span class="ay-sub">${last[k] ? setText(last[k]).replace(' lb', '') : '–'}</span>${setBox(x, 'weight', k + 1)}${setBox(x, 'reps', k + 1)}
        <button type="button" class="ay-tick" data-do="setDone" data-id="${x.id}" aria-pressed="${!!x.done}" aria-label="Set ${k + 1} done" ${!x.done && reps(x) === null ? 'disabled' : ''}>${ring}</button><button type="button" class="ay-link" data-do="setDrop" data-id="${x.id}" aria-label="Delete set ${k + 1}">✕</button></div>`).join('')}${button('setAdd', '+ Add Set', i.id)}</div>`; }).join('') +
      `<div class="ay-card">${button('gymPick', '+ Add Exercises')}${button('plates', 'Plate Calculator')}</div>${remove('trainCancel', 'Cancel Workout', now.id)}`,
      bottom:`<div class="ay-restbar" id="ayRest" hidden><div class="ay-grow"><b></b><div class="ay-bar"><i></i></div></div><button type="button" class="ay-pill" data-do="restBy" data-id="-15" aria-label="15 seconds less">−15</button><button type="button" class="ay-pill" data-do="restBy" data-id="15" aria-label="15 seconds more">+15</button><button type="button" class="ay-pill" data-do="restBy" data-id="0">Skip</button></div>` }),
    { still:true, full:true, onClose(){ clearInterval(timer); if (later) keep(); awake?.release(); document.removeEventListener('visibilitychange', flush); } }), () => now.items, again => { if (again){ s.render(); tick(); keep(); } else soon(); });
    function tick(){
      if (!s.box.isConnected) return clearInterval(timer);
      const t = Math.max(Math.floor((Date.now() - now.start) / 1000), 0), left = rest(), barBox = s.box.querySelector('#ayRest');
      s.box.querySelector('#ayTime').textContent = t >= 3600 ? `${Math.floor(t / 3600)}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}` : `${Math.floor(t / 60)}:${pad(t % 60)}`;
      if (now.restEnd && !left){ if (Date.now() - now.restEnd < 5000) ding(); now.restEnd = null; keep(); }
      barBox.hidden = !left;
      if (left){ barBox.querySelector('b').textContent = `Rest ${clock(left)}`; barBox.querySelector('i').style.width = `${left / Math.max(now.restSeconds, left) * 100}%`; }
    }
    s.done = setId => {
      const i = now.items.find(i => i.sets.some(x => x.id === setId)), x = i.sets.find(x => x.id === setId);
      if (!x.done && reps(x) === null) return;
      x.done = !x.done;
      const Sound = window.AudioContext ?? window.webkitAudioContext;
      if (Sound){ sound ??= new Sound(); sound.resume?.(); }     // iPhones only allow sound that starts from a tap
      if (x.done && i.rest){ now.restEnd = Date.now() + i.rest * 1000; now.restSeconds = i.rest; }
      s.render(); tick(); keep();
    };
    s.restBy = by => { now.restEnd = by && now.restEnd ? now.restEnd + by * 1000 : null; if (now.restEnd <= Date.now()) now.restEnd = null; now.restSeconds = Math.max(now.restSeconds + by, 1); tick(); keep(); };
    s.addPicked = ids => { now.items.push(...ids.map(x => ({ id:uid(), exercise:x, rest:90, sets:fill(x, blankSets()) }))); s.render(); tick(); keep(); };
    s.cancel = async () => { clearTimeout(later); later = null; if (await commit([], [['session', now.id]])) s.close(); };
    s.finish = async () => {
      const kept = now.items.map(i => ({ ...i, sets:i.sets.filter(counts) })).filter(i => i.sets.length);
      if (!kept.length){ if (await ask('No sets checked off', 'Check off the sets you did, or cancel the workout.', [{ id:'drop', label:'Cancel Workout', bad:true }])) s.cancel(); return; }
      if (!await ask('Finish this workout?', 'Sets you didn\'t check off won\'t be saved.', [{ id:'yes', label:'Finish Workout' }])) return;
      // If exercises, sets or rest times changed, the routine can be updated to match
      const r = now.routine && get('routine', now.routine), shape = l => l.map(i => `${i.exercise}|${i.rest}|${i.sets.length}`).join();
      const changed = r && shape(r.items) !== shape(now.items) ? now.items.map(i => ({ id:uid(), exercise:i.exercise, rest:i.rest, sets:i.sets.map(x => ({ id:uid(), weight:x.weight, reps:x.reps })) })) : null;
      const done = { ...now, items:kept, end:Date.now(), restEnd:null };
      clearTimeout(later); later = null;
      if (await commit([['session', done], ['workout', { id:uid(), name:done.name, day:dayKey(new Date(done.start)), start:done.start, minutes:minutes(done), calories:0, source:'AllYou', session:done.id }]])){ s.close(); summary(done, r, changed); }
    };
    tick(); timer = setInterval(tick, 500); stayOn();
    document.addEventListener('visibilitychange', flush);
  }
  const headline = s => `<div class="ay-item"><b>${label(s)}</b><div class="ay-sub">${safe(muscleText(s))}</div></div>`;
  function summary(done, routine, changed){
    let updated = false;
    const s = sheet(() => { const records = newRecords(done); return { title:'Workout Done', body:card('', headline(done) + fact('Time', `${minutes(done)} min`) + fact('Sets', sum(done.items, i => i.sets.length))) +
      card('New Personal Records', records.map(r => `<div class="ay-item">★ ${safe(r)}</div>`).join('')) +
      (changed ? card('', updated ? '<div class="ay-item">Routine updated</div>' : button('routineMatch', `Update ${routine.name}`), 'You changed exercises, sets or rest times. Update the routine to match, or leave it as it was.') : '') }; });
    s.match = async () => { updated = await put('routine', { ...routine, items:changed }); s.render(); };
  }

  function editWorkout(id){
    const w = id ? get('workout', id) : null, at = new Date(w?.start ?? Date.now());
    sheet(() => ({ title:w ? 'Edit Workout' : 'New Workout', body:`<div class="ay-card">${field('Name', 'name', w?.name, 'placeholder="Push day, run, yoga" data-first')}${field('Date', 'day', dayKey(at), 'type="date"')}${field('Time', 'time', `${pad(at.getHours())}:${pad(at.getMinutes())}`, 'type="time"')}
      ${field('Minutes', 'minutes', w?.minutes, NUMBER)}${field('Calories burned (optional)', 'calories', w?.calories || '', NUMBER)}</div>${w ? remove('workoutDelete', 'Delete Workout', w.id) : ''}` }),
    { onSave(v){
      if (!v.name) return 'Give it a name.';
      if (!v.day || !v.time) return 'Choose a date and time.';
      if (!whole(v.minutes)) return 'Enter how many minutes it took.';
      if (whole(v.calories) === null) return 'Use a whole number for calories.';
      return put('workout', { source:'', session:null, ...w, id:w?.id ?? uid(), name:v.name, day:v.day, start:new Date(`${v.day}T${v.time}`).getTime(), minutes:+v.minutes, calories:whole(v.calories) });
    } });
  }

  const sure = (title, detail, label) => ask(title, detail, [{ id:'yes', label, bad:true }]);
  AllYou.tab('workouts', { draw:page, open, stop(){ month = null; }, actions:{
    gymRetry: open,
    gymMonth({ id }){ const d = toDate(monthNow() + '-01'); d.setMonth(d.getMonth() + +id); const m = dayKey(d).slice(0, 7); month = m >= today().slice(0, 7) ? null : m; refresh(); },
    monthStats: ({ id }) => sheet(() => monthStats(id)),
    exercise: ({ id }) => sheet(() => details(id)),
    gymProgress: () => sheet(progressList),
    plates,
    routine: ({ id }) => sheet(() => { const r = get('routine', id); return r && { title:r.name, right:button('routineEdit', 'Edit', id), body:`<button type="button" class="ay-big" data-do="gymStart" data-id="${safe(id)}">${all('session').some(s => !s.end) ? 'Resume Workout' : 'Start Workout'}</button>` +
      card('', r.items.map(i => `<div class="ay-item">${safe(exercise(i.exercise).name)}<div class="ay-sub">${plural(i.sets.length, 'set')} · Rest ${clock(i.rest)}</div></div>`).join('') || '<div class="ay-item ay-sub">No exercises yet. Tap Edit to add some.</div>') }; }),
    routineEdit: ({ id }) => editRoutine(id),
    async routineDelete({ id }, _, s){ if (await sure('Delete this routine?', 'Workouts you already did from it stay in your history.', 'Delete Routine') && await commit([], [['routine', id]])) s.deleted(); },
    routineMatch: (_, __, s) => s.match(),
    gymStart({ id }, _, s){ s?.close(); start(id); },
    gymResume: ({ id }) => train(id),
    gymPick: (_, __, s) => pick(ids => s.addPicked(ids)),
    pickOne: ({ id }, _, s) => s.toggle(id),
    exerciseNew: (_, __, s) => makeExercise(s),
    gymMove({ id }, _, s){ const [item, by] = id.split('|'); s.move(item, +by); },
    gymDrop: ({ id }, _, s) => s.drop(id),
    setAdd: ({ id }, _, s) => s.addSet(id),
    setDrop: ({ id }, _, s) => s.dropSet(id),
    setDone: ({ id }, _, s) => s.done(id),
    restBy: ({ id }, _, s) => s.restBy(+id),
    trainFinish: (_, __, s) => s.finish(),
    async trainCancel(_, __, s){ if (await sure('Cancel this workout?', 'Nothing from it will be saved.', 'Cancel Workout')) s.cancel(); },
    workoutEdit: ({ id }) => editWorkout(id),
    // Ones from Apple Health are hidden rather than deleted, so an import can't bring them back
    async workoutDelete({ id }, _, s){ const w = get('workout', id); if (await sure('Delete this workout?', 'It comes off your history and your goal counts.', 'Delete Workout') && await (w.health ? put('workout', { ...w, hidden:true }) : commit([], [['workout', id]]))) s.close(); },
    session: ({ id }) => sheet(() => { const s = get('session', id); return s && { title:s.name, body:card('', headline(s) + fact('Date', fmt(s.start)) + fact('Time', `${minutes(s)} min`)) +
      s.items.map(i => `<h2>${safe(exercise(i.exercise).name)}</h2><div class="ay-card">${i.sets.map((x, n) => fact(`Set ${n + 1}`, setText(x))).join('')}${button('exercise', 'Records and History', i.exercise)}</div>`).join('') + remove('sessionDelete', 'Delete Workout', id) }; }),
    async sessionDelete({ id }, _, s){ if (await sure('Delete this workout?', 'Its sets and records go too.', 'Delete Workout')) await commit([], [['session', id], ...all('workout').filter(w => w.session === id).map(w => ['workout', w.id])]); },
  }, typing:{
    plates: (i, s) => s.typed(i), pickSearch: (i, s) => s.typed(i), routineName: (i, s) => s.typedName(i.value),
    gymSet: (i, s) => s.typedSet(i), gymRest: (i, s) => s.typedRest(i),
  } });
})();
