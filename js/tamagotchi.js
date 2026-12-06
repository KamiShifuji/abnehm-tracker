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
    document.querySelectorAll('#actions button').forEach(b => { b.disabled = playing ? true : (!!s.schlaf && b.dataset.a !== 'sleep'); });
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
    return rnd([`Hi ${name()}! 💚`, 'Tipp mich an, ich mag das!', 'Ich hab heute schon drei Orbs gefangen!', 'Memory? Ich merk mir alles!', 'Schnick-Schnack-Schnuck? Ich nehm Schere!', 'Mochi ist das beste Essen der Welt.', 'Lass uns spielen! ✨', 'Du machst das super. 💚']);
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
  /* ---------- Spiele: Spielauswahl mit 5 Minispielen, Rekord pro Spiel (s.hs) im Stand dieses Profils ---------- */
  let playing = null;   // laufendes Spiel: { g, stop() } – solange gesperrt sind die Aktionen unten
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const GAMES = [
    { id: 'orbs', name: 'Orb-Jagd', ic: '✨', info: '12 s Orbs antippen', cost: 12, rec: n => n + ' Orbs', run: gOrbs },
    { id: 'snack', name: 'Snack-Regen', ic: '🍡', info: 'Snacks fangen, 🌶️ meiden', cost: 10, rec: n => n + ' Punkte', run: gSnack },
    { id: 'memory', name: 'Memory', ic: '🃏', info: 'Kiko-Paare finden', cost: 6, low: true, rec: n => n + ' Züge', run: gMemory },
    { id: 'rsp', name: 'Schnick-Schnack', ic: '✌️', info: 'Gegen Kiko, wer zuerst 3', cost: 4, rec: n => n + ' Pkt', run: gRsp },
    { id: 'blitz', name: 'Neon-Blitz', ic: '⚡', info: '5× so schnell wie möglich', cost: 5, low: true, rec: n => n + ' ms', run: gBlitz }
  ];
  const recOf = g => (s.hs && s.hs[g.id] != null) ? g.rec(s.hs[g.id]) : 'noch kein Rekord';
  function drawPicker() {
    const bx = $('games');
    bx.innerHTML = '<b class="kg-h">Was wollen wir spielen?</b>' + GAMES.map(g => `<button type="button" data-g="${g.id}"><span>${g.ic}</span><b>${g.name}</b><small>${g.info}</small><em>${A.esc(recOf(g))}</em></button>`).join('')
      + '<button type="button" class="sec kg-close" data-g="">Schließen</button>';
  }
  function setPlaying(v) { playing = v; draw(); }
  function showGame(html) { const g = $('game'); g.hidden = false; g.innerHTML = html; }
  function toGame(arena) { const el = arena ? $('room') : $('game'); if (el.scrollIntoView) el.scrollIntoView({ block: arena ? 'start' : 'nearest', behavior: 'smooth' }); }
  function begin(g) {
    s = K.read() || s; K.tick(s);
    if (s.schlaf) { say('Zzz … erst aufwecken! 💤'); return; }
    if (s.energie < 15) { say('Zu müde zum Spielen … 🥱'); return; }
    if (s.hunger < 15) { say('Erst was essen, dann spielen! 🍡'); return; }
    $('snacks').hidden = true; $('games').hidden = true;
    busy = 'play'; busyUntil = Date.now() + 120000;
    const run = { g, stop() {}, timers: [] };
    run.later = (fn, ms) => { const t = setTimeout(fn, ms); run.timers.push(t); return t; };
    run.every = (fn, ms) => { const t = setInterval(fn, ms); run.timers.push(t); return t; };
    run.stop = () => run.timers.forEach(t => { clearTimeout(t); clearInterval(t); });
    setPlaying(run);
    g.run(run, g);
  }
  /* Spielende: Werte buchen (Laune rauf, Energie/Hunger runter), Rekord prüfen, Ergebnis + „Nochmal“ zeigen */
  function finish(run, score, laune, titel, text, mood) {
    run.stop();
    const g = run.g;
    s = K.read() || s; K.tick(s);
    s.hs = s.hs || {};
    const prev = s.hs[g.id], besser = prev == null || (g.low ? score < prev : score > prev);
    if (besser) s.hs[g.id] = score;
    s.laune = K.clamp(s.laune + laune); s.energie = K.clamp(s.energie - g.cost); s.hunger = K.clamp(s.hunger - 5); s.xp += 3 + Math.round(laune / 4);
    busy = null; playing = null; K.write(s); draw();
    act(mood === 'sad' ? 'sad' : 'happy', 2600); fx(mood === 'sad' ? '💧' : '⭐', 6);
    showGame(`<b>${titel}</b><br><span class="kg-sub">${text}${besser && prev != null ? ' · 🏆 Neuer Rekord!' : ''}</span>
      <div class="kg-end"><button type="button" data-end="again">Nochmal</button><button type="button" class="sec" data-end="menu">Andere Spiele</button></div>`);
    $('game').dataset.last = g.id;
    say(mood === 'sad' ? 'Nächstes Mal klappt es! 💪' : rnd(['Das war sooo lustig! 🎉', 'Nochmal, nochmal! ✨', 'Du bist richtig gut! 💚']));
    drawPicker();
  }
  function abort() { if (playing) { playing.stop(); playing = null; } busy = null; $('game').hidden = true; draw(); }

  /* 1) Orb-Jagd: leuchtende Orbs antippen */
  function gOrbs(run) {
    const room = $('room'); let fang = 0, left = 12;
    showGame('<b>Orb-Jagd!</b> <span id="g-t">12 s</span> · <span id="g-n">0</span> gefangen'); toGame(true);
    say('Fang die Orbs! Schnell! ✨', 3000);
    function orb() {
      const o = document.createElement('button'); o.type = 'button'; o.className = 'kiko-orb' + (Math.random() < .5 ? ' c' : '');
      o.setAttribute('aria-label', 'Orb fangen');
      o.style.left = (8 + Math.random() * 78) + '%'; o.style.top = (10 + Math.random() * 62) + '%';
      o.addEventListener('pointerdown', ev => { ev.preventDefault(); fang++; const n = $('g-n'); if (n) n.textContent = fang; o.classList.add('pop'); setTimeout(() => o.remove(), 250); }, { once: true });
      room.appendChild(o); setTimeout(() => o.remove(), 1400);
    }
    run.every(orb, 650); orb();
    run.every(() => {
      left--; const t = $('g-t'); if (t) t.textContent = left + ' s';
      if (left > 0) return;
      room.querySelectorAll('.kiko-orb').forEach(o => o.remove());
      finish(run, fang, 8 + fang * 3, `${fang} Orbs gefangen!`, fang >= 12 ? 'Wahnsinn, rekordverdächtig! 🏆' : fang >= 6 ? 'Super gemacht! ✨' : 'Nochmal? 😄');
    }, 1000);
  }

  /* 2) Snack-Regen: Snacks fallen von oben, antippen = Punkt, Chili = Minuspunkte */
  function gSnack(run) {
    const room = $('room'); let pk = 0, left = 14;
    showGame('<b>Snack-Regen!</b> <span id="g-t">14 s</span> · <span id="g-n">0</span> Punkte · <small>🌶️ ist scharf!</small>'); toGame(true);
    say('Fang die Snacks, aber nicht die Chilis! 🌶️', 3200);
    const GUT = ['🍡', '🍙', '🍎', '🧋', '🍓'];
    function fall() {
      const bad = Math.random() < .25;
      const o = document.createElement('button'); o.type = 'button'; o.className = 'kiko-fall' + (bad ? ' bad' : '');
      o.textContent = bad ? '🌶️' : rnd(GUT); o.setAttribute('aria-label', bad ? 'Chili, nicht fangen' : 'Snack fangen');
      o.style.left = (6 + Math.random() * 80) + '%'; o.style.animationDuration = (1.7 + Math.random() * .9) + 's';
      o.addEventListener('pointerdown', ev => {
        ev.preventDefault(); pk = Math.max(0, pk + (bad ? -2 : 1)); const n = $('g-n'); if (n) n.textContent = pk;
        o.classList.add('pop'); fx(bad ? '💥' : '💚', 1); setTimeout(() => o.remove(), 220);
      }, { once: true });
      room.appendChild(o); setTimeout(() => o.remove(), 2800);
    }
    run.every(fall, 520); fall();
    run.every(() => {
      left--; const t = $('g-t'); if (t) t.textContent = left + ' s';
      if (left > 0) return;
      room.querySelectorAll('.kiko-fall').forEach(o => o.remove());
      finish(run, pk, 8 + pk * 2, `${pk} Snack-Punkte!`, pk >= 14 ? 'Kiko ist pappsatt und glücklich! 🍡' : pk >= 7 ? 'Lecker, lecker! ✨' : 'Nochmal, Kiko hat noch Hunger! 😄');
    }, 1000);
  }

  /* 3) Memory: 6 Kiko-Posen als Paare */
  function gMemory(run) {
    const posen = ['idle', 'happy', 'hungry', 'sleep', 'eat', 'play'], deck = shuffle(posen.concat(posen));
    let offen = [], sperre = false, zuege = 0, paare = 0;
    showGame(`<b>Memory</b> · Züge: <span id="g-n">0</span>
      <div class="mem-grid">${deck.map((p, i) => `<button type="button" class="mem-card" data-i="${i}" data-pose="${p}" aria-label="Karte ${i + 1}"><span class="mem-back">?</span><img src="${IMG(p)}" alt="" decoding="async"></button>`).join('')}</div>
      <div class="kg-end"><button type="button" class="sec" data-end="menu">Abbrechen</button></div>`);
    toGame(false); say('Finde die gleichen Kikos! 🃏', 2800);
    $('game').querySelector('.mem-grid').addEventListener('click', e => {
      const c = e.target.closest('.mem-card'); if (!c || sperre || c.classList.contains('on') || c.classList.contains('done')) return;
      c.classList.add('on'); offen.push(c);
      if (offen.length < 2) return;
      zuege++; $('g-n').textContent = zuege;
      const [x, y] = offen; offen = [];
      if (x.dataset.pose === y.dataset.pose) {
        x.classList.add('done'); y.classList.add('done'); paare++; fx('💚', 2);
        if (paare === posen.length) run.later(() => finish(run, zuege, 8 + Math.max(0, 20 - (zuege - 6) * 2), `Alle Paare in ${zuege} Zügen!`, zuege <= 8 ? 'Gedächtnis wie ein Supercomputer! 🧠' : zuege <= 12 ? 'Sehr gut! ✨' : 'Geschafft! 😄'), 500);
      } else { sperre = true; run.later(() => { x.classList.remove('on'); y.classList.remove('on'); sperre = false; }, 750); }
    });
  }

  /* 4) Schnick-Schnack-Schnuck gegen Kiko, wer zuerst 3 Runden gewinnt */
  function gRsp(run) {
    const SYM = ['✊', '✋', '✌️'], NAME = ['Stein', 'Papier', 'Schere'];
    let w = 0, l = 0, runde = 0;
    const kopf = () => `<b>Schnick-Schnack-Schnuck</b> · Du <span id="g-w">${w}</span> : <span id="g-l">${l}</span> Kiko`;
    showGame(`${kopf()}<div class="rsp-res" id="rsp-res" aria-live="polite">Wähle!</div>
      <div class="rsp-btns">${SYM.map((x, i) => `<button type="button" data-r="${i}" aria-label="${NAME[i]}">${x}<small>${NAME[i]}</small></button>`).join('')}</div>
      <div class="kg-end"><button type="button" class="sec" data-end="menu">Abbrechen</button></div>`);
    toGame(false); say('Stein, Papier, Schere … los! ✌️', 2600);
    let gesperrt = false;
    $('game').querySelector('.rsp-btns').addEventListener('click', e => {
      const b = e.target.closest('button[data-r]'); if (!b || gesperrt) return;
      const p = +b.dataset.r, k = Math.floor(Math.random() * 3); runde++;
      let t;
      if (p === k) t = 'Unentschieden';
      else if ((p - k + 3) % 3 === 1) { w++; t = 'Punkt für dich! 🎉'; } else { l++; t = 'Punkt für Kiko! 😼'; }
      $('rsp-res').innerHTML = `<span class="rsp-big">${SYM[p]}</span> vs <span class="rsp-big">${SYM[k]}</span><br>${t}`;
      $('g-w').textContent = w; $('g-l').textContent = l;
      if (w < 3 && l < 3) return;
      gesperrt = true;
      const score = Math.max(0, w * 10 - l * 3);
      run.later(() => finish(run, score, w > l ? 16 : 7, w > l ? 'Du hast gewonnen! 🏆' : 'Kiko gewinnt diesmal!', `${w} : ${l} nach ${runde} Runden`, w > l ? 'happy' : 'sad'), 1100);
    });
  }

  /* 5) Neon-Blitz: 5 Runden, antippen sobald das Feld grün leuchtet; zu früh = Strafzeit */
  function gBlitz(run) {
    let runde = 0, summe = 0, phase = 'warte', t0 = 0, tm = 0;
    showGame(`<b>Neon-Blitz</b> · Runde <span id="g-n">1</span>/5
      <button type="button" class="bl-pad wait" id="bl-pad">Warte …</button><div class="rsp-res" id="bl-res" aria-live="polite">Tippe erst, wenn es grün wird!</div>
      <div class="kg-end"><button type="button" class="sec" data-end="menu">Abbrechen</button></div>`);
    toGame(false); say('Warte auf Grün … ⚡', 2600);
    const pad = $('bl-pad'), res = $('bl-res');
    function neueRunde() {
      phase = 'warte'; pad.className = 'bl-pad wait'; pad.textContent = 'Warte …'; $('g-n').textContent = Math.min(5, runde + 1);
      tm = run.later(() => { phase = 'los'; pad.className = 'bl-pad go'; pad.textContent = 'JETZT!'; t0 = performance.now(); }, 1000 + Math.random() * 1800);
    }
    function wert(ms, text) {
      summe += ms; runde++; phase = 'pause'; res.textContent = text;
      if (runde >= 5) {
        const avg = Math.round(summe / 5);
        run.later(() => finish(run, avg, 8 + (avg < 350 ? 16 : avg < 500 ? 10 : avg < 700 ? 5 : 2), `Ø ${avg} ms`, avg < 350 ? 'Blitzschnell! ⚡' : avg < 500 ? 'Schnelle Reflexe! ✨' : 'Geht noch schneller 😄'), 900);
      } else run.later(neueRunde, 900);
    }
    pad.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      if (phase === 'warte') { clearTimeout(tm); wert(800, 'Zu früh! +800 ms Strafe 🙈'); pad.className = 'bl-pad bad'; pad.textContent = 'Zu früh!'; }
      else if (phase === 'los') { const ms = Math.round(performance.now() - t0); pad.className = 'bl-pad wait'; pad.textContent = ms + ' ms'; wert(ms, ms + ' ms'); }
    });
    neueRunde();
  }

  function play() {
    if (playing) return;
    $('snacks').hidden = true; $('game').hidden = true;
    drawPicker(); $('games').hidden = !$('games').hidden;
    if (!$('games').hidden) $('games').scrollIntoView && $('games').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  $('games').addEventListener('click', e => {
    const b = e.target.closest('button[data-g]'); if (!b) return;
    if (!b.dataset.g) { $('games').hidden = true; return; }
    begin(GAMES.find(x => x.id === b.dataset.g));
  });
  $('game').addEventListener('click', e => {
    const b = e.target.closest('button[data-end]'); if (!b) return;
    const last = GAMES.find(x => x.id === ($('game').dataset.last)), cur = playing && playing.g;
    if (b.dataset.end === 'again' && last) { $('game').hidden = true; begin(last); return; }
    abort(); $('games').hidden = false; drawPicker();
  });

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
