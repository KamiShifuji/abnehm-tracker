/* Familien-App: Kalender-Daten (kalender.json im privaten Daten-Repo), Wiederholungen, .ics-Export und Hinweise.
   Keine Termine in diesem Code – alles wird mit dem Token aus dem privaten Repo geladen. */
(function () {
  'use strict';
  const A = window.App;
  const CAL_PATH = 'kalender.json', CAL_CACHE = 'familie_kalender_v1';
  const PEOPLE = {
    conny: { name: 'Conny', color: '#FF6FA8' },
    kami: { name: 'Kami', color: '#0A84FF' },
    kami_conny: { name: 'Kami & Conny', color: '#FF6FA8', color2: '#0A84FF', split: true },
    luca: { name: 'Luca', color: '#FF9F0A' },
    familie: { name: 'Familie', color: '#10B981' }
  };
  const whoBg = p => (p && p.split) ? 'linear-gradient(90deg,#FF6FA8 50%,#0A84FF 50%)' : (p || PEOPLE.familie).color;
  const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const MON = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const emptyCal = () => ({ version: 1, timezone: 'Europe/Vienna', termine: [] });

  function readCache() { try { const r = localStorage.getItem(CAL_CACHE); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function writeCache(d) { try { localStorage.setItem(CAL_CACHE, JSON.stringify(d)); } catch (e) {} }
  async function loadCal() {
    const cached = readCache();
    if (!A.getToken()) return { data: cached || emptyCal(), source: cached ? 'cache' : 'none' };
    try {
      const { data } = await A.loadFile(CAL_PATH);
      if (!data.termine) data.termine = [];
      writeCache(data);
      return { data, source: 'remote' };
    } catch (e) {
      if (e.status === 404) return { data: emptyCal(), source: 'new' };
      if (cached) return { data: cached, source: 'cache', error: e };
      throw e;
    }
  }
  async function saveCal(mutator, message) {
    const data = await A.updateFile(CAL_PATH, d => { if (!d.termine) d.termine = []; mutator(d); d.termine.sort((a, b) => (a.datum + (a.start || '')).localeCompare(b.datum + (b.start || ''))); }, message || 'Kalender aktualisiert', emptyCal);
    writeCache(data);
    return data;
  }
  const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* Termine (inkl. wöchentlicher Wiederholung) im Zeitraum [from, to] als einzelne Vorkommen */
  function expand(termine, from, to) {
    const out = [];
    (termine || []).forEach(t => {
      const w = t.wiederholung;
      const add = d => {
        if ((t.ausnahmen || []).includes(d)) return;
        out.push({ t, date: d, key: t.id + '@' + d });
      };
      if (w && w.typ === 'woechentlich' && (w.tage || []).length) {
        let d = t.datum > from ? t.datum : from;
        const end = w.bis && w.bis < to ? w.bis : to;
        for (; d <= end; d = A.addDays(d, 1)) if (d >= t.datum && w.tage.includes(A.dow(d))) add(d);
      } else if (t.datum >= from && t.datum <= to) add(t.datum);
    });
    return out.sort((a, b) => (a.date + (a.t.ganztags ? '00:00' : a.t.start || '')).localeCompare(b.date + (b.t.ganztags ? '00:00' : b.t.start || '')));
  }
  const timeTxt = t => t.ganztags ? 'ganztägig' : (t.start || '') + (t.ende ? '–' + t.ende : '');
  const dayLabel = (d, today) => {
    if (d === today) return 'Heute';
    if (d === A.addDays(today, 1)) return 'Morgen';
    return WD_LONG[A.dow(d)] + ', ' + (+d.slice(8, 10)) + '. ' + MON[+d.slice(5, 7) - 1];
  };
  const repeatTxt = w => w && w.typ === 'woechentlich' ? 'jede Woche ' + w.tage.slice().sort().map(i => A.CFG && ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][i]).join(', ') + (w.bis ? ' bis ' + A.dmy(w.bis) : '') : '';

  /* ---------- .ics ---------- */
  const VTZ = ['BEGIN:VTIMEZONE', 'TZID:Europe/Vienna', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD', 'END:VTIMEZONE'];
  const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const fold = l => { const o = []; while (l.length > 74) { o.push(l.slice(0, 74)); l = ' ' + l.slice(74); } o.push(l); return o.join('\r\n'); };
  function ics(t) {
    const d = t.datum.replace(/-/g, '');
    const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Familie//Kalender//DE', 'CALSCALE:GREGORIAN', ...VTZ, 'BEGIN:VEVENT',
      `UID:${t.id}@familie-kalender`, `DTSTAMP:${stamp}`];
    if (t.ganztags) { L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${A.addDays(t.datum, 1).replace(/-/g, '')}`); }
    else {
      L.push(`DTSTART;TZID=Europe/Vienna:${d}T${(t.start || '00:00').replace(':', '')}00`);
      const endDay = t.ende && t.ende <= (t.start || '') ? A.addDays(t.datum, 1) : t.datum;
      L.push(`DTEND;TZID=Europe/Vienna:${endDay.replace(/-/g, '')}T${(t.ende || t.start || '00:00').replace(':', '')}00`);
    }
    L.push('SUMMARY:' + icsEsc(t.titel + ' (' + (PEOPLE[t.wer] || PEOPLE.familie).name + ')'));
    if (t.ort) L.push('LOCATION:' + icsEsc(t.ort));
    if (t.notiz) L.push('DESCRIPTION:' + icsEsc(t.notiz));
    const w = t.wiederholung;
    if (w && w.typ === 'woechentlich' && w.tage.length) {
      L.push('RRULE:FREQ=WEEKLY;BYDAY=' + w.tage.slice().sort().map(i => BYDAY[i]).join(',') + (w.bis ? ';UNTIL=' + w.bis.replace(/-/g, '') + 'T225959Z' : ''));
      (t.ausnahmen || []).forEach(x => L.push(t.ganztags ? `EXDATE;VALUE=DATE:${x.replace(/-/g, '')}` : `EXDATE;TZID=Europe/Vienna:${x.replace(/-/g, '')}T${(t.start || '00:00').replace(':', '')}00`));
    }
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(t.titel), 'TRIGGER:-PT' + (t.ganztags ? '720' : '60') + 'M', 'END:VALARM');
    L.push('END:VEVENT', 'END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }
  function downloadIcs(t) {
    const blob = new Blob([ics(t)], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (t.titel || 'termin').replace(/[^\wäöüÄÖÜß -]+/g, '').trim().replace(/\s+/g, '-') + '.ics';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------- Hinweise (Benachrichtigungen-Seite und Badges) ---------- */
  function finStatus(fin, now) {
    if (!fin || !fin.rechnungen) return null;
    const regel = A.periodeRegel(fin);
    const mon = A.periodeVonDatum(now.date, regel);
    let le = 0, su = 0;
    fin.rechnungen.filter(r => A.periodeVonRechnung(r, regel) === mon).forEach(r => r.positionen.forEach(x => {
      if (x.kategorie === 'lebensmittel') le += x.betrag; else if (x.kategorie === 'suess_alkohol') su += x.betrag;
    }));
    const b = Object.assign({ lebensmittel: 500, suess_alkohol: 100 }, fin.budgets || {}, (fin.budgets_monat || {})[mon] || {});
    return { mon, label: A.periodeLabel(mon, regel), span: A.periodeSpanne(mon, regel), le: Math.round(le * 100) / 100, su: Math.round(su * 100) / 100, bl: b.lebensmittel, bs: b.suess_alkohol, th: fin.warnschwelle || 0.8 };
  }
  const eur = n => n.toFixed(2).replace('.', ',') + ' €';
  /* Ein Vorkommen ist vorbei, wenn in Europe/Vienna die Endzeit (sonst die Startzeit)
     bzw. bei ganztägigen Terminen der Kalendertag vorbei ist. Übernacht-Termine (Ende <= Start) enden am Folgetag. */
  const hm = s => { const m = A.parseTime(s); return isFinite(m) ? m : 0; };
  function occEnde(o) {
    const t = o.t || o;
    if (t.ganztags) return { date: A.addDays(o.date, 1), minutes: 0 };
    const start = hm(t.start);
    if (t.ende) {
      const ende = hm(t.ende);
      return { date: ende <= start ? A.addDays(o.date, 1) : o.date, minutes: ende };
    }
    return { date: o.date, minutes: start };
  }
  function occVorbei(o, now) {
    const e = occEnde(o), t = o.t || o;
    const after = (!t.ganztags && !t.ende) ? (now.minutes > e.minutes) : (now.minutes >= e.minutes);
    return e.date < now.date || (e.date === now.date && after);
  }
  function setAppBadge(n) {
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (!nav) return;
      if (n > 0 && nav.setAppBadge) nav.setAppBadge(n).catch(() => {});
      else if (nav.clearAppBadge) nav.clearAppBadge().catch(() => {});
      else if (nav.setAppBadge) nav.setAppBadge(0).catch(() => {});
    } catch (e) {}
  }
  function setMitteilungenBadge(n) {
    if (A.setTabBadge) A.setTabBadge('mitteilungen', n);
    setAppBadge(n);
  }
  /* Badges ohne Neuladen nachziehen: jede Minute und wenn die Seite wieder sichtbar wird. */
  function watchNotes(getOpts, onUpdate) {
    const tick = () => {
      const base = typeof getOpts === 'function' ? getOpts() : (getOpts || {});
      const n = notes(Object.assign({}, base, { now: A.viennaNow() }));
      setMitteilungenBadge(n.count);
      if (onUpdate) onUpdate(n);
    };
    tick();
    const iv = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) tick(); }, 60 * 1000);   // im Hintergrund nicht rechnen; beim Zurückkommen zieht onVis nach
    const onVis = () => { if (typeof document === 'undefined' || document.visibilityState === 'visible') tick(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    if (typeof window !== 'undefined') window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(iv);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      if (typeof window !== 'undefined') window.removeEventListener('pageshow', tick);
    };
  }
  /* liefert {alerts:[{level, icon, title, text, href}], termine:[occ], count, todayCount} */
  function notes(o) {
    const now = o.now, alerts = [];
    if (o.weights) {
      ['morgens', 'abends'].forEach(s => {
        if (!A.find(o.weights, now.date, s) && A.isDue(now.date, s, now))
          alerts.push({ level: 'bad', icon: 'scale', title: `${A.CFG.slots[s].label}-Gewicht fehlt`, text: `Fällig seit ${A.CFG.slots[s].time} Uhr – kurz auf die Waage und eintragen.`, href: 'heute.html' });
      });
    }
    /* Tages-Check-in-Hinweise stehen seit 30.11.2026 nur noch auf dem Startbildschirm (Banner + Ring), nicht hier. */
    const f = finStatus(o.fin, now);
    if (f) {
      [['le', 'bl', 'Lebensmittel'], ['su', 'bs', 'Süßes & Alkohol']].forEach(([u, b, l]) => {
        const p = f[b] ? f[u] / f[b] : 0;
        if (p >= 1) alerts.push({ level: 'bad', icon: 'euro', title: `${l}: Budget überschritten`, text: `${eur(f[u])} von ${eur(f[b])} (${Math.round(p * 100)} %).`, href: 'finanzen.html' });
        else if (p >= f.th) alerts.push({ level: 'warn', icon: 'euro', title: `${l}: Budget wird knapp`, text: `${Math.round(p * 100)} % verbraucht, noch ${eur(f[b] - f[u])} übrig.`, href: 'finanzen.html' });
      });
    }
    /* ab gestern, damit über Nacht noch laufende Termine mitgezählt werden */
    const raw = o.cal ? expand(o.cal.termine, A.addDays(now.date, -1), A.addDays(now.date, o.days || 7)) : [];
    const termine = raw.filter(x => !occVorbei(x, now) && (x.date >= now.date || occEnde(x).date >= now.date));
    const todayCount = termine.filter(x => x.date <= now.date).length;
    return { alerts, termine, fin: f, count: alerts.length + todayCount, todayCount };
  }

  window.Fam = { PEOPLE, whoBg, WD_LONG, MON, CAL_PATH, emptyCal, loadCal, saveCal, newId, expand, timeTxt, dayLabel, repeatTxt, ics, downloadIcs, finStatus, notes, eur, occEnde, occVorbei, setMitteilungenBadge, watchNotes };
})();
