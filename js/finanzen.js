/* Finanzen: liest finanzen.json aus dem privaten Daten-Repo (wie weights.json). Kein Bon-Inhalt in diesem Code. */
(async function () {
  const A = App; A.nav('finanzen');
  const root = document.getElementById('root'), sub = document.getElementById('sub');
  const esc = A.esc;
  const eur = n => (n < 0 ? '−' : '') + Math.abs(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';
  const r2 = n => Math.round(n * 100) / 100;
  const KAT = { lebensmittel: 'Lebensmittel', suess_alkohol: 'Süßes & Alkohol', unsicher: 'Unsicher', unternehmungen: 'Unternehmungen' };
  const KCLS = { lebensmittel: 'k-le', suess_alkohol: 'k-su', unsicher: 'k-un', unternehmungen: 'k-ue' };
  const STORES = [['billa', 'Billa'], ['hofer', 'Hofer'], ['spar', 'Spar']];

  if (!A.getToken()) {
    root.innerHTML = `<div class="card warn"><h2>Einmal einrichten 🔑</h2><p>Die Rechnungen liegen im privaten Daten-Speicher. Dafür braucht diese Seite den Zugangs-Schlüssel.</p><a class="btn" href="einstellungen.html">Jetzt einrichten</a></div>`;
    return;
  }
  root.innerHTML = '<div class="card">Lade Rechnungen …</div>';
  const LEER = () => ({ rechnungen: [], budgets: { lebensmittel: 500, suess_alkohol: 100 } });
  const fehlerHtml = e => `<div class="card bad"><h2>Das hat nicht geklappt</h2><p>${esc(e.message)}</p><a class="btn sec" href="einstellungen.html">Zu den Einstellungen</a><button class="sec" onclick="location.reload()">Nochmal versuchen</button></div>`;
  /* sofort mit dem letzten Stand von diesem Gerät zeichnen (falls vorhanden), frisch geladen wird parallel */
  const frisch = A.loadFile('finanzen.json').then(r => r.data);
  frisch.catch(() => {});
  const vorab = A.cachedFile('finanzen.json');
  let data;
  if (vorab) data = vorab;
  else {
    try { data = await frisch; }
    catch (e) {
      if (e.status === 404) { data = LEER(); }
      else {
        root.innerHTML = fehlerHtml(e);
        return;
      }
    }
  }
  const now = A.viennaNow();
  let recs, regel, erste, cur, months, th;
  const of = r => A.periodeVonRechnung(r, regel);
  function ableiten() {
    recs = (data.rechnungen || []).slice().sort((a, b) => (a.datum + (a.zeit || '')).localeCompare(b.datum + (b.zeit || '')));
    regel = A.periodeRegel(data);
    erste = regel.erste || A.PERIODE_ERSTE;
    cur = A.periodeVonDatum(now.date, regel);
    months = Array.from(new Set(recs.map(of).concat([cur]).filter(m => m >= erste))).sort();
    th = data.warnschwelle || 0.8;
  }
  ableiten();
  const q = new URLSearchParams(location.search);
  let mon = /^\d{4}-\d{2}$/.test(q.get('monat') || '') ? q.get('monat') : cur;
  if (mon < erste) mon = erste;

  function budgets(m) { return Object.assign({ lebensmittel: 500, suess_alkohol: 100 }, data.budgets || {}, (data.budgets_monat || {})[m] || {}); }
  const pct = (u, b) => b ? u / b * 100 : 0;
  const state = (u, b) => u >= b - 0.005 ? 'over' : u >= b * th ? 'tight' : 'ok';
  const pctTxt = p => Math.round(p).toLocaleString('de-AT') + ' %';
  const posMenge = x => x.einheit === 'kg' ? `${esc(x.menge)} × ${eur(x.einzelpreis)}/kg` : x.anzahl > 1 ? `${x.anzahl} × ${eur(x.einzelpreis)}` : '';

  function budgetCard(kat, used, b, m) {
    const p = pct(used, b), s = state(used, b);
    const left = b - used;
    const days = m === cur ? Math.max(0, A.diffDays(now.date, A.periodeEnde(m, regel)) + 1) : 0;
    const perDay = m === cur && left > 0 && days > 1 ? ` · ca. ${eur(left / days)} pro Tag für die restlichen ${days} Tage` : '';
    return `<div class="card budget fin-budget ${s === 'over' ? 'bad' : s === 'tight' ? 'warn' : ''}">
      <div class="fin-row"><h2>${kat === 'lebensmittel' ? '🥦 Lebensmittel' : '🍫 Süßes & Alkohol'}</h2><span class="badge ${s === 'over' ? 'bad' : s === 'tight' ? 'warn' : 'ok'}">${pctTxt(p)}</span></div>
      <p class="fin-big"><b>${eur(used)}</b> <span>von ${eur(b)}</span></p>
      <div class="bar fin-bar ${s}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p)}"><div style="width:${Math.min(100, p).toFixed(1)}%"></div></div>
      <p class="small">${left >= 0 ? `Noch ${eur(left)} übrig` : `${eur(-left)} über dem Budget`}${perDay}</p></div>`;
  }

  function itemTable(rows, withShop) {
    if (!rows.length) return '<p class="small">Noch nichts in diesem Zeitraum.</p>';
    return `<div class="fin-tw"><table class="fin-table"><thead><tr><th>Artikel</th>${withShop ? '<th>Wann · Wo</th>' : ''}<th>Betrag</th></tr></thead><tbody>` +
      rows.map(({ r, x }) => `<tr><td><b>${esc(x.name)}</b>${x.notiz ? `<small>${esc(x.notiz)}</small>` : ''}${posMenge(x) ? `<small>${posMenge(x)}</small>` : ''}</td>${withShop ? `<td class="nw">${A.dm(r.datum)} · ${esc(storeNameR(r))}</td>` : ''}<td class="num">${eur(x.betrag)}</td></tr>`).join('') +
      `</tbody><tfoot><tr><td${withShop ? ' colspan="2"' : ''}>Summe</td><td class="num">${eur(rows.reduce((s, o) => s + o.x.betrag, 0))}</td></tr></tfoot></table></div>`;
  }
  const storeName = k => ((data.laeden || {})[k] || {}).name || (STORES.find(s => s[0] === k) || [k, String(k).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())])[1];
  const storeNameR = r => r.laden_name || storeName(r.laden);

  function receiptHtml(r) {
    const s = { lebensmittel: 0, suess_alkohol: 0, unsicher: 0, unternehmungen: 0 };
    r.positionen.forEach(x => s[x.kategorie] = (s[x.kategorie] || 0) + x.betrag);
    const unt = s.unternehmungen > 0;
    const rows = r.positionen.map(x => `<tr><td><b>${esc(x.name)}</b>${posMenge(x) ? `<small>${posMenge(x)}</small>` : ''}${x.rabatt ? `<small class="rab">Rabatt ${eur(x.rabatt)} (statt ${eur(x.brutto)})</small>` : ''}${x.notiz ? `<small>${esc(x.notiz)}</small>` : ''}</td>
      <td><span class="kat ${KCLS[x.kategorie]}">${KAT[x.kategorie]}</span></td><td class="num">${eur(x.betrag)}</td></tr>`).join('');
    const split = Object.keys(s).filter(k => s[k]).map(k => `<span class="kat ${KCLS[k]}">${KAT[k]} ${eur(s[k])}</span>`).join(' ');
    const diff = r.summe_abweichung ? `<p class="small warn-ink">Achtung: Positionen weichen um ${eur(r.summe_abweichung)} von der Bon-Summe ab.</p>` : '';
    return `<details class="fin-rec"><summary><span><b>${A.wdShort(r.datum)} ${A.dmy(r.datum)}</b>${r.zeit ? ' · ' + esc(r.zeit) : ''}<small>${unt ? esc(storeNameR(r)) + ' · ' : ''}${r.positionen.length} Positionen${r.filiale ? ' · ' + esc(r.filiale) : ''}</small></span><b class="num">${eur(r.summe)}</b></summary>
      <div class="in"><div class="kats">${split}</div>${r.notiz ? `<p class="small">${esc(r.notiz)}</p>` : ''}${diff}
      <div class="fin-tw"><table class="fin-table"><thead><tr><th>Artikel</th><th>Kategorie</th><th>Betrag</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="2">Bon-Summe${r.zahlung ? ' (' + esc(r.zahlung) + ')' : ''}</td><td class="num">${eur(r.summe)}</td></tr></tfoot></table></div></div></details>`;
  }

  /* ---------- Sparen & Unternehmungen (ganz unten): zwei Ringe, fürs Handy gebaut ---------- */
  const NAMEN = { kami: 'Kami', conny: 'Conny' };
  function ring(segs, total, label) {
    const R = 54, C = 2 * Math.PI * R;
    let off = 0;
    const arcs = segs.filter(s => s.v > 0 && total > 0).map(s => {
      const len = Math.min(C, s.v / total * C);
      const el = `<circle class="ring-seg ${s.cls}" cx="70" cy="70" r="${R}" transform="rotate(-90 70 70)" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"></circle>`;
      off += len;
      return el;
    }).join('');
    return `<svg viewBox="0 0 140 140" class="fin-ring" role="img" aria-label="${esc(label)}"><circle class="ring-bg" cx="70" cy="70" r="${R}"></circle>${arcs}</svg>`;
  }
  const legendRow = (cls, text, val, extra) => `<li class="${extra || ''}"><span class="dot ${cls}"></span><span class="lg-t">${text}</span><b class="num">${val}</b></li>`;

  function sparHtml(m, untBons) {
    const sp = A.sparenUebersicht(data, m, cur);
    const z = sp.aktuell;
    if (!z) return '';
    const b = z.budget, used = z.ausgegeben, left = r2(b - used);
    const p = pct(used, b), s = state(used, b);
    const anteil = Object.keys(sp.anteil || {}).map(k => `${NAMEN[k] || esc(k)} ${eur(sp.anteil[k])}`).join(' + ');
    const nextStart = A.dmy(A.periodeStart(A.addMon(m, 1), regel));
    const labelM = A.periodeLabel(m, regel).split(' (')[0];
    /* Grafik 1: Sparen */
    const nMon = sp.monate.length;
    const segs = [
      { v: sp.startbestand, cls: 'sg-start' },
      { v: sp.gespart, cls: 'sg-spar' },
      { v: sp.uebertrag, cls: 'sg-uebertrag' },
      { v: sp.vorgemerkt, cls: 'sg-vorgemerkt' }];
    const ringTotal = r2(sp.stand + sp.vorgemerkt);
    let cum = sp.startbestand;
    const rowsM = sp.monate.map(x => { cum = r2(cum + x.sparen + x.uebertrag); return `<tr><td><b>${esc(A.periodeLabel(x.monat, regel).split(' (')[0])}</b><small>${A.periodeSpanne(x.monat, regel)}</small></td><td class="num">+${eur(x.sparen)}</td><td class="num">${x.abgeschlossen ? (x.uebertrag > 0 ? '+' + eur(x.uebertrag) : eur(0)) : (x.vorgemerkt > 0 ? '<span class="fin-vor">(+' + eur(x.vorgemerkt) + ')</span>' : eur(0))}</td><td class="num"><b>${eur(cum)}</b></td></tr>`; }).join('');
    const spar = `<section class="card fin-spar" id="fin-sparen" aria-labelledby="h-sparen">
      <div class="fin-row"><h2 id="h-sparen">🐷 Sparen</h2><span class="badge ok">${nMon} Monat${nMon === 1 ? '' : 'e'}</span></div>
      <p class="fin-big"><b>${eur(sp.stand)}</b> <span>gespart</span></p>
      <div class="fin-ringwrap">${ring(segs, ringTotal, 'Sparstand ' + eur(sp.stand))}<div class="fin-ringc"><b>${eur(sp.stand)}</b><small>Stand ${esc(labelM)}</small></div></div>
      <ul class="fin-legend">
        ${sp.startbestand > 0 ? legendRow('sg-start', 'Startbestand', eur(sp.startbestand)) : ''}
        ${legendRow('sg-spar', `Monatlich zurückgelegt (${nMon} × ${eur(z.sparen)})`, eur(sp.gespart))}
        ${legendRow('sg-uebertrag', 'Übertrag aus Unternehmungen', (sp.uebertrag > 0 ? '+' : '') + eur(sp.uebertrag))}
        ${sp.vorgemerkt > 0 ? legendRow('sg-vorgemerkt', `Vorgemerkt: Rest dieses Monats (kommt am ${nextStart})`, '(+' + eur(sp.vorgemerkt) + ')', 'vor') : ''}
      </ul>
      <p class="small">Jeden Monat legen wir zusammen ${eur(z.sparen)} auf die Seite (${anteil}). Das Restgeld aus Unternehmungen kommt am Monatswechsel automatisch dazu.</p>
      <details class="fin-rec fin-mon"><summary><span><b>Monat für Monat</b><small>Sparstand je Budgetmonat</small></span></summary>
        <div class="in"><div class="fin-tw"><table class="fin-table"><thead><tr><th>Monat</th><th>Gespart</th><th>Übertrag</th><th>Stand</th></tr></thead><tbody>${rowsM}</tbody></table></div>
        <p class="small">Übertrag in Klammern: noch nicht abgeschlossen, kommt erst beim nächsten Monatswechsel dazu.</p></div></details>
    </section>`;
    /* Grafik 2: Unternehmungen */
    const usedCls = s === 'over' ? 'ug-over' : s === 'tight' ? 'ug-tight' : 'ug-ok';
    const usegs = [{ v: Math.min(used, b), cls: usedCls }];
    const leftTxt = left >= 0 ? eur(left) : '−' + eur(-left);
    const uebTxt = z.abgeschlossen
      ? (z.uebertrag > 0 ? `✓ Rest von <b>${eur(z.uebertrag)}</b> ist am ${nextStart} ins Sparen gewandert.` : `Kein Rest übrig, daher nichts ins Sparen gewandert.`)
      : (z.rest > 0 ? `Was bis zum ${A.dmy(A.periodeEnde(m, regel))} übrig bleibt (aktuell <b>${eur(z.rest)}</b>), wandert am <b>${nextStart}</b> automatisch ins Sparen.` : `Budget aufgebraucht – am ${nextStart} wandert diesmal nichts ins Sparen (Mehrausgaben werden nicht vom Sparen abgezogen).`);
    const list = untBons.length ? untBons.slice().reverse().map(receiptHtml).join('') : '<p class="small">Noch keine Unternehmung in diesem Zeitraum.</p>';
    const unt = `<section class="card fin-unt ${s === 'over' ? 'bad' : s === 'tight' ? 'warn' : ''}" id="fin-unternehmungen" aria-labelledby="h-unt">
      <div class="fin-row"><h2 id="h-unt">🎟️ Unternehmungen</h2><span class="badge ${s === 'over' ? 'bad' : s === 'tight' ? 'warn' : 'ok'}">${pctTxt(p)}</span></div>
      <p class="fin-big"><b>${eur(used)}</b> <span>von ${eur(b)}</span></p>
      <div class="fin-ringwrap">${ring(usegs, b, 'Unternehmungen ' + eur(used) + ' von ' + eur(b))}<div class="fin-ringc"><b class="${s === 'over' ? 'bad-t' : ''}">${leftTxt}</b><small>${left >= 0 ? 'noch übrig' : 'drüber'}</small></div></div>
      <ul class="fin-legend">${legendRow(usedCls, 'Ausgegeben', eur(used))}${legendRow('ug-rest', left >= 0 ? 'Noch übrig' : 'Über dem Budget', leftTxt)}</ul>
      <p class="small">${eur(b)} im Monat für Spielepark, Museum &amp; Co. (${anteil}). Läuft extra und ist <b>nicht</b> in Lebensmitteln oder Süßes &amp; Alkohol enthalten.</p>
      <p class="small fin-uebertrag">${uebTxt}</p>
      <a class="btn fin-upload" href="einkaufsliste.html#bon-unternehmung">🎟️ Unternehmung hochladen</a>
      <h3 class="fin-subh">Einträge ${esc(labelM)} (${untBons.length})</h3>${list}
    </section>`;
    return `<h2 class="fin-h" id="fin-sparen-h">Sparen &amp; Unternehmungen</h2><div class="fin-sparwrap">${spar}${unt}</div>`;
  }

  function render() {
    const mr = recs.filter(r => of(r) === mon);
    const b = budgets(mon);
    const tot = { lebensmittel: 0, suess_alkohol: 0, unsicher: 0, unternehmungen: 0 };
    const byKat = { lebensmittel: [], suess_alkohol: [], unsicher: [], unternehmungen: [] };
    mr.forEach(r => r.positionen.forEach(x => { tot[x.kategorie] = r2((tot[x.kategorie] || 0) + x.betrag); (byKat[x.kategorie] || (byKat[x.kategorie] = [])).push({ r, x }); }));
    /* Unternehmungen werden extra verrechnet (eigenes Budget ganz unten) und zählen nicht zu den Einkäufen */
    const grand = r2(mr.reduce((s, r) => s + r.summe, 0) - tot.unternehmungen);
    const einkaufsBons = mr.filter(r => r.positionen.some(x => x.kategorie !== 'unternehmungen'));
    const untBons = mr.filter(r => r.positionen.some(x => x.kategorie === 'unternehmungen'));
    const check = r2(tot.lebensmittel + tot.suess_alkohol + tot.unsicher);

    const i = months.indexOf(mon);
    const prev = i > 0 ? months[i - 1] : A.addMon(mon, -1), next = i >= 0 && i < months.length - 1 ? months[i + 1] : A.addMon(mon, 1);
    const sw = `<div class="card fin-switch"><button class="sec" data-m="${prev}" aria-label="Vormonat" ${prev < erste ? 'disabled' : ''}>‹</button><div><b>${A.periodeLabel(mon, regel).split(' (')[0]}</b><small>${A.periodeSpanne(mon, regel)} · ${mr.length} Rechnung${mr.length === 1 ? '' : 'en'}</small></div><button class="sec" data-m="${next}" aria-label="Nächster Monat" ${next > cur || next < erste ? 'disabled' : ''}>›</button></div>`;

    const warns = [];
    [['lebensmittel', 'Lebensmittel'], ['suess_alkohol', 'Süßes & Alkohol']].forEach(([k, l]) => {
      const s = state(tot[k], b[k]);
      if (s === 'over') warns.push(`<div class="card bad fin-alert">⚠️ <b>${l}: Budget überschritten!</b> ${eur(tot[k])} von ${eur(b[k])} (${pctTxt(pct(tot[k], b[k]))}).</div>`);
      else if (s === 'tight') warns.push(`<div class="card warn fin-alert">⚠️ <b>${l} wird knapp:</b> ${pctTxt(pct(tot[k], b[k]))} verbraucht, nur noch ${eur(b[k] - tot[k])} übrig.</div>`);
    });

    const overview = `<div class="card ok sumbox fin-sum"><div><small>Gesamt ausgegeben</small><b>${eur(grand)}</b></div><div><small>Lebensmittel</small><b>${eur(tot.lebensmittel)}</b></div><div><small>Süßes & Alkohol</small><b>${eur(tot.suess_alkohol)}</b></div><div><small>Unsicher</small><b>${eur(tot.unsicher)}</b></div></div>
      <p class="small fin-check">${mr.length ? `Kontrolle: ${eur(tot.lebensmittel)} + ${eur(tot.suess_alkohol)} + ${eur(tot.unsicher)} = ${eur(check)} ${Math.abs(check - grand) < 0.01 ? '✓ passt genau zu den Bons' : '≠ ' + eur(grand) + ' (Bon-Summen) – bitte prüfen'}${tot.unternehmungen ? ' · Unternehmungen ' + eur(tot.unternehmungen) + ' sind extra verrechnet (siehe ganz unten)' : ''}` : 'In diesem Zeitraum ist noch keine Rechnung eingetragen.'}</p>`;

    const shops = STORES.concat(Array.from(new Set(einkaufsBons.map(r => r.laden))).filter(k => !STORES.some(s => s[0] === k)).map(k => [k, storeName(k)])).map(([k, name]) => {
      const rs = einkaufsBons.filter(r => r.laden === k);
      const st = { lebensmittel: 0, suess_alkohol: 0, unsicher: 0 };
      rs.forEach(r => r.positionen.forEach(x => { if (x.kategorie in st) st[x.kategorie] += x.betrag; }));
      const sum = rs.reduce((s, r) => s + r.positionen.filter(x => x.kategorie !== 'unternehmungen').reduce((a, x) => a + x.betrag, 0), 0);
      return `<section class="card fin-store"><div class="fin-row"><h2>🛒 ${esc(name)}</h2><b class="fin-store-sum">${eur(sum)}</b></div>
        ${rs.length ? `<div class="fin-split"><div><small>Lebensmittel</small><b>${eur(st.lebensmittel)}</b></div><div><small>Süßes & Alk.</small><b>${eur(st.suess_alkohol)}</b></div><div><small>Unsicher</small><b>${eur(st.unsicher)}</b></div></div>
        <p class="small">${rs.length} Einkauf${rs.length === 1 ? '' : 'e'} · zum Aufklappen antippen</p>${rs.slice().reverse().map(receiptHtml).join('')}` : '<p class="small">Noch keine Rechnung in diesem Zeitraum.</p>'}</section>`;
    }).join('');

    root.innerHTML = sw + warns.join('') + overview +
      `<div class="fin-budgets">${budgetCard('lebensmittel', tot.lebensmittel, b.lebensmittel, mon)}${budgetCard('suess_alkohol', tot.suess_alkohol, b.suess_alkohol, mon)}</div>
      <h2 class="fin-h">Pro Laden</h2><div class="fin-stores">${shops}</div>
      <div class="fin-lists"><section class="card fin-list"><div class="fin-row"><h2>🍫 Süßes & Alkohol</h2><b>${eur(tot.suess_alkohol)} / ${eur(b.suess_alkohol)}</b></div>
        <p class="small">Süßigkeiten, Chips, Schokolade, Knabbereien, Energy- und Softdrinks, Alkohol. Läuft über die extra 100 € und ist <b>nicht</b> in den Lebensmitteln enthalten.</p>${itemTable(byKat.suess_alkohol, true)}</section>
      <section class="card fin-list"><div class="fin-row"><h2>❔ Unsicher / Nicht-Lebensmittel</h2><b>${eur(tot.unsicher)}</b></div>
        <p class="small">Sachen, die keine Lebensmittel sind oder nicht klar zuordenbar (Tragetasche, Pfand, Drogerie, Haushalt). Zählt zu keinem der beiden Budgets – eigene Aufstellung.</p>${itemTable(byKat.unsicher, true)}</section></div>
      <details class="card fin-rec fin-all"><summary><span><b>🥦 Alle Lebensmittel-Positionen</b><small>${byKat.lebensmittel.length} Positionen</small></span><b class="num">${eur(tot.lebensmittel)}</b></summary><div class="in">${itemTable(byKat.lebensmittel, true)}</div></details>
      <p class="small">Budgets: ${eur(b.lebensmittel)} Lebensmittel + ${eur(b.suess_alkohol)} Süßes & Alkohol je Budgetmonat. Der Monat beginnt am 27. des Vormonats, fällt der 27. auf ein Wochenende, am folgenden Montag. Warnung ab ${Math.round(th * 100)} %. Rabatte sind bei den Artikeln schon abgezogen.${data.updated ? ' Stand: ' + new Date(data.updated).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'short', timeStyle: 'short' }) + '.' : ''}</p>${sparHtml(mon, untBons)}`;
    root.querySelectorAll('.fin-switch button').forEach(bt => bt.addEventListener('click', () => {
      if (bt.disabled) return;
      mon = bt.dataset.m;
      if (mon < erste) mon = erste;
      history.replaceState(null, '', mon === cur ? 'finanzen.html' : 'finanzen.html?monat=' + mon); render();
    }));
  }
  sub.textContent = 'Lebensmittel-Ausgaben pro Budgetmonat – jeder Euro nachvollziehbar.';
  render();
  if (vorab) {
    /* frischer Stand: nur neu zeichnen, wenn sich etwas geändert hat */
    let neu;
    try { neu = await frisch; }
    catch (e) {
      if (e.status === 404) neu = LEER();
      else { root.insertAdjacentHTML('afterbegin', fehlerHtml(e)); return; }
    }
    if (JSON.stringify(neu) === JSON.stringify(data)) return;
    data = neu; ableiten();
    if (mon < erste) mon = erste;
    render();
  }
})();
