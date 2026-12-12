/* Bon hochladen (nur auf der Einkaufsliste, seit 30.11.2026): Foto oder PDF → eigener Branch bon/<zeit> im PRIVATEN Daten-Repo → Pull Request „Bon: <Laden> <Datum>“.
   Der geöffnete Pull Request weckt Fastingway (kein Nachschauen in Abständen nötig). Verbucht wird danach automatisch,
   der PR wird dann geschlossen. Kein Geheimnis in diesem Code – es wird derselbe Token wie für alle anderen Daten verwendet. */
(function () {
  'use strict';
  const A = window.App;
  const box = document.getElementById('bon');
  if (!box) return;
  const esc = A.esc;
  const OWNER = A.CFG.owner, REPO = A.CFG.repo, API = `https://api.github.com/repos/${OWNER}/${REPO}`;
  const MAX_BYTES = 1.9 * 1024 * 1024;
  const LAEDEN = [['', 'Automatisch'], ['billa', 'Billa'], ['hofer', 'Hofer'], ['spar', 'Spar'], ['anderer', 'Anderer']];
  const LNAME = { billa: 'Billa', hofer: 'Hofer', spar: 'Spar', anderer: 'Anderer Laden', '': 'Laden?' };
  let files = [], laden = '', busy = false, art = '';   // art: '' = Einkauf, 'unternehmung' = Spielepark, Museum … (extra verrechnet)

  class GhError extends Error { constructor(m, s, step) { super(m); this.status = s; this.step = step; } }
  async function gh(path, opts = {}, step = '') {
    let r;
    try {
      r = await fetch(API + path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + A.getToken(), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store' }));
    } catch (e) { throw new GhError('Keine Internetverbindung.', 0, step); }
    if (!r.ok) {
      let msg = ''; try { msg = (await r.json()).message || ''; } catch (e) {}
      throw new GhError(msg || ('HTTP ' + r.status), r.status, step);
    }
    return r.status === 204 ? null : r.json();
  }
  const pad = n => String(n).padStart(2, '0');
  function stamp(d) {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d);
    const o = {}; p.forEach(x => o[x.type] = x.value);
    return { date: `${o.year}-${o.month}-${o.day}`, ts: `${o.year}-${o.month}-${o.day}_${o.hour}${o.minute}${o.second}` };
  }
  const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const b64txt = t => b64(new TextEncoder().encode(t));
  const kb = n => n > 1024 * 1024 ? (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB' : Math.round(n / 1024) + ' KB';

  /* Fotos verkleinern (max. ca. 1,9 MB), PDFs unverändert */
  async function prepare(file) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      if (file.size > 20 * 1024 * 1024) throw new Error(`„${file.name}“ ist größer als 20 MB.`);
      return { blob: file, ext: 'pdf', type: 'application/pdf', orig: file.name, size: file.size };
    }
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) throw new Error(`„${file.name}“ ist kein Foto und kein PDF.`);
    let img;
    try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      try { img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
      catch (e2) {
        if (file.size <= MAX_BYTES) return { blob: file, ext: (file.name.split('.').pop() || 'jpg').toLowerCase(), type: file.type || 'image/jpeg', orig: file.name, size: file.size };
        throw new Error(`„${file.name}“ kann dieses Gerät nicht verkleinern. Bitte als JPG oder Screenshot senden.`);
      }
    }
    const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
    let maxSide = 2600, q = 0.86, blob = null;
    for (let i = 0; i < 7; i++) {
      const sc = Math.min(1, maxSide / Math.max(w0, h0));
      const c = document.createElement('canvas'); c.width = Math.round(w0 * sc); c.height = Math.round(h0 * sc);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      blob = await new Promise(res => c.toBlob(res, 'image/jpeg', q));
      if (blob && blob.size <= MAX_BYTES) break;
      if (q > 0.7) q -= 0.08; else maxSide = Math.round(maxSide * 0.82);
    }
    if (!blob || blob.size > MAX_BYTES) throw new Error(`„${file.name}“ ließ sich nicht unter 2 MB bringen.`);
    return { blob, ext: 'jpg', type: 'image/jpeg', orig: file.name, size: blob.size, from: file.size };
  }

  function render(state) {
    const st = state || {};
    box.hidden = false;
    const unt = art === 'unternehmung';
    box.innerHTML = `<div class="fin-row"><h2>🧾 Bon hochladen</h2>${A.profile() ? `<span class="badge grey">als ${esc(A.profile().name)}</span>` : ''}</div>
      <label>Was ist das?</label>
      <div class="bon-laden bon-art" role="group" aria-label="Art des Bons">
        <button type="button" class="chip ${unt ? '' : 'on'}" data-art="">🛒 Einkauf</button>
        <button type="button" class="chip ${unt ? 'on' : ''}" data-art="unternehmung">🎟️ Unternehmung</button>
      </div>
      <p class="small">${unt ? 'Ticket oder Beleg von Spielepark, Museum, Ausflug usw. Wird extra verrechnet (100 € im Monat, 50 € von jedem) und zählt <b>nicht</b> zu Lebensmitteln oder Süßes &amp; Alkohol. Der Rest wandert am Monatswechsel automatisch ins Sparen.' : 'Foto vom Kassenbon oder PDF aus der Kassen-App. Fastingway bekommt automatisch Bescheid, verbucht den Bon und hakt die Einkaufsliste ab.'}</p>
      <div class="bon-pick">
        <label class="btn bon-btn" for="bon-cam">📷 Foto aufnehmen</label>
        <input type="file" id="bon-cam" accept="image/*" capture="environment" class="vh">
        <label class="btn sec bon-btn" for="bon-file">📄 Datei wählen</label>
        <input type="file" id="bon-file" accept="application/pdf,image/*" multiple class="vh">
      </div>
      ${files.length ? `<ul class="bon-files">${files.map((f, i) => `<li>${/^image\//.test(f.type) ? `<img src="${f._url}" alt="">` : '<span class="bon-pdf">PDF</span>'}<span class="bon-fn"><b>${esc(f.name)}</b><small>${kb(f.size)}${/^image\//.test(f.type) && f.size > MAX_BYTES ? ' · wird verkleinert' : ''}</small></span><button type="button" class="bon-x" data-rm="${i}" aria-label="Entfernen">✕</button></li>`).join('')}</ul>` : ''}
      ${unt ? `<label for="bon-ort">Wo? (optional)</label>
      <input type="text" id="bon-ort" maxlength="80" placeholder="z. B. Zoo Schönbrunn, Technisches Museum" value="${esc(st.ort || '')}">` : `<label>Laden (optional)</label>
      <div class="bon-laden">${LAEDEN.map(([k, l]) => `<button type="button" class="chip ${laden === k ? 'on' : ''}" data-laden="${k}">${l}</button>`).join('')}</div>`}
      <label for="bon-notiz">Notiz (optional)</label>
      <input type="text" id="bon-notiz" maxlength="200" placeholder="${unt ? 'z. B. Eintritt Familie, Kinderkarte' : 'z. B. Wocheneinkauf, Teil 2'}" value="${esc(st.notiz || '')}">
      <button type="button" id="bon-go" ${files.length && !busy ? '' : 'disabled'}>${busy ? 'Lade hoch …' : files.length ? `${files.length} Bon${files.length > 1 ? 's' : ''} hochladen` : 'Erst Foto oder Datei wählen'}</button>
      <div id="bon-msg" class="msg ${st.cls ? 'show ' + st.cls : ''}" role="status">${st.html || ''}</div>
      <div id="bon-wait"></div>`;
    box.querySelector('#bon-cam').addEventListener('change', pick);
    box.querySelector('#bon-file').addEventListener('change', pick);
    box.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { const f = files.splice(+b.dataset.rm, 1)[0]; if (f && f._url) URL.revokeObjectURL(f._url); render(keep()); }));
    box.querySelectorAll('[data-art]').forEach(b => b.addEventListener('click', () => { art = b.dataset.art; render(keep()); }));
    box.querySelectorAll('[data-laden]').forEach(b => b.addEventListener('click', () => { laden = b.dataset.laden; render(keep()); }));
    box.querySelector('#bon-go').addEventListener('click', upload);
    loadWaiting();
  }
  const keep = () => ({ notiz: (box.querySelector('#bon-notiz') || {}).value || '', ort: (box.querySelector('#bon-ort') || {}).value || '' });
  function pick(e) {
    Array.from(e.target.files || []).forEach(f => { f._url = /^image\//.test(f.type) ? URL.createObjectURL(f) : ''; files.push(f); });
    e.target.value = '';
    if (files.length > 10) files = files.slice(0, 10);
    render(keep());
  }
  function setMsg(html, cls) { const m = box.querySelector('#bon-msg'); if (m) { m.className = 'msg show ' + cls; m.innerHTML = html; } }

  async function upload() {
    if (busy || !files.length) return;
    const notiz = keep().notiz.trim(), ort = art === 'unternehmung' ? keep().ort.trim() : '', istUnt = art === 'unternehmung';
    const me = A.profile(), profil = me ? me.id : 'unbekannt';
    const now = new Date(), s = stamp(now);
    const branch = `bon/${s.ts.replace('_', '-')}-${profil}`;
    busy = true; render({ notiz, ort }); setMsg('Bereite vor …', 'info');
    let step = 'vorbereiten';
    try {
      const prepared = [];
      for (const f of files) prepared.push(await prepare(f));
      step = 'branch';
      setMsg('Verbinde mit dem privaten Speicher …', 'info');
      const ref = await gh('/git/ref/heads/main', {}, step);
      await gh('/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: ref.object.sha }) }, step);
      step = 'dateien';
      const names = [];
      for (let i = 0; i < prepared.length; i++) {
        const p = prepared[i];
        const base = `${s.ts}_${profil}_${istUnt ? 'unternehmung' : (laden || 'auto')}${prepared.length > 1 ? '_' + (i + 1) : ''}`;
        setMsg(`Lade Bon ${i + 1} von ${prepared.length} hoch (${kb(p.size)}) …`, 'info');
        const content = b64(await p.blob.arrayBuffer());
        await gh(`/contents/rechnungen/eingang/${base}.${p.ext}`, { method: 'PUT', body: JSON.stringify({ message: `Bon hochgeladen (${istUnt ? 'Unternehmung' : LNAME[laden]})`, content, branch }) }, step);
        const side = { version: 1, datei: `${base}.${p.ext}`, profil, laden: istUnt ? null : (laden || null), ...(istUnt ? { art: 'unternehmung', ort: ort || null } : {}), notiz: notiz || null, hochgeladen: now.toISOString(), original_name: p.orig, typ: p.type, groesse: p.size, ...(p.from ? { original_groesse: p.from } : {}), branch };
        await gh(`/contents/rechnungen/eingang/${base}.json`, { method: 'PUT', body: JSON.stringify({ message: 'Bon-Info', content: b64txt(JSON.stringify(side, null, 2) + '\n'), branch }) }, step);
        names.push(base + '.' + p.ext);
      }
      step = 'pr';
      setMsg('Benachrichtige Fastingway …', 'info');
      const title = `Bon: ${istUnt ? 'Unternehmung' + (ort ? ' ' + ort : '') : LNAME[laden]} ${A.dmy(s.date)}`;
      const body = [`Hochgeladen von **${me ? me.name : 'unbekannt'}** am ${A.dmy(s.date)} um ${s.ts.slice(11, 13)}:${s.ts.slice(13, 15)}.`, '', ...names.map(n => `- \`rechnungen/eingang/${n}\``), istUnt ? `\nArt: **Unternehmung** (extra verrechnet, kein Einkauf)${ort ? ', Ort: ' + ort : ''}` : '', notiz ? `\nNotiz: ${notiz}` : '', '', '_Wird automatisch verbucht und danach geschlossen._'].join('\n');
      const pr = await gh('/pulls', { method: 'POST', body: JSON.stringify({ title, head: branch, base: 'main', body }) }, step);
      files.forEach(f => f._url && URL.revokeObjectURL(f._url));
      files = []; laden = ''; art = ''; busy = false;
      render({ cls: 'ok', html: `✓ <b>${names.length} Bon${names.length > 1 ? 's' : ''} hochgeladen.</b> Fastingway wurde benachrichtigt (Nr. ${pr.number}) und verbucht ${istUnt ? 'die Unternehmung (extra verrechnet)' : 'den Einkauf'}. Das Ergebnis siehst du danach hier auf der Finanzseite.` });
    } catch (e) {
      busy = false;
      let html = `<b>Das hat nicht geklappt.</b> ${esc(e.message || String(e))}`;
      if (e.step === 'pr' && (e.status === 403 || e.status === 404)) html = `<b>Bon ist gespeichert, aber Fastingway konnte nicht benachrichtigt werden.</b> Dem Zugangs-Schlüssel fehlt die Berechtigung „Pull requests: Read and write“. Bitte auf GitHub beim Token ergänzen (Anleitung unter <a href="einstellungen.html">Profil</a>) und dann Fastingway kurz Bescheid sagen – der Bon geht nicht verloren (Branch ${esc(branch)}).`;
      else if (e.status === 401) html = '<b>Der Zugangs-Schlüssel ist ungültig oder abgelaufen.</b> Bitte unter <a href="einstellungen.html">Profil</a> neu eintragen.';
      else if (e.status === 403 || e.status === 404) html = '<b>Keine Berechtigung zum Speichern.</b> Der Zugangs-Schlüssel braucht „Contents: Read and write“ und „Pull requests: Read and write“ für das Daten-Repo.';
      render({ notiz, ort, cls: 'err', html });
    }
  }

  async function loadWaiting() {
    const el = box.querySelector('#bon-wait');
    if (!el) return;
    let items = [], note = '';
    let prs = null;
    const brP = gh('/branches?per_page=100');   // beide Abfragen gleichzeitig
    brP.catch(() => {});
    try { prs = await gh('/pulls?state=open&per_page=50'); } catch (e) { prs = null; }
    if (prs) items = prs.filter(p => p.head && /^bon\//.test(p.head.ref)).map(p => ({ title: p.title, when: p.created_at, nr: p.number, url: p.html_url }));
    /* Bon-Branches ohne PR (z. B. hochgeladen, als dem Token noch „Pull requests“ fehlte): nachträglich melden */
    try {
      const br = await brP;
      const mitPr = new Set((prs || []).map(p => p.head && p.head.ref));
      br.filter(b => /^bon\//.test(b.name) && !mitPr.has(b.name)).forEach(b => items.push({ title: b.name.replace(/^bon\//, 'Bon '), when: null, nr: null, branch: b.name }));
      if (items.some(i => i.branch)) note = 'Diese Bons sind gespeichert, aber Fastingway weiß noch nichts davon. Tippe auf „Jetzt melden“.';
    } catch (e2) { if (!prs) return; }
    if (!box.contains(el)) return;
    el.innerHTML = items.length ? `<h3 class="bon-wait-h">⏳ Wartet auf Verbuchung (${items.length})</h3><ul class="bon-wait">${items.map(i => `<li><b>${esc(i.title)}</b><small>${i.when ? new Date(i.when).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'short', timeStyle: 'short' }) + ' · ' : ''}${i.nr ? 'Nr. ' + i.nr : 'nicht gemeldet'}</small>${i.branch ? `<button type="button" class="sec bon-melden" data-branch="${esc(i.branch)}">Jetzt melden</button>` : ''}</li>`).join('')}</ul>${note ? `<p class="small warn-ink">${esc(note)}</p>` : ''}` : '';
    el.querySelectorAll('.bon-melden').forEach(btn => btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'Melde …';
      try {
        const me = A.profile ? A.profile() : null;
        await gh('/pulls', { method: 'POST', body: JSON.stringify({ title: 'Bon: nachgemeldet (' + btn.dataset.branch.replace(/^bon\//, '') + ')', head: btn.dataset.branch, base: 'main', body: `Nachgemeldet von **${me ? me.name : 'unbekannt'}**.\n\n_Wird automatisch verbucht und danach geschlossen._` }) }, 'pr');
        btn.textContent = '✓ gemeldet';
        setTimeout(loadWaiting, 800);
      } catch (e) {
        btn.disabled = false; btn.textContent = 'Jetzt melden';
        setMsg((e.status === 403 || e.status === 404) ? 'Dem Zugangs-Schlüssel fehlt noch „Pull requests: Read and write“.' : 'Melden hat nicht geklappt – bitte später nochmal.', 'err');
      }
    }));
  }

  if (!A.getToken()) return;
  render();
  if (location.hash === '#bon-unternehmung') { art = 'unternehmung'; render(); }
  if (location.hash === '#bon' || location.hash === '#bon-unternehmung') setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
})();
