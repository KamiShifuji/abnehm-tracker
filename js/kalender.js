/* Familienkalender: Monats- und Listenansicht, Termine anlegen/ändern/löschen, wöchentliche Wiederholung, „In Erinnerungen speichern“.
   Daten: kalender.json im privaten Daten-Repo (über den Token, wie alle anderen privaten Daten). */
(async function () {
  const A = App; A.nav('kalender');
  const $ = id => document.getElementById(id);
  const root = $('root'), sheet = $('sheet'), sheetBg = $('sheet-bg');
  const esc = A.esc, P = Fam.PEOPLE, WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const now = A.viennaNow();
  const qd = new URLSearchParams(location.search).get('datum');
  let sel = /^\d{4}-\d{2}-\d{2}$/.test(qd || '') ? qd : now.date;
  let month = sel.slice(0, 7);
  let view = 'monat';
  const shown = new Set(Object.keys(P));
  let data = Fam.emptyCal(), source = 'none', loadErr = null;
  const canEdit = () => !!A.getToken();

  root.innerHTML = '<div class="card">Lade Termine …</div>';
  /* Termine und Heimadresse parallel laden; gibt es schon einen Stand auf diesem Gerät, sofort damit zeichnen */
  const calP = Fam.loadCal();
  const heimP = A.getToken() ? A.loadFile('einstellungen.json').then(r => (r.data.heim || {}).adresse || null, () => null) : Promise.resolve(null);
  calP.catch(() => {});
  const vorabCal = A.cachedFile(Fam.CAL_PATH), vorabEin = A.cachedFile('einstellungen.json');
  const vorab = !!(vorabCal && vorabEin);
  if (vorab) { data = vorabCal; if (!data.termine) data.termine = []; source = 'cache'; }
  else {
    try { const r = await calP; data = r.data; source = r.source; loadErr = r.error || null; }
    catch (e) { loadErr = e; }
  }

  const monthStart = m => m + '-01';
  const monthEnd = m => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)); return d.toISOString().slice(0, 10); };
  const addMonth = (m, n) => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return `${y}-${String(mo + 1).padStart(2, '0')}`; };
  const occIn = (from, to) => Fam.expand(data.termine, from, to).filter(o => shown.has(o.t.wer || 'familie'));
  const col = t => (P[t.wer] || P.familie).color;

  /* Personen-Filter */
  function drawWho() {
    $('who').innerHTML = Object.entries(P).map(([k, p]) => `<button type="button" class="who-chip ${shown.has(k) ? 'on' : ''}${p.split ? ' split' : ''}" data-who="${k}" style="--c:${p.color}${p.color2 ? ';--c2:' + p.color2 : ''}" aria-pressed="${shown.has(k)}"><i${p.split ? ' class="split"' : ''}></i>${p.name}</button>`).join('');
  }
  $('who').addEventListener('click', e => {
    const b = e.target.closest('[data-who]'); if (!b) return;
    const k = b.dataset.who;
    if (shown.has(k) && shown.size > 1) shown.delete(k); else shown.add(k);
    drawWho(); render();
  });
  document.querySelectorAll('input[name=v]').forEach(r => r.addEventListener('change', () => { view = r.value; render(); }));

  /* Fahrzeit + Google-Maps-Link (für jeden Termin mit Ort, in beiden Profilen).
     Conny/Luca/Familie: Öffis ab zuhause (Workflow). Kami & Conny: Auto ab zuhause (OSRM).
     Kamis eigene Termine: Auto ab aktuellem Standort (nur im Profil Kami, Geolocation + OSRM im Browser;
     Standort wird nie gespeichert). Fallback ohne Standort: gespeicherte Zeit ab zuhause.
     Heimadresse nur aus einstellungen.json im privaten Daten-Repo, nie im öffentlichen Code. */
  let heim = null;
  if (vorab) heim = (vorabEin.heim || {}).adresse || null;
  else heim = await heimP;
  const ORT_ALIASE = [
    { re: /\bams\b.*city\s*gate|\bams\b.*citygate|\bcity\s*gate\b.*\bams\b|\bcitygate\b.*\bams\b|\bams\b.*wagramer/i, adr: 'Wagramer Straße 224c, 1220 Wien' },
    { re: /\bmrs\.?\s*sporty\b/i, adr: 'Bergengasse 3, 1220 Wien' },
  ];
  const zielTxt = ort => {
    const raw = String(ort);
    const al = ORT_ALIASE.find(a => a.re.test(raw));
    if (al) return al.adr;
    let s = raw.replace(/\s*\([^)]*\)/g, '').replace(/^[\s,]+|[\s,]+$/g, '');
    if (!/wien/i.test(s) && !/\b1\d\d0\b/.test(s)) s += ', Wien';
    return s;
  };
  const istKamiTermin = t => t.wer === 'kami';
  const istBeideAuto = t => t.wer === 'kami_conny';
  const istAuto = t => (t.fahrt && t.fahrt.modus) ? t.fahrt.modus === 'auto' : (istKamiTermin(t) || istBeideAuto(t));
  const mapsUrl = (ort, t) => {
    const auto = istAuto(t), abStandort = istKamiTermin(t);
    return 'https://www.google.com/maps/dir/?api=1' + (!abStandort && heim ? '&origin=' + encodeURIComponent(heim) : '') + '&destination=' + encodeURIComponent(zielTxt(ort)) + '&travelmode=' + (auto ? 'driving' : 'transit');
  };
  const hm = s => String(s || '').replace(/^0(\d)/, '$1');
  const POS_TTL = 3 * 60 * 1000;
  const standort = { status: 'idle', pos: null, at: 0, min: {}, err: null };
  let liveQueue = [];
  function liveMoeglich() { return !!(A.profile() && A.profile().id === 'kami' && navigator.geolocation); }
  function homeAutoLine(f, o, suffix) {
    const los = f && f.datum === o.date && f.losfahren ? ` · losfahren <b>${esc(hm(f.losfahren))}</b>` : '';
    return `<span>🚗 ca. ${+f.min} min mit dem Auto${suffix}${los}</span>`;
  }
  function fahrtBereit(f, t, auto) {
    return f && f.ort === t.ort && f.start === t.start && (f.fehler || f.min != null) && (!f.modus || f.modus === (auto ? 'auto' : 'oeffi'));
  }
  let wartet = false;
  function fahrtHtml(o) {
    const t = o.t, f = t.fahrt, auto = istAuto(t);
    let line = '';
    const startMin = t.start ? (+t.start.slice(0, 2)) * 60 + (+t.start.slice(3, 5)) : 0;
    const kommend = o.date > now.date || (o.date === now.date && startMin > A.viennaNow().minutes);
    if (!t.ganztags && t.start && kommend) {
      if (istKamiTermin(t) && liveMoeglich()) {
        const k = zielTxt(t.ort);
        const live = standort.min[k];
        if (typeof live === 'number') line = `<span>🚗 ca. ${live} min mit dem Auto ab deinem Standort</span>`;
        else if (live === 'fail' || standort.status === 'denied' || standort.err === 'denied' || standort.status === 'error') {
          line = fahrtBereit(f, t, true) && !f.fehler ? homeAutoLine(f, o, ' ab zuhause') : (standort.status === 'denied' || standort.err === 'denied' ? '<span class="fz-err">🚗 Standort nicht erlaubt – Fahrzeit ab zuhause nicht verfügbar</span>' : '<span class="fz-err">🚗 Fahrzeit ab Standort nicht ermittelt</span>');
        } else {
          line = '<span class="fz-wait">⏳ Fahrzeit ab deinem Standort wird ermittelt …</span>';
          liveQueue.push({ t, key: k });
        }
      } else if (!fahrtBereit(f, t, auto)) { line = '<span class="fz-wait">⏳ Fahrzeit wird berechnet …</span>'; wartet = true; }
      else if (f.fehler) line = `<span class="fz-err">${auto ? '🚗' : '🚋'} Fahrzeit nicht gefunden – Ort genauer angeben?</span>`;
      else if (istKamiTermin(t)) line = homeAutoLine(f, o, ' ab zuhause');
      else if (auto) line = homeAutoLine(f, o, '');
      else {
        const lin = (f.linien || []).length ? ` (${esc(f.linien.join(', '))})` : '';
        line = `<span>🚋 ca. ${+f.min} min mit Öffis${lin}${f.datum === o.date ? ` · losfahren <b>${esc(hm(f.losfahren))}</b>, Abfahrt ${esc(hm(f.ab))}` : ''}</span>`;
      }
    }
    return `<div class="occ-fahrt">${line}<a class="maps-btn" href="${esc(mapsUrl(t.ort, t))}" target="_blank" rel="noopener">🗺️ In Google Maps öffnen</a></div>`;
  }

  async function geocodeZiel(ort) {
    const q = encodeURIComponent(zielTxt(ort));
    const r = await fetch('https://photon.komoot.io/api/?limit=3&lang=de&bbox=16.182,48.118,16.577,48.323&q=' + q);
    const d = await r.json();
    const inWien = (lat, lon) => lat >= 48.118 && lat <= 48.323 && lon >= 16.182 && lon <= 16.577;
    const f = (d.features || []).find(x => {
      const c = x.geometry && x.geometry.coordinates;
      return c && inWien(c[1], c[0]);
    });
    if (!f) return null;
    const c = f.geometry.coordinates;
    return { lon: c[0], lat: c[1] };
  }
  async function osrmMin(pos, t) {
    let lat = t.fahrt && t.fahrt.ziel_lat, lon = t.fahrt && t.fahrt.ziel_lon;
    if (lat == null || lon == null) {
      const g = await geocodeZiel(t.ort);
      if (!g) return null;
      lat = g.lat; lon = g.lon;
    }
    const r = await fetch('https://router.project-osrm.org/route/v1/driving/' + pos.lon + ',' + pos.lat + ';' + lon + ',' + lat + '?overview=false');
    const d = await r.json();
    if (d.code !== 'Ok' || !d.routes || !d.routes[0]) return null;
    return Math.max(1, Math.round(d.routes[0].duration / 60));
  }
  function getPos() {
    if (standort.pos && Date.now() - standort.at < POS_TTL) return Promise.resolve(standort.pos);
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        reject,
        { enableHighAccuracy: false, timeout: 10000, maximumAge: POS_TTL }
      );
    });
  }
  async function holeStandortRouten() {
    if (!liveQueue.length || !liveMoeglich() || standort.status === 'pending' || standort.status === 'denied' || standort.status === 'error') return;
    const jobs = liveQueue.slice();
    standort.status = 'pending';
    try {
      const pos = await getPos();
      standort.pos = pos;
      standort.at = Date.now();
      standort.err = null;
      for (const j of jobs) {
        if (typeof standort.min[j.key] === 'number') continue;
        const m = await osrmMin(pos, j.t);
        if (m != null) standort.min[j.key] = m; else standort.min[j.key] = 'fail';
      }
      standort.status = 'ready';
    } catch (e) {
      standort.status = (e && e.code === 1) ? 'denied' : 'error';
      standort.err = standort.status;
    }
    if (!document.querySelector('.sheet:not([hidden])')) render();
  }

  function occRow(o) {
    const t = o.t, p = P[t.wer] || P.familie;
    const split = p.split ? ' is-split' : '';
    const btn = `<button type="button" class="occ${split}" data-id="${esc(t.id)}" data-d="${o.date}" style="--c:${p.color}">
      <span class="occ-time">${t.ganztags ? 'ganztägig' : esc(t.start || '')}${!t.ganztags && t.ende ? `<small>bis ${esc(t.ende)}</small>` : ''}</span>
      <span class="occ-tx"><b>${esc(t.titel)}${t.wiederholung ? ' <span class="rep" title="wiederholt sich">↻</span>' : ''}</b>
      <small><span class="who-dot${p.split ? ' split' : ''}" style="background:${Fam.whoBg(p)}"></span>${esc(p.name)}${t.ort ? ' · ' + esc(t.ort) : ''}</small></span></button>`;
    return t.ort ? `<div class="occ-wrap${split}" style="--c:${p.color}">${btn}${fahrtHtml(o)}</div>` : btn;
  }
  /* Solange eine Fahrzeit noch berechnet wird: alle 45 s (max. 5×) frisch laden */
  let nachlade = 0;
  function nachladen() {
    if (!wartet || nachlade >= 5 || !A.getToken()) return;
    nachlade++;
    setTimeout(async () => {
      try { const r = await Fam.loadCal(); if (r.source === 'remote' && !document.querySelector('.sheet:not([hidden])')) { data = r.data; render(); } } catch (e) {}
    }, 45000);
  }

  function render() {
    const notes = [];
    if (!canEdit()) notes.push(`<div class="card warn"><b>Nur ansehen</b><p class="small" style="margin:.3rem 0 0">Zum Eintragen braucht dieses Gerät einmalig den Zugangs-Schlüssel. <a href="einstellungen.html">Jetzt einrichten</a></p></div>`);
    else if (loadErr) notes.push(`<div class="card bad"><b>Termine konnten nicht frisch geladen werden</b><p class="small" style="margin:.3rem 0 0">${esc(loadErr.message)}${source === 'cache' ? ' Angezeigt wird der zuletzt gespeicherte Stand.' : ''}</p></div>`);
    wartet = false;
    liveQueue = [];
    if (view === 'monat') root.innerHTML = notes.join('') + monthHtml();
    else root.innerHTML = notes.join('') + listHtml();
    nachladen();
    holeStandortRouten();
  }

  function monthHtml() {
    const ms = monthStart(month), me = monthEnd(month);
    const gs = A.weekStart(ms), ge = A.addDays(A.weekStart(me), 6);
    const occ = occIn(gs, ge);
    const byDay = {};
    occ.forEach(o => (byDay[o.date] = byDay[o.date] || []).push(o));
    let cells = '';
    for (let d = gs; d <= ge; d = A.addDays(d, 1)) {
      const list = byDay[d] || [];
      const cls = [d.slice(0, 7) !== month ? 'out' : '', d === now.date ? 'today' : '', d === sel ? 'sel' : '', A.dow(d) >= 5 ? 'we' : ''].join(' ');
      const dots = list.slice(0, 4).map(o => { const p = P[o.t.wer] || P.familie; return `<i class="${p.split ? 'split' : ''}" style="background:${Fam.whoBg(p)}"></i>`; }).join('') + (list.length > 4 ? '<em>+</em>' : '');
      const mini = list.slice(0, 3).map(o => { const p = P[o.t.wer] || P.familie; return `<span class="mini${p.split ? ' split' : ''}" style="--c:${p.color}">${o.t.ganztags ? '' : esc(o.t.start || '') + ' '}${esc(o.t.titel)}</span>`; }).join('') + (list.length > 3 ? `<span class="mini more">+${list.length - 3} weitere</span>` : '');
      cells += `<button type="button" class="cal-cell ${cls}" data-d="${d}" aria-label="${esc(Fam.dayLabel(d, now.date))}${list.length ? ', ' + list.length + ' Termin' + (list.length > 1 ? 'e' : '') : ''}"><span class="num">${+d.slice(8, 10)}</span><span class="dots">${dots}</span><span class="minis">${mini}</span></button>`;
    }
    const dayList = byDay[sel] || occIn(sel, sel);
    return `<div class="card cal-card"><div class="cal-nav"><button type="button" class="sec" data-m="-1" aria-label="Vormonat">‹</button>
      <div><b>${Fam.MON[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}</b></div>
      <button type="button" class="sec" data-m="1" aria-label="Nächster Monat">›</button><button type="button" class="sec today-btn" data-today>Heute</button></div>
      <div class="cal-grid">${WD.map(w => `<span class="cal-h">${w}</span>`).join('')}${cells}</div></div>
      <section class="card day-panel"><div class="fin-row"><h2>${esc(Fam.dayLabel(sel, now.date))}${sel === now.date || sel === A.addDays(now.date, 1) ? ' · ' + A.dmy(sel) : ''}</h2></div>
      ${dayList.length ? `<div class="occ-list">${dayList.map(occRow).join('')}</div>` : '<p class="small">Keine Termine an diesem Tag.</p>'}
      ${canEdit() ? `<button type="button" class="sec add-day" data-add="${sel}">＋ Termin am ${A.dm(sel)} eintragen</button>` : ''}</section>`;
  }

  function listHtml() {
    const from = month === now.date.slice(0, 7) ? now.date : monthStart(month);
    const to = A.addDays(from, 59);
    const occ = occIn(from, to);
    let last = '', html = '';
    occ.forEach(o => {
      if (o.date !== last) { html += `${last ? '</div>' : ''}<h3 class="list-day ${o.date === now.date ? 'today' : ''}">${esc(Fam.dayLabel(o.date, now.date))}<span>${A.dmy(o.date)}</span></h3><div class="occ-list">`; last = o.date; }
      html += occRow(o);
    });
    if (last) html += '</div>';
    return `<div class="card cal-card"><div class="cal-nav"><button type="button" class="sec" data-m="-1" aria-label="Vormonat">‹</button>
      <div><b>ab ${A.dmy(from)}</b><small>nächste 60 Tage</small></div><button type="button" class="sec" data-m="1" aria-label="Nächster Monat">›</button><button type="button" class="sec today-btn" data-today>Heute</button></div></div>
      <section class="card">${html || '<p class="small">Keine Termine in diesem Zeitraum.</p>'}</section>`;
  }

  root.addEventListener('click', e => {
    const m = e.target.closest('[data-m]');
    if (m) { month = addMonth(month, +m.dataset.m); if (sel.slice(0, 7) !== month) sel = month === now.date.slice(0, 7) ? now.date : monthStart(month); render(); return; }
    if (e.target.closest('[data-today]')) { sel = now.date; month = sel.slice(0, 7); render(); return; }
    const o = e.target.closest('.occ');
    if (o) { const t = data.termine.find(x => x.id === o.dataset.id); if (t) openForm(t, o.dataset.d); return; }
    const c = e.target.closest('.cal-cell');
    if (c) {
      const d = c.dataset.d;
      if (d === sel && canEdit() && !occIn(d, d).length) { openForm(null, d); return; }
      sel = d; if (d.slice(0, 7) !== month) month = d.slice(0, 7);
      render();
      const dp = document.querySelector('.day-panel'); if (dp && matchMedia('(max-width: 759px)').matches) dp.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    const a = e.target.closest('[data-add]');
    if (a) openForm(null, a.dataset.add);
  });
  $('add').addEventListener('click', () => {
    if (!canEdit()) { location.href = 'einstellungen.html'; return; }
    openForm(null, sel);
  });

  /* ---------- Formular (Bottom-Sheet) ---------- */
  /* Wiederkehrende Einkäufe (Serie + „Einkauf“ im Titel) bekommen standardmäßig keine Erinnerung.
     Gleiche Regel wie .github/scripts/kalender_erinnerung.py im Daten-Repo. */
  const istEinkaufsSerie = (titel, rep) => !!rep && /einkauf/i.test(titel || '');
  /* Vorlauf der Discord-Erinnerung in Minuten (Feld erinnerung_min), null = keine. */
  const VORLAUF = [[60, '1 Stunde vorher'], [120, '2 Stunden vorher'], [180, '3 Stunden vorher'], [1440, '1 Tag vorher'], [0, 'Keine Erinnerung']];
  const vorlaufTxt = m => ({ 60: '1 Stunde', 120: '2 Stunden', 180: '3 Stunden', 1440: '1 Tag' }[m] || m + ' Minuten');
  const vorlaufOf = t => {
    if (t && 'erinnerung_min' in t) return t.erinnerung_min > 0 ? t.erinnerung_min : 0;
    if (t && t.erinnerung === false) return 0;
    return (t && istEinkaufsSerie(t.titel, t.wiederholung)) ? 0 : 120;
  };
  function remindTxt(t, min, wer, titel) {
    const vonId = t ? (t.von || t.erstellt_von) : (A.profile() ? A.profile().id : null);
    const who = vonId && P[vonId] ? P[vonId].name : null;
    if (min === undefined) min = vorlaufOf(t);
    if (wer === undefined) wer = t ? t.wer : null;
    if (!min) return '🔕 Keine Discord-Erinnerung für diesen Termin.';
    const beide = wer === 'luca' || wer === 'familie' || wer === 'kami_conny' || /luca/i.test(titel !== undefined ? titel : ((t && t.titel) || ''));
    const ziel = (wer === 'kami' || wer === 'conny') && P[wer] ? P[wer].name : who;   // für wen der Termin ist
    const an = beide ? 'Kami und Conny bekommen' : (ziel ? `${esc(ziel)} bekommt` : 'Du bekommst');
    return (t && who ? `Eingetragen von ${esc(who)}. ` : '') + `🔔 ${an} ${vorlaufTxt(min)} vor Beginn eine Erinnerung in Discord (nicht bei ganztägigen Terminen).`;
  }
  let editing = null, occDate = null;
  function openForm(t, date) {
    editing = t; occDate = date;
    const v = t || { titel: '', datum: date, ganztags: false, start: '', ende: '', wer: (A.profile() && P[A.profile().id]) ? A.profile().id : 'familie', ort: '', notiz: '', wiederholung: null };
    const w = v.wiederholung || { typ: 'nie', tage: [A.dow(v.datum)], bis: '' };
    const ro = !canEdit();
    const zeigeKamiErinnerung = !ro && !!(A.profile() && A.profile().id === 'conny');
    sheet.innerHTML = `<div class="sheet-head"><button type="button" class="sheet-x" data-close aria-label="Schließen">✕</button><h2 id="sheet-title">${t ? (ro ? 'Termin' : 'Termin bearbeiten') : 'Neuer Termin'}</h2><span></span></div>
      <form id="tf" novalidate>
        <label for="f-titel">Titel</label><input type="text" id="f-titel" value="${esc(v.titel)}" placeholder="z. B. Kinderarzt" maxlength="80" ${ro ? 'disabled' : ''} required>
        <label>Für wen?</label><div class="who-pick">${Object.entries(P).map(([k, p]) => `<input type="radio" name="wer" id="w-${k}" value="${k}" ${v.wer === k ? 'checked' : ''} ${ro ? 'disabled' : ''}><label for="w-${k}" class="${p.split ? 'split' : ''}" style="--c:${p.color}${p.color2 ? ';--c2:' + p.color2 : ''}"><i${p.split ? ' class="split"' : ''}></i>${p.name}</label>`).join('')}</div>
        <p class="small" id="wer-hint"></p>
        <label for="f-datum">Datum</label><input type="date" id="f-datum" value="${esc(v.datum)}" ${ro ? 'disabled' : ''}>
        <label class="switch"><input type="checkbox" id="f-ganz" ${v.ganztags ? 'checked' : ''} ${ro ? 'disabled' : ''}><span>Ganztägig</span></label>
        <div class="time-row" id="times" ${v.ganztags ? 'hidden' : ''}><div><label for="f-start">Beginn</label><input type="time" id="f-start" value="${esc(v.start || '')}" ${ro ? 'disabled' : ''}></div>
          <div><label for="f-ende">Ende</label><input type="time" id="f-ende" value="${esc(v.ende || '')}" ${ro ? 'disabled' : ''}></div></div>
        <label for="f-rep">Wiederholen</label><select id="f-rep" ${ro ? 'disabled' : ''}><option value="nie" ${w.typ !== 'woechentlich' ? 'selected' : ''}>Nie</option><option value="woechentlich" ${w.typ === 'woechentlich' ? 'selected' : ''}>Jede Woche</option></select>
        <div id="rep-box" ${w.typ === 'woechentlich' ? '' : 'hidden'}><div class="wd-pick">${WD.map((d, i) => `<input type="checkbox" id="wd-${i}" value="${i}" ${w.tage.includes(i) ? 'checked' : ''} ${ro ? 'disabled' : ''}><label for="wd-${i}">${d}</label>`).join('')}</div>
          <label for="f-bis">Bis (optional)</label><input type="date" id="f-bis" value="${esc(w.bis || '')}" ${ro ? 'disabled' : ''}>
          ${t && t.wiederholung ? '<p class="small">Änderungen gelten für die ganze Serie.</p>' : ''}</div>
        <label for="f-ort">Ort (optional)</label><input type="text" id="f-ort" value="${esc(v.ort || '')}" maxlength="120" ${ro ? 'disabled' : ''}>
        <label for="f-notiz">Notiz (optional)</label><textarea id="f-notiz" rows="2" maxlength="500" ${ro ? 'disabled' : ''}>${esc(v.notiz || '')}</textarea>
        <label for="f-erinn">Erinnerung in Discord</label><select id="f-erinn" ${ro ? 'disabled' : ''}>${VORLAUF.map(([m, l]) => `<option value="${m}" ${vorlaufOf(t) === m ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <p class="small cal-remind" id="f-remind">${remindTxt(t)}</p>
        ${zeigeKamiErinnerung ? (t && t.kami_erinnerung_id
          ? `<p class="small" id="f-kami-info">🔔 Erinnerung für Kami ist angelegt.</p>`
          : `<label class="switch"><input type="checkbox" id="f-kami-erinn"><span>🔔 Erinnerung für Kami anlegen</span></label>
             <p class="small">Legt beim Speichern eine Erinnerung in Kamis Merkzettel an – mit Titel, Datum, Uhrzeit und Notiz des Termins.</p>`) : ''}
        <div id="f-msg" class="msg"></div>
        ${ro ? '' : `<button type="submit" id="f-save">Speichern</button>`}
        ${t ? `<button type="button" class="sec" id="f-erinnerung">🔔 In Erinnerungen speichern</button>` : ''}
        ${t && !ro ? (t.wiederholung ? `<button type="button" class="danger" id="f-del-one">Nur am ${A.dm(occDate)} löschen</button><button type="button" class="danger sec-danger" id="f-del-all">Ganze Serie löschen</button>` : `<button type="button" class="danger" id="f-del">Termin löschen</button>`) : ''}
        <button type="button" class="sec" data-close>Abbrechen</button>
      </form>`;
    sheet.hidden = false; sheetBg.hidden = false; document.body.classList.add('sheet-open');
    requestAnimationFrame(() => sheet.classList.add('open'));
    const f = $('tf');
    $('f-ganz').addEventListener('change', () => { $('times').hidden = $('f-ganz').checked; });
    $('f-rep').addEventListener('change', () => { $('rep-box').hidden = $('f-rep').value !== 'woechentlich'; autoErinn(); });
    /* Erinnerung-Schalter: Standard folgt Titel/Wiederholung, bis man ihn selbst umlegt */
    let erinnAngefasst = !!(t && ('erinnerung_min' in t || typeof t.erinnerung === 'boolean'));
    const werNow = () => { const r = f.querySelector('[name=wer]:checked'); return r ? r.value : null; };
    const showWerHint = () => {
      const el = $('wer-hint'); if (!el) return;
      const w = werNow();
      el.textContent = w === 'kami' ? '🚗 Auto ab deinem aktuellen Standort. Maps startet bei dir (kein Losfahr-Ping, der Standort bleibt nur auf dem Handy).'
        : w === 'kami_conny' ? '🚗 Auto ab zuhause. Erinnerung und Losfahr-Ping gehen an Kami und Conny.'
        : w === 'conny' ? '🚋 Öffis ab zuhause. Erinnerung nur an Conny.'
        : (w === 'luca' || w === 'familie') ? '🚋 Öffis ab zuhause. Erinnerung an Kami und Conny (außer wiederkehrende Einkäufe).'
        : '';
    };
    const showRemind = () => { $('f-remind').innerHTML = remindTxt(t, +$('f-erinn').value, werNow(), $('f-titel').value); showWerHint(); };
    function autoErinn() { if (!erinnAngefasst && !ro) $('f-erinn').value = istEinkaufsSerie($('f-titel').value, $('f-rep').value === 'woechentlich') ? '0' : '120'; showRemind(); }
    $('f-erinn').addEventListener('change', () => { erinnAngefasst = true; showRemind(); });
    $('f-titel').addEventListener('input', autoErinn);
    showRemind();
    f.querySelectorAll('[name=wer]').forEach(r => r.addEventListener('change', showRemind));
    $('f-datum').addEventListener('change', () => {
      if ($('f-rep').value === 'woechentlich' && !WD.some((_, i) => $('wd-' + i).checked)) $('wd-' + A.dow($('f-datum').value)).checked = true;
    });
    sheet.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeForm));
    if ($('f-erinnerung')) $('f-erinnerung').addEventListener('click', () => { location.href = Fam.erinnerungLink(t, occDate || t.datum); });
    if ($('f-del')) $('f-del').addEventListener('click', () => { if (confirm(`„${t.titel}“ wirklich löschen?`)) persist(d => { d.termine = d.termine.filter(x => x.id !== t.id); }, 'Termin gelöscht'); });
    if ($('f-del-one')) $('f-del-one').addEventListener('click', () => persist(d => { const x = d.termine.find(y => y.id === t.id); if (x) { x.ausnahmen = Array.from(new Set((x.ausnahmen || []).concat([occDate]))).sort(); x.geaendert = new Date().toISOString(); } }, `Am ${A.dm(occDate)} entfernt`));
    if ($('f-del-all')) $('f-del-all').addEventListener('click', () => { if (confirm(`Ganze Serie „${t.titel}“ löschen?`)) persist(d => { d.termine = d.termine.filter(x => x.id !== t.id); }, 'Serie gelöscht'); });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const msg = (txt) => { const m = $('f-msg'); m.className = 'msg show err'; m.textContent = txt; };
      const titel = $('f-titel').value.trim(), datum = $('f-datum').value, ganz = $('f-ganz').checked;
      const start = $('f-start').value, ende = $('f-ende').value;
      if (!titel) return msg('Bitte einen Titel eingeben.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) return msg('Bitte ein Datum wählen.');
      if (!ganz && !start) return msg('Bitte eine Beginn-Zeit eingeben oder „Ganztägig“ wählen.');
      if (!ganz && ende && ende <= start) return msg('Das Ende muss nach dem Beginn liegen.');
      let wied = null;
      if ($('f-rep').value === 'woechentlich') {
        const tage = WD.map((_, i) => i).filter(i => $('wd-' + i).checked);
        if (!tage.length) return msg('Bitte mindestens einen Wochentag für die Wiederholung wählen.');
        const bis = $('f-bis').value;
        if (bis && bis < datum) return msg('„Bis“ darf nicht vor dem Datum liegen.');
        wied = { typ: 'woechentlich', tage, ...(bis ? { bis } : {}) };
      }
      const obj = { titel, datum, ganztags: ganz, start: ganz ? null : start, ende: ganz ? null : (ende || null), wer: f.querySelector('[name=wer]:checked').value,
        ort: $('f-ort').value.trim() || null, notiz: $('f-notiz').value.trim() || null, wiederholung: wied, erinnerung_min: (+$('f-erinn').value) || null };
      const stamp = new Date().toISOString();
      const kamiErinn = !!($('f-kami-erinn') && $('f-kami-erinn').checked);
      const terminId = editing ? editing.id : Fam.newId();
      const schonDa = !!(editing && editing.kami_erinnerung_id);
      nachSpeichern = null;
      if (kamiErinn && !schonDa) {
        const tDaten = Object.assign({}, obj);
        nachSpeichern = async () => {
          const r = await Fam.legeKamiErinnerungAn(tDaten, occDate && editing && editing.wiederholung ? occDate : tDaten.datum, terminId);
          try {
            data = await Fam.saveCal(d => { const x = d.termine.find(y => y.id === terminId); if (x) x.kami_erinnerung_id = r.id; }, 'Kalender: Erinnerung für Kami verknüpft');
          } catch (e) { /* Verknüpfung fehlt dann; die Notiz selbst trägt kalender_id, Dubletten werden darüber verhindert */ }
          return r.gemeldet ? ' · Erinnerung für Kami angelegt 🔔' : ' · Erinnerung für Kami angelegt 🔔';
        };
      }
      if (editing) {
        const id = editing.id;
        persist(d => { const x = d.termine.find(y => y.id === id); if (x) { delete x.erinnerung; } if (x) Object.assign(x, obj, { geaendert: stamp, geaendert_von: A.profile() ? A.profile().id : null }); else d.termine.push(Object.assign({ id, erstellt: stamp }, obj)); }, 'Gespeichert ✓', obj.datum);
      } else {
        const id = terminId;
        const me = A.profile() ? A.profile().id : null;
        /* von = wer den Termin angelegt hat (PIN-Profil). Gepingt wird die Person aus „wer“ (Kami/Conny), bei Luca/Familie beide. */
        persist(d => { d.termine.push(Object.assign({ id, erstellt: stamp, erstellt_von: me, von: me }, obj, { ausnahmen: [] })); }, 'Termin eingetragen ✓', obj.datum);
      }
    });
    if (!t && !ro) setTimeout(() => $('f-titel').focus(), 250);
  }
  function closeForm() {
    sheet.classList.remove('open'); document.body.classList.remove('sheet-open');
    setTimeout(() => { sheet.hidden = true; sheetBg.hidden = true; sheet.innerHTML = ''; }, 180);
  }
  sheetBg.addEventListener('click', closeForm);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeForm(); });

  let nachSpeichern = null;
  async function persist(mutator, okText, goDate) {
    const btns = sheet.querySelectorAll('button'); btns.forEach(b => b.disabled = true);
    const m = $('f-msg'); if (m) { m.className = 'msg show info'; m.textContent = 'Speichere …'; }
    try {
      data = await Fam.saveCal(mutator, 'Kalender: ' + okText.replace(' ✓', ''));
      loadErr = null;
      if (goDate) { sel = goDate; month = goDate.slice(0, 7); }
      let extra = '';
      if (nachSpeichern) {
        try { extra = await nachSpeichern() || ''; }
        catch (e) { extra = ' – Erinnerung für Kami konnte nicht angelegt werden'; }
        nachSpeichern = null;
      }
      closeForm(); render(); toast(okText + extra);
    } catch (e) {
      nachSpeichern = null;
      btns.forEach(b => b.disabled = false);
      if (m) { m.className = 'msg show err'; m.textContent = e.message; }
    }
  }
  function toast(t) {
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = t;
    document.body.appendChild(el); setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2200);
  }

  drawWho(); render();
  if (vorab) {
    /* frischer Stand: nur neu zeichnen, wenn sich etwas geändert hat und gerade kein Formular offen ist */
    const vorher = JSON.stringify([data, heim]), d0 = data;
    let r = null, err = null;
    try { r = await calP; } catch (e) { err = e; }
    const h = await heimP;
    if (data !== d0) return;   // inzwischen gespeichert/neu geladen: der Stand ist schon frischer
    if (r) { data = r.data; source = r.source; loadErr = r.error || null; } else loadErr = err;
    heim = h;
    if ((loadErr || JSON.stringify([data, heim]) !== vorher) && !document.querySelector('.sheet:not([hidden])')) render();
  }
})();
