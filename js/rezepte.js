(function () {
  'use strict';
  const A = App;
  A.nav('rezepte');
  const byId = Object.fromEntries(RECIPES.map(r => [r.id, r]));
  const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  let view = 'plan', cat = 'Alle', q = '';
  let plan = A.emptyPlan();
  let syncNote = '';

  const $ = id => document.getElementById(id);
  const showSync = (t, cls) => {
    const el = $('sync');
    if (!t) { el.className = 'msg'; el.textContent = ''; return; }
    el.className = 'msg show ' + cls; el.textContent = t;
  };

  function rateBar(id) {
    const cur = plan.ratings[id] && plan.ratings[id].value;
    const btn = (v, icon, label) =>
      `<button type="button" class="rate-btn ${cur === v ? 'on' : ''}" data-rate="${A.esc(id)}" data-v="${v}" title="${label}" aria-label="${label}" aria-pressed="${cur === v}">${icon}</button>`;
    return `<div class="rate" role="group" aria-label="Bewertung">${btn('up', '👍', 'Daumen hoch')}${btn('mid', '👌', 'Geht so')}${btn('down', '👎', 'Daumen runter')}</div>`;
  }
  function eatenBox(date, slot) {
    const on = !!(plan.eaten[A.eatenKey(date, slot)] && plan.eaten[A.eatenKey(date, slot)].eaten);
    return `<label class="eaten"><input type="checkbox" data-eaten-date="${date}" data-eaten-slot="${slot}" ${on ? 'checked' : ''}> Gegessen</label>`;
  }
  function detailsOf(r) {
    return `<details><summary>Zutaten &amp; Zubereitung</summary>
      <b>Zutaten (1 Portion)</b><ul>${r.ing.map(i => `<li>${A.esc(i[1])} ${A.esc(i[0])}</li>`).join('')}</ul>
      <b>Zubereitung</b><ol>${r.steps.map(s => `<li>${A.esc(s)}</li>`).join('')}</ol>
      ${r.partner ? `<p class="note">👫 <b>Für den Partner:</b> ${A.esc(r.partner)}</p>` : ''}
      ${r.note ? `<p class="note">💡 ${A.esc(r.note)}</p>` : ''}</details>`;
  }
  function scheduleFor(r) {
    const hits = (window.MEAL_SCHEDULE || []).filter(x => r.cats.some(c => x.cats.includes(c)));
    if (!hits.length) return { pills: '', note: '' };
    const times = hits.map(x => x.time);
    const unique = [...new Set(times)];
    const pills = unique.map(t => `<span class="pill time">🕐 ${A.esc(t)}</span>`).join('');
    const note = `<p class="note time-hint">🕐 ${A.esc(hits.map(x => x.text).join(' '))}</p>`;
    return { pills, note };
  }
  function recipeMeta(r) {
    const sch = scheduleFor(r);
    return `<div class="meta"><span class="pill">⏱ ${r.time} Min.</span><span class="pill k">ca. ${r.kcal} kcal</span><span class="pill p">ca. ${r.protein} g Eiweiß</span>${sch.pills}${r.iron ? '<span class="pill">🩸 eisenreich</span>' : ''}${r.cats.map(c => `<span class="pill">${c}</span>`).join('')}</div>${sch.note}`;
  }

  function drawAll() {
    const list = RECIPES.filter(r => (cat === 'Alle' || r.cats.includes(cat)) && (!q || (r.name + ' ' + r.ing.map(i => i[0]).join(' ')).toLowerCase().includes(q)));
    const note = $('breakfast-note');
    if (note) note.classList.toggle('hide', cat !== 'Frühstück');
    $('count').textContent = list.length + ' Rezept' + (list.length === 1 ? '' : 'e');
    $('list').innerHTML = list.map(r => `<div class="card rec" data-rid="${A.esc(r.id)}"><h3>${A.esc(r.name)}</h3>
      ${recipeMeta(r)}${detailsOf(r)}
      <div class="rec-actions">${rateBar(r.id)}</div></div>`).join('') || '<div class="card">Nichts gefunden.</div>';
  }

  const fmtScale = sc => (sc === 1 ? '1' : String(sc).replace('.', ','));
  function mealTotals(m) {
    const r = byId[m.recipe]; const sc = m.scale || 1;
    let kcal = r.kcal * sc, protein = r.protein * sc;
    (m.sides || []).forEach(id => { const x = byId[id]; if (x) { kcal += x.kcal; protein += x.protein; } });
    return { kcal: Math.round(kcal), protein: Math.round(protein) };
  }
  function dayTotals(meals) {
    return meals.reduce((a, m) => {
      if (byId[m.recipe]) { const t = mealTotals(m); a.kcal += t.kcal; a.protein += t.protein; }
      return a;
    }, { kcal: 0, protein: 0 });
  }

  function drawPlan() {
    const now = A.viennaNow();
    const ws = A.weekStart(now.date);
    const we = A.addDays(ws, 6);
    const iw = A.isoWeek(ws);
    $('plan-meta').innerHTML = `<b>KW ${iw.week}</b> · Mo ${A.dm(ws)}–So ${A.dmy(we)}. Heute ist ${WD_LONG[A.dow(now.date)]}, ${A.dmy(now.date)}. Der Plan wiederholt sich jede Woche.`;
    $('plan').innerHTML = WEEK_PLAN.map((day, i) => {
      const date = A.addDays(ws, i);
      const isToday = date === now.date;
      const meals = day.meals.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
      const tot = dayTotals(meals);
      const eatenN = meals.filter(m => plan.eaten[A.eatenKey(date, m.slot)] && plan.eaten[A.eatenKey(date, m.slot)].eaten).length;
      const cards = meals.map(m => {
        const r = byId[m.recipe];
        if (!r) return '';
        const sc = m.scale || 1;
        const t = mealTotals(m);
        const sides = (m.sides || []).map(id => byId[id]).filter(Boolean);
        const sideHtml = sides.length ? `<p class="note sides">➕ <b>Dazu:</b> ${sides.map(x => `${A.esc(x.name.replace(/^Beilage: /, ''))} (ca. ${x.kcal} kcal)`).join(' · ')}</p>` : '';
        const scaleHtml = sc !== 1 ? `<span class="pill scale">Portion ×${fmtScale(sc)}</span>` : '';
        const scaleNote = sc !== 1 ? `<p class="note">⚖️ Conny isst ${fmtScale(sc)} Portionen: alle Mengen unten ×${fmtScale(sc)} nehmen.</p>` : '';
        const timeHint = m.hint ? `<p class="note time-hint">${A.esc(m.hint)}</p>` : '';
        return `<div class="card rec meal" data-rid="${A.esc(r.id)}">
          <div class="meal-head"><div class="meal-label">${A.esc(m.label)}</div><span class="pill time">🕐 ${A.esc(m.time)}</span></div>
          <h3>${A.esc(r.name)}</h3>
          <div class="meta"><span class="pill">⏱ ${r.time} Min.</span><span class="pill k">ca. ${t.kcal} kcal</span><span class="pill p">ca. ${t.protein} g Eiweiß</span>${scaleHtml}${r.iron ? '<span class="pill">🩸 eisenreich</span>' : ''}</div>
          ${timeHint}${sideHtml}${scaleNote}${detailsOf(r)}
          <div class="rec-actions">${rateBar(r.id)}${eatenBox(date, m.slot)}</div>
        </div>`;
      }).join('');
      return `<details class="day ${isToday ? 'today' : ''}" ${isToday ? 'open' : ''}>
        <summary><span><b>${WD_LONG[i]}</b> · ${A.dm(date)}${isToday ? ' · heute' : ''}</span>
          <span class="day-sum"><span class="pill k">ca. ${tot.kcal} kcal</span> <span class="pill p">ca. ${tot.protein} g Eiweiß</span> <span class="badge ${eatenN === meals.length ? 'ok' : eatenN ? 'grey' : 'grey'}">${eatenN}/${meals.length} gegessen</span></span>
        </summary>
        <div class="day-meals">${cards}</div>
      </details>`;
    }).join('');
    const todayEl = document.querySelector('details.day.today');
    if (todayEl) setTimeout(() => todayEl.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  }

  function setView(v) {
    view = v;
    $('plan-view').classList.toggle('hide', v !== 'plan');
    $('all-view').classList.toggle('hide', v !== 'all');
    $('views').querySelectorAll('button').forEach(b => {
      const on = b.dataset.view === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });
    if (v === 'all') drawAll(); else drawPlan();
  }

  function redraw() { if (view === 'all') drawAll(); else drawPlan(); }

  async function setRating(id, value) {
    const cur = plan.ratings[id] && plan.ratings[id].value;
    const next = cur === value ? null : value;
    if (next) plan.ratings[id] = { value: next, ts: new Date().toISOString() };
    else delete plan.ratings[id];
    redraw();
    try {
      const res = await A.savePlan(d => {
        if (next) d.ratings[id] = { value: next, ts: new Date().toISOString() };
        else delete d.ratings[id];
      }, 'Bewertung ' + id);
      plan = res.data;
      if (res.source === 'local') showSync('Ohne Token: Bewertung nur auf diesem Gerät gespeichert. Unter Einstellungen kannst du sie dauerhaft sichern.', 'info');
      else showSync('', '');
    } catch (e) { showSync(e.message + ' — Bewertung liegt vorerst nur auf diesem Gerät.', 'err'); }
  }
  async function setEaten(date, slot, on) {
    const key = A.eatenKey(date, slot);
    if (on) {
      const meal = (WEEK_PLAN[A.dow(date)] || { meals: [] }).meals.find(m => m.slot === slot);
      plan.eaten[key] = { eaten: true, ts: new Date().toISOString(), recipe: meal ? meal.recipe : undefined };
    } else delete plan.eaten[key];
    redraw();
    try {
      const res = await A.savePlan(d => {
        if (on) {
          const meal = (WEEK_PLAN[A.dow(date)] || { meals: [] }).meals.find(m => m.slot === slot);
          d.eaten[key] = { eaten: true, ts: new Date().toISOString(), recipe: meal ? meal.recipe : undefined };
        } else delete d.eaten[key];
      }, (on ? 'Gegessen ' : 'Nicht gegessen ') + date + ' ' + slot);
      plan = res.data;
      if (res.source === 'local') showSync('Ohne Token: Häkchen nur auf diesem Gerät gespeichert. Unter Einstellungen kannst du sie dauerhaft sichern.', 'info');
      else showSync('', '');
    } catch (e) { showSync(e.message + ' — Häkchen liegt vorerst nur auf diesem Gerät.', 'err'); }
  }

  $('views').onclick = e => { const b = e.target.closest('button'); if (b) setView(b.dataset.view); };
  const chips = $('chips');
  const cats = ['Alle', 'Frühstück', 'Mittag', 'Abendessen', 'Snack', 'Beilage'];
  chips.innerHTML = cats.map(c => `<button type="button" class="chip ${c === cat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('');
  chips.onclick = e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; chips.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); drawAll(); };
  $('q').oninput = e => { q = e.target.value.toLowerCase(); drawAll(); };

  document.body.addEventListener('click', e => {
    const rb = e.target.closest('button[data-rate]');
    if (rb) { e.preventDefault(); setRating(rb.dataset.rate, rb.dataset.v); }
  });
  document.body.addEventListener('change', e => {
    const cb = e.target.closest('input[data-eaten-date]');
    if (cb) setEaten(cb.dataset.eatenDate, cb.dataset.eatenSlot, cb.checked);
  });

  (async () => {
    try {
      const res = await A.loadPlan();
      plan = res.data;
      if (res.source === 'local') syncNote = 'local';
      else if (res.source === 'cache') showSync('Keine Verbindung zum Daten-Repo – zeige zuletzt gespeicherte Bewertungen von diesem Gerät.', 'info');
      else if (res.source === 'new' && !A.getToken()) syncNote = 'local';
    } catch (e) {
      plan = A.readPlanCache() || A.emptyPlan();
      showSync(e.message, 'err');
    }
    setView('plan');
    if (syncNote === 'local' && !A.getToken()) {
      showSync('Ohne Zugangs-Token bleiben Bewertungen und Häkchen nur auf diesem Gerät. Unter Einstellungen kannst du sie dauerhaft sichern.', 'info');
    }
  })();
})();
