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
  const LVL_TXT = { low: 'niedrig 😌', mid: 'mittel 😐', high: 'hoch 😫' };
  const MISS_TXT = { allgemein: 'Stress allgemein', luca: 'Stress Luca', haushalt: 'Stress Haushalt', raid: 'Stress Raid', bed: 'Eingeschlafen', wake: 'Aufgewacht', hours: 'Schlafdauer (bitte 2–16 Stunden)' };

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

  let draft = null;
  let editing = false;

  function entry(date) { return (data.entries && data.entries[date]) || null; }
  function yest() { return A.addDays(now.date, -1); }

  function resetDraft(date) {
    const e = entry(date) || {};
    const st = e.stress || {};
    const sl = e.sleep || {};
    draft = {
      date,
      stress: { allgemein: st.allgemein || '', luca: st.luca || '', haushalt: st.haushalt || '', raid: st.raid || '' },
      bed: sl.bed || '',
      wake: sl.wake || '',
      note: e.note || ''
    };
    editing = !A.journalComplete(e, date);
  }

  function currentAsEntry() {
    const stress = {};
    A.requiredStress(draft.date).forEach(k => { if (draft.stress[k]) stress[k] = draft.stress[k]; });
    // keep raid if present even on non-raid days (should not happen)
    if (draft.stress.raid && A.raidRequired(draft.date)) stress.raid = draft.stress.raid;
    const sleep = { bed: draft.bed, wake: draft.wake };
    const hrs = A.sleepHours(draft.bed, draft.wake);
    if (isFinite(hrs)) sleep.hours = hrs;
    const out = { stress, sleep, ts: new Date().toISOString() };
    if (String(draft.note || '').trim()) out.note = String(draft.note).trim().slice(0, 500);
    return out;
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

  function durationTxt() {
    const hrs = A.sleepHours(draft.bed, draft.wake);
    if (!draft.bed || !draft.wake) return 'Dauer erscheint, sobald beide Uhrzeiten da sind.';
    if (!isFinite(hrs)) return 'Bitte gültige Uhrzeiten wählen.';
    if (hrs < 2 || hrs > 16) return `Das wären ${A.fmtHours(hrs)} – bitte prüfe die Uhrzeiten (üblich sind 2–16 Stunden).`;
    const crossed = A.parseTime(draft.wake) <= A.parseTime(draft.bed);
    return `Schlafdauer: <b>${A.fmtHours(hrs)}</b>${crossed ? ' (über Mitternacht)' : ''}`;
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
    const rows = A.requiredStress(date).map(k =>
      `<div class="stat"><small>${LABELS[k]}</small><b>${LVL_TXT[st[k]] || '–'}</b></div>`
    ).join('');
    const note = e.note ? `<p class="small" style="margin-top:10px">${A.esc(e.note)}</p>` : '';
    const whose = date === now.date ? 'Heute' : date === yest() ? 'Gestern' : A.wdShort(date) + ' ' + A.dmy(date);
    return `<div class="card ok checkin-done">
      <h2>✓ Check-in für ${whose} erledigt</h2>
      <p>Schlaf ${sl.bed || '–'}–${sl.wake || '–'} · <b>${A.fmtHours(sl.hours)}</b> (Optimal ${A.fmtHours(data.optimalSleepHours || 8)})</p>
      <div class="stats">${rows}</div>
      ${note}
      <button type="button" class="sec" id="edit">Eintrag ändern</button>
    </div>`;
  }

  function formCard() {
    const raid = A.raidRequired(draft.date);
    const e = currentAsEntry();
    const miss = A.journalMissing(e, draft.date);
    const missTxt = miss.length ? 'Pflichtfelder fehlen: ' + miss.map(k => MISS_TXT[k] || k).join(', ') : '';
    const whose = draft.date === now.date ? 'heute' : draft.date === yest() ? 'gestern' : A.wdShort(draft.date) + ', ' + A.dmy(draft.date);
    const yMiss = draft.date === now.date && !A.journalComplete(entry(yest()), yest()) && yest() >= minDate;
    return `<div class="card">
      <h2>Check-in für ${whose}</h2>
      ${yMiss ? `<p class="small">Der Check-in von gestern fehlt noch. <a href="tagebuch.html?date=${yest()}">Nachtragen</a></p>` : ''}
      ${stressRow('allgemein')}
      ${stressRow('luca')}
      ${stressRow('haushalt')}
      ${raid ? stressRow('raid') : ''}
      <h3>Schlaf (letzte Nacht)</h3>
      <p class="small">Uhrzeit, wann du eingeschlafen bist, und wann du aufgewacht bist. Über Mitternacht wird automatisch gerechnet.</p>
      <div class="sleep-grid">
        <div><label for="bed">Eingeschlafen</label><input type="time" id="bed" step="60" value="${A.esc(draft.bed)}" required></div>
        <div><label for="wake">Aufgewacht</label><input type="time" id="wake" step="60" value="${A.esc(draft.wake)}" required></div>
      </div>
      <p class="sleep-dur ${(!draft.bed || !draft.wake) ? 'muted' : ''}" id="dur">${durationTxt()}</p>
      <label for="note">Notiz (freiwillig)</label>
      <textarea id="note" rows="3" maxlength="500" placeholder="Hunger, Stimmung, Periode, was sonst noch wichtig war …">${A.esc(draft.note)}</textarea>
      <button type="button" id="go" ${miss.length ? 'disabled' : ''}>Speichern</button>
      <div id="msg" class="msg${miss.length ? ' show info' : ''}">${missTxt}</div>
    </div>`;
  }

  function sleepPreview() {
    const days = [];
    for (let d = A.addDays(now.date, -13); d <= now.date; d = A.addDays(d, 1)) days.push(d);
    const hours = days.map(d => {
      const e = entry(d);
      return e && e.sleep && isFinite(e.sleep.hours) ? e.sleep.hours : null;
    });
    if (!hours.some(x => x != null)) {
      return `<div class="card"><h2>Schlaf-Trend</h2><p class="small">Sobald der erste Check-in gespeichert ist, erscheint hier die Kurve mit Optimal- und Ist-Schlaf.</p></div>`;
    }
    const last7 = hours.slice(-7).filter(x => x != null);
    const avg = last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : null;
    const opt = data.optimalSleepHours || 8;
    return `<div class="card"><h2>Schlaf der letzten Tage</h2>
      <div class="stats" style="margin-bottom:12px">
        <div class="stat"><small>Ø 7 Tage</small><b>${avg != null ? A.fmtHours(avg) : '–'}</b></div>
        <div class="stat"><small>Optimalschlaf</small><b>${A.fmtHours(opt)}</b></div>
      </div>
      <div class="chart-box chart-box-sm"><canvas id="sleep-mini"></canvas></div>
      <p class="small">Die volle Kurve und die Stress-Übersicht findest du unter <a href="verlauf.html">Verlauf</a>.</p>
    </div>`;
  }

  function notice() {
    if (!A.getToken()) return `<div class="card warn small">Ohne Zugangs-Token bleibt der Check-in nur auf diesem Gerät. Unter <a href="einstellungen.html">Einstellungen</a> kannst du ihn dauerhaft sichern.</div>`;
    if (localOnly && pack.error) return `<div class="card warn small">${A.esc(pack.error.message)} Der letzte Stand von diesem Gerät wird angezeigt.</div>`;
    return '';
  }

  function render() {
    if (!draft || draft.date !== sel) resetDraft(sel);
    const e = entry(sel);
    const showForm = editing || !A.journalComplete(e, sel);
    root.innerHTML = dateBar() + notice() + (showForm ? formCard() : doneCard(sel, e)) + sleepPreview();
    bind();
    drawMini();
  }

  function bind() {
    root.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => jump(b.getAttribute('data-jump'))));
    const jd = document.getElementById('jdate');
    if (jd) jd.addEventListener('change', () => { if (jd.value) jump(jd.value); });
    const edit = document.getElementById('edit');
    if (edit) edit.addEventListener('click', () => { editing = true; resetDraft(sel); render(); });
    root.querySelectorAll('.stress-btn').forEach(b => b.addEventListener('click', () => {
      draft.stress[b.getAttribute('data-k')] = b.getAttribute('data-v');
      renderFormOnly();
    }));
    const bed = document.getElementById('bed'), wake = document.getElementById('wake'), note = document.getElementById('note');
    const syncSleep = () => { if (bed) draft.bed = bed.value; if (wake) draft.wake = wake.value; };
    if (bed) bed.addEventListener('input', () => { syncSleep(); renderFormOnly(true); });
    if (wake) wake.addEventListener('input', () => { syncSleep(); renderFormOnly(true); });
    if (note) note.addEventListener('input', () => { draft.note = note.value; });
    const go = document.getElementById('go');
    if (go) go.addEventListener('click', save);
  }

  function renderFormOnly(keepFocus) {
    const active = document.activeElement && document.activeElement.id;
    const form = root.querySelector('.card');
    // Re-render whole page is simpler and preserves date/chart; keep caret in time fields via keepFocus
    const noteVal = (document.getElementById('note') || {}).value;
    if (noteVal != null) draft.note = noteVal;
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
    sel = date;
    editing = false;
    resetDraft(sel);
    history.replaceState(null, '', date === now.date ? 'tagebuch.html' : 'tagebuch.html?date=' + date);
    render();
  }

  async function save() {
    const e = currentAsEntry();
    const miss = A.journalMissing(e, draft.date);
    const msg = document.getElementById('msg');
    if (miss.length) {
      if (msg) { msg.className = 'msg show info'; msg.textContent = 'Pflichtfelder fehlen: ' + miss.map(k => MISS_TXT[k] || k).join(', '); }
      return;
    }
    const btn = document.getElementById('go');
    if (btn) { btn.disabled = true; btn.textContent = 'Speichere …'; }
    try {
      const res = await A.saveJournal(d => { d.entries[draft.date] = e; }, 'Check-in ' + draft.date);
      data = res.data;
      editing = false;
      render();
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = 'Speichern'; }
      if (msg) { msg.className = 'msg show err'; msg.textContent = err.message; }
    }
  }

  function drawMini() {
    const canvas = document.getElementById('sleep-mini');
    if (!canvas || typeof Chart === 'undefined') return;
    const days = [];
    for (let d = A.addDays(now.date, -13); d <= now.date; d = A.addDays(d, 1)) days.push(d);
    const actual = days.map(d => {
      const e = entry(d);
      return e && e.sleep && isFinite(e.sleep.hours) ? e.sleep.hours : null;
    });
    if (!actual.some(x => x != null)) return;
    const opt = data.optimalSleepHours || 8;
    new Chart(canvas, {
      type: 'line',
      data: {
        labels: days,
        datasets: [
          { label: 'Tatsächlicher Schlaf', data: actual, borderColor: '#6aa57a', backgroundColor: '#6aa57a', pointRadius: 3, borderWidth: 2.5, spanGaps: true, tension: .2 },
          { label: 'Optimalschlaf ' + A.fmtHours(opt), data: days.map(() => opt), borderColor: '#9aa0a6', borderDash: [6, 4], pointRadius: 0, borderWidth: 2 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
        scales: {
          y: { min: 4, max: 12, title: { display: true, text: 'Stunden', color: '#9aa0a6' }, ticks: { color: '#9aa0a6' }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } },
          x: { ticks: { color: '#9aa0a6', maxTicksLimit: 7, callback: function (v) { return A.dm(this.getLabelForValue(v)); } }, grid: { color: '#3a3f45' }, border: { color: '#3a3f45' } }
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, color: '#e4e6e8' } },
          tooltip: { backgroundColor: '#2c3035', titleColor: '#e4e6e8', bodyColor: '#e4e6e8', borderColor: '#3a3f45', borderWidth: 1, callbacks: { title: i => A.dmy(i[0].label), label: c => c.dataset.label + ': ' + (c.parsed.y != null ? A.fmtHours(c.parsed.y) : '–') } }
        }
      }
    });
  }

  resetDraft(sel);
  render();
})();
