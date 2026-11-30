/* Push-Benachrichtigungen auf diesem Gerät (Einstellungen). Abos liegen im privaten Daten-Repo in push_abos.json
   (je Profil eine Liste von Geräten). Gesendet wird vom GitHub-Workflow „Kalender-Erinnerung“ – kein Geheimnis hier. */
(function () {
  'use strict';
  const A = App;
  const VAPID_PUBLIC = 'BMiFsgZW282gRQDQqHbvCQW4yP1MLSRznf_-TTOBpUYIq8Hm4DyPNmPFuxiqmHjpp5bxujZIYLEBHnvtFbicJWs';
  const ABOS = 'push_abos.json', TESTS = 'push_test.json';
  const box = document.getElementById('push');
  if (!box) return;
  const esc = A.esc;
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const geraetDefault = () => /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android-Handy' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows-PC' : 'Gerät';
  const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const emptyAbos = () => ({ version: 1, hinweis: 'Web-Push-Abos der Familien-App je Profil (vom Gerät gespeichert). Tote Abos entfernt der Workflow.', abos: {} });

  let msgTimer;
  function msg(t, cls) { const m = box.querySelector('#push-msg'); if (!m) return; m.className = 'msg show ' + (cls || 'info'); m.innerHTML = t; clearTimeout(msgTimer); if (cls === 'ok') msgTimer = setTimeout(() => m.className = 'msg', 8000); }
  async function reg() { return navigator.serviceWorker.register('sw.js', { scope: './' }).then(() => navigator.serviceWorker.ready); }
  async function currentSub() { try { const r = await navigator.serviceWorker.getRegistration('./'); return r ? await r.pushManager.getSubscription() : null; } catch (e) { return null; } }

  async function render() {
    const me = A.profile();
    let h = '<h2>Push-Benachrichtigungen 🔔</h2>';
    if (!supported || (isIOS && !standalone)) {
      if (isIOS && !standalone) {
        h += '<p>Auf dem iPhone gehen Push-Nachrichten nur aus der installierten App (ab iOS 16.4):</p><ol class="steps"><li>Diese Seite in <b>Safari</b> öffnen.</li><li>Unten auf <b>Teilen</b> (Quadrat mit Pfeil) tippen → <b>„Zum Home-Bildschirm“</b> → <b>Hinzufügen</b>.</li><li>Die App <b>„Familie“</b> vom Home-Bildschirm öffnen, mit deiner PIN anmelden und hier auf <b>Profil</b> gehen.</li><li>Dann erscheint hier der Knopf zum Aktivieren.</li></ol>';
      } else h += '<p class="small">Dieser Browser kann keine Push-Benachrichtigungen. Bitte Chrome (Android) oder die installierte App am iPhone verwenden.</p>';
      box.innerHTML = h; return;
    }
    if (!me) { box.innerHTML = h + '<p class="small">Bitte zuerst mit deiner PIN anmelden.</p>'; return; }
    if (!A.getToken()) { box.innerHTML = h + '<p class="small">Zuerst oben den Zugangs-Token eintragen.</p>'; return; }
    const sub = await currentSub();
    const perm = Notification.permission;
    let gespeichert = null;
    if (sub) { try { const { data } = await A.loadFile(ABOS); gespeichert = ((data.abos || {})[me.id] || []).find(x => x.endpoint === sub.endpoint) || null; } catch (e) { gespeichert = null; } }
    if (sub && gespeichert) {
      h += `<p class="ok-ink">✓ Aktiv auf diesem Gerät (<b>${esc(gespeichert.geraet || 'Gerät')}</b>) für <b>${esc(me.name)}</b>. Kalender-Erinnerungen kommen hier als Push – Discord läuft vorerst weiter.</p>
        <button type="button" id="push-test">Test senden</button>
        <button type="button" class="sec" id="push-off">Auf diesem Gerät deaktivieren</button>`;
    } else {
      if (perm === 'denied') h += '<p class="warn-ink small">Benachrichtigungen sind für diese App blockiert. Bitte in den Handy-Einstellungen (Mitteilungen → Familie) erlauben und die Seite neu öffnen.</p>';
      h += `<p class="small">Du bekommst deine Kalender-Erinnerungen dann direkt aufs Handy, auch wenn die App zu ist. Termine für Luca/Familie bekommen beide.</p>
        <label for="push-geraet">Name für dieses Gerät</label><input type="text" id="push-geraet" maxlength="40" value="${esc(geraetDefault())}">
        <button type="button" id="push-on" ${perm === 'denied' ? 'disabled' : ''}>Push-Benachrichtigungen auf diesem Gerät aktivieren</button>`;
    }
    h += '<div id="push-msg" class="msg"></div>';
    box.innerHTML = h;
    const on = box.querySelector('#push-on'), off = box.querySelector('#push-off'), test = box.querySelector('#push-test');
    if (on) on.addEventListener('click', () => aktivieren(me, box.querySelector('#push-geraet').value.trim() || geraetDefault()));
    if (off) off.addEventListener('click', () => deaktivieren(me));
    if (test) test.addEventListener('click', () => testSenden(me));
  }

  async function aktivieren(me, geraet) {
    const btn = box.querySelector('#push-on'); btn.disabled = true;
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { msg('Ohne Erlaubnis geht es nicht. Du kannst es jederzeit nochmal versuchen.', 'err'); btn.disabled = false; return; }
      msg('Richte ein …', 'info');
      const r = await reg();
      let sub = await r.pushManager.getSubscription();
      if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) });
      const j = sub.toJSON();
      await A.updateFile(ABOS, d => {
        d.abos = d.abos || {};
        Object.keys(d.abos).forEach(p => { d.abos[p] = (d.abos[p] || []).filter(x => x.endpoint !== j.endpoint); });
        (d.abos[me.id] = d.abos[me.id] || []).push({ endpoint: j.endpoint, keys: j.keys, geraet, erstellt: new Date().toISOString() });
      }, `Push aktiviert (${me.name}, ${geraet})`, emptyAbos);
      await render();
      msg('✓ Push ist aktiv. Tipp auf „Test senden“, um es auszuprobieren.', 'ok');
    } catch (e) {
      btn.disabled = false;
      msg('Hat nicht geklappt: ' + esc(e.message || String(e)), 'err');
    }
  }

  async function deaktivieren(me) {
    try {
      const sub = await currentSub();
      const ep = sub ? sub.endpoint : null;
      if (sub) await sub.unsubscribe();
      if (ep) await A.updateFile(ABOS, d => { d.abos = d.abos || {}; Object.keys(d.abos).forEach(p => { d.abos[p] = (d.abos[p] || []).filter(x => x.endpoint !== ep); }); }, `Push deaktiviert (${me.name})`, emptyAbos);
      await render();
      msg('Push ist auf diesem Gerät aus.', 'ok');
    } catch (e) { msg('Hat nicht geklappt: ' + esc(e.message || String(e)), 'err'); }
  }

  async function testSenden(me) {
    const btn = box.querySelector('#push-test'); btn.disabled = true;
    try {
      const sub = await currentSub();
      /* Kein Geheimnis im Browser: wir schreiben nur eine Test-Anfrage; der Workflow (Trigger: Änderung an push_test.json) schickt den Push. */
      await A.updateFile(TESTS, d => {
        const jetzt = Date.now();
        d.anfragen = (d.anfragen || []).filter(x => jetzt - Date.parse(x.t) < 15 * 60000).slice(-4);
        d.anfragen.push({ id: Math.random().toString(36).slice(2, 10), profil: me.id, endpoint: sub ? sub.endpoint : null, t: new Date().toISOString() });
      }, `Push-Test (${me.name})`, () => ({ version: 1, hinweis: 'Test-Anfragen vom Knopf „Test senden“ – löst den Workflow Kalender-Erinnerung aus.', anfragen: [] }));
      msg('Test ist unterwegs – kommt in ca. 30–60 Sekunden.', 'ok');
    } catch (e) { msg('Hat nicht geklappt: ' + esc(e.message || String(e)), 'err'); }
    setTimeout(() => { if (btn) btn.disabled = false; }, 20000);
  }

  render();
})();
