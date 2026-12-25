// ============================================================================
// HOME
// The screen where you choose which app to open. Each app is one entry in APPS:
// its page name, its icon, a small drawing of what's inside, and its words in
// each language. An app without a page yet shows as "coming soon".
// ============================================================================
const Home = (() => {
  const line = (x, y, w, c = 'line', h = 5) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`;
  const box = (x, y, w, h) => `<rect class="box" x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/>`;
  const note = y => box(12, y, 136, 27) + `<path class="rule" d="M37 ${y + 5}v17"/>` + line(20, y + 11, 9, 'ink') + line(44, y + 7, 90) + line(44, y + 16, 62);
  const APPS = [
    { page:'brain',
      icon:'<path d="M5 8L14 4L20 12L12.500 20L4 15.500zM14 4L12.500 20M5 8L20 12"/><circle class="dot" cx="5" cy="8" r="2"/><circle class="dot" cx="14" cy="4" r="2"/><circle class="dot" cx="20" cy="12" r="2"/><circle class="dot" cx="12.500" cy="20" r="2"/><circle class="dot" cx="4" cy="15.500" r="2"/>',
      art:line(12, 13, 66, 'ink', 7) + box(12, 28, 136, 30) + line(20, 36, 58) + '<rect class="accent" x="120" y="42" width="22" height="11" rx="3"/>' + note(66) + note(98),
      en:['Open Brain', 'Your notes and ideas'], es:['Open Brain', 'Tus notas e ideas'] },
    { page:'allyou',
      icon:'<circle cx="12" cy="7.500" r="3.500"/><path d="M5 20c.4-4.500 3.200-7 7-7s6.600 2.500 7 7M9.500 17l2 2 3.500-4"/>',
      art:line(12, 13, 48, 'ink', 7) + box(12, 28, 136, 60) + '<circle class="track" cx="45" cy="58" r="20"/><circle class="arc" cx="45" cy="58" r="20" pathLength="100" stroke-dasharray="68 100" transform="rotate(-90 45 58)"/>'
        + '<rect class="gold" x="86" y="54" width="16" height="25"/><rect class="tube" x="86" y="37" width="16" height="42" rx="4"/><rect class="water" x="118" y="60" width="16" height="19"/><rect class="tube" x="118" y="37" width="16" height="42" rx="4"/>'
        + box(12, 96, 136, 29) + '<circle class="done" cx="25" cy="110.500" r="6"/><path class="tick" d="M22 110.500l2.300 2.300 4-4.500"/>' + line(38, 108, 78),
      en:['AllYou', 'Goals, food, workouts, calendar and people'], es:['AllYou', 'Metas, comida, ejercicio, calendario y personas'] },
    { icon:'<path d="M4 19h16M7 15v-3M12 15V8M17 15V5"/>',
      art:line(12, 13, 54, 'ink', 7) + box(12, 28, 136, 97) + '<text x="80" y="63">ETF</text>' + line(34, 76, 92) + line(42, 87, 76) + '<rect class="accent" x="55" y="102" width="50" height="13" rx="4"/>',
      en:['Finance Term', 'One new term a day'], es:['Término financiero', 'Un término nuevo al día'] },
    { icon:'<path d="M9 18h6M10 21h4M8.500 15c-2-1.300-3-3.200-3-5.300a6.500 6.500 0 0 1 13 0c0 2.100-1 4-3 5.300z"/>',
      art:line(12, 13, 34, 'ink', 7) + [28, 62, 96].map((y, i) => box(12, y, 136, 29) + `<circle class="${['gold', 'done', 'accent'][i]}" cx="26" cy="${y + 14.5}" r="6"/>` + line(40, y + 8, [84, 66, 76][i]) + line(40, y + 17, [56, 80, 48][i])).join(''),
      en:['Ideas', 'A few worth building each week'], es:['Ideas', 'Algunas para construir cada semana'] },
  ];
  const WORDS = { en:{ title:'Your Apps', soon:'Coming soon' }, es:{ title:'Tus apps', soon:'Próximamente' } };
  return {
    icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500"/></svg>',
    title:() => WORDS[document.documentElement.lang === 'es' ? 'es' : 'en'].title,
    draw(){
      const lang = document.documentElement.lang === 'es' ? 'es' : 'en', w = WORDS[lang];
      const date = new Date().toLocaleDateString(lang === 'es' ? 'es-MX' : undefined, { weekday:'long', month:'long', day:'numeric' });
      return `<div class="hm-in"><header>${document.querySelector('.themeBtn').outerHTML}<p>${date}</p><h1>${w.title}</h1></header>
        <div class="hm-grid">${APPS.map(a => { const [name, about] = a[lang]; return `<button type="button" class="hm-app" ${a.page ? `data-open="${a.page}"` : 'disabled'}>
          <svg class="hm-art" viewBox="0 0 160 125" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${a.art}</svg>
          <span class="hm-name"><span class="hm-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${a.icon}</svg></span><b>${name}</b></span>
          <span class="hm-about">${about}</span>${a.page ? '' : `<span class="hm-soon">${w.soon}</span>`}</button>`; }).join('')}</div></div>`;
    },
  };
})();
