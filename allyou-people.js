// ============================================================================
// ALLYOU: PEOPLE
// The people worth staying in touch with. What it saves:
//   person  { first, last, company, details, phone, email, tags, followUp, followUpNote,
//             birthMonth, birthDay, birthYear, everyDays, lastTalked }
//   note    { person, day, text }
// These are other people's details, so they stay in the private store. Nothing
// here is ever sent to an AI model or any other service.
// ============================================================================
(() => {
  const { el, safe, today, toDate, addDays, fmt, uid, ring, card, fact, all, get, has, put, commit, sheet, ask, field, area, select, toggle, row, button, remove } = AllYou.kit;
  const EVERY = [[14,'Every 2 weeks'],[30,'Every month'],[90,'Every 3 months'],[180,'Every 6 months'],[365,'Every year']];
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const short = { month:'short', day:'numeric' }, dated = { ...short, year:'numeric' };
  let q = '', tag = null;
  const name = p => [p.first, p.last].filter(Boolean).join(' ');
  const compare = (a, b) => a.first.localeCompare(b.first, undefined, { numeric:true, sensitivity:'base' }) || a.last.localeCompare(b.last);
  const sorted = () => all('person').sort(compare);
  const next = p => p.everyDays && p.lastTalked ? addDays(p.lastTalked, p.everyDays) : null;
  const letter = p => /^\p{L}/u.test(p.first) ? p.first[0].toUpperCase() : '#';
  const talked = (p, day) => !p.lastTalked || day > p.lastTalked ? { ...p, lastTalked:day } : p;
  const everyText = n => EVERY.find(e => e[0] === n)?.[1] ?? `Every ${n} days`;

  function people(){
    const s = q.trim().toLowerCase(), hit = t => String(t).toLowerCase().includes(s);
    const noted = new Set(s ? all('note').filter(n => hit(n.text)).map(n => n.person) : []);
    const found = sorted().filter(p => (!s || noted.has(p.id) || [name(p), p.details, p.company, p.phone, p.email, p.followUpNote, ...p.tags].some(hit)) && (!tag || p.tags.includes(tag)));
    if (!found.length) return card('', `<div class="ay-item ay-sub">${all('person').length ? 'No one matches that.' : 'Add people you\'ve met, with a note to help you remember them.'}</div>`);
    return [...new Set(found.map(letter))].map(l => card(l, found.filter(p => letter(p) === l).map(p => row('person', p.id, name(p), [safe(p.details.length > 110 ? p.details.slice(0, 110) + '…' : p.details), safe(p.tags.join(' · ')), p.followUp && `Follow up ${fmt(p.followUp, short)}`].filter(Boolean).join('<br>'))).join(''))).join('');
  }
  function page(){
    const tags = [...new Set(all('person').flatMap(p => p.tags))].sort((a, b) => a.localeCompare(b));
    if (tag && !tags.includes(tag)) tag = null;
    return `<div class="ay-card">${field('Search', 'q', q, 'id="ayWho" type="search" placeholder="Names or descriptions" data-type="who"')}${button('personEdit', '+ Add Person')}</div>` +
      (tags.length ? `<div class="ay-tags" data-own-swipe>${tags.map(t => `<button type="button" class="ay-pill" data-do="tag" data-id="${safe(t)}" aria-pressed="${t === tag}">${safe(t)}</button>`).join('')}</div>` : '') + `<div id="ayPeople">${people()}</div>`;
  }

  const birthday = p => p.birthMonth ? `${MONTHS[p.birthMonth - 1]} ${p.birthDay}${p.birthYear ? `, ${p.birthYear}` : ''}` : '';
  // February 29 falls on the 28th in other years
  function hasBirthday(p, day){
    const [y, m, d] = day.split('-').map(Number), last = new Date(y, m, 0).getDate();
    return p.birthMonth === m && Math.min(p.birthDay, last) === d;
  }

  function show(id){
    sheet(() => {
      const p = get('person', id); if (!p) return null;
      const notes = all('note').filter(n => n.person === id).sort((a, b) => b.day.localeCompare(a.day)), events = all('event').filter(e => e.people.includes(id)).sort((a, b) => b.start.localeCompare(a.start)), due = next(p);
      return { title:name(p), right:button('personEdit', 'Edit', id), body:(p.company ? card('', `<div class="ay-item">${safe(p.company)}</div>`) : '') +
        card('Description', p.details ? `<div class="ay-item ay-text">${safe(p.details)}</div>` : button('personEdit', 'Add a description', id)) +
        card('Contact', (p.phone ? `<a class="ay-act" href="tel:${p.phone.replace(/[^\d+]/g, '')}">${safe(p.phone)}</a>` : '') + (p.email ? `<a class="ay-act" href="mailto:${encodeURIComponent(p.email).replace('%40', '@')}">${safe(p.email)}</a>` : '')) +
        card('Birthday', p.birthMonth && `<div class="ay-item">${birthday(p)}</div>`) + card('Tags', p.tags.length && `<div class="ay-item">${safe(p.tags.join(' · '))}</div>`) +
        card('Follow Up', p.followUp ? `<div class="ay-item">${fmt(p.followUp)}${p.followUpNote ? `<div class="ay-sub">${safe(p.followUpNote)}</div>` : ''}</div>${button('followDone', 'Mark as Done', id)}` : button('personEdit', 'Set a follow-up', id)) +
        card('Keep in Touch', p.everyDays ? fact('Goal', everyText(p.everyDays)) + (p.lastTalked ? fact('Last talked', fmt(p.lastTalked, dated)) : '') + (due ? fact('Check in by', fmt(due, dated)) : '') + button('talked', 'We Talked Today', id) : button('personEdit', 'Set a goal', id)) +
        card('Conversations', button('noteEdit', '+ Add a Note', `|${id}|`) + notes.map(n => row('noteEdit', `${n.id}|${id}|`, fmt(n.day, dated), `<span class="ay-text">${safe(n.text)}</span>`)).join('')) +
        card('Events', events.map(e => `<div class="ay-item">${safe(e.title)}<div class="ay-sub">${e.repeat === 'never' ? '' : 'Repeats, from '}${fmt(e.start.slice(0, 10), { month:'long', day:'numeric', year:'numeric' })}</div></div>`).join('')) +
        remove('personDelete', 'Delete Person', id) };
    });
  }
  function edit(id){
    const p = id ? get('person', id) : null;
    sheet(() => ({ title:p ? 'Edit Person' : 'Add Person', body:`<div class="ay-card">${field('First name', 'first', p?.first, p ? '' : 'data-first')}${field('Last name', 'last', p?.last)}${field('Company', 'company', p?.company)}</div>
      <div class="ay-card">${area('Description', 'details', p?.details, 'Where you met, what you talked about')}${field('Tags', 'tags', p?.tags.join(', '), 'placeholder="investor, college" autocapitalize="none"')}</div><p class="ay-foot">Separate tags with commas.</p>
      <div class="ay-card">${toggle('Follow up with them', 'follow', !!p?.followUp, 'ayFollow')}<div id="ayFollow" ${p?.followUp ? '' : 'hidden'}>${field('Date', 'followUp', p?.followUp ?? addDays(today(), 14), 'type="date"')}${field('What about?', 'followUpNote', p?.followUpNote)}</div>
        ${select('Keep in touch', 'everyDays', [['', 'No goal'], ...EVERY, ...(p?.everyDays && !EVERY.some(e => e[0] === p.everyDays) ? [[p.everyDays, everyText(p.everyDays)]] : [])], p?.everyDays ?? '')}</div>
      <div class="ay-card">${toggle('Birthday', 'born', !!p?.birthMonth, 'ayBorn')}<div id="ayBorn" ${p?.birthMonth ? '' : 'hidden'}>${select('Month', 'birthMonth', MONTHS.map((m, i) => [i + 1, m]), p?.birthMonth ?? 1)}${select('Day', 'birthDay', [...Array(31)].map((_, i) => [i + 1, i + 1]), p?.birthDay ?? 1)}${field('Year (optional)', 'birthYear', p?.birthYear, 'inputmode="numeric"')}</div></div>
      <div class="ay-card">${field('Phone', 'phone', p?.phone, 'type="tel"')}${field('Email', 'email', p?.email, 'type="email" autocapitalize="none"')}</div>` }),
    { onSave(v){
      if (!v.first) return 'Add a first name.';
      if (v.follow && !v.followUp) return 'Choose a follow-up date.';
      const seen = new Set(), tags = v.tags.split(',').map(t => t.trim()).filter(t => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())), every = +v.everyDays || null, now = p ? get('person', p.id) ?? p : null;
      return put('person', { ...now, id:p?.id ?? uid(), first:v.first, last:v.last, company:v.company, details:v.details, phone:v.phone, email:v.email, tags, followUp:v.follow ? v.followUp : null, followUpNote:v.follow ? v.followUpNote : '',
        birthMonth:v.born ? +v.birthMonth : null, birthDay:v.born ? Math.min(+v.birthDay, new Date(2024, +v.birthMonth, 0).getDate()) : null, birthYear:v.born && /^\d{4}$/.test(v.birthYear) ? +v.birthYear : null,
        everyDays:every, lastTalked:now?.lastTalked ?? (every ? today() : null) });      // the clock starts when the goal is set
    } });
  }
  function editNote(key){
    const [id, person, day] = key.split('|'), n = id ? get('note', id) : null;
    sheet(() => ({ title:n ? 'Edit Note' : 'New Note', body:`<div class="ay-card">${field('Date', 'day', n?.day ?? (day || today()), `type="date" max="${today()}"`)}${area('Note', 'text', n?.text, 'What did you talk about?')}</div>${n ? remove('noteDelete', 'Delete Note', n.id) : ''}` }),
    { onSave(v){
      if (!v.text) return 'Write something first.';
      if (!v.day || v.day > today()) return 'Choose today or an earlier day.';
      const p = get('person', person), note = ['note', { id:n?.id ?? uid(), person, day:v.day, text:v.text }];
      return commit(n || !p ? [note] : [note, ['person', talked(p, v.day)]]);          // a conversation counts as being in touch
    } });
  }

  // ---- What Today shows about people ---------------------------------------------
  const dueRow = (action, p, detail) => `<div class="ay-food"><button type="button" class="ay-pick" data-do="${action}" data-id="${safe(p.id)}" aria-label="Mark ${safe(name(p))} done">${ring}</button>${row('person', p.id, name(p), detail)}</div>`;
  AllYou.people = { name, sorted,
    due(day){
      const list = all('person'), by = f => (a, b) => f(a).localeCompare(f(b));
      const follow = list.filter(p => p.followUp && p.followUp <= day).sort(by(p => p.followUp)), touch = list.filter(p => next(p) && next(p) <= day).sort(by(next));
      return card('Birthdays', list.filter(p => hasBirthday(p, day)).map(p => row('person', p.id, name(p), p.birthYear ? `Turning ${+day.slice(0, 4) - p.birthYear}` : 'Birthday today')).join('')) +
        card('Follow Ups', follow.map(p => dueRow('followDone', p, `${p.followUp === day ? 'Due today' : `Was due ${fmt(p.followUp, short)}`}${p.followUpNote ? ` · ${safe(p.followUpNote)}` : ''}`)).join('') + touch.map(p => dueRow('talked', p, `Time to check in · last talked ${fmt(p.lastTalked, short)}`)).join(''));
    },
    // After something on the calendar with someone, offer to write down how it went
    notePrompts(day, eventsOn){
      const now = new Date(), stamp = `${today()}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, notes = all('note'), seen = new Set(), out = [];
      for (let i = 0; i < 3; i++) for (const o of eventsOn(addDays(day, -i))) if (o.end <= stamp) for (const id of o.event.people){
        const p = get('person', id), key = `note|${id}|${o.id}`;
        if (p && !seen.has(key) && !has('check', key) && !notes.some(n => n.person === id && n.day === o.day)){ seen.add(key); out.push({ p, o, key }); }
      }
      return card('Add a Note?', out.sort((a, b) => b.o.end.localeCompare(a.o.end)).map(({ p, o, key }) => `<div class="ay-food">${row('noteEdit', `|${p.id}|${o.day}`, name(p), safe(o.event.title))}<button type="button" class="ay-link" data-do="check" data-id="${safe(key)}" aria-label="Skip note about ${safe(name(p))}">✕</button></div>`).join(''));
    },
  };

  AllYou.tab('people', { draw:page, stop(){ q = ''; tag = null; }, actions:{
    tag({ id }){ tag = tag === id ? null : id; AllYou.kit.refresh(); },
    person: ({ id }) => show(id),
    personEdit: ({ id }) => edit(id),
    async personDelete({ id }){
      const p = get('person', id);
      if (await ask(`Delete ${name(p)}?`, 'Their notes go too, and they come off any events.', [{ id:'yes', label:'Delete Person', bad:true }]))
        await commit(all('event').filter(e => e.people.includes(id)).map(e => ['event', { ...e, people:e.people.filter(x => x !== id) }]), [['person', id], ...all('note').filter(n => n.person === id).map(n => ['note', n.id])]);
    },
    followDone({ id }){ put('person', { ...get('person', id), followUp:null, followUpNote:'' }); },
    talked({ id }){ put('person', talked(get('person', id), today())); },
    noteEdit: ({ id }) => editNote(id),
    async noteDelete({ id }, _, s){ if (await commit([], [['note', id]])) s.close(); },
  }, typing:{ who(i){ q = i.value; el('ayPeople').innerHTML = people(); } } });
})();
