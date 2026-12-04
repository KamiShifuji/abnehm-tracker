/* Befehle: Kami sagt (oder tippt), was in der Familien-App passieren soll – Fastingway setzt es um.
   Sprachlogik kopiert aus js/merkzettel.js (Web Speech API de-AT → de-DE, Fallback: Aufnahme zum Abtippen,
   Mikrofon erst beim Tippen auf den Knopf). merkzettel.js bleibt unverändert.
   Daten: befehle.json im privaten Daten-Repo. Nach dem Speichern auf main: Melde-Pull-Request befehl/<id>
   („Befehl: neuer Befehl“), der Workflow befehl-pr-wecken.yml ruft damit sofort den Fastingway-Webhook auf.
   Fastingway schreibt status / ergebnis / erledigt_am zurück; diese Seite zeigt sie nur an.
   Keine Schlüssel, keine Befehle und keine Audiodaten in diesem Code. */
(async function () {
  const A = App; A.nav('befehle');
  /* Zurück-Leiste: zum Profil statt zum Start (nur auf dieser Seite) */
  const back = document.querySelector('.appbar-back');
  if (back) { back.href = 'einstellungen.html'; back.setAttribute('aria-label', 'Zurück zum Profil'); const s = back.querySelector('span'); if (s) s.textContent = 'Profil'; }
  const $ = id => document.getElementById(id);
  const root = $('root'), esc = A.esc;
  const me = A.profile(), istKami = !!(me && me.id === 'kami');
  if (!istKami) {
    $('sub').textContent = '';
    root.innerHTML = `<div class="card"><h2>Diese Seite ist für Kami</h2><p class="small">Befehle kann nur Kami in seinem Profil geben. Hier wird nichts gespeichert.</p><a class="btn" href="einstellungen.html">Zurück zum Profil</a></div>`;
    return;
  }
  const PATH = 'befehle.json', CACHE = 'familie_befehle_v1';
  const empty = () => ({ version: 1, timezone: 'Europe/Vienna', befehle: [] });
  const newId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const canEdit = () => !!A.getToken();
  let data = empty(), loadErr = null;

  /* ---------- Daten ---------- */
  const readCache = () => { try { const r = localStorage.getItem(CACHE); return r ? JSON.parse(r) : null; } catch (e) { return null; } };
  const writeCache = d => { try { localStorage.setItem(CACHE, JSON.stringify(d)); } catch (e) {} };
  async function load(fresh) {
    const cached = readCache();
    if (!canEdit()) return cached || empty();
    try { const { data: d } = await A.loadFile(PATH, fresh); if (!d.befehle) d.befehle = []; writeCache(d); return d; }
    catch (e) { if (e.status === 404) return empty(); if (cached) { loadErr = e; return cached; } throw e; }
  }
  let speicherungen = 0;
  async function save(mutator, msg) {
    speicherungen++;
    const d = await A.updateFile(PATH, x => { if (!x.befehle) x.befehle = []; mutator(x); }, msg || 'Befehle aktualisiert', empty);
    writeCache(d); data = d; return d;
  }
  root.innerHTML = '<div class="card">Lade Befehle …</div>';
  const vorab = canEdit() ? readCache() : null;
  const frisch = load();
  frisch.catch(() => {});
  if (vorab) { data = vorab; if (!data.befehle) data.befehle = []; }
  else { try { data = await frisch; } catch (e) { loadErr = e; } }
  const mine = () => (data.befehle || []).filter(b => (b.wer || 'kami') === 'kami');

  /* ---------- Oberfläche ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"/></svg>';
  const STOP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>';
  const st = { voice: false };
  let listening = null;   // 'sr' | 'rec'
  const STATUS = {
    offen: ['Wird umgesetzt', 'grey', '⏳'],
    erledigt: ['Umgesetzt', 'ok', '✅'],
    unklar: ['Nicht eindeutig', 'warn', '❓'],
    fehler: ['Hat nicht geklappt', 'bad', '⚠️']
  };
  const zeit = t => { try { return new Date(t).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  function shell() {
    root.innerHTML = `
    ${canEdit() ? '' : '<a class="home-note warn" href="einstellungen.html"><b>Einmal einrichten 🔑</b><span>Zugangs-Schlüssel eintragen, damit Befehle gespeichert werden können.</span></a>'}
    ${loadErr ? `<div class="home-note bad bf-loaderr"><b>Befehle konnten nicht frisch geladen werden</b><span>${esc(loadErr.message || String(loadErr))}</span></div>` : ''}
    <section class="card mz-rec" aria-label="Neuer Befehl">
      <div class="mz-mic-wrap"><button type="button" class="mz-mic" id="mic" aria-pressed="false" aria-label="Aufnahme starten">${MIC}</button></div>
      <p class="mz-status" id="mz-status" role="status" aria-live="polite">Tippen und sprechen – nochmal tippen zum Beenden.</p>
      <p class="small mz-tip" id="mz-tip" hidden></p>
      <p class="small mz-tip" id="mz-perm" hidden></p>
      <button type="button" class="sec mz-alt" id="mz-alt" hidden>🎙️ Stattdessen aufnehmen und abtippen</button>
      <audio id="mz-audio" controls hidden></audio>
      <label for="mz-text">Befehl</label>
      <textarea id="mz-text" rows="3" maxlength="600" placeholder="Hier erscheint der gesprochene Text – oder einfach tippen. Du kannst ihn vor dem Senden ändern." ${canEdit() ? '' : 'disabled'}></textarea>
      <p class="small">Zum Beispiel: „Erstell einen Kalendereintrag für Conny um 13 Uhr Mrs Sporty“ oder „Füge Zucker auf die Einkaufsliste hinzu“.</p>
      <div id="mz-msg" class="msg" role="alert"></div>
      <button type="button" id="mz-save" ${canEdit() ? '' : 'disabled'}>Befehl senden</button>
    </section>
    <h2 class="bf-head">Bisherige Befehle</h2>
    <div id="bf-list"></div>`;
    bindComposer(); drawList(); permHint();
  }

  function setStatus(t, cls) { const s = $('mz-status'); s.textContent = t; s.className = 'mz-status' + (cls ? ' ' + cls : ''); }
  function showTip(t) { const e = $('mz-tip'); e.textContent = t || ''; e.hidden = !t; }
  function msg(t, cls) { const m = $('mz-msg'); m.textContent = t || ''; m.className = 'msg' + (t ? ' show ' + (cls || 'err') : ''); }
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 2600); }

  /* ---------- Spracherkennung (wie Merkzettel) ---------- */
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
      st.voice = true;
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
    if (!err || err === 'aborted') { setStatus(hadText ? 'Fertig – Text prüfen und „Befehl senden“.' : 'Nichts gehört. Nochmal tippen und sprechen.'); showTip(''); if (hadText) $('mz-text').focus({ preventScroll: true }); return; }
    const alt = $('mz-alt');
    if (err === 'no-speech') { setStatus('Ich habe nichts gehört. Nochmal tippen und sprechen.'); return; }
    if (err === 'audio-capture') { setStatus('Kein Mikrofon gefunden.', 'bad'); alt.hidden = true; return; }
    if (err === 'network') { setStatus('Die Spracherkennung braucht Internet. Du kannst den Text auch tippen.', 'bad'); return; }
    setStatus(standalone && ios ? 'Spracherkennung ist in der Home-Bildschirm-App gesperrt – tipp den Text oder diktiere.' : 'Spracherkennung nicht möglich – bitte Mikrofon erlauben oder den Text tippen.', 'bad');
    showTip(ios ? 'Tipp: Tippe ins Textfeld und dann auf das Mikrofon auf der Tastatur (Diktat) – das klappt immer, auch in der App. Alternativ die Seite in Safari öffnen (Einstellungen → Datenschutz → Mikrofon/Spracherkennung muss erlaubt und Siri/Diktat an sein).' : 'Tipp: In den Browser-Einstellungen das Mikrofon für diese Seite erlauben, oder den Text tippen.');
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
  /* Erlaubnis-Status nur abfragen (löst nie eine Abfrage aus) */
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
      clearTimeout(mrTimer); muteStream();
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
    $('mz-alt').hidden = true; showTip(ios && standalone ? 'Hinweis: In der Home-Bildschirm-App sperrt iOS manchmal die Spracherkennung. Dann diktieren über das Tastatur-Mikrofon oder die Seite in Safari öffnen.' : '');
    wanted = true; restarts = 0; listening = 'sr'; micUi(true); setStatus('Ich höre zu … sprich jetzt. Nochmal tippen zum Beenden.', 'live');
    try { startSR(); } catch (e) { lastErr = 'start'; finishSR(); }
  }
  function stopListening() {
    if (listening === 'sr' && rec) { wanted = false; try { rec.stop(); } catch (e) { finishSR(); } }
    else if (listening === 'rec' && mr && mr.state === 'recording') mr.stop();
  }

  /* ---------- Eingabe ---------- */
  function resetComposer() {
    st.voice = false; $('mz-text').value = '';
    const au = $('mz-audio'); au.hidden = true; if (au.src) { URL.revokeObjectURL(au.src); au.removeAttribute('src'); }
    $('mz-alt').hidden = true; showTip(''); setStatus('Tippen und sprechen – nochmal tippen zum Beenden.'); msg('');
  }
  function bindComposer() {
    $('mic').addEventListener('click', () => { if (listening) stopListening(); else begin(); });
    $('mz-alt').addEventListener('click', () => { $('mz-alt').hidden = true; startRec(); });
    $('mz-save').addEventListener('click', sendeBefehl);
    window.addEventListener('pagehide', () => { stopListening(); releaseStream(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopListening(); else nachsehen(); });
  }

  /* ---------- Melde-Pull-Request (wie Merkzettel): Branch befehl/<id>, Datei befehl-meldungen/<id>.json ---------- */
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
  async function meldeNeuenBefehl(befehlId) {
    const branch = 'befehl/' + befehlId;
    const ref = await gh('/git/ref/heads/main');
    await gh('/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: ref.object.sha }) });
    const info = { version: 1, befehl_id: befehlId, gemeldet: new Date().toISOString() };
    await gh('/contents/befehl-meldungen/' + befehlId + '.json', { method: 'PUT', body: JSON.stringify({
      message: 'Befehl: Meldung für Fastingway',
      content: b64txt(JSON.stringify(info, null, 2) + '\n'),
      branch
    }) });
    await gh('/pulls', { method: 'POST', body: JSON.stringify({
      title: 'Befehl: neuer Befehl',
      head: branch,
      base: 'main',
      body: 'Neuer Befehl `' + befehlId + '` (Text steht in befehle.json auf main).\n\n_Nur eine Meldung. Nicht mergen, danach schließen._'
    }) });
  }

  async function sendeBefehl() {
    if (listening) stopListening();
    const text = $('mz-text').value.trim();
    if (!text) { msg('Bitte zuerst etwas sprechen oder tippen.'); return; }
    const voice = st.voice;
    const btn = $('mz-save'); btn.disabled = true; msg('');
    const id = newId();
    try {
      await save(d => {
        d.befehle.push({ id, wer: 'kami', text, erstellt: new Date().toISOString(), quelle: voice ? 'sprache' : 'text', status: 'offen', ergebnis: null, erledigt_am: null });
      }, 'Befehl: neuer Befehl');
      let gemeldet = false;
      try { await meldeNeuenBefehl(id); gemeldet = true; } catch (e) { gemeldet = false; }
      toast(gemeldet ? 'Gesendet – wird umgesetzt ⏳' : 'Gespeichert, aber Fastingway konnte nicht benachrichtigt werden');
      resetComposer(); drawList(); nachsehen();
    } catch (e) { msg(e.message || 'Senden hat nicht geklappt.'); }
    finally { btn.disabled = !canEdit(); }
  }

  /* ---------- Liste ---------- */
  function drawList() {
    const all = mine().slice().sort((a, b) => String(b.erstellt || b.id).localeCompare(String(a.erstellt || a.id)));
    $('bf-list').innerHTML = all.length ? all.map(b => {
      const s = STATUS[b.status] || STATUS.offen;
      return `<article class="mz-note bf-item bf-${esc(b.status || 'offen')}" data-id="${esc(b.id)}">
        <div class="mz-body"><p class="mz-text">${esc(b.text)}</p>
          <div class="mz-meta"><span class="badge ${s[1]}">${s[2]} ${s[0]}</span><span class="mz-tag">${esc(zeit(b.erstellt))}</span>${b.quelle === 'sprache' ? '<span class="mz-tag">🎙️</span>' : ''}</div>
          ${b.ergebnis ? `<p class="small bf-erg">${esc(b.ergebnis)}</p>` : ''}
          ${b.erledigt_am && b.status !== 'offen' ? `<p class="small bf-zeit">${esc(zeit(b.erledigt_am))}</p>` : ''}
        </div>
      </article>`;
    }).join('') : `<div class="card mz-empty"><b>Noch keine Befehle</b><p class="small">Tippe aufs Mikrofon und sag, was passieren soll.</p></div>`;
  }

  /* offene Befehle: Ergebnis ab und zu frisch nachladen, solange die Seite offen ist (höchstens 15 Minuten) */
  let pollTimer = null, pollSeit = 0;
  function nachsehen() {
    if (!canEdit() || document.hidden) return;
    if (!mine().some(b => (b.status || 'offen') === 'offen')) return;
    if (!pollSeit) pollSeit = Date.now();
    if (Date.now() - pollSeit > 15 * 60 * 1000) return;
    clearTimeout(pollTimer);
    pollTimer = setTimeout(async () => {
      try { const vorher = JSON.stringify(mine()); data = await load(true); if (JSON.stringify(mine()) !== vorher) drawList(); } catch (e) {}
      nachsehen();
    }, 20000);
  }

  shell();
  if (vorab) {
    const vorher = JSON.stringify(data), s0 = speicherungen;
    frisch.then(d => {
      if (loadErr && !root.querySelector('.bf-loaderr')) root.insertAdjacentHTML('afterbegin', `<div class="home-note bad bf-loaderr"><b>Befehle konnten nicht frisch geladen werden</b><span>${esc(loadErr.message || String(loadErr))}</span></div>`);
      if (speicherungen === s0 && JSON.stringify(d) !== vorher) { data = d; drawList(); }
      nachsehen();
    }, () => {});
  } else nachsehen();
  window.__befehle = { micGets: () => micGets };   // nur für Tests im Browser
})();
