/* PIN-Anmeldung der Familien-App. Wird im <head> jeder Seite geladen und sperrt die Seite, bis ein Profil aktiv ist.
   Gespeichert sind nur gesalzene SHA-256-Werte. Achtung: öffentliche statische Seite – das ist ein Verwechslungs-
   und Hineintipp-Schutz, keine echte Sicherheit. Die privaten Daten schützt weiterhin der GitHub-Token. */
(function () {
  'use strict';
  const SALT = 'familie-app:';
  const PROFILES = {
    conny: { id: 'conny', name: 'Conny', color: '#FF6FA8', emoji: '🌸', hash: '27b87908c973111475b6baa5485770ef710847af5d4df0d9252fa0566a8796f2' },
    kami: { id: 'kami', name: 'Kami', color: '#0A84FF', emoji: '🎮', hash: '96c9e51399c5bc089e5d6f02708219240b81331f5d320d0e9622a5a4fc3ca021' }
  };
  const KEY = 'familie_profil_v1', FAIL = 'familie_pin_fehl_v1';
  const MAX_IDLE = 7 * 24 * 3600 * 1000;   // nach 7 Tagen ohne Nutzung wieder PIN
  const MAX_TRIES = 5, LOCK_MS = 30 * 1000; // nach 5 Fehlversuchen 30 s Pause
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function session() {
    const s = ls.get(KEY);
    if (!s || !PROFILES[s.profil]) return null;
    if (!s.zuletzt || Date.now() - s.zuletzt > MAX_IDLE) return null;
    return s;
  }
  function get() { const s = session(); return s ? Object.assign({ seit: s.seit }, PROFILES[s.profil]) : null; }
  function touch() { const s = session(); if (s) { s.zuletzt = Date.now(); ls.set(KEY, s); } }
  function logout() { ls.del(KEY); location.href = 'index.html'; }
  window.Profil = { PROFILES, get, logout, touch };

  if (session()) { touch(); document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!session()) location.reload(); else touch(); } }); return; }

  /* ---------- gesperrt: PIN-Bildschirm ---------- */
  document.documentElement.classList.add('pin-locked');
  async function sha(txt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function build() {
    const el = document.createElement('div');
    el.className = 'pin-screen'; el.id = 'pin-screen';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pin-title');
    const keys = [['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ']];
    el.innerHTML = `<div class="pin-inner">
      <div class="pin-logo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9H3z"/><path d="M12 17.2s-3-1.9-3-3.7a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 1.8-3 3.7-3 3.7z"/></svg></div>
      <h1 id="pin-title">PIN eingeben</h1>
      <p class="pin-sub" id="pin-sub">Conny oder Kami – wer bist du?</p>
      <div class="pin-dots-wrap"><div class="pin-dots" id="pin-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <input id="pin-input" class="pin-input" type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="4" aria-label="PIN (4 Ziffern)"></div>
      <p class="pin-msg" id="pin-msg" role="status" aria-live="polite"></p>
      <div class="pin-pad" id="pin-pad">
        ${keys.map(k => `<button type="button" class="pin-key" data-k="${k[0]}" aria-label="${k[0]}"><b>${k[0]}</b><small>${k[1] || '&nbsp;'}</small></button>`).join('')}
        <button type="button" class="pin-key pin-ghost" id="pin-kbd" aria-label="Handy-Tastatur öffnen">⌨︎</button>
        <button type="button" class="pin-key" data-k="0" aria-label="0"><b>0</b><small>&nbsp;</small></button>
        <button type="button" class="pin-key pin-ghost" id="pin-del" aria-label="Löschen">⌫</button>
      </div>
      <p class="pin-hint">Du bleibst auf diesem Gerät angemeldet, bis du unter Profil „Abmelden“ tippst.</p>
    </div>`;
    return el;
  }
  function init() {
    const el = build();
    document.body.appendChild(el);
    const dots = el.querySelector('#pin-dots'), input = el.querySelector('#pin-input'), msg = el.querySelector('#pin-msg');
    let pin = '', busy = false, timer = null;
    const draw = () => dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
    const lockedFor = () => { const f = ls.get(FAIL); return f && f.until && f.until > Date.now() ? f.until - Date.now() : 0; };
    function showLock() {
      const ms = lockedFor();
      el.classList.toggle('is-locked', ms > 0);
      el.querySelectorAll('.pin-key').forEach(b => b.disabled = ms > 0);
      input.disabled = ms > 0;
      if (ms > 0) {
        msg.className = 'pin-msg bad'; msg.textContent = `Zu viele Versuche. Bitte ${Math.ceil(ms / 1000)} s warten.`;
        clearTimeout(timer); timer = setTimeout(showLock, 1000);
      } else if (el.classList.contains('was-locked')) { el.classList.remove('was-locked'); msg.className = 'pin-msg'; msg.textContent = ''; ls.set(FAIL, { n: 0 }); }
      if (ms > 0) el.classList.add('was-locked');
    }
    async function check() {
      busy = true;
      let hit = null;
      try { const h = await sha(SALT + pin); hit = Object.values(PROFILES).find(p => p.hash === h) || null; }
      catch (e) { msg.className = 'pin-msg bad'; msg.textContent = 'Dieser Browser kann die PIN nicht prüfen (nur über https).'; busy = false; return; }
      if (hit) {
        ls.set(KEY, { profil: hit.id, seit: Date.now(), zuletzt: Date.now() });
        ls.set(FAIL, { n: 0 });
        try { localStorage.setItem('abnehm_who_v1', hit.id); } catch (e) {}
        dots.classList.add('ok');
        msg.className = 'pin-msg ok'; msg.textContent = `Hallo ${hit.name} ${hit.emoji}`;
        setTimeout(() => location.reload(), 350); // gleiche Adresse inkl. ?Parameter neu laden, jetzt angemeldet
        return;
      }
      const f = ls.get(FAIL) || { n: 0 };
      f.n = (f.n || 0) + 1;
      if (f.n >= MAX_TRIES) { f.until = Date.now() + LOCK_MS; f.n = 0; }
      ls.set(FAIL, f);
      dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake');
      if (navigator.vibrate) navigator.vibrate(120);
      setTimeout(() => {
        pin = ''; input.value = ''; draw(); busy = false;
        if (!lockedFor()) { msg.className = 'pin-msg bad'; msg.textContent = `Falsche PIN.${MAX_TRIES - f.n < MAX_TRIES && f.n >= 3 ? ` Noch ${MAX_TRIES - f.n} Versuch${MAX_TRIES - f.n === 1 ? '' : 'e'}.` : ''}`; }
        showLock();
      }, 420);
    }
    function add(d) {
      if (busy || lockedFor() || pin.length >= 4) return;
      pin += d; draw();
      if (pin.length === 4) check();
    }
    function del() { if (busy || lockedFor()) return; pin = pin.slice(0, -1); input.value = pin; draw(); }
    el.querySelector('#pin-pad').addEventListener('click', e => {
      const b = e.target.closest('[data-k]'); if (b) add(b.dataset.k);
    });
    el.querySelector('#pin-del').addEventListener('click', del);
    el.querySelector('#pin-kbd').addEventListener('click', () => input.focus());
    dots.parentElement.addEventListener('click', () => input.focus());
    input.addEventListener('input', () => {
      const v = input.value.replace(/\D/g, '').slice(0, 4);
      if (busy) { input.value = pin; return; }
      pin = v; input.value = v; draw();
      if (pin.length === 4) check();
    });
    document.addEventListener('keydown', e => {
      if (document.activeElement === input) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); add(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); del(); }
    });
    showLock();
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true });
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
