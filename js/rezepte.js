(function () {
  'use strict';
  const A = App;
  A.nav('rezepte');
  const byId = Object.fromEntries(RECIPES.map(r => [r.id, r]));
  const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  let view = 'plan', cat = 'Alle', q = '';
  let plan = A.emptyPlan();
  let syncNote = '';
  let WEEK_PLAN = [];
  let WEEK_META = null;
  let who = 'conny';
  try {
    const w = localStorage.getItem('abnehm_who_v1');
    if (w === 'kami' || w === 'conny') who = w;
  } catch (e) { /* ignore */ }

  const $ = id => document.getElementById(id);
  const showSync = (t, cls) => {
    const el = $('sync');
    if (!t) { el.className = 'msg'; el.textContent = ''; return; }
    el.className = 'msg show ' + cls; el.textContent = t;
  };

  function setWho(w) {
    if (w !== 'conny' && w !== 'kami') return;
    who = w;
    try { localStorage.setItem('abnehm_who_v1', who); } catch (e) { /* ignore */ }
    document.querySelectorAll('.who-btn').forEach(b => {
      const on = b.dataset.who === who;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const hint = $('who-hint');
    if (hint) {
      hint.textContent = who === 'kami'
        ? 'Kamis Variante gilt nur fürs gemeinsame Abendessen um 17:00: dasselbe Gericht, dazu viel Reis, Kartoffeln oder Brot (ca. 800–1.100 kcal). Frühstück, Mittag und Snacks sind hier nur für Conny geplant.'
        : 'Connys bypass-gerechte Portionen, ca. 1.200–1.300 kcal am Tag. Unter Kami siehst du nur die größere Variante fürs gemeinsame Abendessen um 17:00.';
    }
    if (view === 'plan') drawPlan();
    else drawAll();
  }

  function whoBar() {
    return `<div class="who" role="tablist" aria-label="Portion wählen">
      <button type="button" class="who-btn${who === 'conny' ? ' on' : ''}" data-who="conny" aria-pressed="${who === 'conny'}">Conny</button>
      <button type="button" class="who-btn${who === 'kami' ? ' on' : ''}" data-who="kami" aria-pressed="${who === 'kami'}">Kami</button>
    </div>`;
  }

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
  function isLeftover(date, slot) {
    const row = plan.leftovers && plan.leftovers[A.eatenKey(date, slot)];
    return !!(row && row.leftover);
  }
  function leftoverBox(date, slot) {
    const on = isLeftover(date, slot);
    return `<label class="eaten reste-box"><input type="checkbox" data-reste-date="${date}" data-reste-slot="${slot}" ${on ? 'checked' : ''}> Reste vom Vortag</label>`;
  }
  function allPlanDays() {
    const byDate = {};
    (WEEK_HISTORY || []).forEach(d => { if (d && d.date) byDate[d.date] = d; });
    (WEEK_PLAN || []).forEach(d => { if (d && d.date) byDate[d.date] = d; });
    return byDate;
  }
  function mealOn(date, slot) {
    const day = allPlanDays()[date];
    if (!day) return null;
    return (day.meals || []).find(m => m.slot === slot) || null;
  }
  function leftoverSource(date, slot) {
    let d = A.addDays(date, -1);
    const seen = new Set();
    while (d && !seen.has(d) && seen.size < 14) {
      seen.add(d);
      const m = mealOn(d, slot);
      if (!m) return { date: d, meal: null, recipe: null, name: null };
      if (isLeftover(d, slot)) { d = A.addDays(d, -1); continue; }
      const r = byId[m.recipe];
      return { date: d, meal: m, recipe: m.recipe, name: r ? r.name : null };
    }
    return { date: d, meal: null, recipe: null, name: null };
  }
  function leftoverHint(date, slot) {
    const src = leftoverSource(date, slot);
    const prev = A.addDays(date, -1);
    let body = '🍱 <b>Reste vom Vortag, heute nicht kochen.</b>';
    if (src.name && src.date === prev) body += ` Gestern gab es ${A.esc(src.name)}.`;
    else if (src.name && src.date) body += ` Zuletzt gekocht am ${A.dm(src.date)}: ${A.esc(src.name)}.`;
    const planned = mealOn(date, slot);
    const plannedName = planned && byId[planned.recipe] ? byId[planned.recipe].name : '';
    const statt = (plannedName && src.name && plannedName !== src.name)
      ? `<span class="statt">Statt ${A.esc(plannedName)}.</span>` : '';
    return `<p class="reste-hinweis">${body}${statt}</p>`;
  }

  function scaleList(ing, sc) {
    return ing.map(i => {
      if (window.zutatZeile) return `<li>${A.esc(window.zutatZeile(i[0], i[1], sc))}</li>`;
      const amt = (window.scaleAmt ? window.scaleAmt(i[1], sc) : i[1]);
      return `<li>${A.esc(amt)} ${A.esc(i[0])}</li>`;
    }).join('');
  }

  function detailsOf(r, opts) {
    opts = opts || {};
    const k = window.kamiOf ? window.kamiOf(r) : null;
    const viewWho = opts.who || who;
    if (viewWho === 'kami' && k) {
      const title = k.fixed
        ? `<b>${A.esc(k.name || 'Variante für Kami')}</b>`
        : `<b>Zutaten (Kamis Portion${k.scale && k.scale !== 1 ? ', Mengen ×' + fmtScale(k.scale) : ''})</b>`;
      const base = k.fixed ? '' : `<ul>${scaleList(r.ing, k.scale)}</ul>`;
      const extras = (k.extras && k.extras.length)
        ? `<b>${k.fixed ? 'Zutaten' : 'Zusätzlich für Kami'}</b><ul>${k.extras.map(e => `<li>${A.esc(window.zutatZeile ? window.zutatZeile(e.name, e.amt, 1) : e.amt + ' ' + e.name)}</li>`).join('')}</ul>`
        : '';
      const steps = k.fixed
        ? ''
        : `<b>Zubereitung</b><ol>${r.steps.map(s => `<li>${A.esc(s)}</li>`).join('')}</ol>`;
      const note = k.note ? `<p class="note">👫 <b>Variante für Kami:</b> ${A.esc(k.note)}</p>` : '';
      const cnote = r.note && !k.fixed ? `<p class="note">💡 ${A.esc(r.note)}</p>` : '';
      return `<details><summary>Zutaten &amp; Zubereitung</summary>
        ${title}${base}${extras}${steps}${note}${cnote}</details>`;
    }
    const sc = opts.scale || 1;
    const portion = sc !== 1
      ? `<b>Zutaten (Connys Portion ×${fmtScale(sc)})</b><ul>${scaleList(r.ing, sc)}</ul>`
      : `<b>Zutaten (1 Portion, Conny)</b><ul>${scaleList(r.ing, 1)}</ul>`;
    const kamiHint = k
      ? `<p class="note">👫 Dieselbe Basis, größere Variante unter <b>Kami</b>.</p>`
      : (r.partner ? `<p class="note">👫 <b>Für den Partner:</b> ${A.esc(r.partner)}</p>` : '');
    return `<details><summary>Zutaten &amp; Zubereitung</summary>
      ${portion}
      <b>Zubereitung</b><ol>${r.steps.map(s => `<li>${A.esc(s)}</li>`).join('')}</ol>
      ${kamiHint}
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
    const k = window.kamiOf ? window.kamiOf(r) : null;
    const useK = who === 'kami' && k;
    const kcal = useK ? k.kcal : r.kcal;
    const protein = useK ? k.protein : r.protein;
    const whoPill = useK ? '<span class="pill who-pill">Kami</span>' : (k ? '<span class="pill who-pill">Conny</span>' : '');
    const title = useK && k.fixed ? `<h3>${A.esc(k.name)}</h3><p class="note">Statt des Shakes, während Conny frühstückt.</p>` : `<h3>${A.esc(r.name)}</h3>`;
    return { title, meta: `<div class="meta">${whoPill}<span class="pill">⏱ ${r.time} Min.</span><span class="pill k">ca. ${kcal} kcal</span><span class="pill p">ca. ${protein} g Eiweiß</span>${sch.pills}${r.iron ? '<span class="pill">🩸 eisenreich</span>' : ''}${r.cats.map(c => `<span class="pill">${c}</span>`).join('')}</div>${sch.note}` };
  }

  function drawAll() {
    const list = RECIPES.filter(r => (cat === 'Alle' || r.cats.includes(cat)) && (!q || (r.name + ' ' + r.ing.map(i => i[0]).join(' ')).toLowerCase().includes(q)));
    const note = $('breakfast-note');
    if (note) note.classList.toggle('hide', cat !== 'Frühstück');
    $('count').textContent = list.length + ' Rezept' + (list.length === 1 ? '' : 'e');
    $('list').innerHTML = list.map(r => {
      const k = window.kamiOf ? window.kamiOf(r) : null;
      const bar = k ? whoBar() : '';
      const m = recipeMeta(r);
      return `<div class="card rec" data-rid="${A.esc(r.id)}">${bar}${m.title}
        ${m.meta}${detailsOf(r)}
        <div class="rec-actions">${rateBar(r.id)}</div></div>`;
    }).join('') || '<div class="card">Nichts gefunden.</div>';
  }


  let WEEK_HISTORY = [];
  /* Wochenplan + Verlauf: frisch vom Server (gleichzeitig), zuletzt geladener Stand liegt für die Sofort-Anzeige im localStorage */
  const WP_CACHE = 'abnehm_wochenplan_v1';
  function applyWeek(meta, hist) {
    WEEK_META = meta;
    WEEK_PLAN = WEEK_META.days || [];
    WEEK_HISTORY = [];
    (hist && hist.weeks || []).forEach(w => (w.days || []).forEach(d => { if (d && d.date) WEEK_HISTORY.push(d); }));
  }
  function readWeekCache() {
    try { const c = JSON.parse(localStorage.getItem(WP_CACHE) || 'null'); return c && c.meta ? c : null; } catch (e) { return null; }
  }
  async function fetchWeek() {
    const histP = fetch('data/plan-history.json?t=' + Date.now(), { cache: 'no-store' });
    histP.catch(() => {});
    const r = await fetch('data/wochenplan.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('Der Wochenplan konnte nicht geladen werden (HTTP ' + r.status + ').');
    const meta = await r.json();
    let hist = null;
    try { const h = await histP; if (h.ok) hist = await h.json(); } catch (e) { hist = null; }
    try { localStorage.setItem(WP_CACHE, JSON.stringify({ meta, hist })); } catch (e) {}
    return { meta, hist };
  }
  async function loadWeekPlan(p) {
    WEEK_HISTORY = [];
    const { meta, hist } = await (p || fetchWeek());
    applyWeek(meta, hist);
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
  const isCore = m => m.slot === 'fruehstueck' || m.slot === 'abend' || !!m.part2 || (!m.optional && !['zwischen', 'spaet', 'snack', 'snack2'].includes(m.slot));
  const isOptional = m => !!m.optional || ['zwischen', 'spaet'].includes(m.slot);
  function kamiDinnerTotals(meals) {
    return meals.reduce((a, m) => {
      if (m.slot !== 'abend') return a;
      const r = byId[m.recipe];
      const k = r && window.kamiOf ? window.kamiOf(r) : null;
      if (k) { a.kcal += k.kcal; a.protein += k.protein; }
      return a;
    }, { kcal: 0, protein: 0 });
  }

  let planDrawQuiet = false;
  let VIEW_APPENDED = 0;
  /* Einkaufs-Zeitraum: Rezepte und Einkaufsliste decken beide Einkaufs-Samstag bis Freitag ab.
     Einkäufe: 12.12. für 12.–20.12.; 19.12. nur für Mo 21.–Fr 25.12. (Sa/So 19./20. schon gekauft);
     ab 26.12. jeder Samstag für Samstag bis folgenden Freitag.
     Angezeigt werden alle geplanten Tage bis zum Ende des Zeitraums, dessen Liste schon da ist
     (ab dem Freitagslauf also bis zum Freitag nach dem nächsten Einkauf). Vergangene Tage sind ausgeblendet. */
  function shopPeriods() {
    const out = [{ shop: '2026-12-12', a: '2026-12-12', b: '2026-12-20' }, { shop: '2026-12-19', a: '2026-12-21', b: '2026-12-25' }];
    let s = '2026-12-26';
    for (let i = 0; i < 120; i++) { out.push({ shop: s, a: s, b: A.addDays(s, 6) }); s = A.addDays(s, 7); }
    return out;
  }
  function planDaysForView(now) {
    const byDate = {};
    (WEEK_HISTORY || []).forEach(d => { if (d && d.date) byDate[d.date] = d; });
    (WEEK_PLAN || []).forEach(d => { if (d && d.date) byDate[d.date] = d; });
    const all = Object.keys(byDate).sort();
    const plannedUntil = all.length ? all[all.length - 1] : null;
    const today = now.date;
    const periods = shopPeriods();
    // Zeitraum, in dem heute liegt (vor dem 12.12.: der erste)
    let cur = periods[0];
    periods.forEach(p => { if (today >= p.a) cur = p; });
    let end = cur.b;
    const idx = periods.indexOf(cur);
    const next = periods[idx + 1];
    // Ab Freitag vor dem nächsten Einkauf: wenn dessen Tage schon geplant sind, bis zu seinem Ende zeigen
    if (next && today >= A.addDays(next.shop, -1) && plannedUntil && plannedUntil >= next.b) end = next.b;
    // Sonderfall 19./20.12.: nächster Zeitraum beginnt erst Mo 21.12.
    if (next && today >= next.shop && today < next.a && plannedUntil && plannedUntil >= next.b) end = next.b;
    const start = (WEEK_META && WEEK_META.start) || (WEEK_PLAN[0] && WEEK_PLAN[0].date) || today;
    const from = start < today ? start : (today < start ? today : start);
    const days = all.filter(d => d >= from && d <= end).map(d => byDate[d]);
    const appended = days.filter(d => WEEK_META && WEEK_META.end && d.date > WEEK_META.end).length;
    return { days, appended, end };
  }
  let showPast = false;

  function drawPlan() {
    const now = A.viennaNow();
    const ws = (WEEK_META && WEEK_META.start) || A.weekStart(now.date);
    const we = (WEEK_META && WEEK_META.end) || A.addDays(ws, 6);
    const weekLabel = (WEEK_META && WEEK_META.week && /W(\d+)/.test(WEEK_META.week))
      ? String(parseInt(WEEK_META.week.split('W')[1], 10))
      : String(A.isoWeek(ws).week);
    const openDates = new Set([...document.querySelectorAll('details.day[open]')].map(el => el.dataset.date).filter(Boolean));
    const view = planDaysForView(now);
    VIEW_APPENDED = view.appended;
    $('plan-meta').innerHTML = `<b>KW ${weekLabel}</b> · Mo ${A.dm(ws)}–So ${A.dmy(we)}. Heute ist ${WD_LONG[A.dow(now.date)]}, ${A.dmy(now.date)}. ${VIEW_APPENDED ? `Darunter schon die nächsten Tage bis Freitag ${A.dm(A.addDays(we, 5))} – so siehst du alles, was du bis zum nächsten Einkauf brauchst.` : 'Der Plan gilt für diese Woche.'} Gemeinsames Abendessen um 17:00: Conny ihre Portion, Kami die größere Variante (nur diese Mahlzeit). Reste vom Vortag: Haken setzen, dann wird an dem Tag nicht neu gekocht.`;
    $('plan').innerHTML = view.days.map((day, i) => {
      const date = day.date || A.addDays(ws, i);
      if (date < now.date && !showPast) return '';
      const isToday = date === now.date;
      const meals = day.meals.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
      const displayMeal = m => {
        if (!isLeftover(date, m.slot)) return m;
        const src = leftoverSource(date, m.slot);
        return src.meal || m;
      };
      const tot = dayTotals(meals.map(displayMeal));
      const ctot = dayTotals(meals.filter(isCore).map(m => {
        const dm = displayMeal(m);
        return (dm.part2 ? Object.assign({}, dm, { sides: [] }) : dm);
      }));
      const ktot = kamiDinnerTotals(meals.map(displayMeal));
      const ate = m => !!(plan.eaten[A.eatenKey(date, m.slot)] && plan.eaten[A.eatenKey(date, m.slot)].eaten);
      const fixed = meals.filter(m => !isOptional(m));
      const fixedN = fixed.filter(ate).length;
      const optN = meals.filter(m => isOptional(m) && ate(m)).length;
      const cards = meals.map(m => {
        const r = byId[m.recipe];
        if (!r) return '';
        const leftover = isLeftover(date, m.slot);
        const src = leftover ? leftoverSource(date, m.slot) : null;
        const show = leftover && src && src.meal ? src.meal : m;
        const showR = byId[show.recipe] || r;
        const sc = show.scale || 1;
        const opt = isOptional(m);
        const optTag = opt ? '<span class="pill opt-tag">optional – wenn du magst</span>' : '';
        const actions = `<div class="rec-actions">${m.part2 ? '' : rateBar(showR.id)}${leftoverBox(date, m.slot)}${eatenBox(date, m.slot)}</div>`;
        if (m.part2) {
          const t2 = mealTotals(show);
          const dinnerLeft = isLeftover(date, 'abend');
          const packNote = (!leftover && dinnerLeft)
            ? '<p class="note">Heute wird die Hauptmahlzeit nicht gekocht – es gibt kein neues Teil 2 zum Einpacken. Wenn du Reste vom Vortag isst, setz auch hier den Haken.</p>'
            : '';
          const headName = leftover && src && src.name ? src.name : showR.name;
          const title = leftover ? A.esc(headName) : ('🍱 Rest von: ' + A.esc(showR.name));
          return `<div class="card rec meal optional part2${leftover ? ' reste' : ''}" data-rid="${A.esc(showR.id)}" data-slot="${A.esc(m.slot)}">
          <div class="meal-head"><div class="meal-label">${A.esc(m.label)}</div><span class="pill time">🕐 ${A.esc(m.time)}</span></div>
          <h3>${title}</h3>
          ${leftover ? leftoverHint(date, m.slot) : `<div class="meta">${optTag}<span class="pill k">ca. ${t2.kcal} kcal</span><span class="pill p">ca. ${t2.protein} g Eiweiß</span><span class="pill scale">×${fmtScale(sc)}</span></div>`}
          ${leftover ? '' : (m.hint ? `<p class="note time-hint">${A.esc(m.hint)}</p>` : '')}
          ${packNote}
          ${actions}
        </div>`;
        }
        const cookSc = (m.split && m.split.total) || (m.scale || 1);
        const isDinner = m.slot === 'abend';
        const k = isDinner && window.kamiOf ? window.kamiOf(showR) : null;
        const useK = who === 'kami' && k;
        const t = useK ? { kcal: k.kcal, protein: k.protein } : mealTotals(show);
        const sides = (show.sides || []).map(id => byId[id]).filter(Boolean);
        const sideHtml = (!leftover && !useK && sides.length)
          ? `<p class="note sides">➕ <b>Dazu (Conny):</b> ${sides.map(x => `${A.esc(x.name.replace(/^Beilage: /, ''))} (ca. ${x.kcal} kcal)`).join(' · ')}</p>`
          : '';
        const scaleHtml = leftover ? '' : ((!useK && m.split) ? `<span class="pill scale">kochen ×${fmtScale(m.split.total)} · 17:00 ×${fmtScale(m.scale || 1)}</span>` : !useK && (m.scale || 1) !== 1 ? `<span class="pill scale">Portion ×${fmtScale(m.scale || 1)}</span>` : (useK && k.scale && k.scale !== 1 && !k.fixed ? `<span class="pill scale">Kami ×${fmtScale(k.scale)}</span>` : ''));
        const scaleNote = leftover ? '' : (useK
          ? ''
          : (m.split
            ? `<p class="note">🍱 <b>Aufteilen statt Riesenportion:</b> Für Conny ×${fmtScale(m.split.total)} kochen (Mengen unten). Um 17:00 nur 1 Portion plus Beilage, den Rest (×${fmtScale(m.split.later)}) gleich in eine Dose – das ist Teil 2 um 20:00.</p>`
            : ((m.scale || 1) !== 1 ? `<p class="note">⚖️ Conny isst ${fmtScale(m.scale || 1)} Portionen: alle Mengen unten ×${fmtScale(m.scale || 1)} nehmen.</p>` : '')));
        const timeHint = leftover ? '' : (m.hint ? `<p class="note time-hint">${A.esc(m.hint)}</p>` : '');
        const variantHtml = leftover ? '' : (m.variant ? `<p class="note">✨ ${A.esc(m.variant)}</p>` : '');
        const title = leftover && src && src.name
          ? A.esc(src.name)
          : (useK && k.fixed ? A.esc(k.name) : A.esc(showR.name));
        const titleNote = leftover ? leftoverHint(date, m.slot) : (useK && k.fixed ? `<p class="note">Statt des Shakes, während Conny frühstückt.</p>` : '');
        const cookDetails = leftover ? '' : detailsOf(showR, { scale: leftover ? sc : cookSc, who: who });
        const timePill = leftover ? '' : `<span class="pill">⏱ ${showR.time} Min.</span>`;
        return `<div class="card rec meal${opt ? ' optional' : ''}${leftover ? ' reste' : ''}" data-rid="${A.esc(showR.id)}" data-slot="${A.esc(m.slot)}">
          <div class="meal-head"><div class="meal-label">${A.esc(m.label)}</div><span class="pill time">🕐 ${A.esc(m.time)}</span></div>
          ${k ? whoBar() : ''}
          <h3>${title}</h3>${titleNote}
          <div class="meta">${optTag}${timePill}<span class="pill k">ca. ${t.kcal} kcal</span><span class="pill p">ca. ${t.protein} g Eiweiß</span>${scaleHtml}${showR.iron ? '<span class="pill">🩸 eisenreich</span>' : ''}</div>
          ${timeHint}${variantHtml}${sideHtml}${scaleNote}${cookDetails}
          ${actions}
        </div>`;
      }).join('');
      const opened = isToday || openDates.has(date);
      return `<details class="day ${isToday ? 'today' : ''}" data-date="${date}" ${opened ? 'open' : ''}>
        <summary><span><b>${WD_LONG[A.dow(date)]}</b> · ${A.dm(date)}${isToday ? ' · heute' : ''}</span>
          <span class="day-sum">
            <span class="day-who-sum"><span class="pill who-pill">Conny Basis</span> <span class="pill k">ca. ${ctot.kcal} kcal</span> <span class="pill p">ca. ${ctot.protein} g</span></span>
            <span class="day-who-sum"><span class="pill who-pill">mit allem</span> <span class="pill k">ca. ${tot.kcal} kcal</span> <span class="pill p">ca. ${tot.protein} g</span></span>
            <span class="day-who-sum"><span class="pill who-pill">Kami Abend</span> <span class="pill k">ca. ${ktot.kcal} kcal</span> <span class="pill p">ca. ${ktot.protein} g</span></span>
            <span class="badge ${fixedN === fixed.length ? 'ok' : 'grey'}">${fixedN}/${fixed.length} Hauptmahlzeiten</span>${optN ? `<span class="badge ok">+${optN} optional ✓</span>` : ''}
          </span>
        </summary>
        <div class="day-meals">${cards}</div>
      </details>`;
    }).join('');
    const pastN = view.days.filter(d => d.date < now.date).length;
    if (pastN) {
      $('plan').insertAdjacentHTML('afterbegin', `<p class="small past-toggle"><button type="button" class="chip" id="past-toggle" aria-expanded="${showPast}">${showPast ? '▴ Vergangene Tage ausblenden' : `▾ ${pastN} vergangene${pastN === 1 ? 'n' : ''} Tag${pastN === 1 ? '' : 'e'} anzeigen`}</button></p>`);
    }
    const todayEl = document.querySelector('details.day.today');
    if (todayEl && !planDrawQuiet) setTimeout(() => todayEl.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  }

  function setView(v) {
    view = v;
    $('plan-view').classList.toggle('hide', v !== 'plan');
    $('all-view').classList.toggle('hide', v !== 'all');
    $('views').querySelectorAll('button').forEach(b => {
      const on = b.dataset.view === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (v === 'plan') drawPlan();
    else drawAll();
  }

  async function persist(message) {
    try {
      const ratings = plan.ratings || {};
      const eaten = plan.eaten || {};
      const leftovers = plan.leftovers || {};
      const res = await A.savePlan(d => {
        d.ratings = ratings;
        d.eaten = eaten;
        d.leftovers = leftovers;
      }, message || 'Plan aktualisiert');
      if (res && res.data) {
        plan = res.data;
        if (!plan.ratings) plan.ratings = ratings;
        if (!plan.eaten) plan.eaten = eaten;
        if (!plan.leftovers) plan.leftovers = leftovers;
      }
      if (res && res.source === 'local') showSync('Gespeichert auf diesem Gerät. Mit Token landet es auch im Daten-Repo.', 'info');
      else showSync('', '');
    } catch (e) { showSync(e.message + ' — Häkchen liegt vorerst nur auf diesem Gerät.', 'err'); }
  }
  async function setRating(id, v) {
    const cur = plan.ratings[id] && plan.ratings[id].value;
    if (cur === v) delete plan.ratings[id];
    else plan.ratings[id] = { value: v, at: new Date().toISOString() };
    if (view === 'plan') drawPlan(); else drawAll();
    await persist();
  }
  async function setEaten(date, slot, on) {
    const key = A.eatenKey(date, slot);
    if (on) plan.eaten[key] = { eaten: true, at: new Date().toISOString() };
    else delete plan.eaten[key];
    planDrawQuiet = true;
    if (view === 'plan') drawPlan();
    planDrawQuiet = false;
    await persist('Gegessen');
  }
  async function setLeftover(date, slot, on) {
    if (!plan.leftovers) plan.leftovers = {};
    const key = A.eatenKey(date, slot);
    if (on) {
      const src = leftoverSource(date, slot);
      plan.leftovers[key] = {
        leftover: true,
        at: new Date().toISOString(),
        from: src.recipe || undefined,
        fromName: src.name || undefined,
        fromDate: src.date || undefined
      };
    } else delete plan.leftovers[key];
    planDrawQuiet = true;
    if (view === 'plan') drawPlan();
    planDrawQuiet = false;
    await persist('Reste vom Vortag');
  }

  $('views').onclick = e => { const b = e.target.closest('button'); if (b) setView(b.dataset.view); };
  const chips = $('chips');
  const cats = ['Alle', 'Frühstück', 'Mittag', 'Abendessen', 'Snack', 'Beilage'];
  chips.innerHTML = cats.map(c => `<button type="button" class="chip ${c === cat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('');
  chips.onclick = e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; chips.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); drawAll(); };
  $('q').oninput = e => { q = e.target.value.toLowerCase(); drawAll(); };

  document.body.addEventListener('click', e => {
    const wb = e.target.closest('button[data-who]');
    if (wb) { e.preventDefault(); setWho(wb.dataset.who); return; }
    if (e.target.closest('#past-toggle')) { showPast = !showPast; planDrawQuiet = true; drawPlan(); planDrawQuiet = false; return; }
    const rb = e.target.closest('button[data-rate]');
    if (rb) { e.preventDefault(); setRating(rb.dataset.rate, rb.dataset.v); }
  });
  document.body.addEventListener('change', e => {
    const rb = e.target.closest('input[data-reste-date]');
    if (rb) { setLeftover(rb.dataset.resteDate, rb.dataset.resteSlot, rb.checked); return; }
    const cb = e.target.closest('input[data-eaten-date]');
    if (cb) setEaten(cb.dataset.eatenDate, cb.dataset.eatenSlot, cb.checked);
  });

  (async () => {
    const planP = A.loadPlan();   // Bewertungen/Häkchen parallel zum Wochenplan laden
    planP.catch(() => {});
    const weekP = fetchWeek();
    weekP.catch(() => {});
    function nachLaden(res) {
      plan = res.data;
      if (!plan.leftovers) plan.leftovers = {};
      if (res.source === 'local') syncNote = 'local';
      else if (res.source === 'cache') showSync('Keine Verbindung zum Daten-Repo – zeige zuletzt gespeicherte Bewertungen von diesem Gerät.', 'info');
      else if (res.source === 'new' && !A.getToken()) syncNote = 'local';
    }
    function zeigen() {
      setWho(who);
      const deep = new URLSearchParams(location.search).get('rezept');
      if (deep && (window.RECIPES || []).some(r => r.id === deep)) {
        setView('all');
        const el = document.querySelector(`#all-view [data-rid="${CSS.escape(deep)}"]`);
        if (el) { el.classList.add('deep-hit'); setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
      } else setView('plan');
      if (syncNote === 'local' && !A.getToken()) {
        showSync('Ohne Zugangs-Token bleiben Bewertungen und Häkchen (Gegessen, Reste vom Vortag) nur auf diesem Gerät. Unter Einstellungen kannst du sie dauerhaft sichern.', 'info');
      }
    }
    /* Sofort-Anzeige mit dem letzten Stand von diesem Gerät, danach frisch abgleichen */
    const wc = readWeekCache(), pc = A.getToken() ? A.readPlanCache() : null;
    if (wc && (pc || !A.getToken())) {
      applyWeek(wc.meta, wc.hist);
      if (pc) { plan = pc; if (!plan.ratings) plan.ratings = {}; if (!plan.eaten) plan.eaten = {}; if (!plan.leftovers) plan.leftovers = {}; }
      else nachLaden(await planP);   // ohne Token: nur lokal, sofort da
      zeigen();
      const planVorher = JSON.stringify(plan), p0 = plan;
      let neu = false;
      try {
        const w = await weekP;
        if (JSON.stringify(w) !== JSON.stringify({ meta: wc.meta, hist: wc.hist })) { applyWeek(w.meta, w.hist); neu = true; }
      } catch (e) { showSync(e.message || 'Wochenplan konnte nicht geladen werden.', 'err'); }
      if (pc) {
        try {
          const res = await planP;
          // nur übernehmen, wenn inzwischen nichts angetippt wurde (sonst ist der eigene Stand schon neuer)
          if (plan === p0 && JSON.stringify(plan) === planVorher) {
            if (JSON.stringify(res.data) !== planVorher || res.source !== 'remote') { nachLaden(res); neu = true; }
          }
        } catch (e) { showSync(e.message, 'err'); }
      }
      if (neu) setWho(who);
      return;
    }
    try {
      await loadWeekPlan(weekP);
    } catch (e) {
      showSync(e.message || 'Wochenplan konnte nicht geladen werden.', 'err');
    }
    try {
      nachLaden(await planP);
    } catch (e) {
      plan = A.readPlanCache() || A.emptyPlan();
      if (!plan.leftovers) plan.leftovers = {};
      showSync(e.message, 'err');
    }
    zeigen();
  })();
})();
