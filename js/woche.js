(async function () {
  const A = App; A.nav('woche');
  const root = document.getElementById('root');
  const data = await A.ensureData(root); if (!data) return;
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
    return `<details class="week" ${idx < 2 ? 'open' : ''}><summary><span><b>KW ${iw.week}</b> · ${A.dm(ws)}–${A.dm(we)}${we.slice(0, 4)}</span>${badge}</summary><div class="in">${table}${sumry}</div></details>`;
  }).join('');
  root.innerHTML = html;
})();
