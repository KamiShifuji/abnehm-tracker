/* Abnehm-Tracker – gemeinsame Funktionen. Keine Daten und kein Token in diesem Code. */
(function () {
  'use strict';
  const CFG = {
    owner: 'KamiShifuji', repo: 'abnehm-tracker-daten', path: 'weights.json',
    tz: 'Europe/Vienna',
    slots: { morgens: { label: 'Morgens', time: '09:00', due: 9 * 60 }, abends: { label: 'Abends', time: '19:30', due: 19 * 60 + 30 } },
    tokenKey: 'abnehm_token_v1'
  };
  const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const SLOTS = ['morgens', 'abends'];
  const key = e => e.date + (e.slot === 'abends' ? '1' : '0');

  /* ---------- Token ---------- */
  const getToken = () => { try { return localStorage.getItem(CFG.tokenKey) || ''; } catch (e) { return ''; } };
  const setToken = t => localStorage.setItem(CFG.tokenKey, t.trim());
  const clearToken = () => localStorage.removeItem(CFG.tokenKey);

  /* ---------- Datum (Europe/Vienna) ---------- */
  function viennaNow(d) {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: CFG.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d || new Date());
    const o = {}; p.forEach(x => o[x.type] = x.value);
    return { date: `${o.year}-${o.month}-${o.day}`, minutes: (+o.hour) * 60 + (+o.minute) };
  }
  const P = s => new Date(s + 'T00:00:00Z');
  const F = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = P(s); d.setUTCDate(d.getUTCDate() + n); return F(d); };
  const dow = s => (P(s).getUTCDay() + 6) % 7;
  const weekStart = s => addDays(s, -dow(s));
  const diffDays = (a, b) => Math.round((P(b) - P(a)) / 86400000);
  const dm = s => { const [y, m, d] = s.split('-'); return `${d}.${m}.`; };
  const dmy = s => { const [y, m, d] = s.split('-'); return `${d}.${m}.${y}`; };
  const wdShort = s => WD[dow(s)];
  function isoWeek(s) {
    const d = P(s); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day + 3);
    const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    const wk = 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
    return { year: d.getUTCFullYear(), week: wk };
  }
  /* Budgetperiode: Monat M beginnt am 27. von M-1, am Sa/So am folgenden Montag. Alles vor der ersten Periode zählt zu dieser. */
  const PERIODE_ERSTE = '2026-12';
  const periodeRegel = data => Object.assign({ stichtag: 27, erste: PERIODE_ERSTE }, (data && data.periode_regel) || {});
  const addMon = (m, n) => { let y = +m.slice(0, 4), mo = +m.slice(5, 7) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return `${y}-${String(mo + 1).padStart(2, '0')}`; };
  function periodeStart(ym, regel) {
    const r = regel || { stichtag: 27 };
    const prev = addMon(ym, -1) + '-' + String(r.stichtag || 27).padStart(2, '0');
    const wd = P(prev).getUTCDay();
    return wd === 6 ? addDays(prev, 2) : wd === 0 ? addDays(prev, 1) : prev;
  }
  function periodeEnde(ym, regel) { return addDays(periodeStart(addMon(ym, 1), regel), -1); }
  function periodeVonDatum(iso, regel) {
    const r = regel || { stichtag: 27, erste: PERIODE_ERSTE };
    const erste = r.erste || PERIODE_ERSTE, cur = iso.slice(0, 7);
    const p = iso >= periodeStart(addMon(cur, 1), r) ? addMon(cur, 1) : iso >= periodeStart(cur, r) ? cur : addMon(cur, -1);
    return p < erste ? erste : p;
  }
  function periodeVonRechnung(r, regel) {
    const erste = (regel && regel.erste) || PERIODE_ERSTE;
    if (r && /^\d{4}-\d{2}$/.test(r.periode || '')) return r.periode < erste ? erste : r.periode;
    return periodeVonDatum((r && r.datum) || '', regel);
  }
  function periodeSpanne(ym, regel) {
    const a = periodeStart(ym, regel), b = periodeEnde(ym, regel);
    const fmt = (s, y) => `${+s.slice(8, 10)}.${+s.slice(5, 7)}.` + (y ? s.slice(0, 4) : '');
    return a.slice(0, 4) !== b.slice(0, 4) ? `${fmt(a, 1)}–${fmt(b, 1)}` : `${fmt(a)}–${fmt(b)}`;
  }
  function periodeLabel(ym, regel) {
    const MONL = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
    return `${MONL[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)} (${periodeSpanne(ym, regel)})`;
  }
  /* Sparen & Unternehmungen (gleiche Logik wie add_receipt.sparen_uebersicht im Box-Skript):
     jede Periode ab 'erste' legt sparen_monatlich (100 €, je 50 €) auf die Seite; der Rest des Unternehmungen-Budgets (100 €)
     einer ABGESCHLOSSENEN Periode, max(0, Budget - Ausgaben), wandert beim Periodenwechsel (27. bzw. Montag) ins Sparen.
     Die laufende Periode ist nur 'vorgemerkt'. Ausgaben über dem Budget = Übertrag 0 €. */
  const SPAR_STD = { sparen_monatlich: 100, unternehmungen_monatlich: 100, anteil_pro_person: { kami: 50, conny: 50 }, startbestand: 0 };
  const r2 = n => Math.round(n * 100) / 100;
  function sparRegel(data) {
    const pr = periodeRegel(data);
    return Object.assign({}, SPAR_STD, { erste: pr.erste || PERIODE_ERSTE }, (data && data.sparen_unternehmungen) || {});
  }
  function unternehmungenAusgaben(data, m) {
    const regel = periodeRegel(data);
    let t = 0;
    ((data && data.rechnungen) || []).forEach(r => {
      if (periodeVonRechnung(r, regel) !== m) return;
      (r.positionen || []).forEach(x => { if (x.kategorie === 'unternehmungen') t += +x.betrag || 0; });
    });
    return r2(t);
  }
  function sparenUebersicht(data, monat, cur) {
    const c = sparRegel(data), bm = (data && data.budgets_monat) || {};
    cur = cur || monat;
    const monate = [];
    for (let m = c.erste; m <= monat; m = addMon(m, 1)) {
      const ov = bm[m] || {};
      const budget = +(ov.unternehmungen != null ? ov.unternehmungen : c.unternehmungen_monatlich);
      const sparen = +(ov.sparen != null ? ov.sparen : c.sparen_monatlich);
      const ausgegeben = unternehmungenAusgaben(data, m), rest = r2(Math.max(0, budget - ausgegeben)), zu = m < cur;
      monate.push({ monat: m, sparen: r2(sparen), budget: r2(budget), ausgegeben, rest, abgeschlossen: zu, uebertrag: zu ? rest : 0, vorgemerkt: zu ? 0 : rest });
    }
    const startbestand = r2(+c.startbestand || 0), gespart = r2(monate.reduce((s, z) => s + z.sparen, 0)), uebertrag = r2(monate.reduce((s, z) => s + z.uebertrag, 0));
    const aktuell = monate.length ? monate[monate.length - 1] : null;
    return { monat, startbestand, gespart, uebertrag, stand: r2(startbestand + gespart + uebertrag), vorgemerkt: aktuell ? aktuell.vorgemerkt : 0, aktuell, monate, anteil: c.anteil_pro_person };
  }
  const fmt1 = n => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');

  const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmt1(Math.abs(n));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const defaultSlot = now => (now.minutes < 14 * 60 ? 'morgens' : 'abends');
  const isDue = (date, slot, now) => date < now.date || (date === now.date && now.minutes >= CFG.slots[slot].due);

  /* ---------- GitHub Contents API ---------- */
  const apiUrl = path => `https://api.github.com/repos/${CFG.owner}/${CFG.repo}/contents/${path}`;
  const API = () => apiUrl(CFG.path);
  const headers = () => ({ Authorization: 'Bearer ' + getToken(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
  const b64dec = b => { const bin = atob(b.replace(/\s/g, '')); const u = Uint8Array.from(bin, c => c.charCodeAt(0)); return new TextDecoder().decode(u); };
  const b64enc = s => { const u = new TextEncoder().encode(s); let bin = ''; u.forEach(c => bin += String.fromCharCode(c)); return btoa(bin); };
  class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
  function explain(status) {
    if (status === 401) return 'Der Zugangs-Token ist ungültig oder abgelaufen. Bitte unter „Einstellungen“ einen neuen Token eintragen.';
    if (status === 403) return 'Keine Berechtigung (oder zu viele Anfragen). Prüfe unter „Einstellungen“, ob der Token „Contents: Read and write“ hat.';
    if (status === 404) return 'Daten nicht gefunden. Der Token hat evtl. keinen Zugriff auf das Daten-Repository „abnehm-tracker-daten“.';
    return 'GitHub-Fehler (' + status + '). Bitte später nochmal versuchen.';
  }
  /* Schneller laden: gleiche Datei nur 1× gleichzeitig holen (mehrere Module einer Seite teilen sich die Antwort),
     ETag-Abfrage gegen den letzten Stand im localStorage (unverändert = 304, kaum Daten) und Sofort-Anzeige aus diesem Stand. */
  const RAW_PFX = 'gh_raw_v1:', MEMO_MS = 3000, memo = {};
  function rawGet(path) { try { const r = localStorage.getItem(RAW_PFX + path); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function rawSet(path, v) { try { localStorage.setItem(RAW_PFX + path, JSON.stringify(v)); } catch (e) {} }
  /* zuletzt geladener Stand einer Datei (oder null) – für die Sofort-Anzeige, bevor die frische Antwort da ist */
  function cachedFile(path) {
    if (!getToken()) return null;
    const c = rawGet(path);
    try { return c && c.text ? JSON.parse(c.text) : null; } catch (e) { return null; }
  }
  async function fetchFile(path) {
    const c = rawGet(path), h = headers();
    if (c && c.etag && c.text) h['If-None-Match'] = c.etag;
    let r;
    try { r = await fetch(apiUrl(path) + '?t=' + Date.now(), { headers: h, cache: 'no-store' }); }
    catch (e) { throw new ApiError('Keine Internetverbindung.', 0); }
    if (r.status === 304 && c && c.text) return { text: c.text, sha: c.sha };
    if (!r.ok) throw new ApiError(explain(r.status), r.status);
    const j = await r.json();
    const text = b64dec(j.content);
    rawSet(path, { etag: r.headers.get('ETag') || '', sha: j.sha, text });
    return { text, sha: j.sha };
  }
  async function loadFile(path, fresh) {
    const now = Date.now(), m = memo[path];
    let p;
    if (!fresh && m && (m.pending || now - m.t < MEMO_MS)) p = m.p;
    else {
      p = fetchFile(path);
      const e = memo[path] = { p, t: now, pending: true };
      p.then(() => { e.pending = false; e.t = Date.now(); }, () => { if (memo[path] === e) delete memo[path]; });
    }
    const { text, sha } = await p;
    return { data: JSON.parse(text), sha };   // jede Aufruferin bekommt ihre eigene Kopie
  }
  async function load() {
    const r = await loadFile(CFG.path);
    if (!r.data.entries) r.data.entries = [];
    return r;
  }
  async function updateFile(path, mutator, message, emptyFactory) {
    for (let attempt = 0; attempt < 4; attempt++) {
      let data, sha;
      try { ({ data, sha } = await loadFile(path, true)); }
      catch (e) {
        if (e.status === 404 && emptyFactory) { data = emptyFactory(); sha = undefined; }
        else throw e;
      }
      mutator(data);
      data.updated = new Date().toISOString();
      const body = { message: message || 'Update', content: b64enc(JSON.stringify(data, null, 2) + '\n') };
      if (sha) body.sha = sha;
      let r;
      try { r = await fetch(apiUrl(path), { method: 'PUT', headers: headers(), body: JSON.stringify(body) }); }
      catch (e) { throw new ApiError('Keine Internetverbindung.', 0); }
      if (r.ok) {
        const text = JSON.stringify(data, null, 2) + '\n';
        let nsha = '';
        try { nsha = ((await r.clone().json()).content || {}).sha || ''; } catch (e) {}
        rawSet(path, { etag: '', sha: nsha, text });   // neuer Stand sofort für die nächste Seite; ETag kommt beim nächsten Laden
        delete memo[path];
        return data;
      }
      if (r.status === 409 || r.status === 422) { await new Promise(res => setTimeout(res, 300 * (attempt + 1))); continue; } // sha-Konflikt: neu laden und nochmal
      throw new ApiError(explain(r.status), r.status);
    }
    throw new ApiError('Speichern hat wegen gleichzeitiger Änderungen nicht geklappt. Bitte nochmal versuchen.', 409);
  }
  async function update(mutator, message) {
    return updateFile(CFG.path, d => {
      mutator(d);
      if (d.entries) d.entries.sort((a, b) => key(a).localeCompare(key(b)));
    }, message);
  }
  /* ---------- Plan (Bewertungen + Gegessen + Reste vom Vortag) ---------- */
  const PLAN_PATH = 'plan.json', PLAN_CACHE = 'abnehm_plan_v1';
  const emptyPlan = () => ({ version: 1, timezone: CFG.tz, ratings: {}, eaten: {}, leftovers: {} });
  const eatenKey = (date, slot) => date + ':' + slot;
  function readPlanCache() {
    try { const raw = localStorage.getItem(PLAN_CACHE); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function writePlanCache(data) { try { localStorage.setItem(PLAN_CACHE, JSON.stringify(data)); } catch (e) {} }
  async function loadPlan() {
    const cached = readPlanCache();
    if (!getToken()) return { data: cached || emptyPlan(), source: 'local' };
    try {
      const { data } = await loadFile(PLAN_PATH);
      if (!data.ratings) data.ratings = {};
      if (!data.eaten) data.eaten = {};
      if (!data.leftovers) data.leftovers = {};
      writePlanCache(data);
      return { data, source: 'remote' };
    } catch (e) {
      if (e.status === 404) return { data: cached || emptyPlan(), source: 'new' };
      if (cached) return { data: cached, source: 'cache', error: e };
      throw e;
    }
  }
  async function savePlan(mutator, message) {
    if (!getToken()) {
      const data = readPlanCache() || emptyPlan();
      mutator(data);
      if (!data.ratings) data.ratings = {};
      if (!data.eaten) data.eaten = {};
      if (!data.leftovers) data.leftovers = {};
      data.updated = new Date().toISOString();
      writePlanCache(data);
      return { data, source: 'local' };
    }
    const data = await updateFile(PLAN_PATH, d => {
      if (!d.ratings) d.ratings = {};
      if (!d.eaten) d.eaten = {};
      if (!d.leftovers) d.leftovers = {};
      mutator(d);
    }, message || 'Plan aktualisiert', emptyPlan);
    writePlanCache(data);
    return { data, source: 'remote' };
  }

  function parseWeight(str) {
    const n = parseFloat(String(str).replace(',', '.').trim());
    return isFinite(n) ? Math.round(n * 10) / 10 : NaN;
  }
  async function saveEntry(date, slot, weight) {
    return update(d => {
      const e = { date, slot, weight, ts: new Date().toISOString() };
      const i = d.entries.findIndex(x => x.date === date && x.slot === slot);
      if (i >= 0) d.entries[i] = e; else d.entries.push(e);
    }, `Gewicht ${date} ${slot}`);
  }
  const find = (data, date, slot) => data.entries.find(e => e.date === date && e.slot === slot);

  /* ---------- Statistik ---------- */
  function dailyAverages(entries) {
    const m = {};
    entries.forEach(e => { (m[e.date] = m[e.date] || []).push(e.weight); });
    return Object.keys(m).sort().map(date => ({ date, avg: m[date].reduce((a, b) => a + b, 0) / m[date].length }));
  }
  function regression(days, startDate) {
    const n = days.length; if (n < 2) return null;
    const xs = days.map(d => diffDays(startDate, d.date)), ys = days.map(d => d.avg);
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, sxy = 0; xs.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[i] - my); });
    if (sxx === 0) return null;
    const slope = sxy / sxx; return { slope, intercept: my - slope * mx, at: x => my + slope * (x - mx) };
  }
  function latest(entries) { return entries.slice().sort((a, b) => key(a).localeCompare(key(b))).pop(); }
  /* Trend, Prognose */
  function summary(data) {
    const start = data.start, goal = data.goal;
    const days = dailyAverages(data.entries);
    const reg = days.length >= 3 ? regression(days, start.date) : null;
    const last = latest(data.entries);
    const cur = last ? last.weight : start.weight;
    const out = { start, goal, days, reg, cur, lost: start.weight - cur, toGo: Math.max(0, cur - goal), perWeek: null, eta: null, reached: cur <= goal };
    if (reg) {
      out.perWeek = reg.slope * 7;
      if (reg.slope < 0) {
        const lastX = diffDays(start.date, days[days.length - 1].date);
        const fitNow = reg.at(lastX);
        const rest = Math.max(0, (fitNow - goal) / -reg.slope);
        if (rest < 3650) out.eta = addDays(days[days.length - 1].date, Math.ceil(rest));
      }
    }
    return out;
  }


  /* ---------- Tages-Check-in (Stress & Schlaf), privat in tagebuch.json ---------- */
  const JOURNAL_PATH = 'tagebuch.json', JOURNAL_CACHE = 'abnehm_tagebuch_v1', JOURNAL_START = '2026-11-28';
  const STRESS_KEYS = ['allgemein', 'luca', 'haushalt', 'raid'];
  const STRESS_VALS = ['low', 'mid', 'high'];
  const emptyJournal = () => ({ version: 2, timezone: CFG.tz, optimalSleepHours: 7, waterGoalLiters: 2, entries: {} });
  function readJournalCache() {
    try { const raw = localStorage.getItem(JOURNAL_CACHE); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function writeJournalCache(data) { try { localStorage.setItem(JOURNAL_CACHE, JSON.stringify(data)); } catch (e) {} }
  function raidRequired(date) { const d = dow(date); return d === 1 || d === 3 || d === 6; } // Di, Do, So
  function requiredStress(date) { return raidRequired(date) ? ['allgemein', 'luca', 'haushalt', 'raid'] : ['allgemein', 'luca', 'haushalt']; }
  function parseTime(t) {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t || '').trim());
    return m ? (+m[1]) * 60 + (+m[2]) : NaN;
  }
  function sleepHours(bed, wake) {
    const a = parseTime(bed), b0 = parseTime(wake);
    if (!isFinite(a) || !isFinite(b0)) return NaN;
    let b = b0;
    if (b <= a) b += 24 * 60;
    return Math.round((b - a) / 6) / 10;
  }
  function fmtHours(n) { return isFinite(n) ? fmt1(n) + ' h' : '–'; }
  const WATER_GLASS = 0.25, WATER_GOAL = 2;
  function waterLiters(glasses) { const n = +glasses; return isFinite(n) && n > 0 ? Math.round(n * WATER_GLASS * 100) / 100 : 0; }
  function fmtL(n) {
    if (!isFinite(n)) return '–';
    const r = Math.round(n * 100) / 100;
    const d = Math.round(r * 100) % 25 === 0 && Math.round(r * 100) % 50 !== 0 ? 2 : (Math.round(r * 10) === r * 10 ? 1 : 2);
    return r.toFixed(d).replace('.', ',') + ' l';
  }
  function waterEntered(w) {
    if (!w || typeof w !== 'object') return false;
    const g = +w.glasses;
    if (w.confirmedZero === true && (!isFinite(g) || g <= 0)) return true;
    return isFinite(g) && g > 0;
  }
  function hasV2Fields(entry) {
    if (!entry) return false;
    return STRESS_VALS.indexOf(entry.hunger) >= 0 || STRESS_VALS.indexOf(entry.energy) >= 0 || waterEntered(entry.water);
  }
  function needsV2(entry, date) {
    if (hasV2Fields(entry)) return true;
    try { return date >= viennaNow().date; } catch (e) { return true; }
  }
  const JOURNAL_PENDING = 'abnehm_tagebuch_pending_v1';
  const JOURNAL_MISS_LABELS = {
    allgemein: 'Stress allgemein', luca: 'Stress Luca', haushalt: 'Stress Haushalt', raid: 'Stress Raid',
    bed: 'Eingeschlafen', wake: 'Aufgewacht', hours: 'Schlafdauer (bitte 2–16 Stunden)',
    hunger: 'Hunger/Heißhunger', energy: 'Energie/Müdigkeit', water: 'Getrunken'
  };

  function readJournalPending() {
    try {
      const raw = localStorage.getItem(JOURNAL_PENDING);
      const v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? v.filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function writeJournalPending(dates) {
    try {
      const uniq = Array.from(new Set((dates || []).filter(Boolean)));
      if (uniq.length) localStorage.setItem(JOURNAL_PENDING, JSON.stringify(uniq));
      else localStorage.removeItem(JOURNAL_PENDING);
    } catch (e) {}
  }
  function markJournalPending(date) { writeJournalPending(readJournalPending().concat([date])); }
  function clearJournalPending(date) { writeJournalPending(readJournalPending().filter(d => d !== date)); }

  function journalFieldFilled(entry, key) {
    if (!entry) return false;
    const st = entry.stress || {};
    const sl = entry.sleep || {};
    if (key === 'allgemein' || key === 'luca' || key === 'haushalt' || key === 'raid') return STRESS_VALS.indexOf(st[key]) >= 0;
    if (key === 'bed') return isFinite(parseTime(sl.bed));
    if (key === 'wake') return isFinite(parseTime(sl.wake));
    if (key === 'hours') {
      const hrs = isFinite(+sl.hours) ? +sl.hours : sleepHours(sl.bed, sl.wake);
      return hrs >= 2 && hrs <= 16;
    }
    if (key === 'hunger' || key === 'energy') return STRESS_VALS.indexOf(entry[key]) >= 0;
    if (key === 'water') return waterEntered(entry.water);
    return false;
  }
  function journalBonusFilled(entry) {
    if (!entry) return [];
    const filled = [];
    if (entry.movement && (entry.movement.done === true || entry.movement.done === false)) filled.push('movement');
    if (entry.period === true || entry.period === false) filled.push('period');
    if (entry.dumping && (entry.dumping.yes === true || entry.dumping.yes === false)) filled.push('dumping');
    if (entry.iron === true || entry.iron === false) filled.push('iron');
    return filled;
  }
  function journalRequired(date, entry) {
    const keys = requiredStress(date).concat(['bed', 'wake']);
    if (needsV2(entry, date)) keys.push('hunger', 'energy', 'water');
    const sl = (entry && entry.sleep) || {};
    const hrs = sleepHours(sl.bed, sl.wake);
    if (isFinite(parseTime(sl.bed)) && isFinite(parseTime(sl.wake)) && !(hrs >= 2 && hrs <= 16)) keys.push('hours');
    return keys;
  }
  function journalProgress(entry, date) {
    const required = journalRequired(date, entry);
    const missing = required.filter(k => !journalFieldFilled(entry, k));
    const total = required.length;
    const filled = total - missing.length;
    const complete = missing.length === 0 && total > 0;
    const percent = complete ? 100 : (total ? Math.round((filled / total) * 100) : 0);
    return { required, missing, filled, total, percent, complete, bonus: journalBonusFilled(entry).length };
  }
  function journalMissing(entry, date) { return journalProgress(entry, date).missing; }
  function journalComplete(entry, date) { return journalProgress(entry, date).complete; }
  function journalMissLabels(keys) { return (keys || []).map(k => JOURNAL_MISS_LABELS[k] || k); }
  function hasJournalContent(entry) {
    if (!entry || typeof entry !== 'object') return false;
    const st = entry.stress || {};
    if (STRESS_KEYS.some(k => STRESS_VALS.indexOf(st[k]) >= 0)) return true;
    const sl = entry.sleep || {};
    if (sl.bed || sl.wake) return true;
    if (STRESS_VALS.indexOf(entry.hunger) >= 0 || STRESS_VALS.indexOf(entry.energy) >= 0) return true;
    if (waterEntered(entry.water)) return true;
    if (journalBonusFilled(entry).length) return true;
    if (String(entry.note || '').trim()) return true;
    return false;
  }
  function finalizeJournalEntry(entry, date) {
    const out = entry && typeof entry === 'object' ? Object.assign({}, entry) : {};
    if (out.stress) out.stress = Object.assign({}, out.stress);
    if (out.sleep) {
      out.sleep = Object.assign({}, out.sleep);
      const hrs = sleepHours(out.sleep.bed, out.sleep.wake);
      if (isFinite(hrs)) out.sleep.hours = hrs;
    }
    if (out.water) out.water = Object.assign({}, out.water);
    if (out.movement) out.movement = Object.assign({}, out.movement);
    if (out.dumping) out.dumping = Object.assign({}, out.dumping);
    const p = journalProgress(out, date);
    out.schema = out.schema || 2;
    out.complete = p.complete;
    out.percent = p.percent;
    if (!out.ts) out.ts = new Date().toISOString();
    return out;
  }
  function mergeJournalEntry(base, incoming) {
    const out = base && typeof base === 'object' ? Object.assign({}, base) : {};
    if (!incoming || typeof incoming !== 'object') return out;
    if (incoming.stress && typeof incoming.stress === 'object') {
      out.stress = Object.assign({}, out.stress || {});
      Object.keys(incoming.stress).forEach(k => {
        const v = incoming.stress[k];
        if (STRESS_VALS.indexOf(v) >= 0) out.stress[k] = v;
      });
    }
    if (incoming.sleep && typeof incoming.sleep === 'object') {
      out.sleep = Object.assign({}, out.sleep || {});
      if (incoming.sleep.bed) out.sleep.bed = incoming.sleep.bed;
      if (incoming.sleep.wake) out.sleep.wake = incoming.sleep.wake;
      const hrs = sleepHours(out.sleep.bed, out.sleep.wake);
      if (isFinite(hrs)) out.sleep.hours = hrs;
      else if (out.sleep.hours != null) delete out.sleep.hours;
    }
    if (incoming.water && typeof incoming.water === 'object') out.water = Object.assign({}, incoming.water);
    if (STRESS_VALS.indexOf(incoming.hunger) >= 0) out.hunger = incoming.hunger;
    if (STRESS_VALS.indexOf(incoming.energy) >= 0) out.energy = incoming.energy;
    if (incoming.movement && typeof incoming.movement === 'object') out.movement = Object.assign({}, incoming.movement);
    if (incoming.period === true || incoming.period === false) out.period = incoming.period;
    if (incoming.dumping && typeof incoming.dumping === 'object') out.dumping = Object.assign({}, incoming.dumping);
    if (incoming.iron === true || incoming.iron === false) out.iron = incoming.iron;
    if (Object.prototype.hasOwnProperty.call(incoming, 'note')) {
      const n = String(incoming.note || '').trim();
      if (n) out.note = n.slice(0, 500);
      else delete out.note;
    }
    if (incoming.schema) out.schema = incoming.schema;
    if (incoming.ts) out.ts = incoming.ts;
    return out;
  }
  function cacheJournalLocal(data) {
    const d = data || emptyJournal();
    if (!d.entries) d.entries = {};
    d.version = 2;
    if (!d.optimalSleepHours) d.optimalSleepHours = 7;
    if (!d.waterGoalLiters) d.waterGoalLiters = 2;
    d.updated = new Date().toISOString();
    writeJournalCache(d);
    return d;
  }
  function cacheJournalEntry(date, entry) {
    const cached = readJournalCache() || emptyJournal();
    if (!cached.entries) cached.entries = {};
    cached.entries[date] = finalizeJournalEntry(mergeJournalEntry(cached.entries[date], entry), date);
    cacheJournalLocal(cached);
    markJournalPending(date);
    return cached;
  }
  function v1Complete(entry, date) {
    if (!entry) return false;
    const st = entry.stress || {};
    if (requiredStress(date).some(k => STRESS_VALS.indexOf(st[k]) < 0)) return false;
    const sl = entry.sleep || {};
    const hrs = sleepHours(sl.bed, sl.wake);
    return isFinite(parseTime(sl.bed)) && isFinite(parseTime(sl.wake)) && hrs >= 2 && hrs <= 16;
  }
  async function flushJournalPending(remoteData) {
    const pending = readJournalPending();
    const cached = readJournalCache();
    if (!pending.length || !cached || !cached.entries) return remoteData;
    const data = remoteData ? remoteData : emptyJournal();
    if (!data.entries) data.entries = {};
    pending.forEach(date => {
      if (cached.entries[date]) {
        data.entries[date] = finalizeJournalEntry(mergeJournalEntry(data.entries[date], cached.entries[date]), date);
      }
    });
    if (!getToken()) {
      cacheJournalLocal(data);
      return data;
    }
    try {
      const saved = await updateFile(JOURNAL_PATH, d => {
        if (!d.entries) d.entries = {};
        if (!d.optimalSleepHours) d.optimalSleepHours = 7;
        if (!d.waterGoalLiters) d.waterGoalLiters = 2;
        d.version = 2;
        pending.forEach(date => {
          if (cached.entries[date]) {
            d.entries[date] = finalizeJournalEntry(mergeJournalEntry(d.entries[date], cached.entries[date]), date);
          }
        });
      }, 'Check-in Abgleich', emptyJournal);
      writeJournalCache(saved);
      writeJournalPending([]);
      return saved;
    } catch (e) {
      cacheJournalLocal(data);
      return data;
    }
  }
  async function loadJournal() {
    const cached = readJournalCache();
    if (!getToken()) return { data: cached || emptyJournal(), source: 'local' };
    try {
      const { data } = await loadFile(JOURNAL_PATH);
      if (!data.entries) data.entries = {};
      if (!data.optimalSleepHours) data.optimalSleepHours = 7;
      if (!data.waterGoalLiters) data.waterGoalLiters = 2;
      if (readJournalPending().length && cached && cached.entries) {
        const flushed = await flushJournalPending(data);
        return { data: flushed, source: readJournalPending().length ? 'cache' : 'remote' };
      }
      writeJournalCache(data);
      return { data, source: 'remote' };
    } catch (e) {
      if (e.status === 404) {
        if (readJournalPending().length && cached) {
          return { data: await flushJournalPending(cached), source: 'new' };
        }
        return { data: cached || emptyJournal(), source: 'new' };
      }
      if (cached) return { data: cached, source: 'cache', error: e };
      throw e;
    }
  }
  async function saveJournal(mutator, message) {
    if (!getToken()) {
      const data = readJournalCache() || emptyJournal();
      if (!data.entries) data.entries = {};
      mutator(data);
      data.version = 2;
      if (!data.waterGoalLiters) data.waterGoalLiters = 2;
      data.updated = new Date().toISOString();
      writeJournalCache(data);
      return { data, source: 'local' };
    }
    const data = await updateFile(JOURNAL_PATH, d => {
      if (!d.entries) d.entries = {};
      if (!d.optimalSleepHours) d.optimalSleepHours = 7;
      if (!d.waterGoalLiters) d.waterGoalLiters = 2;
      d.version = 2;
      mutator(d);
    }, message || 'Check-in aktualisiert', emptyJournal);
    writeJournalCache(data);
    return { data, source: 'remote' };
  }
  async function saveJournalEntry(date, entry, message) {
    const incoming = entry && typeof entry === 'object' ? entry : {};
    const cached = cacheJournalEntry(date, incoming);
    if (!getToken()) return { data: cached, source: 'local', pending: true };
    try {
      const data = await updateFile(JOURNAL_PATH, d => {
        if (!d.entries) d.entries = {};
        if (!d.optimalSleepHours) d.optimalSleepHours = 7;
        if (!d.waterGoalLiters) d.waterGoalLiters = 2;
        d.version = 2;
        d.entries[date] = finalizeJournalEntry(mergeJournalEntry(d.entries[date], incoming), date);
      }, message || ('Check-in ' + date), emptyJournal);
      writeJournalCache(data);
      clearJournalPending(date);
      return { data, source: 'remote' };
    } catch (e) {
      return { data: cached, source: 'local', error: e, pending: true };
    }
  }
  /* Banner sofort aus dem letzten Stand auf diesem Gerät, nach dem frischen Laden ggf. ersetzen/entfernen */
  async function mountCheckinBanner() {
    const main = document.querySelector('main');
    if (!main) return;
    const frisch = loadJournal().then(r => r.data, () => emptyJournal());
    const vorab = getToken() ? readJournalCache() : null;
    let alt = null;
    if (vorab && vorab.entries) alt = checkinBanner(main, vorab, null);
    const data = await frisch;
    if (vorab && JSON.stringify(data) === JSON.stringify(vorab)) return;
    checkinBanner(main, data, alt);
  }
  function checkinBanner(main, data, alt) {
    const weg = () => { if (alt && alt.isConnected) alt.remove(); return null; };
    if (!data || !data.entries) return weg();
    const now = viennaNow();
    const today = now.date;
    const yest = addDays(today, -1);
    const tEntry = data.entries[today];
    const yEntry = data.entries[yest];
    const todayMiss = today >= JOURNAL_START && !journalComplete(tEntry, today);
    const yestMiss = yest >= JOURNAL_START && !journalComplete(yEntry, yest);
    if (!todayMiss && !yestMiss) return weg();
    const el = document.createElement('div');
    el.className = 'checkin-banner' + (todayMiss ? '' : ' is-yest');
    el.setAttribute('role', 'status');
    let body = '';
    if (todayMiss) {
      const p = journalProgress(tEntry, today);
      if (p.filled > 0) {
        const offen = journalMissLabels(p.missing).join(', ');
        body += `<p><b>Tages-Check-in: ${p.percent} % ausgefüllt</b><br>Noch offen: ${esc(offen)}. Du kannst den Rest später ergänzen.</p>`;
      } else {
        body += `<p><b>Tages-Check-in fehlt noch</b><br>Bitte Stress und Schlaf für heute eintragen – das ist Pflicht. Einzelne Werte kannst du schon zwischenspeichern.</p>`;
      }
    }
    if (yestMiss) {
      body += todayMiss
        ? `<p class="small" style="margin:6px 0 0">Gestern fehlt ebenfalls – <a href="tagebuch.html?date=${yest}">nachtragen</a>.</p>`
        : `<p><b>Check-in von gestern fehlt noch</b><br>Bitte kurz nachtragen, damit die Woche vollständig bleibt.</p>`;
    }
    const href = todayMiss ? 'tagebuch.html' : 'tagebuch.html?date=' + yest;
    const label = todayMiss ? 'Jetzt ausfüllen' : 'Gestern nachtragen';
    el.innerHTML = `<div class="checkin-banner-text">${body}</div><a class="btn" href="${href}">${label}</a>`;
    if (alt && alt.isConnected) { if (alt.outerHTML !== el.outerHTML) alt.replaceWith(el); else return alt; }
    else main.insertBefore(el, main.firstChild);
    return el;
  }

  /* ---------- UI ---------- */
  /* ---------- App-Rahmen: Symbole, Tab-Leiste unten, Zurück-Leiste oben ---------- */
  const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    logo: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M12 17.2s-3-1.9-3-3.7a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 1.8-3 3.7-3 3.7z"/>',
    home: '<path d="M3 11l9-7 9 7"/><path d="M5.5 9.5V20h13V9.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    scale: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M8 10a4 4 0 0 1 8 0"/><path d="M12 10l1.6-2.2"/>',
    checkin: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4"/><path d="M8.5 13l2.5 2.5 4.5-5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14.5h2M14 14.5h2M8 17.5h2"/>',
    food: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 12v9"/><path d="M17 21V3c-2 1-3 4-3 8h3"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2l2.4 11h10.2L20 7.5H6.3"/>',
    euro: '<path d="M17 6.5a7 7 0 1 0 0 11"/><path d="M4 10.5h9M4 13.5h9"/>',
    chart: '<path d="M4 4v16h16"/><path d="M7.5 14l3.5-4 3 3 5-6"/>',
    week: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18M9 10v10M15 10v10"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/>',
    command: '<path d="M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M8 10h8M8 13h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.2"/>',
    pet: '<path d="M6.5 9.5 5 3.8l4.6 3.1M17.5 9.5 19 3.8l-4.6 3.1"/><path d="M4.5 13.5a7.5 6.8 0 0 0 15 0 7.5 6.8 0 0 0-15 0z"/><path d="M9.3 13v.6M14.7 13v.6M10.6 16.4a2 2 0 0 0 2.8 0"/>'
  };
  const icon = name => SVG(ICONS[name] || '');
  /* alle Unterseiten der Familien-App (auch für Start und Suche) */
  const APPS = [
    { id: 'heute', href: 'heute.html', label: 'Gewicht', title: 'Gewicht & Verlauf', icon: 'scale', color: '#0A84FF', words: 'heute wiegen waage gewicht kilo eintragen panda verlauf diagramm trend ziel prognose schlaf wasser' },
    { id: 'tag', href: 'tagebuch.html', label: 'Check-in', title: 'Tages-Check-in', icon: 'checkin', color: '#10B981', words: 'tagebuch check-in stress schlaf hunger wasser energie pflicht' },
    { id: 'kalender', href: 'kalender.html', label: 'Kalender', title: 'Familienkalender', icon: 'calendar', color: '#FF375F', words: 'kalender termine termin raid einkauf arzt familie' },
    { id: 'merkzettel', href: 'merkzettel.html', label: 'Merkzettel', title: 'Merkzettel & Erinnerungen', icon: 'mic', color: '#2DB5A3', words: 'merkzettel notiz notizen sprachnotiz sprachnachricht diktieren aufnehmen mikrofon erinnerung erinnerungslücke vergessen merken' },
    { id: 'befehle', href: 'befehle.html', label: 'Befehle', title: 'Befehle', icon: 'command', color: '#BF5AF2', words: 'befehle befehl sprache sprechen diktieren kalender einkauf', kamiOnly: true },
    { id: 'rezepte', href: 'rezepte.html', label: 'Rezepte', title: 'Wochenplan & Rezepte', icon: 'food', color: '#FF7A50', words: 'rezepte wochenplan essen kochen mahlzeit shake' },
    { id: 'einkauf', href: 'einkaufsliste.html', label: 'Einkauf', title: 'Einkaufsliste', icon: 'cart', color: '#FF9F0A', words: 'einkauf einkaufsliste hofer billa spar liste' },
    { id: 'finanzen', href: 'finanzen.html', label: 'Finanzen', title: 'Finanzen', icon: 'euro', color: '#34C759', words: 'finanzen geld budget rechnung bon ausgaben kosten' },
    { id: 'woche', href: 'woche.html', label: 'Woche', title: 'Wochenübersicht', icon: 'week', color: '#5E5CE6', words: 'woche wochenübersicht wiegungen tageswerte' },
    { id: 'kiko', href: 'tamagotchi.html', label: 'Kiko', title: 'Kiko – Tamagotchi', icon: 'pet', color: '#2CF5A0', words: 'tamagotchi kiko haustier pet spiel füttern spielen chibi anime', connyOnly: true },
    { id: 'einstellungen', href: 'einstellungen.html', label: 'Einstellungen', title: 'Profil & Einstellungen', icon: 'gear', color: '#8E8E93', words: 'einstellungen profil token zugang abmelden push', tab: true }
  ];
  /* Tab-Leiste unten (seit 02.12.2026 mit Kiko und Einstellungen; Einstellungen ist dafür nicht mehr im App-Raster).
     Kiko nur bei Conny: Kami hat ihn am 02.12.2026 abgewählt („ich vergess es zu oft“). */
  const TABS = [['index.html', 'start', 'home', 'Start'], ['suche.html', 'suche', 'search', 'Suchen'], ['tamagotchi.html', 'kiko', 'pet', 'Kiko'], ['benachrichtigungen.html', 'mitteilungen', 'bell', 'Mitteilungen'], ['einstellungen.html', 'einstellungen', 'gear', 'Einstellungen']];
  const profile = () => (window.Profil && window.Profil.get()) || null;
  const fuelltCheckin = () => { const p = profile(); return !p || p.id === 'conny'; };
  const hatKiko = () => !!(profile() && profile().id === 'conny');
  const hatBefehle = () => !!(profile() && profile().id === 'kami');
  function sichtbareApps() { return APPS.filter(a => (!a.connyOnly || hatKiko()) && (!a.kamiOnly || hatBefehle())); }
  function sichtbareTabs() {
    /* „Benachrichtigungen“ wird auch bei 4 Tabs (Kami) auf 320 px abgeschnitten, darum überall „Mitteilungen“ */
    return TABS.filter(t => t[1] !== 'kiko' || hatKiko());
  }
  function wipeKamiKiko() { try { localStorage.removeItem('familie_kiko_v1:kami'); } catch (e) {} }
  const avatarHtml = (p, cls) => p ? `<span class="avatar ${cls || ''}" style="--c:${p.color}" aria-hidden="true">${esc(p.name[0])}</span>` : '';
  /* Connys Tracker-Seiten: für Kami klar als „Connys …“ beschriften */
  const CONNY_PAGES = { heute: ['Connys Gewicht & Verlauf ⚖️', 'Connys Gewicht & Verlauf'], tag: ['Connys Tages-Check-in 📔', 'Connys Check-in'], verlauf: ['Connys Verlauf 📉', 'Connys Verlauf'], woche: ['Connys Wochenübersicht 📅', 'Connys Woche'] };
  function nav(active) {
    const me = profile();
    if (me && me.id !== 'conny' && CONNY_PAGES[active]) {
      const h1 = document.querySelector('main h1');
      if (h1) {
        h1.textContent = CONNY_PAGES[active][0];
        const note = document.createElement('p'); note.className = 'as-kami-note';
        note.textContent = `Du bist als ${me.name} angemeldet. Das ist Connys Tracker – was du hier einträgst, zählt für Conny.`;
        const sub = h1.nextElementSibling && h1.nextElementSibling.classList.contains('sub') ? h1.nextElementSibling : h1;
        sub.after(note);
      }
      document.title = CONNY_PAGES[active][1] + ' · Familie';
    }
    const n = document.createElement('nav'); n.className = 'tabs apptabs'; n.setAttribute('aria-label', 'Hauptmenü');
    /* Einstellungen: Zahnrad mit kleinem Profil-Punkt (Buchstabe), damit man sieht, wer angemeldet ist */
    n.innerHTML = sichtbareTabs().map(t => `<a href="${t[0]}" class="${t[1] === active ? 'on' : ''}" data-tab="${t[1]}" ${t[1] === active ? 'aria-current="page"' : ''}><span class="tab-ic">${icon(t[2])}${t[1] === 'einstellungen' && me ? avatarHtml(me, 'tab-av') : ''}</span><span class="lbl">${t[3]}</span><i class="tab-badge" hidden></i></a>`).join('');
    document.body.appendChild(n);
    document.body.classList.add('has-bar');
    if (hatKiko() && active !== 'kiko') { const k = Kiko.read(); if (k) setTabBadge('kiko', Kiko.needs(Kiko.tick(k)) ? '!' : 0); }
    else wipeKamiKiko();
    if (!['start', 'suche', 'mitteilungen', 'kiko', 'einstellungen'].includes(active)) {
      const title = (document.title.split(' · ')[0] || '').trim();
      const bar = document.createElement('header'); bar.className = 'appbar';
      bar.innerHTML = `<a class="appbar-back" href="index.html" aria-label="Zurück zum Start">${icon('back')}<span>Start</span></a><span class="appbar-title">${esc(title)}</span><span class="appbar-sp"></span>`;
      document.body.insertBefore(bar, document.body.firstChild);
    }
    /* Tages-Check-in-Hinweis nur noch auf der Hauptseite (Startbildschirm), seit 30.11.2026 */
    /* Tages-Check-in füllt nur Conny aus: Banner („Jetzt ausfüllen“) nur in ihrem Profil (Kachel bleibt für alle) */
    if (active === 'start' && fuelltCheckin()) mountCheckinBanner().catch(() => {});
  }
  function setTabBadge(tab, n) {
    const b = document.querySelector(`nav.apptabs a[data-tab="${tab}"] .tab-badge`);
    if (!b) return;
    if (typeof n === 'string' && n) { b.textContent = n; b.hidden = false; }
    else if (n > 0) { b.textContent = n > 9 ? '9+' : String(n); b.hidden = false; } else b.hidden = true;
  }
  /* ---------- Kiko (Tamagotchi): Werte pro Profil nur auf diesem Gerät (localStorage), keine Gesundheitsdaten ---------- */
  const Kiko = (function () {
    const KEY = 'familie_kiko_v1:';
    const STATS = ['hunger', 'laune', 'energie', 'sauber'];
    /* Abnahme pro Stunde (wach); im Schlaf lädt Energie, Hunger sinkt langsamer */
    const RATE = { hunger: 5, laune: 3.5, energie: 3, sauber: 2 };
    const MAX_H = 48, MIN = 4;   // nach langer Pause nicht ins Bodenlose, Kiko „stirbt“ nie
    const key = () => KEY + ((profile() && profile().id) || 'gast');
    const clamp = v => Math.max(0, Math.min(100, v));
    function fresh() { const t = Date.now(); return { v: 1, hunger: 80, laune: 80, energie: 90, sauber: 90, schlaf: false, zuletzt: t, geboren: t, xp: 0, bonus: {}, log: [] }; }
    function read() { try { const r = localStorage.getItem(key()); return r ? Object.assign(fresh(), JSON.parse(r)) : null; } catch (e) { return null; } }
    function write(s) { try { localStorage.setItem(key(), JSON.stringify(s)); } catch (e) {} return s; }
    function tick(s, now) {
      now = now || Date.now();
      const h = Math.min(MAX_H, Math.max(0, (now - (s.zuletzt || now)) / 3600000));
      if (h > 0) {
        if (s.schlaf) {
          s.energie = clamp(s.energie + 14 * h);
          s.hunger = Math.max(Math.min(s.hunger, MIN), s.hunger - RATE.hunger * 0.4 * h);
          s.sauber = Math.max(Math.min(s.sauber, MIN), s.sauber - RATE.sauber * 0.3 * h);
        } else {
          STATS.forEach(k => { s[k] = Math.max(Math.min(s[k], MIN), s[k] - RATE[k] * h); });
          if (s.hunger < 25 || s.sauber < 25) s.laune = Math.max(Math.min(s.laune, MIN), s.laune - 2 * h);
        }
      }
      s.zuletzt = now;
      return s;
    }
    const needs = s => !s.schlaf && (s.hunger < 30 || s.laune < 30 || s.energie < 20 || s.sauber < 30);
    return { read, write, tick, needs, fresh, clamp, STATS };
  })();
  function setupCard() {
    return `<div class="card warn"><h2>Willkommen! Einmal einrichten 🔑</h2>
      <p>Damit deine Gewichte sicher gespeichert werden, braucht diese Seite einmalig einen Zugangs-Schlüssel (Token). Das dauert ca. 3 Minuten.</p>
      <a class="btn" href="einstellungen.html">Jetzt einrichten</a></div>`;
  }
  /* lädt Daten oder zeigt Setup/Fehler. Gibt data oder null zurück. */
  async function ensureData(root) {
    if (!getToken()) { root.innerHTML = setupCard(); return null; }
    root.innerHTML = '<div class="card">Lade Daten …</div>';
    try { const { data } = await load(); return data; }
    catch (e) {
      root.innerHTML = `<div class="card bad"><h2>Das hat nicht geklappt</h2><p>${esc(e.message)}</p><a class="btn sec" href="einstellungen.html">Zu den Einstellungen</a><button class="sec" onclick="location.reload()">Nochmal versuchen</button></div>`;
      return null;
    }
  }
  /* alle Slots (Datum+Slot) einer Woche mit Status */
  function weekSlots(data, ws, now) {
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(ws, i);
      const r = { date, slots: {} };
      SLOTS.forEach(s => {
        const e = find(data, date, s);
        const required = date >= data.start.date;
        const due = isDue(date, s, now);
        r.slots[s] = { entry: e, required, due, status: e ? 'done' : (required && due ? 'miss' : 'na') };
      });
      rows.push(r);
    }
    return rows;
  }

  /* ---------- Wochen-Tabelle für Stress, Schlaf & Alltag ---------- */
  const STRESS_FACES = { low: '😌', mid: '😐', high: '😫' };
  const STRESS_TITLES = { low: 'niedrig', mid: 'mittel', high: 'hoch' };
  const ENERGY_TITLES = { low: 'viel Energie', mid: 'mittel', high: 'sehr müde' };
  function wellbeingExpected(date, now) {
    return date >= JOURNAL_START && date <= now.date;
  }
  function wellbeingFace(val, titles) {
    const t = titles || STRESS_TITLES;
    if (val && STRESS_FACES[val]) {
      return `<span class="face" title="${esc(t[val] || val)}">${STRESS_FACES[val]}</span>`;
    }
    return '<span class="na">–</span>';
  }
  function wellbeingTableHtml(journal, days, now) {
    const head = `<thead><tr>
      <th>Tag</th>
      <th>Schlaf</th>
      <th>Wasser</th>
      <th title="Allgemeiner Stress">Allg.</th>
      <th>Luca</th>
      <th title="Haushalt">Haush.</th>
      <th title="Nur Dienstag, Donnerstag und Sonntag">Raid</th>
      <th>Hunger</th>
      <th>Energie</th>
      <th title="Bewegung">Bew.</th>
      <th title="Periode / Dumping / Eisen">P/D/E</th>
    </tr></thead>`;
    const body = days.map(d => {
      const e = journal.entries && journal.entries[d];
      const expected = wellbeingExpected(d, now);
      const prog = journalProgress(e, d);
      const complete = expected && prog.complete;
      const partial = expected && hasJournalContent(e) && !prog.complete;
      const miss = expected && !complete;
      const cls = partial ? ' class="partial"' : (miss ? ' class="miss-soft"' : '');
      const teil = partial ? ' <span class="teilweise">teilweise</span>' : '';
      const sl = (e && e.sleep) || {};
      const hrs = isFinite(+sl.hours) ? +sl.hours : sleepHours(sl.bed, sl.wake);
      let sleepTd = '<td class="na">–</td>';
      if (sl.bed || sl.wake || isFinite(hrs)) {
        const span = (sl.bed && sl.wake) ? `<small>${esc(sl.bed)}–${esc(sl.wake)}</small>` : '';
        const ht = isFinite(hrs) ? fmtHours(hrs) : '–';
        sleepTd = `<td class="sleep-cell">${span}${ht}</td>`;
      }
      let waterTd = '<td class="na">–</td>';
      if (e && waterEntered(e.water)) {
        const lit = e.water.liters != null ? +e.water.liters : waterLiters(e.water.glasses);
        waterTd = `<td>${fmtL(lit)}</td>`;
      }
      const st = (e && e.stress) || {};
      const raidTd = raidRequired(d)
        ? `<td>${wellbeingFace(st.raid)}</td>`
        : '<td class="blank"></td>';
      let moveTd = '<td class="na">–</td>';
      if (e && e.movement && e.movement.done === true) {
        const m = e.movement.minutes ? ` <small>${esc(String(e.movement.minutes))}′</small>` : '';
        const typ = e.movement.type ? ` (${esc(String(e.movement.type))})` : '';
        moveTd = `<td class="move-yes" title="Bewegung${typ}">✓${m}</td>`;
      }
      const icons = [];
      if (e && e.period === true) icons.push('<span title="Periode">🌸</span>');
      if (e && e.dumping && e.dumping.yes === true) icons.push('<span title="Dumping">💧</span>');
      if (e && e.iron === true) icons.push('<span title="Eisen eingenommen">💊</span>');
      const pdeTd = icons.length ? `<td class="ico">${icons.join('')}</td>` : '<td class="na">–</td>';
      return `<tr${cls}><td><a href="tagebuch.html?date=${d}">${wdShort(d)} ${dm(d)}</a>${teil}</td>${sleepTd}${waterTd}<td>${wellbeingFace(st.allgemein)}</td><td>${wellbeingFace(st.luca)}</td><td>${wellbeingFace(st.haushalt)}</td>${raidTd}<td>${wellbeingFace(e && e.hunger)}</td><td>${wellbeingFace(e && e.energy, ENERGY_TITLES)}</td>${moveTd}${pdeTd}</tr>`;
    }).join('');
    const legend = `<p class="well-legend">😌 niedrig · 😐 mittel · 😫 hoch<br>✓ Bewegung · 🌸 Periode · 💧 Dumping · 💊 Eisen · Raid nur Di/Do/So · fehlende Werte: –</p>`;
    return `<div class="well-scroll"><table class="well-table">${head}<tbody>${body}</tbody></table></div>${legend}`;
  }

  function checkinProgressHtml(journal, now) {
    const date = now.date;
    const e = journal && journal.entries ? journal.entries[date] : null;
    const p = journalProgress(e, date);
    const done = p.complete;
    const miss = journalMissLabels(p.missing);
    const ring = `<div class="checkin-ring${done ? ' is-done' : ''}" style="--p:${p.percent}" aria-hidden="true"><span>${done ? '✓' : p.percent + ' %'}</span></div>`;
    let title, body, btn;
    if (done) {
      title = 'Tages-Check-in: 100 %';
      body = 'Alles ausgefüllt – danke! Du kannst den Eintrag jederzeit ändern.';
      btn = '<a class="btn sec" href="tagebuch.html">Ansehen</a>';
    } else if (p.filled > 0) {
      title = 'Tages-Check-in: ' + p.percent + ' %';
      body = 'Noch offen: ' + miss.join(', ') + '. Du kannst den Rest später ergänzen.';
      btn = '<a class="btn" href="tagebuch.html">Weiter ausfüllen</a>';
    } else {
      title = 'Tages-Check-in: 0 %';
      body = 'Stress, Schlaf, Hunger, Wasser und Energie – du kannst auch nur einzelne Werte eintragen und später weitermachen.';
      btn = '<a class="btn" href="tagebuch.html">Jetzt ausfüllen</a>';
    }
    return `<div class="card checkin-progress${done ? ' ok is-done' : ''}" id="checkin-progress">
      <div class="checkin-prog-row">
        ${ring}
        <div class="checkin-prog-text">
          <h2>${title}</h2>
          <p class="small">${esc(body)}</p>
          ${btn}
        </div>
      </div>
    </div>`;
  }

  /* Service Worker auf jeder Seite: neue Version kommt auch in der iPhone-PWA an.
     Registriert erst nach dem Laden (die Seite bekommt die Leitung zuerst). Neu laden nur bei einem Update,
     nicht beim allerersten Installieren (da hat die Seite schon alles frisch vom Netz). */
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    const hatteSW = !!navigator.serviceWorker.controller;
    const reg = () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
    if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg, { once: true });
    let swReloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (swReloading || !hatteSW) return;
      swReloading = true;
      location.reload();
    });
  }

  window.App = { Kiko, profile, fuelltCheckin, hatKiko, sichtbareApps, wipeKamiKiko, avatarHtml, ICONS, icon, APPS, setTabBadge, CFG, SLOTS, getToken, setToken, clearToken, viennaNow, addDays, addMon, dow, weekStart, diffDays, dm, dmy, wdShort, isoWeek, PERIODE_ERSTE, periodeRegel, periodeStart, periodeEnde, periodeVonDatum, periodeVonRechnung, periodeSpanne, periodeLabel, sparenUebersicht, unternehmungenAusgaben, fmt1, sgn, esc, defaultSlot, isDue, load, update, loadFile, updateFile, cachedFile, saveEntry, find, parseWeight, dailyAverages, regression, summary, nav, ensureData, weekSlots, ApiError, emptyPlan, eatenKey, loadPlan, savePlan, readPlanCache, JOURNAL_PATH, JOURNAL_PENDING, JOURNAL_MISS_LABELS, STRESS_KEYS, STRESS_VALS, emptyJournal, raidRequired, requiredStress, parseTime, sleepHours, fmtHours, journalMissing, journalComplete, journalRequired, journalProgress, journalMissLabels, hasJournalContent, mergeJournalEntry, finalizeJournalEntry, cacheJournalEntry, loadJournal, saveJournal, saveJournalEntry, readJournalCache, readJournalPending, mountCheckinBanner, checkinProgressHtml, JOURNAL_START, WATER_GLASS, WATER_GOAL, waterLiters, fmtL, waterEntered, hasV2Fields, needsV2, v1Complete, STRESS_FACES, STRESS_TITLES, ENERGY_TITLES, wellbeingExpected, wellbeingFace, wellbeingTableHtml };
})();
