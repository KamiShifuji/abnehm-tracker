/* Panda-Begleiter auf der Startseite. Wird automatisch „gefüttert“,
   wenn Morgen-/Abendgewicht und der Tages-Check-in eingetragen sind.
   Stimmung aus den letzten Tagen (Europe/Vienna), ohne zu strafen,
   solange ein Zeitslot noch nicht fällig ist. Keine Gewichts­zahlen. */
(function () {
  'use strict';
  const CHECKIN_DUE = 22 * 60 + 30; /* 22:30, wie die Erinnerung */
  const LOOKBACK = 7;
  const MOODS = ['verysad', 'sad', 'neutral', 'happy', 'veryhappy'];
  const MOOD_ALIAS = {
    verysad: 'verysad', 'very-sad': 'verysad', very_sad: 'verysad', traurig: 'sad',
    sad: 'sad', neutral: 'neutral', happy: 'happy', gluecklich: 'happy', glücklich: 'happy',
    veryhappy: 'veryhappy', 'very-happy': 'veryhappy', very_happy: 'veryhappy'
  };
  const MEALS = [
    { id: 'morgens', label: 'Morgens', kind: 'weight', slot: 'morgens' },
    { id: 'abends', label: 'Abends', kind: 'weight', slot: 'abends' },
    { id: 'checkin', label: 'Check-in', kind: 'journal' }
  ];
  const LINES = {
    veryhappy: [
      'Du bist der Beste! Mein Bauch ist ganz rund und glücklich.',
      'Mhm, der Bambus war lecker! Ich bin so stolz auf dich.',
      'Wir sind ein Traumteam. Danke, dass du an dich denkst.'
    ],
    happy: [
      'Danke fürs Füttern! Mir geht’s richtig gut.',
      'Schön, dass du da bist. Ich fühle mich geborgen.',
      'Du machst das fein – ich knabbere ganz zufrieden.'
    ],
    neutral: [
      'Hallo! Ein bisschen Bambus würde mir gut tun.',
      'Ich bin da und warte ganz geduldig.',
      'Heute noch ein Happen? Ich hab ein bisschen Hunger.'
    ],
    sad: [
      'Ich vermisse dich ein bisschen … kommst du später noch vorbei?',
      'Mir ist ein bisschen langweilig ohne dich. Aber ich warte gern.',
      'Kein Stress – ich bin noch da, wenn du Zeit hast.'
    ],
    verysad: [
      'Ich hab dich vermisst. Nur ein kleiner Check-in, dann teilen wir Bambus.',
      'Ist schon okay … ich kuschel mich erstmal ein. Du schaffst das.',
      'Komm einfach, wenn du kannst. Ich freu mich schon auf dich.'
    ]
  };
  const TAP = {
    veryhappy: 'Kitzel! Das kitzelt am Bauch.',
    happy: '*knabber knabber* Mmh, danke!',
    neutral: 'Oh! Hallo – schön, dass du da bist.',
    sad: 'Oh, du bist da … das tut gut.',
    verysad: 'Du bist da! Ich hab auf dich gewartet.'
  };
  const MOOD_LABEL = {
    veryhappy: 'sehr glücklich',
    happy: 'glücklich',
    neutral: 'ganz ruhig',
    sad: 'ein bisschen traurig',
    verysad: 'sehr traurig und wartet auf dich'
  };

  function demoFromQuery(search) {
    const q = new URLSearchParams(search || (typeof location !== 'undefined' ? location.search : ''));
    const raw = (q.get('pandaDemo') || '').trim().toLowerCase();
    return MOOD_ALIAS[raw] || null;
  }

  function startDate(weightData) {
    const A = window.App;
    const w = weightData && weightData.start && weightData.start.date;
    const j = A && A.JOURNAL_START;
    if (w && j) return w < j ? w : j;
    return w || j || '2026-11-28';
  }

  function journalDue(date, now) {
    const A = window.App;
    if (date < A.JOURNAL_START) return false;
    return date < now.date || (date === now.date && now.minutes >= CHECKIN_DUE);
  }

  function mealDue(meal, date, now, weightData) {
    const A = window.App;
    if (date < startDate(weightData)) return false;
    if (meal.kind === 'weight') {
      if (!weightData) return false;
      if (weightData.start && date < weightData.start.date) return false;
      return A.isDue(date, meal.slot, now);
    }
    return journalDue(date, now);
  }

  function mealDone(meal, date, weightData, journal) {
    const A = window.App;
    if (meal.kind === 'weight') {
      if (!weightData || !weightData.entries) return false;
      return !!A.find(weightData, date, meal.slot);
    }
    const entry = journal && journal.entries ? journal.entries[date] : null;
    return A.journalComplete(entry, date);
  }

  function dayMeals(date, now, weightData, journal) {
    return MEALS.map(m => ({
      id: m.id,
      label: m.label,
      kind: m.kind,
      slot: m.slot,
      due: mealDue(m, date, now, weightData),
      done: mealDone(m, date, weightData, journal)
    }));
  }

  function todayFood(now, weightData, journal) {
    const meals = dayMeals(now.date, now, weightData, journal);
    return { meals, done: meals.filter(m => m.done).length, total: meals.length };
  }

  function diligence(now, weightData, journal) {
    const A = window.App;
    const start = startDate(weightData);
    const days = [];
    let num = 0, den = 0;
    for (let i = 0; i < LOOKBACK; i++) {
      const date = A.addDays(now.date, -i);
      if (date < start) continue;
      const meals = dayMeals(date, now, weightData, journal);
      const due = meals.filter(m => m.due);
      if (!due.length) continue; /* noch nichts fällig: nicht strafen */
      const done = due.filter(m => m.done).length;
      const w = LOOKBACK + 1 - i; /* heute 8, vor 6 Tagen 2 */
      const ratio = done / due.length;
      num += w * ratio;
      den += w;
      days.push({ date, done, due: due.length, ratio, weight: w });
    }
    if (!den) return { score: 1, mood: 'happy', days }; /* ganz am Anfang, nichts fällig */
    const score = num / den;
    let mood = 'verysad';
    if (score >= 0.92) mood = 'veryhappy';
    else if (score >= 0.75) mood = 'happy';
    else if (score >= 0.5) mood = 'neutral';
    else if (score >= 0.28) mood = 'sad';
    return { score, mood, days };
  }

  function streakDays(now, weightData, journal) {
    const A = window.App;
    const start = startDate(weightData);
    let n = 0;
    for (let i = 0; i < 366; i++) {
      const date = A.addDays(now.date, -i);
      if (date < start) break;
      const meals = dayMeals(date, now, weightData, journal);
      const due = meals.filter(m => m.due);
      if (!due.length) {
        if (i === 0) continue;
        break;
      }
      if (due.every(m => m.done)) n++;
      else break;
    }
    return n;
  }

  function pickLine(mood, date, streak) {
    const list = LINES[mood] || LINES.neutral;
    const seed = (date || '').split('-').join('');
    let idx = 0;
    if (seed) {
      let n = 0;
      for (let i = 0; i < seed.length; i++) n += seed.charCodeAt(i);
      idx = n % list.length;
    }
    let line = list[idx];
    if (mood === 'veryhappy' && streak >= 3) {
      line = 'Schon ' + streak + ' Tage in Folge – ich strahle vor Freude!';
    } else if (mood === 'happy' && streak >= 3) {
      line = 'Schon ' + streak + ' Tage am Stück. Ich bin so gern bei dir.';
    }
    return line;
  }

  function demoState(mood, now) {
    const fed = { veryhappy: 3, happy: 3, neutral: 2, sad: 1, verysad: 0 }[mood] ?? 2;
    const streak = { veryhappy: 6, happy: 3, neutral: 1, sad: 0, verysad: 0 }[mood] ?? 0;
    const meals = MEALS.map((m, i) => ({
      id: m.id, label: m.label, kind: m.kind, slot: m.slot,
      due: i < fed || mood === 'sad' || mood === 'verysad' || mood === 'neutral',
      done: i < fed
    }));
    /* pending (not due, not done) for remaining meals when happy with 3/3 all done;
       for neutral 2/3, third can be pending if we want – show as pending if not sad. */
    if (mood === 'happy' || mood === 'veryhappy') {
      meals.forEach(m => { m.due = true; });
    } else if (mood === 'neutral') {
      meals[2].due = false; /* Check-in noch nicht fällig, wirkt nicht als „verpasst“ */
    }
    return {
      mood, score: { veryhappy: 1, happy: 0.85, neutral: 0.62, sad: 0.38, verysad: 0.12 }[mood],
      food: { meals, done: fed, total: 3 },
      streak,
      line: pickLine(mood, now && now.date, streak),
      demo: true
    };
  }

  function compute(weightData, journal, now, demoMood) {
    if (demoMood) return demoState(demoMood, now);
    const food = todayFood(now, weightData, journal);
    const dil = diligence(now, weightData, journal);
    const streak = streakDays(now, weightData, journal);
    return {
      mood: dil.mood,
      score: dil.score,
      food,
      streak,
      line: pickLine(dil.mood, now.date, streak),
      demo: false,
      days: dil.days
    };
  }

  function bambooIcon(state) {
    /* state: done | pending | miss */
    const fill = state === 'done' ? '#6aa57a' : (state === 'miss' ? '#7a6a5a' : '#4a5158');
    const leaf = state === 'done' ? '#8fb89a' : (state === 'miss' ? '#8a7a68' : '#5a6268');
    const op = state === 'done' ? '1' : (state === 'miss' ? '.7' : '.55');
    return `<svg class="panda-bamboo-icon" viewBox="0 0 24 40" aria-hidden="true" focusable="false">
      <g opacity="${op}">
        <path d="M14 7c3-3 7-4 7-4s-1 5-4 8c-1.2 1.2-3 2-4.5 2.4 0-2.2.6-4.4 1.5-6.4z" fill="${leaf}"/>
        <path d="M8 11c-3-2.4-6-2.8-6-2.8s.7 4.2 3.2 6.6c1.3 1.2 2.8 1.8 4.2 2-0.1-2.2-.5-4-.12-5.8z" fill="${leaf}"/>
        <rect x="9.2" y="6" width="5.4" height="30" rx="2.2" fill="${fill}"/>
        <path d="M9.2 16.5h5.4M9.2 26h5.4" stroke="#24352b" stroke-width="1" opacity="${state === 'done' ? '.35' : '.2'}"/>
      </g>
    </svg>`;
  }

  function pandaSvg(mood) {
    const happyish = mood === 'happy' || mood === 'veryhappy';
    const sadish = mood === 'sad' || mood === 'verysad';
    const eyesOpen = mood !== 'veryhappy';

    let eyes;
    if (mood === 'veryhappy') {
      eyes = `
        <path d="M66 96c8-10 24-10 28 0" fill="none" stroke="#f4f0e6" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M146 96c-8-10-24-10-28 0" fill="none" stroke="#f4f0e6" stroke-width="3.4" stroke-linecap="round"/>`;
    } else if (mood === 'sad' || mood === 'verysad') {
      const y = mood === 'verysad' ? 100 : 98;
      eyes = `
        <g class="panda-eye-open">
          <ellipse cx="78" cy="${y}" rx="7.2" ry="8.2" fill="#f4f0e6"/>
          <ellipse cx="78.4" cy="${y + 2.4}" rx="4.1" ry="4.6" fill="#1c1e21"/>
          <circle cx="80.6" cy="${y}" r="1.5" fill="#fff"/>
        </g>
        <g class="panda-eye-open">
          <ellipse cx="122" cy="${y}" rx="7.2" ry="8.2" fill="#f4f0e6"/>
          <ellipse cx="121.6" cy="${y + 2.4}" rx="4.1" ry="4.6" fill="#1c1e21"/>
          <circle cx="123.8" cy="${y}" r="1.5" fill="#fff"/>
        </g>`;
    } else {
      /* happy / neutral: aufmerksame, runde Augen */
      const ry = mood === 'happy' ? 8.6 : 9.2;
      const pupil = mood === 'happy' ? 4.4 : 4.8;
      eyes = `
        <g class="panda-eye-open">
          <ellipse cx="78" cy="96" rx="7.6" ry="${ry}" fill="#f4f0e6"/>
          <ellipse cx="79" cy="97.2" rx="${pupil}" ry="${pupil + 0.4}" fill="#1c1e21"/>
          <circle cx="81.4" cy="94.6" r="1.7" fill="#fff"/>
        </g>
        <g class="panda-eye-open">
          <ellipse cx="122" cy="96" rx="7.6" ry="${ry}" fill="#f4f0e6"/>
          <ellipse cx="123" cy="97.2" rx="${pupil}" ry="${pupil + 0.4}" fill="#1c1e21"/>
          <circle cx="125.4" cy="94.6" r="1.7" fill="#fff"/>
        </g>`;
    }

    let brows = '';
    if (mood === 'sad') {
      brows = `<path d="M60 72c7 5 16 6 24 2" fill="none" stroke="#1c1e21" stroke-width="2.2" stroke-linecap="round"/>
               <path d="M116 74c8 4 17 3 24-2" fill="none" stroke="#1c1e21" stroke-width="2.2" stroke-linecap="round"/>`;
    } else if (mood === 'verysad') {
      brows = `<path d="M58 74c8 6 18 7 26 2" fill="none" stroke="#1c1e21" stroke-width="2.3" stroke-linecap="round"/>
               <path d="M116 76c8 5 18 4 26-2" fill="none" stroke="#1c1e21" stroke-width="2.3" stroke-linecap="round"/>`;
    }

    let mouth;
    if (mood === 'veryhappy') {
      mouth = `
        <path d="M88 122c8 14 16 14 24 0" fill="none" stroke="#1c1e21" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M96 124c4 8 8 8 12 0" fill="#e8a9a4" stroke="#1c1e21" stroke-width="1.2"/>`;
    } else if (mood === 'happy') {
      mouth = `<path d="M90 122c7 10 13 10 20 0" fill="none" stroke="#1c1e21" stroke-width="2.5" stroke-linecap="round"/>`;
    } else if (mood === 'neutral') {
      mouth = `<path d="M94 124c4 5 8 5 12 0" fill="none" stroke="#1c1e21" stroke-width="2.3" stroke-linecap="round"/>`;
    } else if (mood === 'sad') {
      mouth = `<path d="M90 128c7-7 13-7 20 0" fill="none" stroke="#1c1e21" stroke-width="2.4" stroke-linecap="round"/>`;
    } else {
      mouth = `<path d="M88 130c8-9 16-9 24 0" fill="none" stroke="#1c1e21" stroke-width="2.5" stroke-linecap="round"/>`;
    }

    const tear = mood === 'verysad'
      ? `<path class="panda-tear" d="M58 118c0 0 8 12 0 16-6-2-7-10 0-16z" fill="#8eb4c8" opacity=".9"/>`
      : '';

    const hearts = mood === 'veryhappy'
      ? `<g class="panda-hearts" fill="#d4a0a0" aria-hidden="true">
           <path class="panda-heart h1" d="M10 40c0-5 4-8.5 8.2-8.5 3.2 0 5.8 1.8 6.8 5.2 1-3.4 3.6-5.2 6.8-5.2 4.2 0 8.2 3.5 8.2 8.5 0 10.5-15 18.5-15 18.5S10 50.5 10 40z"/>
           <path class="panda-heart h2" d="M168 44c0-5 4-8 8-8 3 0 5.5 1.6 6.5 5 1-3.4 3.5-5 6.5-5 4 0 8 3 8 8 0 10-14.5 18-14.5 18S168 54 168 44z"/>
         </g>`
      : '';

    /* Arme + Bambus: glücklich hält er eine Stange, sonst ruhen die Pfoten. */
    let arms, held;
    if (happyish) {
      held = `
        <g class="panda-held-bamboo">
          <rect x="118" y="148" width="8" height="78" rx="3" transform="rotate(18 122 187)" fill="#6aa57a"/>
          <path d="M120 162h8M121 186h8M122 208h8" stroke="#24352b" stroke-width="1.1" opacity=".35" transform="rotate(18 122 187)"/>
          <path d="M148 142c8-8 16-10 16-10s-2 10-9 16c-3 2.6-7 4-10 5 0-4 1-8 3-11z" fill="#8fb89a"/>
          <path d="M142 136c-7-5-13-6-13-6s1.4 8 7 13c2.6 2.2 6 3.4 8.5 3.8-.2-4-1-8-2.5-10.8z" fill="#8fb89a"/>
        </g>`;
      arms = `
        <ellipse cx="58" cy="188" rx="22" ry="16" transform="rotate(-28 58 188)" fill="#1c1e21"/>
        <ellipse cx="48" cy="198" rx="14" ry="11" transform="rotate(-10 48 198)" fill="#1c1e21"/>
        <ellipse cx="142" cy="196" rx="22" ry="16" transform="rotate(32 142 196)" fill="#1c1e21"/>
        <ellipse cx="154" cy="206" rx="13" ry="10" fill="#1c1e21"/>`;
    } else if (sadish) {
      held = '';
      arms = `
        <ellipse cx="54" cy="200" rx="20" ry="15" transform="rotate(-8 54 200)" fill="#1c1e21"/>
        <ellipse cx="42" cy="210" rx="13" ry="10" fill="#1c1e21"/>
        <ellipse cx="146" cy="200" rx="20" ry="15" transform="rotate(8 146 200)" fill="#1c1e21"/>
        <ellipse cx="158" cy="210" rx="13" ry="10" fill="#1c1e21"/>`;
    } else {
      held = '';
      arms = `
        <ellipse cx="62" cy="200" rx="20" ry="14" transform="rotate(-22 62 200)" fill="#1c1e21"/>
        <ellipse cx="58" cy="210" rx="13" ry="10" fill="#1c1e21"/>
        <ellipse cx="138" cy="200" rx="20" ry="14" transform="rotate(22 138 200)" fill="#1c1e21"/>
        <ellipse cx="142" cy="210" rx="13" ry="10" fill="#1c1e21"/>`;
    }

    const cheekOp = happyish ? '.7' : (mood === 'neutral' ? '.45' : '.28');

    return `<svg class="panda-svg mood-${mood}" viewBox="0 0 200 260" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      ${hearts}
      <ellipse class="panda-mat" cx="100" cy="246" rx="74" ry="12" fill="#24352b"/>
      <!-- Ohren -->
      <circle cx="46" cy="62" r="24" fill="#1c1e21"/>
      <circle cx="154" cy="62" r="24" fill="#1c1e21"/>
      <circle cx="48" cy="65" r="11" fill="#3a3236"/>
      <circle cx="152" cy="65" r="11" fill="#3a3236"/>
      <!-- Körper -->
      <ellipse cx="100" cy="186" rx="62" ry="52" fill="#f4f0e6"/>
      <!-- schwarze Seiten / Schultern -->
      <ellipse cx="48" cy="178" rx="22" ry="32" fill="#1c1e21"/>
      <ellipse cx="152" cy="178" rx="22" ry="32" fill="#1c1e21"/>
      ${held}
      ${arms}
      <!-- Füße -->
      <ellipse cx="70" cy="232" rx="22" ry="14" fill="#1c1e21"/>
      <ellipse cx="130" cy="232" rx="22" ry="14" fill="#1c1e21"/>
      <ellipse cx="70" cy="234" rx="8" ry="4.5" fill="#3a3236" opacity=".8"/>
      <ellipse cx="130" cy="234" rx="8" ry="4.5" fill="#3a3236" opacity=".8"/>
      <!-- Kopf -->
      <circle cx="100" cy="92" r="62" fill="#f4f0e6"/>
      <clipPath id="panda-head-clip"><circle cx="100" cy="92" r="62"/></clipPath>
      <!-- Augenflecken -->
      <ellipse cx="76" cy="96" rx="18" ry="22" transform="rotate(-20 76 96)" fill="#1c1e21"/>
      <ellipse cx="124" cy="96" rx="18" ry="22" transform="rotate(20 124 96)" fill="#1c1e21"/>
      <g clip-path="url(#panda-head-clip)">${brows}</g>
      ${eyes}
      <!-- Schnauze -->
      <ellipse cx="100" cy="118" rx="22" ry="16" fill="#fffaf4"/>
      <ellipse cx="100" cy="112" rx="8" ry="5.6" fill="#1c1e21"/>
      <ellipse cx="97.6" cy="110.4" rx="2.1" ry="1.4" fill="#efe8dc" opacity=".7"/>
      ${mouth}
      <ellipse cx="58" cy="118" rx="12" ry="7" fill="#e8b4b0" opacity="${cheekOp}"/>
      <ellipse cx="142" cy="118" rx="12" ry="7" fill="#e8b4b0" opacity="${cheekOp}"/>
      ${tear}
    </svg>`;
  }

  function mealState(m) {
    if (m.done) return 'done';
    if (m.due) return 'miss';
    return 'pending';
  }

  function streakText(n, mood) {
    if (n >= 2) return `<div class="panda-streak">Schon ${n} Tage in Folge</div>`;
    if (n === 1) return '<div class="panda-streak">Ein feiner Start – 1 Tag am Stück</div>';
    if (mood === 'sad' || mood === 'verysad') return '<div class="panda-streak soft">Ich warte ganz in Ruhe auf dich.</div>';
    return '<div class="panda-streak soft">Heute können wir gemeinsam anfangen.</div>';
  }

  function render(opts) {
    const A = window.App;
    const now = (opts && opts.now) || A.viennaNow();
    const demoMood = (opts && opts.demo) || demoFromQuery();
    const state = compute(opts && opts.weightData, opts && opts.journal, now, demoMood);
    const fed = state.food.done, total = state.food.total;
    const aria = `Panda ist ${MOOD_LABEL[state.mood]}. Heute gefüttert ${fed} von ${total}.`;
    const bamboos = state.food.meals.map(m => {
      const st = mealState(m);
      return `<div class="panda-meal ${st}" title="${A.esc(m.label)}: ${st === 'done' ? 'gefüttert' : st === 'miss' ? 'fehlt noch' : 'noch nicht fällig'}">
        ${bambooIcon(st)}<span>${A.esc(m.label)}</span>
      </div>`;
    }).join('');
    return `<section class="card panda-card mood-${state.mood}" data-mood="${state.mood}" data-fed="${fed}" aria-label="${A.esc(aria)}">
      <div class="panda-layout">
        <button type="button" class="panda-hit" aria-label="${A.esc(aria)}">
          <span class="panda-stage">${pandaSvg(state.mood)}</span>
        </button>
        <div class="panda-meta">
          <div class="panda-bubble" id="panda-bubble">${A.esc(state.line)}</div>
          <div class="panda-feed">
            <div class="panda-feed-label">Heute gefüttert <b class="${fed === 0 ? 'is-zero' : fed === total ? 'is-full' : ''}">${fed}/${total}</b></div>
            <div class="panda-meals">${bamboos}</div>
          </div>
          ${streakText(state.streak, state.mood)}
        </div>
      </div>
    </section>`;
  }

  function bind(root, stateMood) {
    const card = root && (root.classList && root.classList.contains('panda-card') ? root : root.querySelector('.panda-card'));
    if (!card) return;
    const hit = card.querySelector('.panda-hit');
    const bubble = card.querySelector('#panda-bubble');
    const mood = stateMood || card.getAttribute('data-mood') || 'neutral';
    const line = bubble ? bubble.textContent : '';
    let timer = 0;
    const bounce = () => {
      card.classList.remove('is-bounce');
      void card.offsetWidth;
      card.classList.add('is-bounce');
    };
    hit && hit.addEventListener('click', () => {
      bounce();
      if (bubble && TAP[mood]) {
        bubble.textContent = TAP[mood];
        clearTimeout(timer);
        timer = setTimeout(() => { bubble.textContent = line; }, 2200);
      }
    });
    if (card.dataset.bounce === '1') bounce();
  }

  window.Panda = {
    CHECKIN_DUE, MEALS, demoFromQuery, compute, todayFood, diligence, streakDays,
    render, bind, pickLine, demoState
  };
})();
