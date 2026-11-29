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
  async function loadFile(path) {
    let r;
    try { r = await fetch(apiUrl(path) + '?t=' + Date.now(), { headers: headers(), cache: 'no-store' }); }
    catch (e) { throw new ApiError('Keine Internetverbindung.', 0); }
    if (!r.ok) throw new ApiError(explain(r.status), r.status);
    const j = await r.json();
    return { data: JSON.parse(b64dec(j.content)), sha: j.sha };
  }
  async function load() {
    const r = await loadFile(CFG.path);
    if (!r.data.entries) r.data.entries = [];
    return r;
  }
  async function updateFile(path, mutator, message, emptyFactory) {
    for (let attempt = 0; attempt < 4; attempt++) {
      let data, sha;
      try { ({ data, sha } = await loadFile(path)); }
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
      if (r.ok) return data;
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
  /* ---------- Plan (Bewertungen + Gegessen) ---------- */
  const PLAN_PATH = 'plan.json', PLAN_CACHE = 'abnehm_plan_v1';
  const emptyPlan = () => ({ version: 1, timezone: CFG.tz, ratings: {}, eaten: {} });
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
      data.updated = new Date().toISOString();
      writePlanCache(data);
      return { data, source: 'local' };
    }
    const data = await updateFile(PLAN_PATH, d => {
      if (!d.ratings) d.ratings = {};
      if (!d.eaten) d.eaten = {};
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
  function journalMissing(entry, date) {
    const miss = [];
    const st = (entry && entry.stress) || {};
    requiredStress(date).forEach(k => { if (STRESS_VALS.indexOf(st[k]) < 0) miss.push(k); });
    const sl = (entry && entry.sleep) || {};
    if (!isFinite(parseTime(sl.bed))) miss.push('bed');
    if (!isFinite(parseTime(sl.wake))) miss.push('wake');
    const hrs = sleepHours(sl.bed, sl.wake);
    if (isFinite(parseTime(sl.bed)) && isFinite(parseTime(sl.wake)) && !(hrs >= 2 && hrs <= 16)) miss.push('hours');
    if (needsV2(entry, date)) {
      if (STRESS_VALS.indexOf((entry || {}).hunger) < 0) miss.push('hunger');
      if (STRESS_VALS.indexOf((entry || {}).energy) < 0) miss.push('energy');
      if (!waterEntered((entry || {}).water)) miss.push('water');
    }
    return miss;
  }
  function journalComplete(entry, date) { return journalMissing(entry, date).length === 0; }
  function v1Complete(entry, date) {
    if (!entry) return false;
    const st = entry.stress || {};
    if (requiredStress(date).some(k => STRESS_VALS.indexOf(st[k]) < 0)) return false;
    const sl = entry.sleep || {};
    const hrs = sleepHours(sl.bed, sl.wake);
    return isFinite(parseTime(sl.bed)) && isFinite(parseTime(sl.wake)) && hrs >= 2 && hrs <= 16;
  }
  async function loadJournal() {
    const cached = readJournalCache();
    if (!getToken()) return { data: cached || emptyJournal(), source: 'local' };
    try {
      const { data } = await loadFile(JOURNAL_PATH);
      if (!data.entries) data.entries = {};
      if (!data.optimalSleepHours) data.optimalSleepHours = 7;
      if (!data.waterGoalLiters) data.waterGoalLiters = 2;
      writeJournalCache(data);
      return { data, source: 'remote' };
    } catch (e) {
      if (e.status === 404) return { data: cached || emptyJournal(), source: 'new' };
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
  async function mountCheckinBanner() {
    const main = document.querySelector('main');
    if (!main) return;
    let data;
    try { data = (await loadJournal()).data; } catch (e) { data = emptyJournal(); }
    const now = viennaNow();
    const today = now.date;
    const yest = addDays(today, -1);
    const tEntry = data.entries[today];
    const yEntry = data.entries[yest];
    const todayMiss = today >= JOURNAL_START && !journalComplete(tEntry, today);
    const yestMiss = yest >= JOURNAL_START && !journalComplete(yEntry, yest);
    if (!todayMiss && !yestMiss) return;
    const el = document.createElement('div');
    el.className = 'checkin-banner' + (todayMiss ? '' : ' is-yest');
    el.setAttribute('role', 'status');
    let body = '';
    if (todayMiss) {
      body += `<p><b>Tages-Check-in fehlt noch</b><br>Bitte Stress und Schlaf für heute eintragen – das ist Pflicht.</p>`;
    }
    if (yestMiss) {
      body += todayMiss
        ? `<p class="small" style="margin:6px 0 0">Gestern fehlt ebenfalls – <a href="tagebuch.html?date=${yest}">nachtragen</a>.</p>`
        : `<p><b>Check-in von gestern fehlt noch</b><br>Bitte kurz nachtragen, damit die Woche vollständig bleibt.</p>`;
    }
    const href = todayMiss ? 'tagebuch.html' : 'tagebuch.html?date=' + yest;
    const label = todayMiss ? 'Jetzt ausfüllen' : 'Gestern nachtragen';
    el.innerHTML = `<div class="checkin-banner-text">${body}</div><a class="btn" href="${href}">${label}</a>`;
    main.insertBefore(el, main.firstChild);
  }

  /* ---------- UI ---------- */
  function nav(active) {
    const items = [['index.html', 'heute', '⚖️', 'Heute'], ['tagebuch.html', 'tag', '📔', 'Tag'], ['verlauf.html', 'verlauf', '📉', 'Verlauf'], ['woche.html', 'woche', '📅', 'Woche'], ['rezepte.html', 'rezepte', '🍳', 'Rezepte'], ['einkaufsliste.html', 'einkauf', '🛒', 'Einkauf'], ['einstellungen.html', 'einstellungen', '⚙️', 'Mehr']];
    const n = document.createElement('nav'); n.className = 'tabs';
    n.innerHTML = items.map(i => `<a href="${i[0]}" class="${i[1] === active ? 'on' : ''}"><span>${i[2]}</span>${i[3]}</a>`).join('');
    document.body.appendChild(n);
    if (active !== 'tag') mountCheckinBanner().catch(() => {});
  }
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
      const complete = expected && journalComplete(e, d);
      const miss = expected && !complete;
      const cls = miss ? ' class="miss-soft"' : '';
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
      return `<tr${cls}><td><a href="tagebuch.html?date=${d}">${wdShort(d)} ${dm(d)}</a></td>${sleepTd}${waterTd}<td>${wellbeingFace(st.allgemein)}</td><td>${wellbeingFace(st.luca)}</td><td>${wellbeingFace(st.haushalt)}</td>${raidTd}<td>${wellbeingFace(e && e.hunger)}</td><td>${wellbeingFace(e && e.energy, ENERGY_TITLES)}</td>${moveTd}${pdeTd}</tr>`;
    }).join('');
    const legend = `<p class="well-legend">😌 niedrig · 😐 mittel · 😫 hoch<br>✓ Bewegung · 🌸 Periode · 💧 Dumping · 💊 Eisen · Raid nur Di/Do/So · fehlende Werte: –</p>`;
    return `<div class="well-scroll"><table class="well-table">${head}<tbody>${body}</tbody></table></div>${legend}`;
  }

  window.App = { CFG, SLOTS, getToken, setToken, clearToken, viennaNow, addDays, dow, weekStart, diffDays, dm, dmy, wdShort, isoWeek, fmt1, sgn, esc, defaultSlot, isDue, load, update, loadFile, updateFile, saveEntry, find, parseWeight, dailyAverages, regression, summary, nav, ensureData, weekSlots, ApiError, emptyPlan, eatenKey, loadPlan, savePlan, readPlanCache, JOURNAL_PATH, STRESS_KEYS, STRESS_VALS, emptyJournal, raidRequired, requiredStress, parseTime, sleepHours, fmtHours, journalMissing, journalComplete, loadJournal, saveJournal, readJournalCache, mountCheckinBanner, JOURNAL_START, WATER_GLASS, WATER_GOAL, waterLiters, fmtL, waterEntered, hasV2Fields, needsV2, v1Complete, STRESS_FACES, STRESS_TITLES, ENERGY_TITLES, wellbeingExpected, wellbeingFace, wellbeingTableHtml };
})();
