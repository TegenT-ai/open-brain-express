// ============================================================================
// ALLYOU: CALORIES
// Food, protein, water and weight. What it saves:
//   food     { name, calories, protein, section, day, at, meal, qty }
//   meal     { name, calories, protein, sections }     saved for one-tap logging
//   water    id is the day   { ounces }
//   weight   id is the day   { pounds }
//   setting  id "nutrition"  { calories, protein, water }   the daily goals
// ============================================================================
(() => {
  const { safe, today, addDays, fmt, num, uid, sum, ring, card, fact, all, get, has, put, commit, sheet, ask, field, select, toggle, many,
    NUMBER, DECIMAL, whole, row, button, remove, mover, goalBar, chart, refresh } = AllYou.kit;
  const SECTIONS = [['breakfast','Breakfast'],['snack','Snack'],['lunch','Lunch'],['dinner','Dinner']];
  const titleOf = s => SECTIONS.find(x => x[0] === s)?.[1] ?? 'Food';
  let picked = null;                       // the day being looked at, or null for today
  const day = () => picked ?? today();
  const goals = () => ({ calories:2000, protein:100, water:64, ...get('setting', 'nutrition') });
  const cals = list => sum(list, f => f.calories * f.qty), grams = list => sum(list, f => f.protein * f.qty);
  const ate = d => all('food').filter(f => f.day === d).sort((a, b) => a.at - b.at);
  const meals = () => all('meal').sort((a, b) => a.name.localeCompare(b.name));
  const numbers = f => `${num(f.calories)} cal · ${num(f.protein)} g protein`;
  const left = (v, goal, unit) => v > goal ? `${num(v - goal)} ${unit} over` : `${num(goal - v)} ${unit} left`;

  function beaker(name, value, goal, unit, color, action){
    const part = Math.min(value / Math.max(goal, 1), 1), inside = `<span class="ay-beaker" style="--fill:${part * 100}%;--ink:var(${color})"><i></i><b>${Math.round(part * 100)}%</b></span>
      <strong>${name}</strong><span>${num(value)} of ${num(goal)} ${unit}</span><span class="ay-sub">${left(value, goal, unit)}</span>`;
    return action ? `<button type="button" class="ay-gauge" data-do="${action}" data-id="protein">${inside}</button>` : `<div class="ay-gauge">${inside}</div>`;
  }
  const foodRow = (f, count, tap, id, less, more) => `<div class="ay-food"><button type="button" class="ay-pick" data-do="${tap}" data-id="${safe(id)}" aria-pressed="${count > 0}">${ring}
      <span class="ay-grow"><span>${safe(f.name)}</span><span class="ay-sub">${numbers(f)}</span></span></button>${count > 0
    ? `<button type="button" class="ay-step" data-do="${less}" data-id="${safe(id)}" aria-label="Remove one ${safe(f.name)}">&minus;</button><b class="ay-qty">${count}</b><button type="button" class="ay-step" data-do="${more}" data-id="${safe(id)}" aria-label="Add another ${safe(f.name)}">+</button>` : ''}</div>`;

  // Averages only count days with food, so a forgotten day doesn't drag them down.
  function average(end){
    const g = goals(), keys = new Set([...Array(7)].map((_, i) => addDays(end, -i)));
    const list = all('food').filter(f => keys.has(f.day)), days = new Set(list.map(f => f.day)).size;
    if (!days) return '';
    const c = Math.floor(cals(list) / days), p = Math.floor(grams(list) / days), off = c - g.calories;
    const note = Math.abs(off) <= g.calories / 20 ? 'on target' : off < 0 ? `${num(-off)} under` : `${num(off)} over`;
    return card('Daily Average, Last 7 Days', `<div class="ay-item">${goalBar('Calories', `${num(c)} of ${num(g.calories)} · ${note}`, c, g.calories, '--accent')}
      ${goalBar('Protein', `${p} of ${g.protein} g · ${p >= g.protein ? 'hit' : `${g.protein - p} g short`}`, p, g.protein, '--ink-gold')}</div>`,
      days === 7 ? 'All 7 days logged.' : `Based on the ${days} of 7 days with food logged.`);
  }

  function section([key, title], eaten){
    const logged = eaten.filter(f => f.section === key), mine = meals().filter(m => m.sections.includes(key));
    const ids = new Set(mine.map(m => m.id));
    const rows = mine.map(m => {
      const f = logged.find(x => x.meal === m.id);
      return f ? foodRow(f, f.qty, 'foodEdit', f.id, 'foodLess', 'foodMore') : foodRow(m, 0, 'mealLog', `${key}|${m.id}`);
    }).concat(logged.filter(f => !ids.has(f.meal)).map(f => foodRow(f, f.qty, 'foodEdit', f.id, 'foodLess', 'foodMore')));
    return `<div class="ay-head"><h2>${title}</h2>${logged.length ? `<span>${num(cals(logged))} cal · ${num(grams(logged))} g</span>` : ''}</div>
      <div class="ay-card">${rows.join('')}${button('foodAdd', '+ Add Food', key, `aria-label="Add food to ${title}"`)}</div>`;
  }

  function page(){
    const d = day(), g = goals(), eaten = ate(d), c = cals(eaten), p = grams(eaten), w = get('water', d)?.ounces ?? 0, lb = get('weight', d)?.pounds;
    const around = 2 * Math.PI * 52, part = Math.min(c / Math.max(g.calories, 1), 1);
    return `<div class="ay-tools">${button('foodProgress', 'Progress')}${button('mealList', 'Saved Meals')}${button('foodGoals', 'Daily Goals')}</div>
      ${mover('foodDay', d === today() ? 'Today' : fmt(d), d >= today())}
      <div class="ay-card"><div class="ay-gauges"><button type="button" class="ay-gauge wide" data-do="foodQuick" data-id="calories">
        <span class="ay-dial"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="on" cx="60" cy="60" r="52" stroke-dasharray="${part * around} ${around}" ${c ? '' : 'visibility="hidden"'}/></svg><span><b>${num(c)}</b><span class="ay-sub">of ${num(g.calories)} cal</span></span></span>
        <span class="ay-sub">${left(c, g.calories, 'cal')}</span></button>
        ${beaker('Protein', p, g.protein, 'g', '--ink-gold', 'foodQuick')}${beaker('Water', w, g.water, 'oz', '--water')}</div>
        <div class="ay-item ay-line"><span>Water</span>${[[-8,'−8','Remove 8 ounces'],[8,'+8','Add 8 ounces'],[16,'+16','Add 16 ounces']].map(([n, t, l]) => `<button type="button" class="ay-pill" data-do="water" data-id="${n}" aria-label="${l}" ${n < 0 && !w ? 'disabled' : ''}>${t}</button>`).join('')}</div></div>
      ${average(d)}${SECTIONS.map(s => section(s, eaten)).join('')}
      ${card('Weight', lb ? row('weight', d, `${lb} lb`) : button('weight', 'Log Weight', d))}`;
  }

  const amounts = v => {
    const c = whole(v.calories), p = whole(v.protein);
    return c === null || p === null ? 'Use whole numbers for calories and protein.' : !v.name ? 'Give it a name.' : c + p === 0 ? 'Add the calories, the protein, or both.' : { name:v.name, calories:c, protein:p };
  };
  // Changes the count, or takes the food off the day when it reaches zero.
  const count = (id, by) => { const f = get('food', id); if (f) f.qty + by > 0 ? put('food', { ...f, qty:f.qty + by }) : commit([], [['food', id]]); };
  const entry = (more) => ({ id:uid(), day:day(), at:Date.now(), qty:1, meal:null, ...more });

  function editFood(id, key){
    const f = id ? get('food', id) : null, d = f?.day ?? day();
    sheet(() => ({ title:f ? 'Edit Food' : `Add to ${titleOf(key)}`, body:
      `<div class="ay-card">${field('Food', 'name', f?.name, 'placeholder="Name" data-first')}${field('Calories', 'calories', f?.calories, NUMBER)}${field('Protein (g)', 'protein', f?.protein, NUMBER)}
        ${f ? select('Section', 'section', SECTIONS, f.section) : ''}</div>
      ${f ? remove('foodDelete', 'Delete Food', f.id) : `<div class="ay-card">${toggle('Save as a meal', 'keep', false, 'keepIn')}<div id="keepIn" hidden>${many('sections', SECTIONS, [key])}</div></div><p class="ay-foot">Keeps it ready to tap next time.</p>`}` }),
    { onSave(v){
      const a = amounts(v);
      if (typeof a === 'string') return a;
      if (f){
        const now = get('food', f.id) ?? f, same = f.meal && v.section !== now.section && ate(d).find(x => x.meal === f.meal && x.section === v.section);
        // A saved meal shows once per section, so join the one already there
        return same ? commit([['food', { ...same, qty:same.qty + now.qty }]], [['food', f.id]]) : put('food', { ...now, ...a, section:v.section });
      }
      if (v.keep && !v.sections.length) return 'Choose where this meal should appear.';
      const meal = v.keep ? { id:uid(), ...a, sections:v.sections } : null;
      return commit([...(meal ? [['meal', meal]] : []), ['food', entry({ ...a, day:d, section:key, meal:meal?.id ?? null })]]);
    } });
  }

  function editMeal(id){
    const m = id ? get('meal', id) : null;
    sheet(() => ({ title:m ? 'Edit Meal' : 'New Meal', body:
      `<div class="ay-card">${field('Name', 'name', m?.name, 'placeholder="Meal or snack" data-first')}${field('Calories', 'calories', m?.calories, NUMBER)}${field('Protein (g)', 'protein', m?.protein, NUMBER)}</div>
      <h2>Show In</h2><div class="ay-card">${many('sections', SECTIONS, m?.sections ?? [])}</div>${m ? remove('mealDelete', 'Delete Meal', m.id) + '<p class="ay-foot">Anything you already logged stays on its day.</p>' : ''}` }),
    { onSave(v){
      const a = amounts(v);
      return typeof a === 'string' ? a : !v.sections.length ? 'Choose at least one section.' : put('meal', { id:m?.id ?? uid(), ...a, sections:v.sections });
    } });
  }

  function combine(){
    const counts = {}, total = () => { const p = meals().map(m => ({ ...m, qty:counts[m.id] ?? 0 })); return { calories:cals(p), protein:grams(p), n:sum(p, x => x.qty) }; };
    let name = '', where = [];
    const s = sheet(() => { const t = total(); return { title:'Combine Meals', body:
      `<div class="ay-card">${field('Name', 'name', name, 'placeholder="Combined meal"')}</div><h2>What's In It</h2>
      <div class="ay-card">${meals().map(m => foodRow(m, counts[m.id] ?? 0, 'comboPick', m.id, 'comboLess', 'comboMore')).join('')}</div>
      <p class="ay-foot">Total: ${num(t.calories)} cal · ${num(t.protein)} g protein. Your other saved meals stay as they are.</p><h2>Show In</h2><div class="ay-card">${many('sections', SECTIONS, where)}</div>` }; },
    { onSave(v){
      const t = total();
      return !v.name ? 'Give it a name.' : t.n < 2 ? 'Pick at least two things to combine.' : !v.sections.length ? 'Choose at least one section.'
        : put('meal', { id:uid(), name:v.name, calories:t.calories, protein:t.protein, sections:v.sections });
    } });
    s.change = (id, by) => {
      name = s.box.querySelector('[name=name]').value; where = [...s.box.querySelectorAll('[name=sections]:checked')].map(i => i.value);
      counts[id] = Math.max((counts[id] ?? 0) + by, 0); s.render();
    };
  }

  function progress(){
    const g = goals(), t = today(), byDay = new Map();
    for (const f of all('food')){ const x = byDay.get(f.day) ?? { calories:0, protein:0 }; x.calories += f.calories * f.qty; x.protein += f.protein * f.qty; byDay.set(f.day, x); }
    // Today only counts once the goal is reached, and doesn't break the streak before then
    let streak = 0;
    for (let i = 0; ; i++){ if ((byDay.get(addDays(t, -i))?.protein ?? 0) >= g.protein) streak++; else if (i) break; }
    const from = addDays(t, -29), weights = all('weight').filter(w => w.id >= from && w.id <= t).sort((a, b) => a.id.localeCompare(b.id)).map(w => ({ day:w.id, value:w.pounds }));
    const eaten = [...Array(30)].map((_, i) => addDays(from, i)).filter(d => byDay.get(d)?.calories).map(d => ({ day:d, value:byDay.get(d).calories }));
    const week = [...Array(7)].map((_, i) => addDays(t, -i)), logged = week.filter(d => byDay.has(d)), water = week.map(d => get('water', d)?.ounces ?? 0).filter(Boolean);
    const mean = k => Math.floor(sum(logged, d => byDay.get(d)[k]) / logged.length);
    return { title:'Progress', body:card('', fact('Protein goal streak', streak === 1 ? '1 day' : `${streak} days`), 'Days in a row you reached your protein goal, using your current goal.') +
      card('Last 30 Days', `<div class="ay-item"><b>Weight (lb)</b>${weights.length ? chart(weights, { from, to:t, label:`Weight, latest ${weights.at(-1).value} pounds` }) : '<div class="ay-sub">Log your weight on the Calories page to see your trend.</div>'}</div>
        <div class="ay-item"><b>Calories</b>${eaten.length ? chart(eaten, { bars:true, goal:g.calories, from, to:t, label:`Calories for ${eaten.length} days` }) + '<div class="ay-sub">The dashed line is your goal.</div>' : '<div class="ay-sub">Nothing logged yet.</div>'}</div>`) +
      card('Daily Average', logged.length || water.length ? (logged.length ? fact('Calories', `${num(mean('calories'))} cal`) + fact('Protein', `${mean('protein')} g`) : '') + (water.length ? fact('Water', `${Math.floor(sum(water, x => x) / water.length)} oz`) : '')
        : '<div class="ay-item ay-sub">Nothing logged in the last 7 days</div>', logged.length ? `Based on the ${logged.length} of 7 days with food logged.` : '') +
      card('Last 7 Days', week.map(d => { const x = byDay.get(d); return `<div class="ay-item"><b>${fmt(d, { weekday:'long', month:'short', day:'numeric' })}</b>${x
        ? goalBar('Calories', `${num(x.calories)} of ${num(g.calories)}`, x.calories, g.calories, '--accent') + goalBar('Protein', `${x.protein} of ${g.protein} g`, x.protein, g.protein, '--ink-gold')
        : '<div class="ay-sub">Nothing logged</div>'}</div>`; }).join('')) };
  }

  AllYou.tab('calories', { draw:page, stop(){ picked = null; }, actions:{
    foodDay({ id }){ const d = addDays(day(), +id); picked = d >= today() ? null : d; refresh(); },
    water({ id }){ const d = day(); put('water', { id:d, ounces:Math.max((get('water', d)?.ounces ?? 0) + +id, 0) }); },
    mealLog({ id }){ const [key, meal] = id.split('|'), m = get('meal', meal); if (m) put('food', entry({ name:m.name, calories:m.calories, protein:m.protein, section:key, meal })); },
    foodLess: ({ id }) => count(id, -1),
    foodMore: ({ id }) => count(id, 1),
    foodAdd: ({ id }) => editFood(null, id),
    foodEdit: ({ id }) => editFood(id),
    async foodDelete({ id }, _, s){ if (await commit([], [['food', id]])) s.close(); },
    foodQuick({ id }){
      const h = new Date().getHours(), d = day(), isCal = id === 'calories';
      sheet(() => ({ title:isCal ? 'Add Calories' : 'Add Protein', save:'Add', body:`<div class="ay-card">${field(isCal ? 'Calories' : 'Grams', 'amount', '', NUMBER + ' data-first')}
        ${select('Add to', 'section', SECTIONS, h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner')}</div><p class="ay-foot">It shows in that section, where you can tap it to change or delete it.</p>` }),
      { onSave:v => whole(v.amount) ? put('food', entry({ day:d, name:isCal ? 'Quick calories' : 'Quick protein', calories:isCal ? +v.amount : 0, protein:isCal ? 0 : +v.amount, section:v.section })) : 'Enter a whole number above zero.' });
    },
    foodGoals(){
      const g = goals();
      sheet(() => ({ title:'Daily Goals', body:`<div class="ay-card">${field('Calories', 'calories', g.calories, NUMBER)}${field('Protein (g)', 'protein', g.protein, NUMBER)}${field('Water (oz)', 'water', g.water, NUMBER)}</div>` }),
        { onSave:v => [v.calories, v.protein, v.water].every(x => whole(x)) ? put('setting', { id:'nutrition', calories:+v.calories, protein:+v.protein, water:+v.water }) : 'Each goal needs a whole number above zero.' });
    },
    foodProgress: () => sheet(progress),
    mealList: () => sheet(() => ({ title:'Saved Meals', body:card('', (meals().map(m => row('mealEdit', m.id, m.name, `${numbers(m)}<br>${SECTIONS.filter(s => m.sections.includes(s[0])).map(s => s[1]).join(', ')}`)).join('')
      || '<div class="ay-item ay-sub">Save the meals and snacks you eat often, then tap them to log them.</div>') + button('mealEdit', '+ Add Meal') + (meals().length > 1 ? button('mealCombine', 'Combine Meals') : '')) })),
    mealEdit: ({ id }) => editMeal(id),
    async mealDelete({ id }, _, s){
      if (await ask('Delete this meal?', 'Anything you already logged stays on its day.', [{ id:'yes', label:'Delete Meal', bad:true }]) && await commit([], [['meal', id]])) s.close();
    },
    mealCombine: combine,
    comboPick: ({ id }, _, s) => s.change(id, 1), comboMore: ({ id }, _, s) => s.change(id, 1), comboLess: ({ id }, _, s) => s.change(id, -1),
    weight({ id }){
      const w = get('weight', id);
      sheet(() => ({ title:'Weight', body:`<div class="ay-card">${field('Pounds', 'pounds', w?.pounds, DECIMAL + ' data-first')}</div>${w ? remove('weightDelete', 'Delete Weight', id) : ''}` }),
        { onSave(v){ const n = Number(v.pounds.replace(',', '.')); return n > 0 && n < 2000 ? put('weight', { id, pounds:Math.round(n * 10) / 10 }) : 'Enter your weight in pounds.'; } });
    },
    async weightDelete({ id }, _, s){ if (await commit([], [['weight', id]])) s.close(); },
  } });
})();
