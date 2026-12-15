/* Merkzettel: Sprachnotizen (Web Speech API, Fallback: Aufnahme zum Abtippen) mit „Erinnerungslücke“-Erinnerung.
   Daten: merkzettel.json im privaten Daten-Repo (über den Token, wie kalender.json). Jedes Profil sieht nur die eigenen Notizen.
   Die Erinnerungen verschickt der GitHub-Actions-Lauf im Daten-Repo (Discord + Push); diese Seite schreibt nur die Notizen.
   Keine Schlüssel, keine Notizen und keine Audiodaten in diesem Code. */
(async function () {
  const A = App; A.nav('merkzettel');
  const $ = id => document.getElementById(id);
  const root = $('root'), esc = A.esc, MZ = window.MerkZeit;
  const me = A.profile(), owner = me && me.id === 'conny' ? 'conny' : 'kami';
  const PATH = 'merkzettel.json', CACHE = 'familie_merkzettel_v1';
  const TAGS = ['Einkauf', 'Haushalt', 'Luca', 'Arzt', 'Arbeit', 'Sonstiges'];
  const empty = () => ({ version: 1, timezone: 'Europe/Vienna', notizen: [] });
  const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const canEdit = () => !!A.getToken();
  let data = empty(), loadErr = null, view = 'offen', tagFilter = '';

  /* ---------- Daten ---------- */
  const readCache = () => { try { const r = localStorage.getItem(CACHE); return r ? JSON.parse(r) : null; } catch (e) { return null; } };
  const writeCache = d => { try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch (e) {} };
  async function load() {
    const cached = readCache();
    if (!canEdit()) return cached || empty();
    try { const { data: d } = await A.loadFile(PATH); if (!d.notizen) d.notizen = []; writeCache(d); return d; }
    catch (e) { if (e.status === 404) return empty(); if (cached) { loadErr = e; return cached; } throw e; }
  }
  let speicherungen = 0;
  async function save(mutator, msg) {
    speicherungen++;
    const d = await A.updateFile(PATH, x => { if (!x.notizen) x.notizen = []; mutator(x); }, msg || 'Merkzettel aktualisiert', empty);
    writeCache(d); data = d; return d;
  }
  root.innerHTML = '<div class="card">Lade Notizen …</div>';
  /* gibt es schon einen Stand auf diesem Gerät: sofort zeichnen, frisch geladen wird parallel */
  const vorab = canEdit() ? readCache() : null;
  const frisch = load();
  frisch.catch(() => {});
  if (vorab) { data = vorab; if (!data.notizen) data.notizen = []; }
  else { try { data = await frisch; } catch (e) { loadErr = e; } }
  const mine = () => (data.notizen || []).filter(n => (n.wer || 'kami') === owner);

  /* ---------- Zeit ---------- */
  const nowV = () => A.viennaNow();
  const wallAbs = (date, min) => Math.round(new Date(date + 'T00:00:00Z').getTime() / 60000) + min;
  const fromAbs = a => new Date(a * 60000).toISOString().slice(0, 16);        // 'YYYY-MM-DDTHH:MM' (Wiener Wandzeit)
  const plus = min => { const n = nowV(); return fromAbs(wallAbs(n.date, n.minutes) + min); };
  const at = (dayOffset, hh) => A.addDays(nowV().date, dayOffset) + 'T' + String(hh).padStart(2, '0') + ':00';
  const lbl = z => { const n = nowV(); return MZ.label({ date: z.slice(0, 10), minutes: +z.slice(11, 13) * 60 + +z.slice(14, 16) }, n); };
  const isPast = z => wallAbs(z.slice(0, 10), +z.slice(11, 13) * 60 + +z.slice(14, 16)) <= wallAbs(nowV().date, nowV().minutes);
  const nextHour = () => { const h = Math.floor(nowV().minutes / 60) + 1; return h < 24 ? String(h).padStart(2, '0') + ':00' : ''; };
  const PICKS = [
    ['none', 'Keine'], ['h1', 'In 1 Std'], ['h3', 'In 3 Std'], ['heute18', 'Heute 18:00'],
    ['morgen7', 'Morgen 7:00'], ['morgen18', 'Morgen 18:00'], ['custom', 'Eigene Zeit (heute)'], ['zuhause', '📍 Wenn ich heimkomme'], ['firma', '🏢 Wenn ich in der Firma ankomme']
  ];
  const resolvePick = (mode, st) => ({
    none: null, vorwahl: st.vorwahl || null, h1: plus(60), h3: plus(180), heute18: at(0, 18), morgen7: at(1, 7), morgen18: at(1, 18),
    custom: st.custom ? nowV().date + 'T' + st.custom : null, erkannt: st.detected ? st.detected.zeit : null, bisher: st.bisher || null
  })[mode] || null;
  const nightHint = z => { const m = +z.slice(11, 13) * 60 + +z.slice(14, 16); return (m > 22 * 60 + 20 || m < 5 * 60 + 50) ? ' Nachts läuft keine Prüfung – die Erinnerung kommt beim ersten Lauf am Morgen (ca. 6:00).' : ''; };

  /* ---------- Oberfläche ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/></svg>';
  const STOP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>';
  let ausKalender = null;   // Termin-ID, wenn die neue Notiz aus dem Kalender übernommen wurde
  const st = { vorwahl: null, mode: 'none', custom: '', bisher: null, detected: null, manual: false, nachfass: true, discordText: true, tags: new Set(), editing: null, voice: false };
  let listening = null;   // 'sr' | 'rec'

  function shell() {
    const kami = owner === 'kami';
    root.innerHTML = `
    ${canEdit() ? '' : '<a class="home-note warn" href="einstellungen.html"><b>Einmal einrichten 🔑</b><span>Zugangs-Schlüssel eintragen, damit der Merkzettel speichern kann.</span></a>'}
    ${loadErr ? `<div class="home-note bad"><b>Notizen konnten nicht frisch geladen werden</b><span>${esc(loadErr.message || String(loadErr))}</span></div>` : ''}
    <section class="card mz-rec" aria-label="Neue Notiz">
      <div class="mz-mic-wrap"><button type="button" class="mz-mic" id="mic" aria-pressed="false" aria-label="Aufnahme starten">${MIC}</button></div>
      <p class="mz-status" id="mz-status" role="status" aria-live="polite">Tippen und sprechen – nochmal tippen zum Beenden.</p>
      <p class="small mz-tip" id="mz-tip" hidden></p>
      <p class="small mz-tip" id="mz-perm" hidden></p>
      <button type="button" class="sec mz-alt" id="mz-alt" hidden>🎙️ Stattdessen aufnehmen und abtippen</button>
      <audio id="mz-audio" controls hidden></audio>
      <label for="mz-text">Notiz <span class="small" id="mz-edit-hint"></span></label>
      <textarea id="mz-text" rows="3" maxlength="600" placeholder="Hier erscheint der gesprochene Text – oder einfach tippen. Du kannst ihn vor dem Speichern ändern." ${canEdit() ? '' : 'disabled'}></textarea>
      <label>Erinnerungslücke ⏰</label>
      <div class="chips mz-picks" id="mz-picks"></div>
      <input type="time" id="mz-custom" hidden step="300" aria-label="Uhrzeit heute für die Erinnerung">
      <p class="small" id="mz-when"></p>
      <div id="mz-opts" hidden>
        <label class="switch"><input type="checkbox" id="mz-nach" checked><span>Falls noch offen: morgen um 9:00 noch einmal erinnern</span></label>
        <label class="switch"><input type="checkbox" id="mz-dc"><span>🔒 Text nicht in Discord zeigen (nur „Du hast eine Notiz“)</span></label>
        <p class="small" id="mz-where">${kami ? 'Kommt als Push aufs Handy und als Erwähnung in Discord.' : 'Kommt als Erwähnung in Discord.'} Auf etwa 15 Minuten genau.</p>
      </div>
      <label>Schlagwörter (optional)</label>
      <div class="chips" id="mz-tags">${TAGS.map(t => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('')}</div>
      <div id="mz-msg" class="msg" role="alert"></div>
      <button type="button" id="mz-save" ${canEdit() ? '' : 'disabled'}>Notiz speichern</button>
      <button type="button" class="sec" id="mz-cancel" hidden>Abbrechen</button>
    </section>
    <div class="mz-listhead"><div class="seg mz-seg" role="tablist" id="mz-view"></div></div>
    <div class="chips mz-tagfilter" id="mz-tagfilter"></div>
    <div id="mz-list"></div>`;
    drawPicks(); bindComposer(); drawList(); permHint();
  }

  function drawPicks() {
    const n = nowV();
    const chips = [];
    if (st.bisher) chips.push(['bisher', `⏰ Bisher: ${lbl(st.bisher)}`]);
    if (st.vorwahl) chips.push(['vorwahl', `📅 ${lbl(st.vorwahl)}`]);
    if (st.detected) chips.push(['erkannt', `✨ ${st.detected.label}`]);
    PICKS.forEach(([k, l]) => chips.push([k, l]));
    $('mz-picks').innerHTML = chips.map(([k, l]) => {
      const dis = k === 'heute18' && n.minutes >= 18 * 60;
      return `<button type="button" class="chip${st.mode === k ? ' on' : ''}" data-pick="${k}" aria-pressed="${st.mode === k}" ${dis ? 'disabled' : ''}>${esc(l)}</button>`;
    }).join('');
    $('mz-custom').hidden = st.mode !== 'custom';
    if (st.mode === 'custom') $('mz-custom').value = st.custom || '';
    if (st.mode === 'zuhause' || st.mode === 'firma') {
      $('mz-custom').hidden = true;
      $('mz-opts').hidden = true;
      $('mz-when').innerHTML = st.mode === 'firma'
        ? '🏢 Erinnerung: <b>wenn du in der Firma ankommst</b> – kommt als Push aufs Handy, sobald die Ankunft-Automation auslöst.'
        : '📍 Erinnerung: <b>wenn du zuhause ankommst</b> – kommt als Push aufs Handy, sobald die Ankunft-Automation auslöst.';
      return;
    }
    const z = resolvePick(st.mode, st);
    $('mz-opts').hidden = !z;
    $('mz-when').innerHTML = z ? `Erinnerung: <b>${esc(lbl(z))} Uhr</b>${st.mode === 'erkannt' && st.detected ? ` · erkannt aus „${esc(st.detected.treffer)}“` : ''}.${esc(nightHint(z))}` :
      (st.mode === 'custom' ? 'Wähle die Uhrzeit für heute.' : (st.detected ? '' : 'Ohne Erinnerung bleibt die Notiz einfach in der Liste.'));
    const bad = st.mode === 'custom' && z && isPast(z);
    if (bad) $('mz-when').innerHTML = `<b class="mz-bad">Heute um ${esc(st.custom)} Uhr ist schon vorbei</b> – bitte eine spätere Uhrzeit wählen (die Notiz wird sonst nicht gespeichert).`;
    $('mz-custom').classList.toggle('bad', !!bad);
  }

  function detect() {
    const text = $('mz-text').value;
    const d = text.trim() ? MZ.parse(text, nowV()) : null;
    st.detected = d;
    if (d && !st.manual) st.mode = 'erkannt';
    else if (!d && st.mode === 'erkannt') st.mode = 'none';
    drawPicks();
  }

  function setStatus(t, cls) { const s = $('mz-status'); s.textContent = t; s.className = 'mz-status' + (cls ? ' ' + cls : ''); }
  function showTip(t) { const e = $('mz-tip'); e.textContent = t || ''; e.hidden = !t; }
  function msg(t, cls) { const m = $('mz-msg'); m.textContent = t || ''; m.className = 'msg' + (t ? ' show ' + (cls || 'err') : ''); }
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2200); }

  /* ---------- Spracherkennung ---------- */
  let rec = null, wanted = false, baseText = '', lastErr = '', restarts = 0, lang = 'de-AT', mr = null, mrStream = null, mrTimer = null, mrChunks = [];
  const joinTxt = (a, b) => (a && b ? a.replace(/\s+$/, '') + ' ' : a) + (b || '');
  function micUi(on) {
    const b = $('mic'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Aufnahme beenden' : 'Aufnahme starten'); b.innerHTML = on ? STOP : MIC;
  }
  function startSR() {
    rec = new SR(); rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    baseText = $('mz-text').value; lastErr = '';
    rec.onresult = e => {
      let fin = '', interim = '';
      for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; }
      $('mz-text').value = joinTxt(baseText, (fin + interim).trim());
      st.voice = true; detect();
    };
    rec.onerror = e => { lastErr = e.error || 'error'; };
    rec.onend = () => {
      if (wanted && !lastErr && restarts < 4) {            // iOS beendet nach Sprechpausen von selbst: weiterhören
        restarts++; try { startSR(); return; } catch (e) { lastErr = 'restart'; }
      }
      finishSR();
    };
    rec.start();
  }
  function finishSR() {
    const err = lastErr, hadText = $('mz-text').value.trim() !== '';
    wanted = false; listening = null; micUi(false); rec = null;
    if (err === 'language-not-supported' && lang === 'de-AT') { lang = 'de-DE'; lastErr = ''; return begin(); }
    if (!err || err === 'aborted') { setStatus(hadText ? 'Fertig – Text prüfen, Erinnerung wählen, speichern.' : 'Nichts gehört. Nochmal tippen und sprechen.'); showTip(''); if (hadText) $('mz-text').focus({ preventScroll: true }); return; }
    const alt = $('mz-alt');
    if (err === 'no-speech') { setStatus('Ich habe nichts gehört. Nochmal tippen und sprechen.'); return; }
    if (err === 'audio-capture') { setStatus('Kein Mikrofon gefunden.', 'bad'); alt.hidden = true; return; }
    if (err === 'network') { setStatus('Die Spracherkennung braucht Internet. Du kannst den Text auch tippen.', 'bad'); return; }
    // not-allowed, service-not-allowed, sonstige: Erkennung nicht verfügbar
    setStatus(standalone && ios ? 'Spracherkennung ist in der Home-Bildschirm-App gesperrt – tipp den Text oder diktiere.' : 'Spracherkennung nicht möglich – bitte Mikrofon erlauben oder den Text tippen.', 'bad');
    showTip(ios ? 'Tipp: Tippe ins Textfeld und dann auf das Mikrofon auf der Tastatur (Diktat) – das klappt immer, auch in der App. Alternativ den Merkzettel in Safari öffnen (Einstellungen → Datenschutz → Mikrofon/Spracherkennung muss erlaubt und Siri/Diktat an sein).' : 'Tipp: In den Browser-Einstellungen das Mikrofon für diese Seite erlauben, oder den Text tippen.');
    if (navigator.mediaDevices && window.MediaRecorder) alt.hidden = false;
    $('mz-text').focus({ preventScroll: true });
  }
  /* Ein einziger Mikrofon-Strom pro Sitzung: erst beim Tippen anfordern (nie beim Laden), danach nur stumm/laut schalten */
  let micGets = 0;
  async function micStream() {
    if (mrStream && mrStream.getAudioTracks().some(t => t.readyState === 'live')) { mrStream.getAudioTracks().forEach(t => { t.enabled = true; }); return mrStream; }
    micGets++;
    mrStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return mrStream;
  }
  const muteStream = () => { if (mrStream) mrStream.getAudioTracks().forEach(t => { t.enabled = false; }); };
  const releaseStream = () => { if (mrStream) { mrStream.getTracks().forEach(t => t.stop()); mrStream = null; } };
  /* Erlaubnis-Status nur abfragen (löst nie eine Abfrage aus), wo navigator.permissions das Mikrofon kennt */
  async function permHint() {
    const el = $('mz-perm'); if (!el) return;
    let state = '';
    try { const r = await navigator.permissions.query({ name: 'microphone' }); state = r.state; r.onchange = permHint; } catch (e) { state = ''; }
    if (state === 'denied') { el.textContent = 'Das Mikrofon ist für diese Seite gesperrt. iPhone: Einstellungen → Safari → Mikrofon → „Erlauben“ (oder „Fragen“) und die App neu starten. Bis dahin: Text tippen oder das Tastatur-Mikrofon nutzen.'; el.hidden = false; }
    else if (state !== 'granted' && ios && standalone) { el.textContent = 'Kurz erklärt: In der Home-Bildschirm-App fragt iOS nach jedem App-Start einmal nach dem Mikrofon – das merkt sich iOS dort nicht (bekannter iOS-Fehler). Innerhalb einer Sitzung fragt die App nicht nochmal.'; el.hidden = false; }
    else el.hidden = true;
  }
  /* Fallback ohne Texterkennung: Aufnahme nur zum Anhören beim Abtippen (bleibt im Browser, wird nie hochgeladen) */
  async function startRec() {
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder)) {
      setStatus('Aufnahme geht in diesem Browser nicht – bitte den Text tippen.', 'bad'); $('mz-text').focus(); return;
    }
    try { mrStream = await micStream(); }
    catch (e) { setStatus('Mikrofon nicht erlaubt – bitte in den Einstellungen freigeben oder den Text tippen.', 'bad'); $('mz-text').focus(); return; }
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    mrChunks = []; mr = new MediaRecorder(mrStream, type ? { mimeType: type } : undefined);
    mr.ondataavailable = e => { if (e.data && e.data.size) mrChunks.push(e.data); };
    mr.onstop = () => {
      clearTimeout(mrTimer); muteStream();   // Strom bleibt für diese Sitzung offen (stumm), damit iOS nicht nochmal fragt
      const blob = new Blob(mrChunks, { type: mr.mimeType || 'audio/mp4' });
      const au = $('mz-audio'); if (au.src) URL.revokeObjectURL(au.src);
      au.src = URL.createObjectURL(blob); au.hidden = !blob.size;
      listening = null; micUi(false);
      setStatus('Aufnahme fertig – anhören und den Text darunter eintippen. Die Aufnahme bleibt nur auf diesem Gerät.');
      $('mz-text').focus({ preventScroll: true });
    };
    mr.start(); listening = 'rec'; micUi(true);
    setStatus('Ich nehme auf (ohne Texterkennung) – nochmal tippen zum Beenden.');
    mrTimer = setTimeout(() => { if (mr && mr.state === 'recording') mr.stop(); }, 120000);
  }
  function begin() {
    msg('');
    if (!SR) {
      showTip('Dieser Browser kann Sprache nicht in Text umwandeln. Du kannst aufnehmen und abtippen oder die Diktierfunktion der Tastatur nutzen.');
      return startRec();
    }
    $('mz-alt').hidden = true; showTip(ios && standalone ? 'Hinweis: In der Home-Bildschirm-App sperrt iOS manchmal die Spracherkennung. Dann diktieren über das Tastatur-Mikrofon oder den Merkzettel in Safari öffnen.' : '');
    wanted = true; restarts = 0; listening = 'sr'; micUi(true); setStatus('Ich höre zu … sprich jetzt. Nochmal tippen zum Beenden.', 'live');
    try { startSR(); } catch (e) { lastErr = 'start'; finishSR(); }
  }
  function stopListening() {
    if (listening === 'sr' && rec) { wanted = false; try { rec.stop(); } catch (e) { finishSR(); } }
    else if (listening === 'rec' && mr && mr.state === 'recording') mr.stop();
  }

  /* ---------- Composer ---------- */
  function resetComposer() {
    ausKalender = null;
    Object.assign(st, { vorwahl: null, mode: 'none', custom: '', bisher: null, detected: null, manual: false, nachfass: true, discordText: true, editing: null, voice: false });
    st.tags.clear();
    $('mz-text').value = ''; $('mz-nach').checked = true; $('mz-dc').checked = false;
    $('mz-cancel').hidden = true; $('mz-edit-hint').textContent = ''; $('mz-save').textContent = 'Notiz speichern';
    const au = $('mz-audio'); au.hidden = true; if (au.src) { URL.revokeObjectURL(au.src); au.removeAttribute('src'); }
    $('mz-alt').hidden = true; showTip(''); setStatus('Tippen und sprechen – nochmal tippen zum Beenden.'); msg('');
    document.querySelectorAll('#mz-tags .chip').forEach(c => { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
    drawPicks();
  }
  function bindComposer() {
    $('mic').addEventListener('click', () => { if (listening) stopListening(); else begin(); });
    $('mz-alt').addEventListener('click', () => { $('mz-alt').hidden = true; startRec(); });
    $('mz-text').addEventListener('input', detect);
    $('mz-picks').addEventListener('click', e => {
      const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return;
      st.manual = true; st.mode = b.dataset.pick; if (st.mode === 'custom' && !st.custom) st.custom = nextHour();
      drawPicks();
    });
    $('mz-custom').addEventListener('input', e => { st.custom = e.target.value; drawPicks(); });
    $('mz-nach').addEventListener('change', e => { st.nachfass = e.target.checked; });
    $('mz-dc').addEventListener('change', e => { st.discordText = !e.target.checked; });
    $('mz-tags').addEventListener('click', e => {
      const b = e.target.closest('[data-tag]'); if (!b) return;
      const t = b.dataset.tag; const on = !st.tags.has(t); on ? st.tags.add(t) : st.tags.delete(t);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    });
    $('mz-cancel').addEventListener('click', resetComposer);
    $('mz-save').addEventListener('click', saveNote);
    window.addEventListener('pagehide', () => { stopListening(); releaseStream(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopListening(); });
  }
  /* Melde-Pull-Request, wie bei Bon-Uploads: eigener Branch merkzettel/<id> mit einer kleinen Datei,
     PR „Merkzettel: neue Notiz“. Der PR weckt Fastingway. Die Notiz selbst liegt schon auf main. */
  async function gh(path, opts = {}) {
    const r = await fetch(`https://api.github.com/repos/${A.CFG.owner}/${A.CFG.repo}${path}`, Object.assign({}, opts, {
      headers: { Authorization: 'Bearer ' + A.getToken(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      cache: 'no-store'
    }));
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).message || ''; } catch (e) {}
      const err = new Error(m || ('HTTP ' + r.status)); err.status = r.status; throw err;
    }
    return r.status === 204 ? null : r.json();
  }
  function b64txt(t) {
    const u = new TextEncoder().encode(t); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  async function meldeNeueNotiz(notizId) {
    const branch = 'merkzettel/' + notizId;
    const ref = await gh('/git/ref/heads/main');
    await gh('/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: ref.object.sha }) });
    const info = { version: 1, notiz_id: notizId, gemeldet: new Date().toISOString() };
    await gh('/contents/merkzettel-meldungen/' + notizId + '.json', { method: 'PUT', body: JSON.stringify({
      message: 'Merkzettel: Meldung für Fastingway',
      content: b64txt(JSON.stringify(info, null, 2) + '\n'),
      branch
    }) });
    await gh('/pulls', { method: 'POST', body: JSON.stringify({
      title: 'Merkzettel: neue Notiz',
      head: branch,
      base: 'main',
      body: 'Neue Merkzettel-Notiz `' + notizId + '`.\n\n_Nur eine Meldung. Nicht mergen, danach schließen._'
    }) });
  }

  async function saveNote() {
    if (listening) stopListening();
    const text = $('mz-text').value.trim();
    if (!text) { msg('Bitte zuerst etwas sprechen oder tippen.'); return; }
    const heim = st.mode === 'zuhause' || st.mode === 'firma';
    const z = heim ? null : resolvePick(st.mode, st);
    if (st.mode === 'custom' && !z) { msg('Bitte eine Uhrzeit für heute wählen – oder „Keine“.'); return; }
    if (z && st.mode !== 'bisher' && isPast(z)) { msg('Diese Uhrzeit ist heute schon vorbei – bitte eine spätere wählen.'); return; }
    const erinnerung = heim ? { ausloeser: st.mode, discord_text: true } : (z ? { zeit: z, nachfass: $('mz-nach').checked, discord_text: !$('mz-dc').checked } : null);
    const tags = TAGS.filter(t => st.tags.has(t));
    const editing = st.editing, voice = st.voice;
    const btn = $('mz-save'); btn.disabled = true; msg('');
    let neueId = null;
    try {
      await save(d => {
        if (editing) {
          const n = d.notizen.find(x => x.id === editing); if (!n) throw new Error('Die Notiz gibt es nicht mehr.');
          n.text = text; n.tags = tags; n.erinnerung = erinnerung;
        } else {
          neueId = newId();
          const neu = { id: neueId, wer: owner, text, tags, erstellt: new Date().toISOString(), erledigt: false, quelle: voice ? 'sprache' : 'text', erinnerung };
          // aus dem Kalender übernommen: markieren, damit daraus kein zweiter Kalendereintrag entsteht
          if (ausKalender) { neu.aus_kalender = true; if (ausKalender !== 'kalender') neu.kalender_id = ausKalender; }
          d.notizen.push(neu);
        }
      }, editing ? 'Merkzettel: Notiz geändert' : 'Merkzettel: neue Notiz');
      let gemeldet = false;
      if (!editing && neueId) {
        try { await meldeNeueNotiz(neueId); gemeldet = true; }
        catch (e) { gemeldet = false; }
      }
      if (!editing && neueId && !gemeldet) toast('Gespeichert, aber Fastingway konnte nicht benachrichtigt werden');
      else toast(erinnerung ? 'Gespeichert – ich erinnere dich ⏰' : 'Gespeichert ✓');
      resetComposer(); drawList();
    } catch (e) { msg(e.message || 'Speichern hat nicht geklappt.'); }
    finally { btn.disabled = !canEdit(); }
  }
  function editNote(n) {
    resetComposer();
    st.editing = n.id; $('mz-text').value = n.text || '';
    n.tags && n.tags.forEach(t => st.tags.add(t));
    document.querySelectorAll('#mz-tags .chip').forEach(c => { const on = st.tags.has(c.dataset.tag); c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
    if (n.erinnerung && (n.erinnerung.ausloeser === 'zuhause' || n.erinnerung.ausloeser === 'firma')) { st.mode = n.erinnerung.ausloeser; st.manual = true; }
    else if (n.erinnerung && n.erinnerung.zeit) { st.mode = 'bisher'; st.bisher = n.erinnerung.zeit; st.manual = true; $('mz-nach').checked = n.erinnerung.nachfass !== false; $('mz-dc').checked = n.erinnerung.discord_text === false; }
    else st.manual = true;
    $('mz-cancel').hidden = false; $('mz-save').textContent = 'Änderung speichern'; $('mz-edit-hint').textContent = '(wird bearbeitet)';
    st.detected = null; drawPicks(); window.scrollTo({ top: 0, behavior: 'smooth' }); $('mz-text').focus({ preventScroll: true });
  }

  /* ---------- Liste ---------- */
  function drawList() {
    const all = mine().slice().sort((a, b) => String(b.erstellt || b.id).localeCompare(String(a.erstellt || a.id)));
    const open = all.filter(n => !n.erledigt).length, done = all.length - open;
    $('mz-view').innerHTML = [['offen', `Offen (${open})`], ['erledigt', `Erledigt (${done})`], ['alle', 'Alle']].map(([k, l]) =>
      `<input type="radio" name="mzv" id="mzv-${k}" value="${k}" ${view === k ? 'checked' : ''}><label for="mzv-${k}">${l}</label>`).join('');
    const used = TAGS.filter(t => all.some(n => (n.tags || []).includes(t)));
    $('mz-tagfilter').innerHTML = used.length ? ['', ...used].map(t => `<button type="button" class="chip${tagFilter === t ? ' on' : ''}" data-tf="${esc(t)}">${t ? esc(t) : 'Alle Schlagwörter'}</button>`).join('') : '';
    let rows = all.filter(n => view === 'alle' || (view === 'offen' ? !n.erledigt : n.erledigt));
    if (tagFilter) rows = rows.filter(n => (n.tags || []).includes(tagFilter));
    const nv = nowV(), nowAbs = wallAbs(nv.date, nv.minutes);
    $('mz-list').innerHTML = rows.length ? rows.map(n => {
      const z = n.erinnerung && n.erinnerung.zeit;
      const past = z && wallAbs(z.slice(0, 10), +z.slice(11, 13) * 60 + +z.slice(14, 16)) <= nowAbs;
      return `<article class="mz-note${n.erledigt ? ' done' : ''}" data-id="${esc(n.id)}">
        <div class="mz-body"><p class="mz-text">${esc(n.text)}</p>
          <div class="mz-meta">${n.erinnerung && n.erinnerung.ausloeser === 'zuhause' && !n.erledigt ? '<span class="mz-rem">📍 Wenn ich heimkomme</span>' : ''}${n.erinnerung && n.erinnerung.ausloeser === 'firma' && !n.erledigt ? '<span class="mz-rem">🏢 Wenn ich in der Firma ankomme</span>' : ''}${z && !n.erledigt ? `<span class="mz-rem${past ? ' past' : ''}">⏰ ${esc(lbl(z))}${past ? ' · erinnert' : ''}</span>` : ''}${(n.tags || []).map(t => `<span class="mz-tag">${esc(t)}</span>`).join('')}${n.quelle === 'sprache' ? '<span class="mz-tag">🎙️</span>' : ''}</div>
          <div class="mz-btns">
            <button type="button" class="mz-done" data-act="done">${n.erledigt ? 'Wieder öffnen' : 'Erledigt'}</button>
            <button type="button" class="mz-ib" data-act="edit" aria-label="Bearbeiten">✎</button>
            <button type="button" class="mz-ib del" data-act="del" aria-label="Löschen">🗑</button>
          </div></div>
      </article>`;
    }).join('') : `<div class="card mz-empty"><b>${all.length ? (view === 'offen' ? 'Alles erledigt 🎉' : 'Nichts in dieser Ansicht') : 'Noch keine Notizen'}</b><p class="small">${all.length ? '' : 'Tippe aufs Mikrofon und sag, was du nicht vergessen willst – zum Beispiel „Morgen um 8 den Müll rausbringen“.'}</p></div>`;
  }
  root.addEventListener('change', e => { if (e.target.name === 'mzv') { view = e.target.value; drawList(); } });
  root.addEventListener('click', async e => {
    const tf = e.target.closest('[data-tf]');
    if (tf) { tagFilter = tf.dataset.tf; drawList(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const card = b.closest('.mz-note'), id = card.dataset.id, n = (data.notizen || []).find(x => x.id === id); if (!n) return;
    if (b.dataset.act === 'edit') return editNote(n);
    if (b.dataset.act === 'del') {
      if (!canEdit()) return;
      if (!confirm('Willst du diese Notiz wirklich löschen?')) return;
      try { await save(d => { d.notizen = d.notizen.filter(x => x.id !== id); }, 'Merkzettel: Notiz gelöscht'); toast('Gelöscht'); drawList(); }
      catch (err) { toast(err.message || 'Löschen hat nicht geklappt'); return; }
      try { await termineEntfernen([n]); } catch (err) { toast('Notiz gelöscht, aber der Kalendertermin ließ sich nicht entfernen'); }
      return;
    }
    if (b.dataset.act !== 'done' || !canEdit()) return;
    const was = !!n.erledigt, now = !was;
    if (now && !(await frageAbschliessen(n))) return;                // Rückfrage nur beim Abschließen; Abbruch lässt die Notiz offen
    n.erledigt = now; drawList();                                   // sofort sichtbar, dann speichern
    try { await save(d => { const x = d.notizen.find(y => y.id === id); if (x) { x.erledigt = now; if (now) x.erledigt_am = new Date().toISOString(); else delete x.erledigt_am; } }, 'Merkzettel: ' + (now ? 'erledigt' : 'wieder offen')); drawList(); }
    catch (err) { n.erledigt = was; drawList(); toast(err.message || 'Speichern hat nicht geklappt'); return; }
    /* erledigt -> verknüpften Kalendertermin löschen. „Wieder öffnen“ legt ihn bewusst nicht neu an. */
    if (now) { try { await termineEntfernen([n]); } catch (err) { toast('Erledigt, aber der Kalendertermin ließ sich nicht entfernen – wird beim nächsten Öffnen nachgeholt'); } }
  });

  /* ---------- Rückfrage „Bestätigen zum Abschließen“ ---------- */
  function frageAbschliessen(n) {
    return new Promise(resolve => {
      const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.id = 'mz-cf-bg';
      const sh = document.createElement('div'); sh.className = 'sheet open'; sh.id = 'mz-cf'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-labelledby', 'mz-cf-h');
      const kurz = String(n.text || '').replace(/\s+/g, ' ').trim(); const vorschau = kurz.length > 140 ? kurz.slice(0, 137) + ' …' : kurz;
      sh.innerHTML = `<div class="sheet-head"><span></span><h2 id="mz-cf-h">Notiz abschließen?</h2><span></span></div>
        <p class="mz-text" style="margin:14px 0 4px">„${esc(vorschau)}“</p>
        <p class="small" style="margin:0 0 4px">Ist das wirklich erledigt? Ein zugehöriger Termin im Kalender wird dabei gelöscht.</p>
        <button type="button" id="mz-cf-ok">Bestätigen zum Abschließen</button>
        <button type="button" class="sec" id="mz-cf-no">Abbrechen</button>`;
      document.body.appendChild(bg); document.body.appendChild(sh); document.body.classList.add('sheet-open');
      const zu = ok => { document.removeEventListener('keydown', key); bg.remove(); sh.remove(); document.body.classList.remove('sheet-open'); resolve(ok); };
      const key = e => { if (e.key === 'Escape') zu(false); };
      document.addEventListener('keydown', key);
      bg.addEventListener('click', () => zu(false));
      sh.querySelector('#mz-cf-no').addEventListener('click', () => zu(false));
      sh.querySelector('#mz-cf-ok').addEventListener('click', () => zu(true));
      sh.querySelector('#mz-cf-no').focus();
    });
  }

  /* ---------- verknüpfte Kalendertermine ---------- */
  const KAL = 'kalender.json';
  /* nur Termine aus dem Merkzettel (quelle „merkzettel“) und nur die dieser Notizen: über merkzettel_id bzw. auftrag.termin_id */
  function termineDerNotizen(notizen) {
    const ids = new Set(notizen.map(n => n.id)), tids = new Set(notizen.map(n => n.auftrag && n.auftrag.termin_id).filter(Boolean));
    return t => !!t && t.quelle === 'merkzettel' && (ids.has(t.merkzettel_id) || (!t.merkzettel_id && tids.has(t.id)));
  }
  async function termineEntfernen(notizen) {
    if (!canEdit() || !notizen.length) return 0;
    const trifft = termineDerNotizen(notizen);
    let cur;
    try { cur = (await A.loadFile(KAL, true)).data; } catch (e) { if (e.status === 404) return 0; throw e; }
    if (!(cur.termine || []).some(trifft)) return 0;              // nichts zu tun: kein Schreibvorgang
    let n = 0;
    await A.updateFile(KAL, d => { const vorher = (d.termine || []).length; d.termine = (d.termine || []).filter(t => !trifft(t)); n = vorher - d.termine.length; }, 'Merkzettel: Kalendertermin entfernt [skip ci]');
    return n;
  }
  async function erledigteTermineAufraeumen() {
    if (!canEdit()) return;
    const fertig = mine().filter(n => n.erledigt);
    if (!fertig.length) return;
    try { if (await termineEntfernen(fertig)) toast('Kalendertermine erledigter Notizen entfernt'); } catch (e) { /* beim nächsten Öffnen erneut */ }
  }

  const ZWEI_WOCHEN_MS = 14 * 24 * 60 * 60 * 1000;
  function istAltErledigt(n, nowMs) {
    if (!n || !n.erledigt || !n.erledigt_am) return false;
    const t = Date.parse(n.erledigt_am);
    return Number.isFinite(t) && nowMs - t >= ZWEI_WOCHEN_MS;
  }
  async function alteErledigteLoeschen() {
    if (!canEdit()) return;
    if (!(data.notizen || []).some(n => istAltErledigt(n, Date.now()))) return;
    try {
      await save(d => { d.notizen = (d.notizen || []).filter(n => !istAltErledigt(n, Date.now())); }, 'Merkzettel: erledigte Notizen nach 2 Wochen gelöscht [skip ci]');
      drawList();
    } catch (e) { /* beim nächsten Öffnen oder im Erinnerungslauf erneut */ }
  }

  const aufraeumen = async () => { await alteErledigteLoeschen(); await erledigteTermineAufraeumen(); };
  shell();
  /* Aus dem Familienkalender („In Erinnerungen speichern“): neue Notiz mit Titel, Datum, Uhrzeit und Notiz/Ort vorbelegen.
     Gespeichert wird danach ganz normal mit „Notiz speichern“. Die Adresse wird bereinigt, damit ein Neuladen nichts doppelt vorbelegt. */
  (function vorbelegenAusKalender() {
    const q = new URLSearchParams(location.search);
    if (q.get('neu') !== 'termin') return;
    const titel = (q.get('titel') || '').trim(), datum = q.get('datum') || '', zeit = q.get('zeit') || '', notiz = (q.get('notiz') || '').trim();
    const tid = (q.get('tid') || '').trim();
    history.replaceState(null, '', location.pathname);
    if (!titel) return;
    resetComposer();
    ausKalender = tid || 'kalender';   // erst nach resetComposer setzen
    $('mz-text').value = (titel + (notiz ? '\n' + notiz : '')).slice(0, 600);
    if (/^\d{4}-\d{2}-\d{2}$/.test(datum) && /^\d{2}:\d{2}$/.test(zeit)) {
      st.vorwahl = datum + 'T' + zeit; st.mode = 'vorwahl'; st.manual = true;
    }
    drawPicks();
    setStatus('Aus dem Kalender übernommen – prüfen, bei Bedarf ändern und speichern.');
    $('mz-text').focus({ preventScroll: true });
  })();

  if (vorab) {
    const s0 = speicherungen, vorher = JSON.stringify(data);
    frisch.then(d => {
      if (loadErr) fehlerHinweis();
      if (speicherungen !== s0 || JSON.stringify(d) === vorher) { aufraeumen(); return; }
      data = d; drawList();
      aufraeumen();
    }, e => { loadErr = e; fehlerHinweis(); });
  } else {
    aufraeumen();
  }
  function fehlerHinweis() {
    if (root.querySelector('.mz-loaderr')) return;
    root.insertAdjacentHTML('afterbegin', `<div class="home-note bad mz-loaderr"><b>Notizen konnten nicht frisch geladen werden</b><span>${esc(loadErr.message || String(loadErr))}</span></div>`);
  }
  window.__merkzettel = { st, detect, micGets: () => micGets };   // nur für Tests im Browser
})();
