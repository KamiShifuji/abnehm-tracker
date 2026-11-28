(async function () {
  const A = App; A.nav('verlauf');
  const root = document.getElementById('root');
  const data = await A.ensureData(root); if (!data) return;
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
  <p class="small" style="margin-top:12px">Die Trendlinie ist eine gerade Linie durch die Tagesmittelwerte (Ausgleichsgerade). Sie braucht mindestens 3 Tage mit Werten. Tagesschwankungen von 1–2 kg sind normal.</p>`;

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
    chart = new Chart(document.getElementById('c'), {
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
    });
  }
  draw(false);
  document.getElementById('prog').onchange = e => draw(e.target.checked);
})();
