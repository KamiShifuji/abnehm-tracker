/* Einkaufsliste: liest data/einkaufsliste.json (gleiche Datei nutzt post_shopping.py).
   Häkchen: sofort lokal (localStorage, je Listen-Stand) und mit Token ins private einkauf_status.json (alle Geräte). */
(async function () {
  const A = App; A.nav('einkauf');
  const root = document.getElementById('root'), sub = document.getElementById('sub');
  const esc = A.esc;
  const eur = n => n.toFixed(2).replace('.', ',') + ' €';
  let data;
  if (A.getToken()) A.loadFile('einkauf_status.json').catch(() => {});   // „schon gekauft“ parallel zur Liste vorladen
  /* Liste: letzter Stand von diesem Gerät sofort, frisch vom Server parallel (data/einkaufsliste.json, ohne HTTP-Cache) */
  const LIST_CACHE = 'abnehm_einkaufsliste_v1';
  const listeP = fetch('data/einkaufsliste.json?t=' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
  listeP.catch(() => {});
  let listeVorab = null;
  try { const c = localStorage.getItem(LIST_CACHE); if (c) { data = JSON.parse(c); listeVorab = c; } } catch (e) { data = null; listeVorab = null; }
  if (!listeVorab) {
    try {
      const txt = await listeP;
      data = JSON.parse(txt);
      try { localStorage.setItem(LIST_CACHE, txt); } catch (e) {}
    } catch (e) {
      sub.textContent = '';
      root.innerHTML = `<div class="card bad"><h2>Die Liste konnte nicht geladen werden</h2><p>${esc(e.message)}</p><button onclick="location.reload()">Nochmal versuchen</button></div>`;
      return;
    }
  }
  /* ---------- Häkchen: sofort lokal, dann (verzögert) ins private Daten-Repo ----------
     einkauf_status.json → listen[<stand>].haken[<id>] = { an: true|false, t: ISO-Zeit, von: profil }
     Pro Artikel gewinnt die neuere Änderung (auch Abhaken-Entfernen bleibt so gespeichert).
     listen[<stand>].items (vom Kassenbon, process_eingang.py) wird nie überschrieben. */
  const STATUS_PATH = 'einkauf_status.json';
  const stand = data.stand;
  const LKEY = 'abnehm_einkauf_v2:' + stand, OLDKEY = 'abnehm_einkauf_v1:' + stand;
  const hasToken = !!A.getToken();
  const me = A.profile ? A.profile() : null;
  let local = { haken: {}, dirty: {} };
  try { local = Object.assign(local, JSON.parse(localStorage.getItem(LKEY) || '{}') || {}); } catch (e) {}
  try { // alte, nur lokale Häkchen übernehmen
    const old = JSON.parse(localStorage.getItem(OLDKEY) || 'null');
    if (old && typeof old === 'object') {
      const t = new Date().toISOString();
      Object.keys(old).forEach(id => { if (old[id] && !local.haken[id]) { local.haken[id] = { an: true, t, von: me ? me.id : null }; local.dirty[id] = true; } });
      localStorage.removeItem(OLDKEY);
    }
  } catch (e) {}
  const saveLocal = () => { try { localStorage.setItem(LKEY, JSON.stringify(local)); } catch (e) {} };
  saveLocal();
  const newer = (a, b) => !b || (a && a.t > b.t);
  function mergeRemote(remoteHaken) { // Server-Stand einarbeiten, ungesendete lokale Änderungen behalten, wenn neuer
    Object.entries(remoteHaken || {}).forEach(([id, r]) => {
      const l = local.haken[id];
      if (!l || (newer(r, l) && !(local.dirty[id] && l.t >= r.t))) { local.haken[id] = r; if (local.dirty[id] && !newer(l, r)) delete local.dirty[id]; }
    });
    saveLocal();
  }
  let bonItems = {}, extras = [], zusatz = [], statusInfo = '', syncState = hasToken ? 'ok' : 'local';
  const emptyStatus = () => ({ version: 1, timezone: 'Europe/Vienna', listen: {} });
  function applyStatus(stat) {
    const lst = stat && stat.listen ? stat.listen[stand] : null;
    bonItems = (lst && lst.items) || {}; extras = (lst && lst.extras) || []; zusatz = (lst && lst.zusatz) || [];
    mergeRemote(lst && lst.haken);
    statusInfo = 'ok';
  }
  async function fetchRemote() {
    try {
      applyStatus((await A.loadFile(STATUS_PATH)).data);
    } catch (e) { if (e.status !== 404) statusInfo = 'err'; }
  }
  /* letzten Stand von diesem Gerät sofort zeigen, frischen Stand danach einarbeiten (nur neu zeichnen, wenn anders) */
  const vorab = hasToken ? A.cachedFile(STATUS_PATH) : null;
  const zustand = () => JSON.stringify([bonItems, extras, zusatz, local.haken, statusInfo]);
  if (vorab) {
    applyStatus(vorab);
    const vorher = zustand();
    fetchRemote().then(() => { if (zustand() !== vorher) rerender(); });
  } else if (hasToken) await fetchRemote();

  let timer = null, syncing = false, retryMs = 2000;
  function scheduleSync(ms) {
    if (!hasToken) return;
    clearTimeout(timer); timer = setTimeout(syncNow, ms == null ? 800 : ms);
  }
  async function syncNow() {
    if (!hasToken || syncing) return;
    const ids = Object.keys(local.dirty);
    if (!ids.length) return;
    syncing = true; setSync('saving');
    const sent = {}; ids.forEach(id => { sent[id] = local.haken[id]; });
    try {
      let remoteAfter = null;
      await A.updateFile(STATUS_PATH, d => {
        d.listen = d.listen || {};
        const lst = d.listen[stand] = d.listen[stand] || { items: {}, extras: [], zusatz: [] };
        lst.haken = lst.haken || {};
        Object.entries(sent).forEach(([id, h]) => { if (h && newer(h, lst.haken[id])) lst.haken[id] = h; });
        lst.haken_updated = new Date().toISOString();
        bonItems = lst.items || {}; extras = lst.extras || []; zusatz = lst.zusatz || [];
        remoteAfter = JSON.parse(JSON.stringify(lst.haken));
      }, `Einkaufsliste ${stand}: Häkchen (${me ? me.name : 'Gerät'})`, emptyStatus);
      ids.forEach(id => { if (local.haken[id] === sent[id] || (local.haken[id] && sent[id] && local.haken[id].t === sent[id].t)) delete local.dirty[id]; });
      mergeRemote(remoteAfter);
      retryMs = 2000; syncing = false; setSync('ok'); rerender();
      if (Object.keys(local.dirty).length) scheduleSync();
    } catch (e) {
      syncing = false; setSync('err', e.status === 0 ? 'offline' : '');
      if (e.status !== 401 && e.status !== 403) { scheduleSync(retryMs); retryMs = Math.min(retryMs * 2, 60000); }
    }
  }
  window.addEventListener('online', () => scheduleSync(0));
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') { if (Object.keys(local.dirty).length) syncNow(); return; }
    if (hasToken && !syncing) { await fetchRemote(); rerender(); scheduleSync(0); }
  });
  window.addEventListener('pagehide', () => { if (Object.keys(local.dirty).length) syncNow(); });
  function setSync(st, why) {
    syncState = st;
    const el = document.getElementById('sync-note');
    if (el) el.outerHTML = syncHtml(why);
  }
  function syncHtml(why) {
    const pend = Object.keys(local.dirty).length;
    if (syncState === 'local') return '<p id="sync-note" class="small sync-note warn">📱 Häkchen werden nur auf diesem Gerät gespeichert – nicht synchronisiert. Für alle Geräte unter <a href="einstellungen.html">Profil</a> den Zugangsschlüssel eintragen.</p>';
    if (syncState === 'saving') return '<p id="sync-note" class="small sync-note">⏳ Speichere Häkchen …</p>';
    if (syncState === 'err') return `<p id="sync-note" class="small sync-note warn">⚠️ ${pend} Häkchen nur auf diesem Gerät gespeichert${why === 'offline' ? ' (offline)' : ''} – wird automatisch nachgeholt.</p>`;
    return `<p id="sync-note" class="small sync-note ok">☁️ Häkchen sind auf allen Geräten gespeichert${pend ? ` (${pend} ausstehend)` : ''}.</p>`;
  }

  /* Effektiver Zustand: manuelles Häkchen (neueste Änderung) hat Vorrang, sonst Kassenbon */
  function tickOf(it) {
    const h = local.haken[it.id], b = bonItems[it.id];
    const bonDone = b && (b.status === 'gekauft' || b.status === 'ersetzt' || (b.status === 'teilweise' && (b.gekauft_anzahl || 0) >= it.anzahl));
    if (h) return { on: !!h.an, src: 'manuell', h, b: bonDone || (b && h.an) ? b : null };
    if (bonDone) return { on: true, src: 'bon', b };
    return { on: false, src: null, b: b && b.status === 'teilweise' ? b : null };
  }
  const shops = { billa: 'Billa', hofer: 'Hofer', spar: 'Spar' };
  const PEOPLE = { conny: 'Conny', kami: 'Kami' };
  const timeTxt = t => { try { return new Date(t).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', weekday: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
  let rerender = () => {};
  const lineSum = it => (it.anzahl || 0) * (it.einzelpreis || 0);
  const dmy = iso => { const [y, m, d] = iso.split('-'); return `${+d}.${+m}.${y}`; };
  /* Zusatz-Artikel (per Befehl in listen[<stand>].zusatz) in die bestehende Hofer-Liste einreihen, ohne eigene Karte. */
  const normGrp = s => String(s || '').trim().toLowerCase();
  function gruppeFuer(z, vorhandene) {
    const treffer = name => vorhandene.find(g => normGrp(g) === normGrp(name));
    if (z.gruppe) { const g = treffer(z.gruppe); if (g) return g; }
    if (/zucker/i.test(z.name || '')) { const g = treffer('Vorrat & Tiefkühl'); if (g) return g; }
    return null;
  }
  sub.textContent = `Einkauf: ${data.einkauf}`;

  /* Billa-/Spar-Preise (Bon oder geschätzt), Hinweis auf günstigeren Laden und Prospekt-Aktionen je Artikel */
  const LN = { billa: 'Billa', spar: 'Spar' };
  const kurz = iso => { const [, m, d] = iso.split('-'); return +d + '.' + +m + '.'; };
  function ladenHtml(it) {
    if (!it.preise) return '';
    const teile = ['billa', 'spar'].filter(k => it.preise[k]).map(k => {
      const p = it.preise[k], est = p.basis !== 'bon';
      const tip = est ? 'geschätzt (kein Bonpreis)' : 'Bonpreis' + (p.stand ? ' ' + p.stand : '') + (p.annahme ? ', ' + p.annahme : '') + (p.hinweis ? ', ' + p.hinweis : '');
      return '<span class="lp ' + (est ? 'est' : 'bon') + '" title="' + esc(tip) + '">' + LN[k] + ' ' + (est ? '≈ ' : '') + eur(p.eur) + (p.annahme ? '*' : '') + '</span>';
    }).join(' · ');
    const noten = ['billa', 'spar'].filter(k => it.preise[k] && it.preise[k].basis === 'bon' && (it.preise[k].annahme || it.preise[k].hinweis))
      .map(k => (it.preise[k].annahme ? '* ' : '') + LN[k] + ': ' + (it.preise[k].annahme || it.preise[k].hinweis)).join(' · ');
    let out = '<small class="laeden">' + teile + '</small>' + (noten ? '<small class="lp-note">' + esc(noten) + '</small>' : '');
    if (it.guenstiger) out += '<small class="cheap">💡 ' + esc(it.guenstiger.text) + '</small>';
    (it.aktionen || []).slice(0, 3).forEach(a => {
      out += '<small class="promo">🏷️ Aktion bei ' + esc(a.laden) + ': ' + esc(a.titel) + ' ' + eur(a.preis) + (a.nur_mit_karte ? ' (nur mit Karte)' : '') + ' · ' + kurz(a.von) + '–' + kurz(a.bis) +
        ' · <a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.quelle) + '</a></small>';
    });
    return out;
  }
  function summenHtml() {
    const ls = data.laeden_summen;
    if (!ls || !ls.hofer) return '';
    const base = ls.hofer.summe, n = ls.artikel;
    const zeile = (k, nm) => {
      const x = ls[k], d = x.summe - base;
      return '<div class="ls-row"><span><b>' + nm + '</b><small>' + x.bon + ' von ' + n + ' Artikeln mit Bonpreis, ' + x.schaetzung + ' geschätzt</small></span><span class="ls-sum">ca. ' + eur(x.summe) + '<small>' + (d >= 0 ? '+' : '−') + eur(Math.abs(d)) + ' zu Hofer</small></span></div>';
    };
    const akt = (data.aktionen_info && data.aktionen_info.artikel_mit_aktion) || [];
    return '<section class="card laeden-card"><h2>Was kostet dieser Einkauf wo?</h2>' +
      '<div class="ls-row base"><span><b>Hofer</b><small>Basis für Liste und Budget</small></span><span class="ls-sum">' + eur(base) + '</span></div>' +
      zeile('billa', 'Billa') + zeile('spar', 'Spar') +
      '<p class="small">Hofer bleibt der Plan. Billa/Spar: echter Bonpreis, wo schon einer verbucht ist, sonst grau mit „≈“ geschätzt (Hofer-Preis mal typischer Aufschlag). * = Packungsgröße oder Gewicht angenommen.' +
      (akt.length ? ' Aktionen aus den Prospekten stehen direkt beim Artikel.' : '') + '</p></section>';
  }

  function render() {
    const checked = {}; const ticks = {};
    data.stores.forEach(st => st.items.forEach(it => { const t = ticks[it.id] = tickOf(it); if (t.on) checked[it.id] = true; }));
    const zus = (zusatz || []).filter(z => z && z.id && z.name);
    zus.forEach(z => {
      const h = local.haken[z.id];
      ticks[z.id] = { on: !!(h && h.an), src: h ? 'manuell' : null, h: h || null, b: null };
      if (ticks[z.id].on) checked[z.id] = true;
    });

    function lineHtml(it) {
      const on = !!checked[it.id], tk = ticks[it.id] || {};
      if (it.zusatz) {
        const qty = it.menge ? `<small>${esc(it.menge)}</small>` : '';
        const src = on && tk.h ? `<small class="tick-src man">✓ manuell${tk.h.von && PEOPLE[tk.h.von] ? ' · ' + PEOPLE[tk.h.von] : ''}${tk.h.t ? ' · ' + esc(timeTxt(tk.h.t)) : ''}</small>` : '';
        return `<li class="${on ? 'done' : ''}"><label class="row"><input type="checkbox" data-id="${esc(it.id)}" ${on ? 'checked' : ''}>
              <span class="what"><b>${esc(it.name)}</b>${qty}${src}</span>
              <span class="price"></span></label></li>`;
      }
      const part = !on && tk.b && tk.b.status === 'teilweise' ? Math.max(0, it.anzahl - (tk.b.gekauft_anzahl || 0)) : 0;
      const qty = it.anzahl > 1 ? `${it.anzahl} × ${esc(it.menge)} à ${it.ca ? 'ca. ' : ''}${eur(it.einzelpreis)}` : esc(it.menge);
      let src = '';
      if (on && tk.src === 'bon') src = `<small class="tick-src bon">🧾 Bon${tk.b.laden ? ' ' + esc(shops[tk.b.laden] || tk.b.laden) : ''}${tk.b.datum ? ', ' + dmy(tk.b.datum) : ''}${tk.b.status === 'ersetzt' ? ' · ersetzt: ' + esc(tk.b.artikel || '') : ''}</small>`;
      else if (on) src = `<small class="tick-src man">✓ manuell${tk.h.von && PEOPLE[tk.h.von] ? ' · ' + PEOPLE[tk.h.von] : ''}${tk.h.t ? ' · ' + esc(timeTxt(tk.h.t)) : ''}</small>${tk.b ? `<small class="tick-src bon">🧾 Bon${tk.b.laden ? ' ' + esc(shops[tk.b.laden] || tk.b.laden) : ''}${tk.b.datum ? ', ' + dmy(tk.b.datum) : ''}${tk.b.artikel ? ' · ' + esc(tk.b.artikel) : ''}${tk.b.status === 'teilweise' ? ` · ${tk.b.gekauft_anzahl} von ${it.anzahl} laut Bon` : ''}</small>` : ''}`;
      else if (tk.src === 'manuell' && tk.b) src = '<small class="tick-src">Laut 🧾 Bon gekauft, Häkchen manuell entfernt</small>';
      else if (part) src = `<small class="tick-src bon">🧾 Bon: ${tk.b.gekauft_anzahl} von ${it.anzahl} gekauft – noch ${part} offen${tk.b.notiz ? ' · ' + esc(tk.b.notiz) : ''}</small>`;
      return `<li class="${on ? 'done' : ''}"><label class="row"><input type="checkbox" data-id="${esc(it.id)}" ${on ? 'checked' : ''}>
              <span class="what"><b>${esc(it.name)}</b>${part ? '<span class="tag-part">Rest</span>' : ''}<small>${qty}</small>${src}${it.hinweis ? `<small class="hint">${esc(it.hinweis)}</small>` : ''}${ladenHtml(it)}</span>
              <span class="price">${it.ca ? '<i>ca.</i> ' : ''}${eur(lineSum(it))}</span></label></li>`;
    }
    const hofer = data.stores.find(st => st.id === 'hofer') || data.stores[0];
    let allItems = 0, allDone = 0, grand = 0, left = 0, anyCa = false;
    const storeHtml = data.stores.map(st => {
      const groups = [];
      st.items.forEach(it => { let g = groups.find(x => x.name === it.gruppe); if (!g) groups.push(g = { name: it.gruppe, items: [] }); g.items.push(it); });
      const vorhandene = groups.map(g => g.name);
      const extra = (st === hofer) ? zus : [];
      const rest = [];
      extra.forEach(z => {
        const item = { id: z.id, name: z.name, menge: z.menge || '', zusatz: true };
        const gname = gruppeFuer(z, vorhandene);
        if (gname) groups.find(x => x.name === gname).items.push(item);
        else rest.push(item);
      });
      const total = st.items.reduce((s, it) => s + lineSum(it), 0);
      const n = st.items.length + extra.length;
      const done = st.items.filter(it => checked[it.id]).length + extra.filter(z => checked[z.id]).length;
      const leftSt = st.items.reduce((s, it) => s + (checked[it.id] ? 0 : lineSum(it)), 0);
      allItems += n; allDone += done; grand += total; left += leftSt;
      if (st.items.some(it => it.ca)) anyCa = true;
      const rows = groups.map(g => {
        const gs = g.items.reduce((s, it) => s + (it.zusatz ? 0 : lineSum(it)), 0);
        return `<h3 class="grp">${esc(g.name)} <span>${eur(gs)}</span></h3><ul class="shop">` + g.items.map(lineHtml).join('') + '</ul>';
      }).join('') + (rest.length ? `<ul class="shop">` + rest.map(lineHtml).join('') + '</ul>' : '');
      return `<section class="card store"><div class="store-head"><h2>${esc(st.emoji || '')} ${esc(st.name)}</h2><span class="badge ${done === n ? 'ok' : 'grey'}">${done}/${n} im Wagen</span></div>
        ${st.begruendung ? `<p class="small">${esc(st.begruendung)}</p>` : ''}${rows}
        <div class="total"><span>Summe ${esc(st.name)}</span><b>${eur(total)}</b></div></section>`;
    }).join('');
    const opt = (data.optional || []).length ? `<section class="card"><h2>Optional (nur 1 Rezept)</h2><ul class="plain">` +
      data.optional.map(o => `<li><b>${esc(o.name)}</b> <span class="small">· ${o.ca ? 'ca. ' : ''}${eur(o.preis)} · ${esc(o.hinweis)}</span></li>`).join('') + '</ul><p class="small">Nicht in der Summe enthalten.</p></section>' : '';
    const weg = (data.weggelassen || []).length ? `<details class="card tips weg-card" open><summary>🏠 Nicht kaufen – schon zu Hause oder weggelassen (${data.weggelassen.length})</summary><ul class="plain">` +
      data.weggelassen.map(w => `<li><b>${esc(w.name)}</b> <span class="small">· ${esc(w.grund || '')}</span></li>`).join('') + '</ul></details>' : '';
    const need = (data.bei_bedarf || []).length ? `<section class="card"><h2>Bei Bedarf (Vorrat prüfen)</h2><p class="small">Gewürze und Öl sollten zuhause sein – nicht in der Summe enthalten:</p><p>${data.bei_bedarf.map(esc).join(' · ')}</p></section>` : '';
    const src = `<section class="card small"><b>Preise:</b> Stand ${dmy(data.preise_stand || data.stand)}. „ca.“ = geschätzt oder aus älteren Preisen (Hofer, Herbst 2025) hochgerechnet. Aktionen und Preise in der Filiale können abweichen.<br>
      <b>Quellen:</b> ${(data.quellen || []).map(esc).join('; ')}.</section>`;
    const bw = data.budget_woche, bm = data.budget_monat;
    let budget = '';
    if (bw || bm) {
      const over = bw && grand > bw + 0.005;
      const pct = bw ? Math.min(100, grand / bw * 100) : 0;
      const delta = bw ? bw - grand : 0;
      const dtxt = over ? `${eur(Math.abs(delta))} über dem Wochenbudget` : `${eur(delta)} unter dem Wochenbudget`;
      const m4 = bm ? `4 Einkäufe wie diese Liste: ca. ${eur(grand * 4)} von ${eur(bm)}` : '';
      const m5 = bm ? `Bei 5 Einkäufen im Monat wären es ca. ${eur(grand * 5)} – dann Vorrat nutzen oder die Liste etwas kürzen.` : '';
      budget = `<div class="card ${over ? 'warn' : 'ok'} budget"><h2>Budget</h2>
        <p><b>Woche:</b> ${anyCa ? 'ca. ' : ''}${eur(grand)} von ${eur(bw)} · ${dtxt}</p><p class="small" style="margin:0">Die echten Ausgaben stehen unter <a href="finanzen.html">Finanzen</a>.</p>
        <div class="bar" aria-hidden="true"><div style="width:${pct.toFixed(1)}%"></div></div>
        ${m4 ? `<p class="small" style="margin:.6rem 0 0"><b>Monat:</b> Ziel ${eur(bm)}. ${m4}.</p>` : ''}
        ${m5 ? `<p class="small">${esc(m5)}</p>` : ''}</div>`;
    }
    const boughtHtml = extras.length ? `<details class="card tips bought-card"><summary>🧾 Zusätzlich gekauft (${extras.length})</summary>
      <p class="small">Laut Kassenbon gekauft, steht aber nicht auf der Liste. Preise siehe <a href="finanzen.html">Finanzen</a>.</p><ul class="plain">` +
      extras.map(x => `<li><span class="small">${esc(x.artikel)}${x.notiz ? ' · ' + esc(x.notiz) : ''}</span></li>`).join('') + '</ul></details>' : '';
    const statusNote = statusInfo === 'err' ? '<p class="small hint0">Hinweis: Der Stand „schon gekauft“ konnte nicht geladen werden, darum steht hier die ganze Liste.</p>' : '';
    root.innerHTML = `${statusNote}${syncHtml()}<div class="card ok sumbox"><div><small>Gesamt${anyCa ? ' (ca.)' : ''}</small><b>${eur(grand)}</b></div><div><small>Wochenbudget</small><b>${bw ? eur(bw) : '–'}</b></div><div><small>Noch offen</small><b>${eur(left)}</b></div><div><small>Im Wagen</small><b>${allDone}/${allItems}</b></div></div>
      ${budget}${summenHtml()}<p class="small hint0">${esc(data.hinweis || '')}${data.einkauf_hinweis ? ' ' + esc(data.einkauf_hinweis) : ''}</p>${storeHtml}${weg}${boughtHtml}${opt}${need}
      <button class="sec" id="reset" type="button">Alle Häkchen zurücksetzen</button>${src}`;
    root.querySelectorAll('input[type=checkbox]').forEach(cb => cb.addEventListener('change', () => {
      local.haken[cb.dataset.id] = { an: cb.checked, t: new Date().toISOString(), von: me ? me.id : null };
      local.dirty[cb.dataset.id] = true;
      saveLocal(); rerender(); scheduleSync();
    }));
    document.getElementById('reset').addEventListener('click', () => {
      if (!confirm('Alle Häkchen entfernen?')) return;
      const t = new Date().toISOString();
      Object.keys(checked).forEach(id => { local.haken[id] = { an: false, t, von: me ? me.id : null }; local.dirty[id] = true; });
      saveLocal(); rerender(); scheduleSync(0);
    });
  }
  rerender = () => { const y = window.scrollY; render(); window.scrollTo(0, y); };
  render();
  if (listeVorab) {
    listeP.then(txt => {
      if (txt === listeVorab) return;
      let neu; try { neu = JSON.parse(txt); } catch (e) { return; }
      let gemerkt = false;
      try { localStorage.setItem(LIST_CACHE, txt); gemerkt = localStorage.getItem(LIST_CACHE) === txt; } catch (e) {}
      if (neu.stand !== data.stand) { if (gemerkt) location.reload(); return; }   // neue Wochenliste: einmal frisch aufbauen (nie in Schleife)
      data = neu; sub.textContent = `Einkauf: ${data.einkauf}`; rerender();
    }, () => {});
  }
})();
