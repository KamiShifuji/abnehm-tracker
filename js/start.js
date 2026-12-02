/* Startbildschirm der Familien-App: App-Raster (3 Spalten) + kleines Panda/Check-in-Widget. */
(async function () {
  const A = App; A.nav('start');
  const now = A.viennaNow();
  document.getElementById('logo').innerHTML = A.icon('logo');
  const grid = document.getElementById('grid'), widget = document.getElementById('widget');
  const badges = {};
  function drawGrid() {
    grid.innerHTML = A.sichtbareApps().filter(a => !a.tab).map(a => {
      const b = badges[a.id];
      return `<a class="app" href="${a.href}" data-app="${a.id}" aria-label="${A.esc(a.title + (b ? ' – ' + b.aria : ''))}">
        <span class="app-ic" style="--c:${a.color}">${A.icon(a.icon)}${b ? `<i class="app-badge ${b.cls || ''}">${A.esc(b.txt)}</i>` : ''}</span>
        <span class="app-lbl">${A.esc(a.label)}</span></a>`;
    }).join('');
  }
  drawGrid();
  const hasToken = !!A.getToken();
  const demo = Panda.demoFromQuery();
  /* frisch laden (parallel) – und sofort mit dem letzten Stand von diesem Gerät zeichnen, falls vorhanden */
  const frisch = Promise.all([
    hasToken ? A.load().then(r => r.data).catch(e => ({ _err: e })) : Promise.resolve(null),
    A.loadJournal().then(r => r.data).catch(() => A.emptyJournal()),
    hasToken ? A.loadFile('finanzen.json').then(r => r.data).catch(() => null) : Promise.resolve(null),
    Fam.loadCal().then(r => r.data).catch(() => null),
    hasToken ? A.loadFile('merkzettel.json').then(r => r.data).catch(() => null) : Promise.resolve(null)
  ]);
  let vorab = null;
  if (hasToken) {
    const w0 = A.cachedFile('weights.json');
    if (w0 && w0.entries) {
      vorab = [w0, A.readJournalCache() || A.emptyJournal(), A.cachedFile('finanzen.json'), A.cachedFile('kalender.json'), A.cachedFile('merkzettel.json')];
    }
  }
  const S = { weights: null, journal: null, fin: null, cal: null };

  function applyNotes(n) {
    const now2 = A.viennaNow();
    if (S.weights) {
      const miss = ['morgens', 'abends'].filter(s => !A.find(S.weights, now2.date, s) && A.isDue(now2.date, s, now2)).length;
      if (miss) badges.heute = { txt: String(miss), aria: miss + ' Gewicht offen' };
      else delete badges.heute;
    }
    if (n.todayCount) badges.kalender = { txt: String(n.todayCount), cls: 'info', aria: n.todayCount + ' Termine heute' };
    else delete badges.kalender;
    if (n.fin && (n.fin.le >= n.fin.bl * n.fin.th || n.fin.su >= n.fin.bs * n.fin.th)) badges.finanzen = { txt: '!', aria: 'Budget wird knapp' };
    else delete badges.finanzen;
    drawGrid();
    const box = widget.querySelector('.hw-text');
    if (box) {
      const oldNext = box.querySelector('.hw-next');
      const next = n.termine[0];
      const html = next ? `<a class="hw-next" href="kalender.html?datum=${next.date}"><i style="background:${Fam.whoBg(Fam.PEOPLE[next.t.wer] || Fam.PEOPLE.familie)}"></i>${A.esc(Fam.dayLabel(next.date, now2.date))} ${A.esc(Fam.timeTxt(next.t))} · ${A.esc(next.t.titel)}</a>` : '';
      if (oldNext && html) { const tmp = document.createElement('div'); tmp.innerHTML = html; oldNext.replaceWith(tmp.firstChild); }
      else if (oldNext && !html) oldNext.remove();
      else if (!oldNext && html) box.insertAdjacentHTML('beforeend', html);
    }
  }

  function zeichne([w, j, fin, cal, mz]) {
  const weights = w && !w._err ? w : null;
  const journal = j || A.emptyJournal();
  Object.assign(S, { weights, journal, fin, cal });
  ['tag', 'merkzettel', 'einstellungen'].forEach(k => delete badges[k]);

  const n = Fam.notes({ now, weights, journal, fin, cal, days: 14 });

  // Badges auf den App-Symbolen
  const p = A.journalProgress(journal.entries ? journal.entries[now.date] : null, now.date);
  if (!p.complete && A.fuelltCheckin()) badges.tag = { txt: p.percent + '%', cls: 'pct', aria: p.percent + ' Prozent ausgefüllt' };
  if (mz && mz.notizen) {   // offene eigene Notizen mit Erinnerung, die schon fällig war (nur Zahl, kein Text)
    const meId = A.profile() && A.profile().id === 'conny' ? 'conny' : 'kami';
    const offen = mz.notizen.filter(x => (x.wer || 'kami') === meId && !x.erledigt);
    if (offen.length) badges.merkzettel = { txt: String(offen.length), cls: 'info', aria: offen.length + ' offene Notizen' };
  }
  if (!hasToken) badges.einstellungen = { txt: '!', aria: 'Zugang einrichten' };
  applyNotes(n);

  // Widget: kleiner Panda + Check-in-Ring + nächster Termin
  const me = A.profile();
  const hour = Math.floor(now.minutes / 60);
  const gruss = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Schönen Tag' : 'Schönen Abend';
  let html = me ? `<a class="home-hello" href="einstellungen.html" style="text-decoration:none;color:inherit">${A.avatarHtml(me)}<span><b>Hallo ${A.esc(me.name)} ${me.emoji}</b><small>${gruss}! Tippen für Profil</small></span></a>` : '';
  if (!hasToken) html += `<a class="home-note warn" href="einstellungen.html"><b>Einmal einrichten 🔑</b><span>Zugangs-Schlüssel eintragen, damit Gewicht, Check-in, Kalender und Finanzen laden.</span></a>`;
  else if (w && w._err) html += `<div class="home-note bad"><b>Daten konnten nicht geladen werden</b><span>${A.esc(w._err.message)}</span></div>`;
  if (weights || demo) {
    const st = Panda.compute(weights, journal, now, demo);
    const next = n.termine[0];
    const ring = `<a class="mini-ring checkin-ring sm${p.complete ? ' is-done' : ''}" href="tagebuch.html" style="--p:${p.percent}" aria-label="Check-in ${p.percent} Prozent"><span>${p.complete ? '✓' : p.percent + '%'}</span></a>`;
    html += `<section class="home-widget mood-${st.mood}">
      <a class="hw-panda" href="heute.html" aria-label="Zum Panda und Gewicht">${Panda.svg(st.mood)}</a>
      <div class="hw-text">${me && me.id !== 'conny' ? '<span class="hw-owner">Connys Panda</span>' : ''}<b>${A.esc(st.line)}</b>
        <small>Heute gefüttert ${st.food.done}/${st.food.total}${st.streak > 1 ? ' · ' + st.streak + ' Tage in Folge' : ''}</small>
        ${next ? `<a class="hw-next" href="kalender.html?datum=${next.date}"><i style="background:${Fam.whoBg(Fam.PEOPLE[next.t.wer] || Fam.PEOPLE.familie)}"></i>${A.esc(Fam.dayLabel(next.date, now.date))} ${A.esc(Fam.timeTxt(next.t))} · ${A.esc(next.t.titel)}</a>` : ''}
      </div>${A.fuelltCheckin() ? ring : ''}</section>`;
  }
  widget.innerHTML = html;
  }

  if (vorab) zeichne(vorab);
  const daten = await frisch;
  /* nach dem Neuladen nur neu zeichnen, wenn sich etwas geändert hat */
  if (!vorab || JSON.stringify(daten.map(x => x && x._err ? String(x._err.message) : x)) !== JSON.stringify(vorab)) zeichne(daten);
  Fam.watchNotes(() => ({ weights: S.weights, journal: S.journal, fin: S.fin, cal: S.cal, days: 14 }), applyNotes);
})();
