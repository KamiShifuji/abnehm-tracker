/* Startseite: Panda, Check-in-Fortschritt und große Buttons zu allen Unterseiten. */
(async function () {
  const A = App; A.nav('start');
  const root = document.getElementById('root');
  const now = A.viennaNow();
  const eur = n => n.toFixed(2).replace('.', ',') + ' €';
  const hasToken = !!A.getToken();
  const demo = Panda.demoFromQuery();

  root.innerHTML = '<div class="card">Lade …</div>';
  const [w, j, fin] = await Promise.all([
    hasToken ? A.load().then(r => r.data).catch(e => ({ _err: e })) : Promise.resolve(null),
    A.loadJournal().then(r => r.data).catch(() => A.emptyJournal()),
    hasToken ? A.loadFile('finanzen.json').then(r => r.data).catch(() => null) : Promise.resolve(null)
  ]);
  const weights = w && !w._err ? w : null;
  const journal = j || A.emptyJournal();

  // Kurzinfos für die Buttons
  let weightInfo = 'Morgens 9:00 · abends 19:30', weightCls = '';
  let verlaufInfo = 'Diagramm, Trend und Ziel';
  if (weights) {
    const st = s => { const e = A.find(weights, now.date, s); return e ? '✓' : A.isDue(now.date, s, now) ? 'offen' : 'ab ' + A.CFG.slots[s].time; };
    const m = st('morgens'), a = st('abends');
    weightInfo = `Morgens ${m} · Abends ${a}`;
    weightCls = (m === 'offen' || a === 'offen') ? 'todo' : (m === '✓' && a !== 'offen') ? 'done' : '';
    const sum = A.summary(weights);
    verlaufInfo = `Aktuell ${A.fmt1(sum.cur)} kg · noch ${A.fmt1(sum.toGo)} kg bis ${A.fmt1(sum.goal)} kg`;
  }
  const p = A.journalProgress(journal.entries ? journal.entries[now.date] : null, now.date);
  const tagInfo = p.complete ? 'Heute 100 % erledigt ✓' : `Heute ${p.percent} % ausgefüllt`;
  let finInfo = 'Ausgaben pro Laden und Budget';
  let finCls = '';
  if (fin && fin.rechnungen) {
    const mon = now.date.slice(0, 7);
    let le = 0, su = 0;
    fin.rechnungen.filter(r => r.datum.startsWith(mon)).forEach(r => r.positionen.forEach(x => {
      if (x.kategorie === 'lebensmittel') le += x.betrag; else if (x.kategorie === 'suess_alkohol') su += x.betrag;
    }));
    const b = Object.assign({}, fin.budgets || {}, (fin.budgets_monat || {})[mon] || {});
    const bl = b.lebensmittel || 500, bs = b.suess_alkohol || 100, th = fin.warnschwelle || 0.8;
    finInfo = `Lebensmittel ${eur(le)} von ${eur(bl)} · Süßes ${eur(su)} von ${eur(bs)}`;
    if (le >= bl || su >= bs) finCls = 'bad'; else if (le >= bl * th || su >= bs * th) finCls = 'todo';
  }

  const tiles = [
    ['heute.html', '⚖️', 'Gewicht eintragen', weightInfo, weightCls],
    ['tagebuch.html', '📔', 'Tages-Check-in', tagInfo, p.complete ? 'done' : 'todo'],
    ['rezepte.html', '🍳', 'Wochenplan & Rezepte', 'Was gibt’s heute? Bewerten und abhaken', ''],
    ['einkaufsliste.html', '🛒', 'Einkaufsliste', 'Was noch fehlt, zum Abhaken im Laden', ''],
    ['verlauf.html', '📉', 'Verlauf', verlaufInfo, ''],
    ['woche.html', '📅', 'Wochenübersicht', 'Alle Wiegungen und Tageswerte Mo–So', ''],
    ['finanzen.html', '💶', 'Finanzen', finInfo, finCls],
    ['einstellungen.html', '⚙️', 'Einstellungen', hasToken ? 'Zugang verbunden ✓' : 'Zugang einrichten', hasToken ? '' : 'todo']
  ];
  const tilesHtml = '<nav class="start-tiles" aria-label="Unterseiten">' + tiles.map(t =>
    `<a class="start-tile ${t[4]}" href="${t[0]}"><span class="ic" aria-hidden="true">${t[1]}</span><span class="tx"><b>${A.esc(t[2])}</b><small>${A.esc(t[3])}</small></span><span class="go" aria-hidden="true">›</span></a>`).join('') + '</nav>';

  let top = '';
  if (!hasToken) {
    top = `<div class="card warn"><h2>Einmal einrichten 🔑</h2><p>Damit Gewicht, Check-in und Finanzen geladen werden, braucht diese Seite einmalig den Zugangs-Schlüssel.</p><a class="btn" href="einstellungen.html">Jetzt einrichten</a></div>`;
  } else if (w && w._err) {
    top = `<div class="card bad"><h2>Daten konnten nicht geladen werden</h2><p>${A.esc(w._err.message)}</p><button class="sec" onclick="location.reload()">Nochmal versuchen</button></div>`;
  }
  const panda = (weights || demo) ? Panda.render({ weightData: weights, journal, now, demo }) : '';
  root.innerHTML = top + panda + A.checkinProgressHtml(journal, now) + tilesHtml;
  const card = root.querySelector('.panda-card');
  if (card) Panda.bind(card);
})();
