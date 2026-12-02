/* Kiko – kleines Tamagotchi der Familien-App. Eigene Figur (Chibi, Bilder in img/kiko-*.webp).
   Werte (Hunger, Laune, Energie, Sauber) sinken mit der Zeit (Modell in App.Kiko), Aktionen füllen sie auf.
   Alles bleibt pro Profil im localStorage dieses Geräts; aus der App wird nur gelesen, OB heute etwas eingetragen
   wurde (keine Werte), und das gibt einen kleinen Bonus – fehlende Einträge machen Kiko nie traurig. */
(function () {
  'use strict';
  const A = App, K = A.Kiko;
  /* Kiko gehört nur Conny. Als Kami: alten lokalen Stand löschen und zum Start weiterleiten. */
  if (!A.hatKiko()) { A.wipeKamiKiko(); location.replace('index.html'); return; }
  A.nav('kiko');
  const $ = id => document.getElementById(id);
  const me = A.profile();
  const IMG = n => 'img/kiko-' + n + '.webp';
  ['happy', 'hungry', 'sleep', 'eat', 'play', 'sad'].forEach(n => { const i = new Image(); i.decoding = 'async'; i.src = IMG(n); });

  let s = K.read();
  const neu = !s;
  if (!s) s = K.fresh();
  K.tick(s); K.write(s);

  const LABEL = { hunger: ['Hunger', '🍡'], laune: ['Laune', '💚'], energie: ['Energie', '⚡'], sauber: ['Sauber', '🫧'] };
  const SNACKS = [
    { id: 'mochi', name: 'Mochi', ic: '🍡', hunger: 22, laune: 8, txt: 'Mochiii! Mein Lieblingsessen! 💕' },
    { id: 'onigiri', name: 'Onigiri', ic: '🍙', hunger: 35, laune: 3, txt: 'Mmmh, macht richtig satt!' },
    { id: 'tee', name: 'Bubble Tea', ic: '🧋', hunger: 12, laune: 12, energie: 5, txt: 'Bubbles! *schlürf* ✨' },
    { id: 'apfel', name: 'Apfel', ic: '🍎', hunger: 18, laune: 4, sauber: 2, txt: 'Knackig und frisch! 🍏' }
  ];
  let busy = null, busyUntil = 0, lastPet = 0, bubbleT = 0;

  const hour = () => Math.floor(A.viennaNow().minutes / 60);
  const nacht = () => { const h = hour(); return h >= 22 || h < 6; };
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const name = () => me ? me.name : 'du';

  /* ---------- Familien-Bonus: nur „ob“, nie „wie viel“ ---------- */
  function bonusHeute() {
    const today = A.viennaNow().date;
    let n = 0, t = 0;
    const w = A.cachedFile('weights.json');
    if (w && w.entries) { t += 2; ['morgens', 'abends'].forEach(sl => { if (A.find(w, today, sl)) n++; }); }
    const j = A.readJournalCache();
    if (j && j.entries) { t += 1; const p = A.journalProgress(j.entries[today] || null, today); if (p.complete) n++; }
    return { today, n, t };
  }
  function applyBonus() {
    const b = bonusHeute();
    if (!b.t) { $('bonus').hidden = true; return null; }
    s.bonus = s.bonus && s.bonus.tag === b.today ? s.bonus : { tag: b.today, n: 0 };
    let neuB = 0;
    while (s.bonus.n < b.n) { s.bonus.n++; neuB++; s.laune = K.clamp(s.laune + 10); s.xp += 6; }
    $('bonus').hidden = false;
    $('bonus').innerHTML = `<b>Familien-Bonus heute</b> ${'✨'.repeat(b.n)}${'·'.repeat(b.t - b.n)} <small>Jeder Eintrag in der App (Gewicht, Check-in) macht Kiko ein bisschen fröhlicher.</small>`;
    return neuB;
  }

  /* ---------- Anzeige ---------- */
  function pose() {
    if (busy && Date.now() < busyUntil) return busy;
    busy = null;
    if (s.schlaf) return 'sleep';
    if (s.hunger < 30) return 'hungry';
    if (s.laune < 30 || s.sauber < 20) return 'sad';
    if (Date.now() - lastPet < 2500) return 'happy';
    return 'idle';
  }
  function level() { return Math.floor(Math.sqrt(s.xp / 12)) + 1; }
  function draw() {
    const p = pose(), img = $('img');
    if (!img.src.endsWith(IMG(p))) img.src = IMG(p);
    $('char').dataset.pose = p;
    $('room').classList.toggle('is-dark', !!s.schlaf);
    $('room').classList.toggle('is-night', nacht());
    $('dust').innerHTML = s.sauber < 45 ? '<i></i><i></i>' + (s.sauber < 25 ? '<i></i>' : '') : '';
    $('stats').innerHTML = K.STATS.map(k => {
      const v = Math.round(s[k]), cls = v < 30 ? 'low' : v < 60 ? 'mid' : 'ok';
      return `<div class="kiko-stat ${cls}"><span class="ks-l">${LABEL[k][1]} ${LABEL[k][0]}</span><div class="ks-bar"><i style="width:${v}%"></i></div><b>${v}</b></div>`;
    }).join('');
    $('lv').textContent = 'LV ' + level();
    const tage = Math.floor((Date.now() - s.geboren) / 86400000) + 1;
    $('age').textContent = 'Tag ' + tage;
    $('who').textContent = me ? 'Kiko · ' + me.name : 'Kiko';
    const sb = $('sleepbtn');
    sb.innerHTML = s.schlaf ? '<span>☀️</span>Aufwecken' : '<span>🌙</span>Licht aus';
    document.querySelectorAll('#actions button').forEach(b => { b.disabled = !!s.schlaf && b.dataset.a !== 'sleep'; });
    A.setTabBadge('kiko', K.needs(s) ? '!' : 0);
  }
  function say(t, ms) {
    const b = $('bubble'); b.textContent = t; b.classList.add('show');
    clearTimeout(bubbleT); bubbleT = setTimeout(() => b.classList.remove('show'), ms || 3800);
  }
  function fx(sym, n) {
    const box = $('fx');
    for (let i = 0; i < (n || 5); i++) {
      const e = document.createElement('span'); e.textContent = sym;
      e.style.left = (30 + Math.random() * 40) + '%'; e.style.animationDelay = (i * 0.09) + 's';
      box.appendChild(e); setTimeout(() => e.remove(), 1800);
    }
  }
  function act(p, ms) { busy = p; busyUntil = Date.now() + (ms || 2400); draw(); setTimeout(draw, (ms || 2400) + 50); }
  function save() { K.write(s); draw(); }

  function gerede() {
    if (s.schlaf) return rnd(['Zzz … 💤', '*murmel* … Mochi …', 'Zzz … fünf Minuten noch …']);
    if (s.hunger < 30) return rnd(['Mein Bauch knurrt … 🥺', 'Hast du was zu naschen?', 'Hunger! Mochi bitte!']);
    if (s.sauber < 25) return rnd(['Ich bin ganz staubig … 🫧?', 'Baden wär jetzt schön!']);
    if (s.energie < 20) return rnd(['Ich bin sooo müde …', 'Licht aus? 🌙']);
    if (s.laune < 30) return rnd(['Spielst du mit mir? 🥺', 'Mir ist langweilig …']);
    if (nacht()) return rnd(['Schon spät … gehst du auch bald schlafen? 🌙', 'Psst, alle schlafen schon!']);
    const h = hour();
    if (h < 10) return rnd([`Guten Morgen, ${name()}! ☀️`, 'Frühstück? 🍙', 'Heute wird ein guter Tag! ✨']);
    return rnd([`Hi ${name()}! 💚`, 'Tipp mich an, ich mag das!', 'Ich hab heute schon drei Orbs gefangen!', 'Mochi ist das beste Essen der Welt.', 'Lass uns spielen! ✨', 'Du machst das super. 💚']);
  }

  /* ---------- Aktionen ---------- */
  function feed(sn) {
    $('snacks').hidden = true;
    if (s.hunger > 92) { say('Ich bin pappsatt! 😵‍💫'); return; }
    s.hunger = K.clamp(s.hunger + sn.hunger); s.laune = K.clamp(s.laune + (sn.laune || 0));
    if (sn.energie) s.energie = K.clamp(s.energie + sn.energie);
    if (sn.sauber) s.sauber = K.clamp(s.sauber + sn.sauber);
    s.xp += 3; save(); act('eat', 2600); fx(sn.ic, 3); fx('💕', 3); say(sn.txt);
  }
  function wash() {
    if (s.sauber > 92) { say('Ich bin schon blitzblank! ✨'); return; }
    s.sauber = K.clamp(s.sauber + 45); s.laune = K.clamp(s.laune + 4); s.xp += 2; save();
    act('happy', 2000); fx('🫧', 8); say(rnd(['Blubb blubb! 🫧', 'Frisch wie ein Neon-Regen!', 'Hihi, das kitzelt!']));
  }
  function toggleSleep() {
    if (s.schlaf) { s.schlaf = false; save(); say(s.energie > 70 ? 'Guten Morgen! Voll aufgeladen ⚡' : 'Hmm … schon wach? 🥱'); return; }
    s.schlaf = true; s.xp += 1; save(); say('Gute Nacht … 💤', 2500);
  }
  function pet() {
    if (s.schlaf) { say('*schnarch* … 💤', 1800); return; }
    const now = Date.now();
    if (now - lastPet > 4000) { s.laune = K.clamp(s.laune + 5); s.xp += 1; K.write(s); }
    lastPet = now; draw(); fx('💚', 4);
    say(rnd(['Hehe! 💚', 'Nochmal! Nochmal!', '*schnurr*', 'Du bist lieb! ✨', 'Kitzelig! 😆']), 2200);
    setTimeout(draw, 2600);
  }
  /* Mini-Spiel: 12 Sekunden Energie-Orbs fangen */
  function play() {
    if (s.energie < 15) { say('Zu müde zum Spielen … 🥱'); return; }
    if (s.hunger < 15) { say('Erst was essen, dann spielen! 🍡'); return; }
    const g = $('game'), room = $('room');
    $('snacks').hidden = true;
    let fang = 0, left = 12, timer;
    g.hidden = false; g.innerHTML = `<b>Orbs fangen!</b> <span id="g-t">12 s</span> · <span id="g-n">0</span> gefangen`;
    document.querySelectorAll('#actions button').forEach(b => b.disabled = true);
    busy = 'play'; busyUntil = Date.now() + 13000; draw();
    say('Fang die Orbs! Schnell! ✨', 3000);
    function orb() {
      const o = document.createElement('button'); o.type = 'button'; o.className = 'kiko-orb' + (Math.random() < .5 ? ' c' : '');
      o.setAttribute('aria-label', 'Orb fangen');
      o.style.left = (8 + Math.random() * 78) + '%'; o.style.top = (10 + Math.random() * 62) + '%';
      o.addEventListener('pointerdown', ev => { ev.preventDefault(); fang++; $('g-n').textContent = fang; o.classList.add('pop'); setTimeout(() => o.remove(), 250); }, { once: true });
      room.appendChild(o); setTimeout(() => o.remove(), 1400);
    }
    const spawn = setInterval(orb, 650); orb();
    timer = setInterval(() => {
      left--; const t = $('g-t'); if (t) t.textContent = left + ' s';
      if (left > 0) return;
      clearInterval(timer); clearInterval(spawn);
      room.querySelectorAll('.kiko-orb').forEach(o => o.remove());
      s.laune = K.clamp(s.laune + 8 + fang * 3); s.energie = K.clamp(s.energie - 12); s.hunger = K.clamp(s.hunger - 6); s.xp += 4 + fang;
      busy = null; save(); act('happy', 2200); fx('⭐', 6);
      g.innerHTML = `<b>${fang} Orbs gefangen!</b> ${fang >= 12 ? 'Wahnsinn, Rekordverdächtig! 🏆' : fang >= 6 ? 'Super gemacht! ✨' : 'Nochmal? 😄'}`;
      say(fang >= 6 ? 'Das war sooo lustig! 🎉' : 'Hihi, nochmal! ✨');
      setTimeout(() => { g.hidden = true; }, 4000);
    }, 1000);
  }

  $('snacks').innerHTML = SNACKS.map(x => `<button type="button" data-s="${x.id}"><span>${x.ic}</span>${A.esc(x.name)}</button>`).join('');
  $('snacks').addEventListener('click', e => { const b = e.target.closest('button[data-s]'); if (b) feed(SNACKS.find(x => x.id === b.dataset.s)); });
  $('actions').addEventListener('click', e => {
    const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
    s = K.read() || s; K.tick(s);
    const a = b.dataset.a;
    if (a === 'feed') { $('snacks').hidden = !$('snacks').hidden; return; }
    if (a === 'play') play(); else if (a === 'wash') wash(); else if (a === 'sleep') toggleSleep();
  });
  $('char').addEventListener('click', pet);

  const nb = applyBonus(); K.write(s); draw();
  if (neu) say(`Hallo ${name()}! Ich bin Kiko 💚 Kümmerst du dich um mich?`, 5200);
  else if (nb) say('Danke fürs Eintragen heute! Das freut mich ✨', 4200);
  else say(gerede());
  /* jede Minute weiterzählen, gelegentlich etwas sagen; nur solange die Seite sichtbar ist */
  let iv = null;
  /* Verfall wird beim Lesen aus „zuletzt“ berechnet – hier also nur anzeigen, nicht speichern (sonst überschreibt
     ein offener Tab Änderungen aus einem anderen) */
  function start() { if (iv) return; iv = setInterval(() => { K.tick(s); draw(); if (Math.random() < .25) say(gerede()); }, 60000); }
  function stop() { clearInterval(iv); iv = null; }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else { s = K.read() || s; K.tick(s); if (applyBonus()) K.write(s); draw(); start(); } });
  start();
})();
