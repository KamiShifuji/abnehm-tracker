(async function () {
  const A = App; A.nav('woche');
  const root = document.getElementById('root');
  const data = await A.ensureData(root); if (!data) return;
  let journal = A.emptyJournal();
  try { journal = (await A.loadJournal()).data; } catch (e) {}
  const now = A.viennaNow();
  const first = A.weekStart(data.start.date), cur = A.weekStart(now.date);
  const weeks = []; for (let w = first; w <= cur; w = A.addDays(w, 7)) weeks.push(w);
  const stat = ws => {
    const rows = A.weekSlots(data, ws, now);
    const vals = []; let missing = 0, req = 0, future = 0;
    rows.forEach(r => A.SLOTS.forEach(s => { const c = r.slots[s]; if (c.entry) vals.push(c.entry.weight); if (c.status === 'miss') missing++; if (c.required) { req++; if (!c.due && !c.entry) future++; } }));
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    return { rows, vals, missing, avg, min: vals.length ? Math.min(...vals) : null, max: vals.length ? Math.max(...vals) : null, future, req };
  };
  const stats = {}; weeks.forEach(w => stats[w] = stat(w));

  const LVL = { low: '😌', mid: '😐', high: '😫' };
  const CATS = [['allgemein', 'Allgemein'], ['luca', 'Luca'], ['haushalt', 'Haushalt'], ['raid', 'Raid']];
  function weekWell(ws) {
    const days = []; for (let i = 0; i < 7; i++) days.push(A.addDays(ws, i));
    const opt = journal.optimalSleepHours || 7;
    let done = 0, miss = 0, hours = [];
    days.forEach(d => {
      const e = journal.entries[d];
      if (e && e.sleep && isFinite(+e.sleep.hours)) hours.push(+e.sleep.hours);
      if (!A.wellbeingExpected(d, now)) return;
      if (A.journalComplete(e, d)) done++;
      else miss++;
    });
    if (!done && !miss) return '';
    const avg = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : null;
    const cats = CATS.map(([k, label]) => {
      const c = { low: 0, mid: 0, high: 0 }; let n = 0;
      days.forEach(d => {
        if (k === 'raid' && !A.raidRequired(d)) return;
        const v = journal.entries[d] && journal.entries[d].stress && journal.entries[d].stress[k];
        if (v && c[v] != null) { c[v]++; n++; }
      });
      if (!n) return `<div class="stat"><small>${label}</small><b>–</b></div>`;
      const txt = ['low', 'mid', 'high'].filter(v => c[v]).map(v => LVL[v] + c[v]).join(' ');
      return `<div class="stat"><small>${label}</small><b>${txt}</b></div>`;
    }).join('');
    const missTxt = miss ? `<span class="badge bad">${miss} Check-in${miss > 1 ? 's' : ''} fehlt${miss > 1 ? 'en' : ''}</span>` : `<span class="badge ok">Check-ins komplett ✓</span>`;
    const dlt = avg == null ? '–' : `<span class="${avg >= opt ? 'down' : 'up'}">${A.sgn(avg - opt)} h</span>`;
    const LVLH = { low: '😌', mid: '😐', high: '😫' };
    function lvlCounts(getter) {
      const c = { low: 0, mid: 0, high: 0 }; let n = 0;
      days.forEach(d => { const v = getter(journal.entries[d]); if (v && c[v] != null) { c[v]++; n++; } });
      if (!n) return '–';
      return ['low', 'mid', 'high'].filter(v => c[v]).map(v => LVLH[v] + c[v]).join(' ');
    }
    const waters = []; let moveDays = 0, moveMin = 0, periodDays = 0, dumpDays = 0, ironDays = 0;
    days.forEach(d => {
      const e = journal.entries[d]; if (!e) return;
      if (A.waterEntered(e.water)) waters.push(e.water.liters != null ? +e.water.liters : A.waterLiters(e.water.glasses));
      if (e.movement && e.movement.done === true) { moveDays++; if (e.movement.minutes) moveMin += e.movement.minutes; }
      if (e.period === true) periodDays++;
      if (e.dumping && e.dumping.yes === true) dumpDays++;
      if (e.iron === true) ironDays++;
    });
    const wGoal = journal.waterGoalLiters || A.WATER_GOAL || 2;
    const avgW = waters.length ? waters.reduce((a, b) => a + b, 0) / waters.length : null;
    const hung = lvlCounts(e => e && e.hunger);
    const ener = lvlCounts(e => e && e.energy);
    const table = A.wellbeingTableHtml(journal, days, now);
    return `<div class="week-well">
      <h3>Stress, Schlaf &amp; Alltag</h3>
      <p class="small" style="margin:0 0 8px">${missTxt} · ${done} von ${done + miss} Tagen</p>
      ${table}
      <div class="stats compact">
        <div class="stat"><small>Schlaf-Ø</small><b>${avg != null ? A.fmtHours(avg) : '–'}</b></div>
        <div class="stat"><small>vs. Optimal ${A.fmtHours(opt)}</small><b>${dlt}</b></div>
        <div class="stat"><small>Wasser-Ø</small><b>${avgW != null ? A.fmtL(avgW) : '–'}</b></div>
        <div class="stat"><small>vs. Ziel ${A.fmtL(wGoal)}</small><b>${avgW == null ? '–' : `<span class="${avgW >= wGoal ? 'down' : 'up'}">${A.sgn(avgW - wGoal)} l</span>`}</b></div>
        ${cats}
        <div class="stat"><small>Hunger</small><b>${hung}</b></div>
        <div class="stat"><small>Energie</small><b>${ener}</b></div>
        <div class="stat"><small>Bewegung</small><b>${moveDays ? moveDays + ' Tage, ' + moveMin + ' Min.' : '–'}</b></div>
        <div class="stat"><small>Periode / Dumping / Eisen</small><b>${periodDays} / ${dumpDays} / ${ironDays} Tage</b></div>
      </div>
    </div>`;
  }
  const html = weeks.slice().reverse().map((ws, idx) => {
    const s = stats[ws], prev = stats[A.addDays(ws, -7)];
    const iw = A.isoWeek(ws), we = A.addDays(ws, 6);
    const delta = (s.avg != null && prev && prev.avg != null) ? s.avg - prev.avg : null;
    const badge = s.missing ? `<span class="badge bad">${s.missing} fehlt${s.missing > 1 ? 'en' : ''}</span>` : s.future ? `<span class="badge grey">läuft noch</span>` : `<span class="badge ok">komplett ✓</span>`;
    const cell = (r, sl) => {
      const c = r.slots[sl], link = `index.html?date=${r.date}&slot=${sl}`;
      if (c.status === 'done') return `<td class="done"><a href="${link}">${A.fmt1(c.entry.weight)}</a></td>`;
      if (c.status === 'miss') return `<td class="miss"><a href="${link}">fehlt</a></td>`;
      return `<td class="na">–</td>`;
    };
    const table = `<table><tr><th>Tag</th><th>☀️ 9:00</th><th>🌙 19:30</th></tr>` +
      s.rows.map(r => `<tr><td>${A.wdShort(r.date)} ${A.dm(r.date)}</td>${cell(r, 'morgens')}${cell(r, 'abends')}</tr>`).join('') + '</table>';
    const dtxt = delta == null ? '–' : `<span class="${delta < 0 ? 'down' : delta > 0 ? 'up' : ''}">${A.sgn(delta)} kg</span>`;
    const sumry = s.avg == null ? '<p class="small">Noch keine Werte.</p>' : `<div class="stats" style="margin-top:12px">
      <div class="stat"><small>Ø Woche${s.missing || s.future ? ' (bisher)' : ''}</small><b>${A.fmt1(s.avg)} kg</b></div>
      <div class="stat"><small>Änderung zur Vorwoche</small><b>${dtxt}</b></div>
      <div class="stat"><small>Tiefster Wert</small><b>${A.fmt1(s.min)} kg</b></div>
      <div class="stat"><small>Höchster Wert</small><b>${A.fmt1(s.max)} kg</b></div></div>`;
    const well = weekWell(ws);
    return `<details class="week" ${idx < 2 ? 'open' : ''}><summary><span><b>KW ${iw.week}</b> · ${A.dm(ws)}–${A.dm(we)}${we.slice(0, 4)}</span>${badge}</summary><div class="in">${table}${sumry}${well}</div></details>`;
  }).join('');
  root.innerHTML = html;
})();
