(async function () {
  const A = App; A.nav('tag');
  const root = document.getElementById('root');
  const LABELS = { allgemein: 'Allgemein', luca: 'Luca (der Kleine)', haushalt: 'Haushalt', raid: 'Raid' };
  const HINTS = {
    allgemein: 'Wie gestresst warst du insgesamt heute?',
    luca: 'Wie anstrengend war der Tag mit Luca?',
    haushalt: 'Wie belastend war der Haushalt heute?',
    raid: 'Raid ist heute (immer Dienstag, Donnerstag und Sonntag).'
  };
  const LVLS = [
    { v: 'low', label: 'niedrig', face: '😌' },
    { v: 'mid', label: 'mittel', face: '😐' },
    { v: 'high', label: 'hoch', face: '😫' }
  ];
  const HUNGER_LVLS = LVLS;
  const ENERGY_LVLS = [
    { v: 'low', label: 'viel Energie', face: '😌' },
    { v: 'mid', label: 'mittel', face: '😐' },
    { v: 'high', label: 'sehr müde', face: '😫' }
  ];
  const LVL_TXT = { low: 'niedrig 😌', mid: 'mittel 😐', high: 'hoch 😫' };
  const ENERGY_TXT = { low: 'viel Energie 😌', mid: 'mittel 😐', high: 'sehr müde 😫' };
  const MOVE_TYPES = [
    { v: 'walk', label: 'Spaziergang' },
    { v: 'shop', label: 'Einkaufen' },
    { v: 'other', label: 'Sonstiges' }
  ];
  const MOVE_TXT = { walk: 'Spaziergang', shop: 'Einkaufen', other: 'Sonstiges' };
  const MISS_TXT = {
    allgemein: 'Stress allgemein', luca: 'Stress Luca', haushalt: 'Stress Haushalt', raid: 'Stress Raid',
    bed: 'Eingeschlafen', wake: 'Aufgewacht', hours: 'Schlafdauer (bitte 2–16 Stunden)',
    hunger: 'Hunger/Heißhunger', energy: 'Energie/Müdigkeit', water: 'Getrunken'
  };

  const now = A.viennaNow();
  const q = new URLSearchParams(location.search);
  let sel = q.get('date') || now.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sel) || sel > now.date) sel = now.date;
  const minDate = A.JOURNAL_START || '2026-11-28';
  if (sel < minDate) sel = minDate;

  root.innerHTML = '<div class="card">Lade Check-in …</div>';
  let pack;
  try { pack = await A.loadJournal(); }
  catch (e) {
    root.innerHTML = `<div class="card bad"><h2>Das hat nicht geklappt</h2><p>${A.esc(e.message)}</p><a class="btn sec" href="einstellungen.html">Zu den Einstellungen</a><button class="sec" type="button" onclick="location.reload()">Nochmal versuchen</button></div>`;
    return;
  }
  let data = pack.data;
  const localOnly = pack.source === 'local' || pack.source === 'cache';
  const waterGoal = data.waterGoalLiters || A.WATER_GOAL || 2;

  let draft = null;
  let editing = false;
  let saveState = 'idle';
  let lastStatusDetail = '';
  let lastSavedJson = '';
  let saveTimer = null;
  let saveChain = Promise.resolve();

  function entry(date) { return (data.entries && data.entries[date]) || null; }
  function yest() { return A.addDays(now.date, -1); }

  function resetDraft(date) {
    const e = entry(date) || {};
    const st = e.stress || {};
    const sl = e.sleep || {};
    const w = e.water || {};
    const mv = e.movement || {};
    const dp = e.dumping || {};
    draft = {
      date,
      stress: { allgemein: st.allgemein || '', luca: st.luca || '', haushalt: st.haushalt || '', raid: st.raid || '' },
      bed: sl.bed || '',
      wake: sl.wake || '',
      hunger: e.hunger || '',
      energy: e.energy || '',
      waterGlasses: A.waterEntered(w) || (typeof w.glasses === 'number') ? (w.glasses || 0) : null,
      waterZero: !!(w.confirmedZero && !(w.glasses > 0)),
      movement: mv.done === true ? true : mv.done === false ? false : '',
      moveMin: typeof mv.minutes === 'number' ? mv.minutes : 15,
      moveType: mv.type || 'walk',
      period: e.period === true ? true : e.period === false ? false : '',
      dumping: dp.yes === true ? true : dp.yes === false ? false : '',
      dumpNote: dp.note || '',
      iron: e.iron === true ? true : e.iron === false ? false : '',
      note: e.note || ''
    };
    if (draft.waterZero) draft.waterGlasses = 0;
    editing = !A.journalComplete(e, date);
    lastSavedJson = e && Object.keys(e).length ? JSON.stringify(currentAsEntry()) : '';
  }

  function currentAsEntry() {
    const stress = {};
    A.requiredStress(draft.date).forEach(k => { if (draft.stress[k]) stress[k] = draft.stress[k]; });
    if (draft.stress.raid && A.raidRequired(draft.date)) stress.raid = draft.stress.raid;
    const sleep = { bed: draft.bed, wake: draft.wake };
    const hrs = A.sleepHours(draft.bed, draft.wake);
    if (isFinite(hrs)) sleep.hours = hrs;
    const out = { schema: 2, stress, sleep, ts: new Date().toISOString() };
    if (draft.hunger) out.hunger = draft.hunger;
    if (draft.energy) out.energy = draft.energy;
    if (draft.waterZero && !(draft.waterGlasses > 0)) {
      out.water = { glasses: 0, liters: 0, confirmedZero: true };
    } else if (draft.waterGlasses > 0) {
      const g = draft.waterGlasses;
      out.water = { glasses: g, liters: A.waterLiters(g), confirmedZero: false };
    }
    if (draft.movement === true) {
      const mv = { done: true };
      if (draft.moveMin > 0) mv.minutes = draft.moveMin;
      if (draft.moveType) mv.type = draft.moveType;
      out.movement = mv;
    } else if (draft.movement === false) {
      out.movement = { done: false };
    }
    if (draft.period === true || draft.period === false) out.period = draft.period;
    if (draft.dumping === true) {
      out.dumping = { yes: true };
      if (String(draft.dumpNote || '').trim()) out.dumping.note = String(draft.dumpNote).trim().slice(0, 300);
    } else if (draft.dumping === false) {
      out.dumping = { yes: false };
    }
    if (draft.iron === true || draft.iron === false) out.iron = draft.iron;
    out.note = String(draft.note || '').trim().slice(0, 500);
    return out;
  }

  function levelRow(key, title, hint, levels, cur) {
    const btns = levels.map(l =>
      `<button type="button" class="stress-btn lvl-${l.v}${cur === l.v ? ' on' : ''}" data-field="${key}" data-v="${l.v}" aria-pressed="${cur === l.v ? 'true' : 'false'}">` +
      `<span class="face">${l.face}</span><span class="lbl">${l.label}</span></button>`
    ).join('');
    return `<div class="stress-block" data-key="${key}">
      <h3>${title}</h3>
      ${hint ? `<p class="small">${hint}</p>` : ''}
      <div class="stress-row" role="group" aria-label="${title}">${btns}</div>
    </div>`;
  }

  function stressRow(key) {
    const cur = draft.stress[key] || '';
    const btns = LVLS.map(l =>
      `<button type="button" class="stress-btn lvl-${l.v}${cur === l.v ? ' on' : ''}" data-k="${key}" data-v="${l.v}" aria-pressed="${cur === l.v ? 'true' : 'false'}">` +
      `<span class="face">${l.face}</span><span class="lbl">${l.label}</span></button>`
    ).join('');
    return `<div class="stress-block" data-key="${key}">
      <h3>${LABELS[key]}</h3>
      <p class="small">${HINTS[key]}</p>
      <div class="stress-row" role="group" aria-label="Stresslevel ${LABELS[key]}">${btns}</div>
    </div>`;
  }

  function ynRow(key, title, hint, value, extra) {
    const btn = (v, label) =>
      `<button type="button" class="yn-btn${value === (v === 'yes') ? ' on' : ''}" data-yn="${key}" data-v="${v}" aria-pressed="${value === (v === 'yes') ? 'true' : 'false'}">${label}</button>`;
    return `<div class="opt-block" data-key="${key}">
      <h3>${title} <span class="opt-tag">freiwillig</span></h3>
      ${hint ? `<p class="small">${hint}</p>` : ''}
      <div class="yn" role="group" aria-label="${title}">${btn('yes', 'Ja')}${btn('no', 'Nein')}</div>
      ${extra || ''}
    </div>`;
  }

  function durationTxt() {
    const hrs = A.sleepHours(draft.bed, draft.wake);
    if (!draft.bed || !draft.wake) return 'Dauer erscheint, sobald beide Uhrzeiten da sind.';
    if (!isFinite(hrs)) return 'Bitte gültige Uhrzeiten wählen.';
    if (hrs < 2 || hrs > 16) return `Das wären ${A.fmtHours(hrs)} – bitte prüfe die Uhrzeiten (üblich sind 2–16 Stunden).`;
    const crossed = A.parseTime(draft.wake) <= A.parseTime(draft.bed);
    return `Schlafdauer: <b>${A.fmtHours(hrs)}</b>${crossed ? ' (über Mitternacht)' : ''}`;
  }

  function waterBlock() {
    const entered = draft.waterZero || (draft.waterGlasses > 0);
    const g = entered ? (draft.waterGlasses || 0) : 0;
    const liters = A.waterLiters(g);
    const pct = Math.max(0, Math.min(100, (liters / waterGoal) * 100));
    const label = !entered ? 'Noch nicht angegeben' : (g === 0 ? '0 l bestätigt' : `${A.fmtL(liters)} · ${g} Glas${g === 1 ? '' : ' Gläser'}`);
    return `<div class="stress-block">
      <h3>Getrunken</h3>
      <p class="small">Pflicht. Ein Glas = 0,25 l, Ziel ${A.fmtL(waterGoal)}. 0 Liter zählen nur, wenn du sie bestätigst.</p>
      <div class="water-ctrl">
        <button type="button" class="step" id="w-minus" aria-label="Ein Glas weniger">−</button>
        <div class="water-val"><b>${entered ? A.fmtL(liters) : '–'}</b><small>${label}</small></div>
        <button type="button" class="step" id="w-plus" aria-label="Ein Glas mehr">+</button>
      </div>
      <div class="bar water-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${waterGoal}" aria-valuenow="${entered ? liters : 0}"><div style="width:${entered ? pct : 0}%"></div></div>
      <p class="small">${entered ? `${A.fmtL(liters)} von ${A.fmtL(waterGoal)}` : 'Tippe +, oder bestätige 0 Liter.'}</p>
      ${(!entered || (g === 0 && !draft.waterZero)) ? `<button type="button" class="sec" id="w-zero">Heute 0 Liter bestätigen</button>` : ''}
    </div>`;
  }

  /* Bewegungsdauer als Rädchen (wie beim iPhone-Wecker): Stunden 0–8, Minuten 0–55 in 5er-Schritten.
     Gespeichert wird weiterhin draft.moveMin = Gesamtminuten (movement.minutes). */
  const MW_ITEM = 44;          // Höhe einer Zeile in px (muss zu CSS passen)
  const MW_MAX_H = 8;
  const MW_STEP = 5;

  function mwHoursList(total) {
    const maxH = Math.max(MW_MAX_H, Math.floor((total || 0) / 60));
    const out = [];
    for (let h = 0; h <= maxH; h++) out.push(h);
    return out;
  }
  function mwMinsList(total) {
    const out = [];
    for (let m = 0; m < 60; m += MW_STEP) out.push(m);
    const rest = (total || 0) % 60;
    if (!out.includes(rest)) { out.push(rest); out.sort((a, b) => a - b); } // alter Wert außerhalb des Rasters bleibt wählbar
    return out;
  }
  function mwTxt(total) {
    total = total || 0;
    const h = Math.floor(total / 60), m = total % 60;
    if (h === 0) return m + ' min';
    return h + ' h ' + String(m).padStart(2, '0') + ' min';
  }
  function mwCol(kind, values, selVal, unit, label) {
    const items = values.map(v =>
      '<div class="mwheel-item' + (v === selVal ? ' on' : '') + '" role="option" data-v="' + v + '" aria-selected="' + (v === selVal ? 'true' : 'false') + '">' + v + '</div>'
    ).join('');
    const idx = Math.max(0, values.indexOf(selVal));
    return '<div class="mwheel-col">' +
      '<div class="mwheel-scroll" id="mw-' + kind + '" data-kind="' + kind + '" role="listbox" tabindex="0" aria-label="' + label + '" aria-activedescendant="mw-' + kind + '-' + idx + '">' +
        '<div class="mwheel-pad" aria-hidden="true"></div>' + items + '<div class="mwheel-pad" aria-hidden="true"></div>' +
      '</div>' +
      '<span class="mwheel-unit" aria-hidden="true">' + unit + '</span>' +
    '</div>';
  }

  function movementExtra() {
    if (draft.movement !== true) return '';
    const chips = MOVE_TYPES.map(t =>
      '<button type="button" class="chip' + (draft.moveType === t.v ? ' on' : '') + '" data-mtype="' + t.v + '">' + t.label + '</button>'
    ).join('');
    const total = Math.max(0, Math.round(draft.moveMin || 0));
    const h = Math.floor(total / 60), m = total % 60;
    return '<div class="move-extra">' +
      '<div class="mwheel" id="mwheel">' +
        '<div class="mwheel-read"><b id="mwheel-val" aria-live="polite">' + mwTxt(total) + '</b><small>Dauer · zum Einstellen drehen</small></div>' +
        '<div class="mwheel-box">' +
          '<div class="mwheel-band" aria-hidden="true"></div>' +
          mwCol('h', mwHoursList(total), h, 'Std.', 'Stunden Bewegung') +
          '<span class="mwheel-sep" aria-hidden="true">:</span>' +
          mwCol('m', mwMinsList(total), m, 'Min.', 'Minuten Bewegung') +
        '</div>' +
      '</div>' +
      '<div class="chips">' + chips + '</div>' +
    '</div>';
  }

  function mwItems(col) { return Array.from(col.querySelectorAll('.mwheel-item')); }
  function mwIndex(col) {
    const n = mwItems(col).length;
    return Math.max(0, Math.min(n - 1, Math.round(col.scrollTop / MW_ITEM)));
  }
  function mwMark(col, idx) {
    mwItems(col).forEach((it, i) => {
      it.classList.toggle('on', i === idx);
      it.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      it.id = col.id + '-' + i;
    });
    col.setAttribute('aria-activedescendant', col.id + '-' + idx);
  }
  function mwValue(col) { const it = mwItems(col)[mwIndex(col)]; return it ? +it.getAttribute('data-v') : 0; }

  function bindMoveWheels() {
    const hCol = document.getElementById('mw-h'), mCol = document.getElementById('mw-m');
    if (!hCol || !mCol) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function sync(commit) {
      const total = mwValue(hCol) * 60 + mwValue(mCol);
      mwMark(hCol, mwIndex(hCol));
      mwMark(mCol, mwIndex(mCol));
      const out = document.getElementById('mwheel-val');
      if (out) out.textContent = mwTxt(total);
      if (commit && total !== (draft.moveMin || 0)) {
        draft.moveMin = total;
        scheduleAutosave();
      }
    }

    function goTo(col, idx, smooth) {
      const n = mwItems(col).length;
      idx = Math.max(0, Math.min(n - 1, idx));
      col.scrollTo({ top: idx * MW_ITEM, behavior: smooth && !reduce ? 'smooth' : 'auto' });
    }

    [hCol, mCol].forEach(col => {
      const st = { user: false, timer: 0 };
      // Beim Neuaufbau (z. B. nach Klick auf eine Art der Bewegung) den gespeicherten Wert vorauswählen
      const selIdx = Math.max(0, mwItems(col).findIndex(it => it.classList.contains('on')));
      col.scrollTop = selIdx * MW_ITEM;
      mwMark(col, selIdx);
      // Falls das Layout beim ersten Zeichnen noch nicht stand: nach dem Rendern noch einmal setzen
      requestAnimationFrame(() => {
        if (col.isConnected && !st.user && Math.abs(col.scrollTop - selIdx * MW_ITEM) > 1) col.scrollTop = selIdx * MW_ITEM;
      });

      // Nach dem Vorauswählen zählt jede Änderung der Position als Eingabe – auch natives Scrollen
      // per Tastatur (z. B. Ende/Pos1), Scrollleiste oder Einrasten nach dem Wischen.
      let ready = false;
      setTimeout(() => { ready = true; }, 400);
      col.addEventListener('scroll', () => {
        sync(ready || st.user);
      }, { passive: true });
      ['pointerdown', 'touchstart', 'wheel'].forEach(ev =>
        col.addEventListener(ev, () => { st.user = true; }, { passive: true }));
      col.addEventListener('click', ev => {
        const it = ev.target.closest('.mwheel-item');
        if (!it) return;
        st.user = true;
        goTo(col, mwItems(col).indexOf(it), true);
        col.focus({ preventScroll: true });
      });
      col.addEventListener('keydown', ev => {
        const cur = mwIndex(col);
        let next = null;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') next = cur + 1;
        else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') next = cur - 1;
        else if (ev.key === 'PageDown') next = cur + 3;
        else if (ev.key === 'PageUp') next = cur - 3;
        else if (ev.key === 'Home') next = 0;
        else if (ev.key === 'End') next = mwItems(col).length - 1;
        if (next == null) return;
        ev.preventDefault();
        st.user = true;
        goTo(col, next, true);
        // Falls kein Scroll-Ereignis kommt (schon am Rand), trotzdem übernehmen
        setTimeout(() => sync(true), 60);
      });
    });
  }

  function dumpingExtra() {
    if (draft.dumping !== true) return '';
    return `<label for="dumpNote">Was hast du davor gegessen? (freiwillig)</label>
      <textarea id="dumpNote" rows="2" maxlength="300" placeholder="z. B. zu süß, zu schnell gegessen …">${A.esc(draft.dumpNote)}</textarea>`;
  }

  function dateBar() {
    const y = yest();
    const chip = (date, label) =>
      `<button type="button" class="chip${sel === date ? ' on' : ''}" data-jump="${date}">${label}</button>`;
    return `<div class="chips date-jumps">${chip(now.date, 'Heute')} ${y >= minDate ? chip(y, 'Gestern') : ''}
      <label class="date-jump-lab" for="jdate">Anderer Tag</label>
      <input type="date" id="jdate" value="${sel}" min="${minDate}" max="${now.date}" aria-label="Tag wählen">
    </div>`;
  }

  function doneCard(date, e) {
    const st = e.stress || {};
    const sl = e.sleep || {};
    const w = e.water || {};
    const rows = A.requiredStress(date).map(k =>
      `<div class="stat"><small>${LABELS[k]}</small><b>${LVL_TXT[st[k]] || '–'}</b></div>`
    ).join('');
    const extra = `
      <div class="stat"><small>Hunger</small><b>${LVL_TXT[e.hunger] || '–'}</b></div>
      <div class="stat"><small>Energie</small><b>${ENERGY_TXT[e.energy] || '–'}</b></div>
      <div class="stat"><small>Getrunken</small><b>${A.waterEntered(w) ? A.fmtL(w.liters != null ? w.liters : A.waterLiters(w.glasses)) : '–'}</b></div>`;
    let opts = [];
    if (e.movement && e.movement.done === true) {
      opts.push('Bewegung: ' + (e.movement.minutes ? e.movement.minutes + ' Min. ' : '') + (MOVE_TXT[e.movement.type] || ''));
    } else if (e.movement && e.movement.done === false) opts.push('Keine Bewegung');
    if (e.period === true) opts.push('Periode: ja');
    else if (e.period === false) opts.push('Periode: nein');
    if (e.dumping && e.dumping.yes === true) opts.push('Dumping/Beschwerden: ja' + (e.dumping.note ? ' (' + e.dumping.note + ')' : ''));
    else if (e.dumping && e.dumping.yes === false) opts.push('Dumping: nein');
    if (e.iron === true) opts.push('Eisen eingenommen');
    else if (e.iron === false) opts.push('Eisen: nein');
    const optTxt = opts.length ? `<p class="small" style="margin-top:10px">${A.esc(opts.join(' · '))}</p>` : '';
    const note = e.note ? `<p class="small" style="margin-top:10px">${A.esc(e.note)}</p>` : '';
    const whose = date === now.date ? 'Heute' : date === yest() ? 'Gestern' : A.wdShort(date) + ' ' + A.dmy(date);
    return `<div class="card ok checkin-done">
      <h2>✓ Check-in für ${whose} erledigt</h2>
      <p>Schlaf ${sl.bed || '–'}–${sl.wake || '–'} · <b>${A.fmtHours(sl.hours)}</b> (Optimal ${A.fmtHours(data.optimalSleepHours || 7)})</p>
      <div class="stats">${rows}${extra}</div>
      ${optTxt}${note}
      <button type="button" class="sec" id="edit">Eintrag ändern</button>
    </div>`;
  }

  function upgradeNote() {
    const e = entry(draft.date);
    if (e && A.v1Complete(e, draft.date) && !A.journalComplete(e, draft.date)) {
      return `<div class="card warn small">Der Check-in wurde erweitert. Bitte ergänze noch Hunger, Getrunken und Energie.</div>`;
    }
    return '';
  }

  function progressOfDraft() { return A.journalProgress(currentAsEntry(), draft.date); }

  function statusHtml() {
    const p = progressOfDraft();
    const miss = A.journalMissLabels(p.missing);
    const missTxt = p.complete
      ? 'Alles ausgefüllt – du kannst den Check-in abschließen.'
      : (p.filled ? 'Noch offen: ' + miss.join(', ') : 'Einzelne Werte werden automatisch zwischengespeichert.');
    let line;
    if (saveState === 'saving') line = 'Speichere … · ' + p.percent + ' % ausgefüllt';
    else if (saveState === 'error') line = 'Auf diesem Gerät gespeichert · Abgleich später · ' + p.percent + ' % ausgefüllt';
    else if (saveState === 'local') line = 'Gespeichert auf diesem Gerät ✓ · ' + p.percent + ' % ausgefüllt';
    else if (saveState === 'saved') line = 'Gespeichert ✓ · ' + p.percent + ' % ausgefüllt';
    else if (p.filled > 0) line = p.percent + ' % ausgefüllt';
    else line = 'Noch nichts gespeichert';
    const err = (saveState === 'error' && lastStatusDetail) ? `<p class="small">${A.esc(lastStatusDetail)}</p>` : '';
    return `<div class="save-status" id="save-status" role="status">
      <div class="checkin-prog-row compact">
        <div class="checkin-ring sm${p.complete ? ' is-done' : ''}" style="--p:${p.percent}" aria-hidden="true"><span>${p.complete ? '✓' : p.percent + ' %'}</span></div>
        <div>
          <p class="save-line">${A.esc(line)}</p>
          <p class="small">${A.esc(missTxt)}</p>
          ${err}
        </div>
      </div>
    </div>`;
  }

  function refreshStatus() {
    const el = document.getElementById('save-status');
    if (!el) return;
    const wrap = document.createElement('div');
    wrap.innerHTML = statusHtml();
    el.replaceWith(wrap.firstElementChild);
    const p = progressOfDraft();
    const doneBtn = document.getElementById('go-done');
    if (doneBtn) doneBtn.disabled = !p.complete;
    const go = document.getElementById('go');
    if (go && saveState !== 'saving') { go.disabled = false; go.textContent = 'Zwischenspeichern'; }
  }

  function formCard() {
    const raid = A.raidRequired(draft.date);
    const p = progressOfDraft();
    const whose = draft.date === now.date ? 'heute' : draft.date === yest() ? 'gestern' : A.wdShort(draft.date) + ', ' + A.dmy(draft.date);
    const yMiss = draft.date === now.date && !A.journalComplete(entry(yest()), yest()) && yest() >= minDate;
    return `<div class="card">
      <h2>Check-in für ${whose}</h2>
      ${yMiss ? `<p class="small">Der Check-in von gestern fehlt noch. <a href="tagebuch.html?date=${yest()}">Nachtragen</a></p>` : ''}
      ${statusHtml()}
      ${stressRow('allgemein')}
      ${stressRow('luca')}
      ${stressRow('haushalt')}
      ${raid ? stressRow('raid') : ''}
      ${levelRow('hunger', 'Hunger / Heißhunger', 'Wie stark war der Hunger oder Heißhunger heute?', HUNGER_LVLS, draft.hunger)}
      ${levelRow('energy', 'Energie / Müdigkeit', 'Wie war deine Energie heute? Bei Eisenmangel ist das besonders interessant.', ENERGY_LVLS, draft.energy)}
      ${waterBlock()}
      <h3>Schlaf (letzte Nacht)</h3>
      <p class="small">Uhrzeit, wann du eingeschlafen bist, und wann du aufgewacht bist. Über Mitternacht wird automatisch gerechnet.</p>
      <div class="sleep-grid">
        <div><label for="bed">Eingeschlafen</label><input type="time" id="bed" step="60" value="${A.esc(draft.bed)}" required></div>
        <div><label for="wake">Aufgewacht</label><input type="time" id="wake" step="60" value="${A.esc(draft.wake)}" required></div>
      </div>
      <p class="sleep-dur ${(!draft.bed || !draft.wake) ? 'muted' : ''}" id="dur">${durationTxt()}</p>
      ${ynRow('movement', 'Bewegung', 'Spaziergang, Einkaufen oder etwas anderes?', draft.movement, movementExtra())}
      ${ynRow('period', 'Periode', 'Erklärt oft Gewichtsschwankungen.', draft.period)}
      ${ynRow('dumping', 'Verdauung / Dumping', 'Beschwerden nach dem Essen? Das hilft zu sehen, was du schlecht verträgst.', draft.dumping, dumpingExtra())}
      ${ynRow('iron', 'Eisen eingenommen', 'Nur falls verschrieben.', draft.iron)}
      <label for="note">Notiz (freiwillig)</label>
      <textarea id="note" rows="3" maxlength="500" placeholder="Was sonst noch wichtig war …">${A.esc(draft.note)}</textarea>
      <div class="save-actions">
        <button type="button" id="go" class="sec">Zwischenspeichern</button>
        <button type="button" id="go-done" ${p.complete ? '' : 'disabled'}>Check-in abschließen</button>
      </div>
      <div id="msg" class="msg"></div>
    </div>`;
  }

  function sleepPreview() {
    const days = [];
    for (let d = A.addDays(now.date, -13); d <= now.date; d = A.addDays(d, 1)) days.push(d);
    const hours = days.map(d => {
      const e = entry(d);
      return e && e.sleep && isFinite(e.sleep.hours) ? e.sleep.hours : null;
    });
    const waters = days.map(d => {
      const e = entry(d);
      return e && A.waterEntered(e.water) ? (e.water.liters != null ? +e.water.liters : A.waterLiters(e.water.glasses)) : null;
    });
    const hasS = hours.some(x => x != null);
    const hasW = waters.some(x => x != null);
    if (!hasS && !hasW) {
      return `<div class="card"><h2>Schlaf &amp; Wasser</h2><p class="small">Sobald der erste Check-in gespeichert ist, erscheinen hier die Kurven.</p></div>`;
    }
    const last7s = hours.slice(-7).filter(x => x != null);
    const last7w = waters.slice(-7).filter(x => x != null);
    const avgS = last7s.length ? last7s.reduce((a, b) => a + b, 0) / last7s.length : null;
    const avgW = last7w.length ? last7w.reduce((a, b) => a + b, 0) / last7w.length : null;
    const opt = data.optimalSleepHours || 7;
    const countLvl = (key, map) => {
      const c = { low: 0, mid: 0, high: 0 };
      days.slice(-7).forEach(d => { const v = entry(d) && entry(d)[key]; if (c[v] != null) c[v]++; });
      const parts = ['low', 'mid', 'high'].filter(v => c[v]).map(v => (map[v] || v) + ' ' + c[v]);
      return parts.length ? parts.join(' · ') : 'noch keine Werte';
    };
    return `<div class="card"><h2>Schlaf &amp; Wasser der letzten Tage</h2>
      <div class="stats" style="margin-bottom:12px">
        <div class="stat"><small>Schlaf Ø 7 Tage</small><b>${avgS != null ? A.fmtHours(avgS) : '–'}</b></div>
        <div class="stat"><small>Optimalschlaf</small><b>${A.fmtHours(opt)}</b></div>
        <div class="stat"><small>Wasser Ø 7 Tage</small><b>${avgW != null ? A.fmtL(avgW) : '–'}</b></div>
        <div class="stat"><small>Ziel Wasser</small><b>${A.fmtL(waterGoal)}</b></div>
      </div>
      ${hasS ? '<div class="chart-box chart-box-sm"><canvas id="sleep-mini"></canvas></div>' : ''}
      ${hasW ? '<div class="chart-box chart-box-sm" style="margin-top:16px"><canvas id="water-mini"></canvas></div>' : ''}
      <p class="small" style="margin-top:10px"><b>Hunger 7 Tage:</b> ${countLvl('hunger', LVL_TXT)}<br><b>Energie 7 Tage:</b> ${countLvl('energy', ENERGY_TXT)}</p>
      <p class="small">Die volle Übersicht findest du unter <a href="heute.html#verlauf">Gewicht &amp; Verlauf</a>.</p>
    </div>`;
  }

  function notice() {
    let html = upgradeNote();
    if (!A.getToken()) html += `<div class="card warn small">Ohne Zugangs-Token bleibt der Check-in nur auf diesem Gerät. Unter <a href="einstellungen.html">Einstellungen</a> kannst du ihn dauerhaft sichern.</div>`;
    else if (localOnly && pack.error) html += `<div class="card warn small">${A.esc(pack.error.message)} Der letzte Stand von diesem Gerät wird angezeigt.</div>`;
    return html;
  }

  function render() {
    if (!draft || draft.date !== sel) resetDraft(sel);
    const e = entry(sel);
    const showForm = editing || !A.journalComplete(e, sel);
    root.innerHTML = dateBar() + notice() + (showForm ? formCard() : doneCard(sel, e)) + sleepPreview();
    bind();
    drawMini();
  }

  function syncText() {
    const note = document.getElementById('note');
    const dump = document.getElementById('dumpNote');
    if (note) draft.note = note.value;
    if (dump) draft.dumpNote = dump.value;
    const bed = document.getElementById('bed'), wake = document.getElementById('wake');
    if (bed) draft.bed = bed.value;
    if (wake) draft.wake = wake.value;
  }

  function bind() {
    root.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => jump(b.getAttribute('data-jump'))));
    const jd = document.getElementById('jdate');
    if (jd) jd.addEventListener('change', () => { if (jd.value) jump(jd.value); });
    const edit = document.getElementById('edit');
    if (edit) edit.addEventListener('click', () => { editing = true; resetDraft(sel); render(); });
    root.querySelectorAll('.stress-btn[data-k]').forEach(b => b.addEventListener('click', () => {
      draft.stress[b.getAttribute('data-k')] = b.getAttribute('data-v');
      renderFormOnly();
      scheduleAutosave();
    }));
    root.querySelectorAll('.stress-btn[data-field]').forEach(b => b.addEventListener('click', () => {
      draft[b.getAttribute('data-field')] = b.getAttribute('data-v');
      renderFormOnly();
      scheduleAutosave();
    }));
    root.querySelectorAll('.yn-btn').forEach(b => b.addEventListener('click', () => {
      const key = b.getAttribute('data-yn');
      const val = b.getAttribute('data-v') === 'yes';
      draft[key] = val;
      renderFormOnly();
      scheduleAutosave();
    }));
    root.querySelectorAll('[data-mtype]').forEach(b => b.addEventListener('click', () => {
      draft.moveType = b.getAttribute('data-mtype');
      renderFormOnly();
      scheduleAutosave();
    }));
    const wPlus = document.getElementById('w-plus'), wMinus = document.getElementById('w-minus'), wZero = document.getElementById('w-zero');
    if (wPlus) wPlus.addEventListener('click', () => {
      const g = draft.waterGlasses == null ? 0 : draft.waterGlasses;
      draft.waterGlasses = Math.min(24, g + 1);
      draft.waterZero = false;
      renderFormOnly();
      scheduleAutosave();
    });
    if (wMinus) wMinus.addEventListener('click', () => {
      if (draft.waterGlasses == null) return;
      draft.waterGlasses = Math.max(0, draft.waterGlasses - 1);
      draft.waterZero = false;
      renderFormOnly();
      scheduleAutosave();
    });
    if (wZero) wZero.addEventListener('click', () => {
      draft.waterGlasses = 0;
      draft.waterZero = true;
      renderFormOnly();
      scheduleAutosave();
    });
    bindMoveWheels();
    const bed = document.getElementById('bed'), wake = document.getElementById('wake'), note = document.getElementById('note'), dump = document.getElementById('dumpNote');
    if (bed) bed.addEventListener('input', () => { syncText(); renderFormOnly(true); scheduleAutosave(); });
    if (wake) wake.addEventListener('input', () => { syncText(); renderFormOnly(true); scheduleAutosave(); });
    if (note) note.addEventListener('input', () => { draft.note = note.value; scheduleAutosave(); });
    if (dump) dump.addEventListener('input', () => { draft.dumpNote = dump.value; scheduleAutosave(); });
    const go = document.getElementById('go');
    if (go) go.addEventListener('click', () => persist({ auto: false }));
    const goDone = document.getElementById('go-done');
    if (goDone) goDone.addEventListener('click', () => persist({ auto: false, finish: true }));
  }

  function renderFormOnly(keepFocus) {
    const active = document.activeElement && document.activeElement.id;
    syncText();
    const html = dateBar() + notice() + formCard() + sleepPreview();
    root.innerHTML = html;
    bind();
    drawMini();
    if (keepFocus && active && document.getElementById(active)) {
      const el = document.getElementById(active);
      el.focus();
      try { el.selectionStart = el.selectionEnd = el.value.length; } catch (e) {}
    }
  }

  function jump(date) {
    if (!date || date > now.date || date < minDate) return;
    persist({ auto: false }).finally(() => {
      sel = date;
      editing = false;
      saveState = 'idle';
      lastStatusDetail = '';
      resetDraft(sel);
      history.replaceState(null, '', date === now.date ? 'tagebuch.html' : 'tagebuch.html?date=' + date);
      render();
    });
  }

  function scheduleAutosave() {
    const e = currentAsEntry();
    if (!A.hasJournalContent(e)) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { persist({ auto: true }); }, 1500);
  }

  function persist({ auto, finish } = {}) {
    clearTimeout(saveTimer);
    syncText();
    const e = currentAsEntry();
    if (!A.hasJournalContent(e) && !entry(draft.date)) return Promise.resolve();
    const json = JSON.stringify(e);
    if (auto && json === lastSavedJson && !finish) return Promise.resolve();
    const run = async () => {
      saveState = 'saving';
      refreshStatus();
      const btn = document.getElementById('go');
      const doneBtn = document.getElementById('go-done');
      if (!auto) {
        if (btn) { btn.disabled = true; btn.textContent = 'Speichere …'; }
        if (doneBtn) doneBtn.disabled = true;
      }
      try {
        const res = await A.saveJournalEntry(draft.date, e, 'Check-in ' + draft.date);
        data = res.data;
        pack = Object.assign(pack || {}, res);
        lastSavedJson = json;
        if (res.source === 'remote') { saveState = 'saved'; lastStatusDetail = ''; }
        else if (res.error) { saveState = 'error'; lastStatusDetail = res.error.message; }
        else { saveState = 'local'; lastStatusDetail = ''; }
        if (finish && A.journalComplete((data.entries || {})[draft.date], draft.date)) {
          editing = false;
          render();
          return;
        }
      } catch (err) {
        saveState = 'error';
        lastStatusDetail = err.message;
        const msg = document.getElementById('msg');
        if (msg && !auto) { msg.className = 'msg show err'; msg.textContent = err.message; }
      }
      if (btn) { btn.disabled = false; btn.textContent = 'Zwischenspeichern'; }
      refreshStatus();
    };
    saveChain = saveChain.then(run, run);
    return saveChain;
  }

  function chartOpts(yTitle, yMin, yMax, fmt) {
    return {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      scales: {
        y: { min: yMin, max: yMax, title: { display: true, text: yTitle, color: '#9aa0a6' }, ticks: { color: '#9aa0a6' }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } },
        x: { ticks: { color: '#9aa0a6', maxTicksLimit: 7, callback: function (v) { return A.dm(this.getLabelForValue(v)); } }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } }
      },
      plugins: {
        legend: { position: 'bottom', labels: { usePointStyle: true, color: '#e4e6e8' } },
        tooltip: { backgroundColor: '#2c3035', titleColor: '#e4e6e8', bodyColor: '#e4e6e8', borderColor: '#3a3f45', borderWidth: 1,
          callbacks: { title: i => A.dmy(i[0].label), label: c => c.dataset.label + ': ' + (c.parsed.y != null ? fmt(c.parsed.y) : '–') } }
      }
    };
  }

  function drawMini() {
    if (typeof Chart === 'undefined') return;
    const days = [];
    for (let d = A.addDays(now.date, -13); d <= now.date; d = A.addDays(d, 1)) days.push(d);
    const sleepC = document.getElementById('sleep-mini');
    if (sleepC) {
      const actual = days.map(d => { const e = entry(d); return e && e.sleep && isFinite(e.sleep.hours) ? e.sleep.hours : null; });
      const opt = data.optimalSleepHours || 7;
      new Chart(sleepC, {
        type: 'line',
        data: { labels: days, datasets: [
          { label: 'Tatsächlicher Schlaf', data: actual, borderColor: '#6aa57a', backgroundColor: '#6aa57a', pointRadius: 3, borderWidth: 2.5, spanGaps: true, tension: .2 },
          { label: 'Optimalschlaf ' + A.fmtHours(opt), data: days.map(() => opt), borderColor: '#9aa0a6', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 }
        ] },
        options: chartOpts('Stunden', 4, 12, A.fmtHours)
      });
    }
    const waterC = document.getElementById('water-mini');
    if (waterC) {
      const actual = days.map(d => {
        const e = entry(d);
        return e && A.waterEntered(e.water) ? (e.water.liters != null ? +e.water.liters : A.waterLiters(e.water.glasses)) : null;
      });
      new Chart(waterC, {
        type: 'line',
        data: { labels: days, datasets: [
          { label: 'Getrunken', data: actual, borderColor: '#6aa57a', backgroundColor: '#6aa57a', pointRadius: 3, borderWidth: 2.5, spanGaps: true, tension: .2 },
          { label: 'Ziel ' + A.fmtL(waterGoal), data: days.map(() => waterGoal), borderColor: '#9aa0a6', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 }
        ] },
        options: chartOpts('Liter', 0, Math.max(3, waterGoal + 0.5), A.fmtL)
      });
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist({ auto: false });
  });
  window.addEventListener('pagehide', () => {
    try {
      syncText();
      const e = currentAsEntry();
      if (A.hasJournalContent(e)) A.cacheJournalEntry(draft.date, e);
    } catch (err) {}
  });

  resetDraft(sel);
  render();
})();
