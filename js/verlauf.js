/* Verlauf (Diagramm, Kennzahlen, Schlaf/Wasser) – seit 30.11.2026 Teil der Seite „Gewicht & Verlauf“ (heute.html).
   Verlauf.mount(container, data, journal) zeichnet alles in den Container; erneuter Aufruf ersetzt den alten Stand. */
(function () {
  let charts = [];
  const keep = c => { charts.push(c); return c; };
  function mount(root, data, journal) {
  charts.forEach(c => { try { c.destroy(); } catch (e) {} }); charts = [];
  const A = App;
  journal = journal || A.emptyJournal();
  const now = A.viennaNow(), sum = A.summary(data);
  const prog = Math.max(0, Math.min(100, sum.lost / (sum.start.weight - sum.goal) * 100));
  let etaTxt;
  if (sum.reached) etaTxt = '🎉 Ziel erreicht!';
  else if (!sum.reg) etaTxt = 'Ab 3 Tagen mit Werten';
  else if (sum.reg.slope >= 0) etaTxt = 'Trend zeigt aktuell nicht nach unten';
  else if (sum.eta) etaTxt = A.dmy(sum.eta);
  else etaTxt = 'noch zu weit weg';
  const wk = sum.perWeek == null ? '–' : `<span class="${sum.perWeek < 0 ? 'down' : 'up'}">${A.sgn(sum.perWeek)} kg</span>`;
  root.innerHTML = `
  <h2 class="sec-h" id="verlauf-h">Verlauf 📉</h2>
  <div class="card"><div class="chart-box"><canvas id="c"></canvas></div>
    <label class="chk" for="prog"><input type="checkbox" id="prog"> Prognose bis zum Ziel anzeigen</label></div>
  <div class="stats">
    <div class="stat"><small>Start (${A.dm(sum.start.date)})</small><b>${A.fmt1(sum.start.weight)} kg</b></div>
    <div class="stat"><small>Aktuell</small><b>${A.fmt1(sum.cur)} kg</b></div>
    <div class="stat"><small>Bisher abgenommen</small><b class="${sum.lost > 0 ? 'down' : ''}">${A.fmt1(sum.lost)} kg</b></div>
    <div class="stat"><small>Noch bis ${A.fmt1(sum.goal)} kg</small><b>${A.fmt1(sum.toGo)} kg</b></div>
    <div class="stat"><small>Ø pro Woche (Trend)</small><b>${wk}</b></div>
    <div class="stat"><small>Voraussichtlich Ziel</small><b style="font-size:1.05rem">${etaTxt}</b></div>
    <div class="stat wide"><small>Fortschritt: ${A.fmt1(prog)} % des Wegs</small><div class="bar"><div style="width:${prog}%"></div></div></div>
  </div>
  <p class="small" style="margin-top:12px">Die Trendlinie ist eine gerade Linie durch die Tagesmittelwerte (Ausgleichsgerade). Sie braucht mindestens 3 Tage mit Werten. Tagesschwankungen von 1–2 kg sind normal.</p>
  <div id="sleep-section"></div>`;
  renderSleep(journal, now);

  const lastDate = sum.days.length ? sum.days[sum.days.length - 1].date : data.start.date;
  function build(withProg) {
    let end = lastDate > now.date ? lastDate : now.date;
    if (withProg && sum.eta) end = sum.eta;
    const labels = []; for (let d = data.start.date; d <= end; d = A.addDays(d, 1)) labels.push(d);
    const byDate = {}; sum.days.forEach(d => byDate[d.date] = d.avg);
    const weights = labels.map(d => byDate[d] != null ? Math.round(byDate[d] * 10) / 10 : null);
    const trend = labels.map(d => { if (!sum.reg) return null; if (d > lastDate && !withProg) return null; return Math.round(sum.reg.at(A.diffDays(data.start.date, d)) * 10) / 10; });
    const all = weights.filter(x => x != null).concat(trend.filter(x => x != null), [data.goal]);
    return { labels, weights, trend, min: Math.floor(Math.min(...all) - 2), max: Math.ceil(Math.max(...all) + 2) };
  }
  let chart;
  function draw(withProg) {
    const b = build(withProg);
    if (chart) chart.destroy();
    if (typeof Chart === 'undefined') { document.querySelector('.chart-box').innerHTML = '<p class="small">Diagramm konnte nicht geladen werden (Internet?).</p>'; return; }
    chart = keep(new Chart(document.getElementById('c'), {
      type: 'line',
      data: { labels: b.labels, datasets: [
        { label: 'Gewicht (Tagesmittel)', data: b.weights, borderColor: '#6aa57a', backgroundColor: '#6aa57a', pointRadius: 4, borderWidth: 2.5, spanGaps: true, tension: .2 },
        { label: 'Trend', data: b.trend, borderColor: '#8fbf9a', borderDash: [6, 4], pointRadius: 0, borderWidth: 2, spanGaps: true },
        { label: 'Ziel ' + A.fmt1(data.goal) + ' kg', data: b.labels.map(() => data.goal), borderColor: '#9aa0a6', borderDash: [2, 4], pointRadius: 0, borderWidth: 2 }
      ] },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        scales: {
          y: { min: b.min, max: b.max, title: { display: true, text: 'kg', color: '#9aa0a6' }, ticks: { color: '#9aa0a6' }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } },
          x: { ticks: { color: '#9aa0a6', maxTicksLimit: 6, callback: function (v) { const d = this.getLabelForValue(v); return A.dm(d); } }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } }
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, color: '#e4e6e8' } },
          tooltip: { backgroundColor: '#2c3035', titleColor: '#e4e6e8', bodyColor: '#e4e6e8', borderColor: '#3a3f45', borderWidth: 1, callbacks: { title: i => A.dmy(i[0].label) } }
        } }
    }));
  }
  draw(false);
  document.getElementById('prog').onchange = e => draw(e.target.checked);

  function renderSleep(journal, now) {
    const box = document.getElementById('sleep-section');
    if (!box) return;
    const opt = journal.optimalSleepHours || 7;
    const start = '2026-11-28';
    const days = [];
    for (let d = start; d <= now.date; d = A.addDays(d, 1)) days.push(d);
    const actual = days.map(d => {
      const e = journal.entries[d];
      return e && e.sleep && isFinite(+e.sleep.hours) ? +e.sleep.hours : null;
    });
    const last7 = actual.slice(-7).filter(x => x != null);
    const avg7 = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : null;
    const has = actual.some(x => x != null);
    const vals = actual.filter(x => x != null);
    const ymin = has ? Math.max(0, Math.floor(Math.min(opt, 7, ...vals) - 1)) : 4;
    const ymax = has ? Math.min(16, Math.ceil(Math.max(opt, 9, ...vals) + 1)) : 12;

    const LVL = { low: '😌 niedrig', mid: '😐 mittel', high: '😫 hoch' };
    const ENERGY_LVL = { low: '😌 viel Energie', mid: '😐 mittel', high: '😫 sehr müde' };
    const CATS = [['allgemein', 'Allgemein', 'stress'], ['luca', 'Luca', 'stress'], ['haushalt', 'Haushalt', 'stress'], ['raid', 'Raid', 'stress'], ['hunger', 'Hunger', 'direct'], ['energy', 'Energie', 'energy']];
    const win = [];
    for (let d = A.addDays(now.date, -6); d <= now.date; d = A.addDays(d, 1)) win.push(d);
    const sw = CATS.map(([k, label, kind]) => {
      const counts = { low: 0, mid: 0, high: 0 }; let n = 0;
      const map = kind === 'energy' ? ENERGY_LVL : LVL;
      win.forEach(d => {
        if (k === 'raid' && !A.raidRequired(d)) return;
        const e = journal.entries[d];
        const v = kind === 'stress' ? (e && e.stress && e.stress[k]) : (e && e[k === 'hunger' ? 'hunger' : 'energy']);
        if (v && counts[v] != null) { counts[v]++; n++; }
      });
      const parts = ['low', 'mid', 'high'].filter(v => counts[v]).map(v => `<span>${map[v]} ${counts[v]}</span>`).join(' ');
      return `<div class="sw"><b>${label}</b><div class="sw-bar">${n ? parts : '<span class="small">noch keine Werte</span>'}</div></div>`;
    }).join('');

    const waters = days.map(d => {
      const e = journal.entries[d];
      return e && A.waterEntered(e.water) ? (e.water.liters != null ? +e.water.liters : A.waterLiters(e.water.glasses)) : null;
    });
    const hasW = waters.some(x => x != null);
    const last7w = waters.slice(-7).filter(x => x != null);
    const avgW = last7w.length ? last7w.reduce((a, b) => a + b, 0) / last7w.length : null;
    const wGoal = journal.waterGoalLiters || A.WATER_GOAL || 2;
    const wMax = hasW ? Math.max(wGoal + 0.5, Math.ceil((Math.max(...last7w, wGoal) + 0.25) * 2) / 2) : 3;

    box.innerHTML = `
    <h2 style="margin:1.4rem 0 .6rem">Schlaf-Trend</h2>
    ${has ? `<div class="card"><div class="chart-box"><canvas id="sleep-c"></canvas></div>
      <div class="stats" style="margin-top:12px">
        <div class="stat"><small>Ø letzte 7 Tage</small><b>${avg7 != null ? A.fmtHours(avg7) : '–'}</b></div>
        <div class="stat"><small>Optimalschlaf</small><b>${A.fmtHours(opt)}</b></div>
        <div class="stat"><small>Unterschied</small><b class="${avg7 == null ? '' : avg7 >= opt ? 'down' : 'up'}">${avg7 == null ? '–' : A.sgn(avg7 - opt) + ' h'}</b></div>
      </div>
      <p class="small" style="margin-top:10px">Graue gestrichelte Linie: Optimal ${A.fmtHours(opt)}. Grün: tatsächlich geschlafen. Das schattierte Band markiert den empfohlenen Bereich von 7–9 Stunden.</p></div>`
      : `<div class="card"><p>Sobald der erste Tages-Check-in mit Schlafzeiten gespeichert ist, erscheint hier die Kurve mit Optimal- und Ist-Schlaf.</p><a class="btn" href="tagebuch.html">Zum Tages-Check-in</a></div>`}
    <h2 style="margin:1.4rem 0 .6rem">Wasser (Ziel ${A.fmtL(wGoal)})</h2>
    ${hasW ? `<div class="card"><div class="chart-box"><canvas id="water-c"></canvas></div>
      <div class="stats" style="margin-top:12px">
        <div class="stat"><small>Ø letzte 7 Tage</small><b>${avgW != null ? A.fmtL(avgW) : '–'}</b></div>
        <div class="stat"><small>Ziel</small><b>${A.fmtL(wGoal)}</b></div>
        <div class="stat"><small>Unterschied</small><b class="${avgW == null ? '' : avgW >= wGoal ? 'down' : 'up'}">${avgW == null ? '–' : A.sgn(avgW - wGoal) + ' l'}</b></div>
      </div></div>`
      : `<div class="card"><p class="small">Sobald Getrunken eingetragen ist, erscheint hier die Kurve im Vergleich zum Ziel von ${A.fmtL(wGoal)}.</p></div>`}
    <h2 style="margin:1.4rem 0 .6rem">Letzte 7 Tage</h2>
    <div class="week-well week-well-verlauf">${A.wellbeingTableHtml(journal, win, now)}</div>
    <div class="stress-week">${sw}</div>`;

    if (typeof Chart === 'undefined') return;
    if (has) {
      const bandLow = days.map(() => 7), bandHigh = days.map(() => 9);
      keep(new Chart(document.getElementById('sleep-c'), {
        type: 'line',
        data: {
          labels: days,
          datasets: [
            { label: 'Empfohlen 7–9 h', data: bandHigh, borderColor: 'transparent', backgroundColor: 'rgba(106,165,122,.12)', pointRadius: 0, borderWidth: 0, fill: '+1', tension: 0 },
            { label: 'Untergrenze 7 h', data: bandLow, borderColor: 'transparent', backgroundColor: 'rgba(106,165,122,.12)', pointRadius: 0, borderWidth: 0, fill: false, tension: 0 },
            { label: 'Tatsächlicher Schlaf', data: actual, borderColor: '#6aa57a', backgroundColor: '#6aa57a', pointRadius: 4, borderWidth: 2.5, spanGaps: true, tension: .2 },
            { label: 'Optimalschlaf ' + A.fmtHours(opt), data: days.map(() => opt), borderColor: '#9aa0a6', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          scales: {
            y: { min: ymin, max: ymax, title: { display: true, text: 'Stunden', color: '#9aa0a6' }, ticks: { color: '#9aa0a6' }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } },
            x: { ticks: { color: '#9aa0a6', maxTicksLimit: 8, callback: function (v) { return A.dm(this.getLabelForValue(v)); } }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } }
          },
          plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, color: '#e4e6e8', filter: i => i.text.indexOf('Untergrenze') < 0 } },
            tooltip: { backgroundColor: '#2c3035', titleColor: '#e4e6e8', bodyColor: '#e4e6e8', borderColor: '#3a3f45', borderWidth: 1,
              filter: i => i.dataset.label.indexOf('Untergrenze') < 0 && i.dataset.label.indexOf('Empfohlen') < 0,
              callbacks: { title: i => A.dmy(i[0].label), label: c => c.dataset.label + ': ' + (c.parsed.y != null ? A.fmtHours(c.parsed.y) : '–') } }
          }
        }
      }));
    }
    if (hasW) {
      keep(new Chart(document.getElementById('water-c'), {
        type: 'line',
        data: {
          labels: days,
          datasets: [
            { label: 'Getrunken', data: waters, borderColor: '#6aa57a', backgroundColor: '#6aa57a', pointRadius: 4, borderWidth: 2.5, spanGaps: true, tension: .2 },
            { label: 'Ziel ' + A.fmtL(wGoal), data: days.map(() => wGoal), borderColor: '#9aa0a6', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
          scales: {
            y: { min: 0, max: wMax, title: { display: true, text: 'Liter', color: '#9aa0a6' }, ticks: { color: '#9aa0a6' }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } },
            x: { ticks: { color: '#9aa0a6', maxTicksLimit: 8, callback: function (v) { return A.dm(this.getLabelForValue(v)); } }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } }
          },
          plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, color: '#e4e6e8' } },
            tooltip: { backgroundColor: '#2c3035', titleColor: '#e4e6e8', bodyColor: '#e4e6e8', borderColor: '#3a3f45', borderWidth: 1,
              callbacks: { title: i => A.dmy(i[0].label), label: c => c.dataset.label + ': ' + (c.parsed.y != null ? A.fmtL(c.parsed.y) : '–') } }
          }
        }
      }));
    }
  }
  }
  window.Verlauf = { mount };
})();
