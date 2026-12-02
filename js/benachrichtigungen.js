/* Benachrichtigungen: anstehende Termine (14 Tage) und Hinweise zu Gewicht und Budget (Check-in steht nur am Startbildschirm). */
(async function () {
  const A = App; A.nav('mitteilungen');
  const root = document.getElementById('root');
  const hasToken = !!A.getToken();
  root.innerHTML = '<div class="card">Lade …</div>';
  const frisch = Promise.all([
    hasToken ? A.load().then(r => r.data).catch(() => null) : null,
    A.loadJournal().then(r => r.data).catch(() => null),
    hasToken ? A.loadFile('finanzen.json').then(r => r.data).catch(() => null) : null,
    Fam.loadCal().then(r => r.data).catch(() => null)
  ]);
  /* letzter Stand von diesem Gerät sofort, frischer Stand danach (nur neu zeichnen, wenn anders) */
  const w0 = hasToken ? A.cachedFile('weights.json') : null;
  const vorab = w0 && w0.entries ? [w0, A.readJournalCache(), A.cachedFile('finanzen.json'), A.cachedFile('kalender.json')] : null;
  let [w, j, fin, cal] = vorab || await frisch;
  const COL = { bad: '#FF453A', warn: '#FF9F0A', info: '#0A84FF', ok: '#10B981' };
  const alertRow = a => `<a class="res note-${a.level}" href="${a.href}"><span class="res-ic" style="--c:${COL[a.level]}">${A.icon(a.icon)}</span><span class="res-tx"><b>${A.esc(a.title)}</b><small>${A.esc(a.text)}</small></span><span class="go">›</span></a>`;
  function render(n) {
    const now = A.viennaNow();
    let html = '';
    if (!hasToken) html += `<a class="res note-warn" href="einstellungen.html"><span class="res-ic" style="--c:${COL.warn}">${A.icon('user')}</span><span class="res-tx"><b>Zugang einrichten</b><small>Ohne Zugangs-Schlüssel können Termine, Gewicht und Budget nicht geladen werden.</small></span><span class="go">›</span></a>`;
    html += `<h2 class="res-h">Zu erledigen <span>${n.alerts.length}</span></h2>`;
    html += n.alerts.length ? `<div class="res-list">${n.alerts.map(alertRow).join('')}</div>` : `<div class="card ok"><b>Alles erledigt 🎉</b><p class="small" style="margin:.3rem 0 0">Kein offenes Gewicht, Budget im grünen Bereich.</p></div>`;
    if (n.fin && !n.alerts.some(a => a.icon === 'euro')) {
      html += `<p class="small res-hint">💶 Budget ${A.esc(n.fin.label || Fam.MON[+n.fin.mon.slice(5, 7) - 1])}: Lebensmittel ${Fam.eur(n.fin.le)} von ${Fam.eur(n.fin.bl)} · Süßes ${Fam.eur(n.fin.su)} von ${Fam.eur(n.fin.bs)}</p>`;
    }
    html += `<h2 class="res-h">Termine – nächste 14 Tage <span>${n.termine.length}</span></h2>`;
    if (!n.termine.length) html += `<div class="card"><p class="small" style="margin:0">Keine Termine. <a href="kalender.html">Termin eintragen</a></p></div>`;
    else {
      let last = '';
      html += '<div class="res-list">' + n.termine.map(o => {
        const p = Fam.PEOPLE[o.t.wer] || Fam.PEOPLE.familie;
        const head = o.date !== last ? `<div class="res-day">${A.esc(Fam.dayLabel(o.date, now.date))}</div>` : '';
        last = o.date;
        return head + `<a class="res" href="kalender.html?datum=${o.date}"><span class="res-time">${A.esc(Fam.timeTxt(o.t))}</span><span class="res-tx" style="border-left:4px solid transparent;border-image:${Fam.whoBg(p)} 1;padding-left:10px"><b>${A.esc(o.t.titel)}</b><small>${A.esc(p.name)}${o.t.ort ? ' · ' + A.esc(o.t.ort) : ''}</small></span><span class="go">›</span></a>`;
      }).join('') + '</div>';
    }
    html += `<p class="small res-hint">Diese Seite zeigt den aktuellen Stand, sobald du sie öffnest. Kalender-Erinnerungen kommen über Discord und – wenn aktiviert – als Push aufs Handy: <a href="einstellungen.html#push">Push auf diesem Gerät einrichten</a>.</p>`;
    root.innerHTML = html;
  }
  Fam.watchNotes(() => ({ weights: w, journal: j, fin, cal, days: 14 }), render);
  if (vorab) {
    const d = await frisch;
    if (JSON.stringify(d) === JSON.stringify(vorab)) return;
    [w, j, fin, cal] = d;
    const n = Fam.notes({ weights: w, journal: j, fin, cal, days: 14, now: A.viennaNow() });
    Fam.setMitteilungenBadge(n.count);
    render(n);
  }
})();
