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

  function kira(cx, cy, r, cls) {
    const m = r * 0.14;
    return `<path class="panda-sparkle ${cls || ''}" d="M${cx} ${cy - r}C${cx + m} ${cy - m} ${cx + m} ${cy - m} ${cx + r} ${cy}C${cx + m} ${cy + m} ${cx + m} ${cy + m} ${cx} ${cy + r}C${cx - m} ${cy + m} ${cx - m} ${cy + m} ${cx - r} ${cy}C${cx - m} ${cy - m} ${cx - m} ${cy - m} ${cx} ${cy - r}Z" fill="#efe3b8"/>`;
  }
  function heartPath(x, y, s, cls) {
    /* Position am <g>, damit die CSS-Animation das SVG-transform nicht überschreibt. */
    return `<g transform="translate(${x} ${y}) scale(${s})"><path class="panda-heart ${cls || ''}" d="M0 6c0-4 3.2-6.5 6.4-6.5 2.5 0 4.5 1.5 5.3 4 0.8-2.5 2.8-4 5.3-4C20.2-.5 23.4 2 23.4 6c0 8.2-11.7 14.6-11.7 14.6S0 14.2 0 6z" fill="#d4a0a8"/></g>`;
  }
  /* Ein Anime-Auge innerhalb des schwarzen Flecks. */
  function animeEye(cx, cy, side, mood) {
    const open = `<g class="panda-eye-open">`;
    const close = `</g>`;
    if (mood === 'happy') {
      return `${open}
        <ellipse cx="${cx}" cy="${cy}" rx="16.5" ry="19" fill="#f7f4ee"/>
        <ellipse cx="${cx + (side === 'l' ? 0.6 : -0.6)}" cy="${cy + 1.2}" rx="12.2" ry="13.6" fill="#1c1e21"/>
        <ellipse cx="${cx + (side === 'l' ? -5.2 : -4.4)}" cy="${cy - 5.8}" rx="5.6" ry="6.6" fill="#fff"/>
        <circle cx="${cx + (side === 'l' ? 5.4 : 6)}" cy="${cy + 3.6}" r="2.5" fill="#fff"/>
        <circle cx="${cx + (side === 'l' ? -7.2 : -6.4)}" cy="${cy + 2.2}" r="1.25" fill="#fff"/>
      ${close}`;
    }
    if (mood === 'neutral') {
      return `${open}
        <ellipse cx="${cx}" cy="${cy}" rx="12" ry="13.2" fill="#f7f4ee"/>
        <circle cx="${cx + (side === 'l' ? 0.4 : -0.4)}" cy="${cy + 0.8}" r="7.2" fill="#1c1e21"/>
        <ellipse cx="${cx + (side === 'l' ? -3.2 : -2.6)}" cy="${cy - 3}" rx="3.2" ry="3.6" fill="#fff"/>
        <circle cx="${cx + (side === 'l' ? 3.4 : 3.8)}" cy="${cy + 2.4}" r="1.35" fill="#fff"/>
      ${close}`;
    }
    /* sad / verysad: große, wässrige Augen, Pupille etwas tiefer */
    const drop = mood === 'verysad' ? 5.2 : 3.6;
    const rx = mood === 'verysad' ? 17.2 : 16.4;
    const ry = mood === 'verysad' ? 20.5 : 19.2;
    const pr = mood === 'verysad' ? 8.2 : 9.2;
    return `${open}
      <ellipse cx="${cx}" cy="${cy + 1}" rx="${rx}" ry="${ry}" fill="#f7f4ee"/>
      <ellipse cx="${cx + (side === 'l' ? 0.4 : -0.4)}" cy="${cy + drop}" rx="${pr}" ry="${pr + 1.1}" fill="#1c1e21"/>
      <ellipse cx="${cx}" cy="${cy + ry * 0.42}" rx="${rx * 0.72}" ry="${ry * 0.28}" fill="#b8d4e8" opacity=".55"/>
      <ellipse cx="${cx + (side === 'l' ? -4.6 : -4)}" cy="${cy - 4.4}" rx="4.4" ry="5" fill="#fff" opacity=".92"/>
      <circle cx="${cx + (side === 'l' ? 5 : 5.4)}" cy="${cy + 2}" r="1.7" fill="#fff" opacity=".85"/>
    ${close}`;
  }

  function pandaSvg(mood) {
    const happyish = mood === 'happy' || mood === 'veryhappy';
    const sadish = mood === 'sad' || mood === 'verysad';

    let eyes;
    if (mood === 'veryhappy') {
      /* Geschlossene glückliche Augen (^ ^), dick und rund, auf den Flecken */
      eyes = `
        <path d="M52 114c10-18 28-18 38 0" fill="none" stroke="#f4f0e6" stroke-width="6.2" stroke-linecap="round"/>
        <path d="M148 114c-10-18-28-18-38 0" fill="none" stroke="#f4f0e6" stroke-width="6.2" stroke-linecap="round"/>`;
    } else {
      eyes = animeEye(69, 114, 'l', mood) + animeEye(131, 114, 'r', mood);
    }

    let brows = '';
    if (mood === 'sad') {
      brows = `<path d="M52 78c8 6 20 7 30 2" fill="none" stroke="#1c1e21" stroke-width="2.4" stroke-linecap="round"/>
               <path d="M118 80c10 5 22 4 30-2" fill="none" stroke="#1c1e21" stroke-width="2.4" stroke-linecap="round"/>`;
    } else if (mood === 'verysad') {
      brows = `<path d="M50 80c9 8 22 8 32 2" fill="none" stroke="#1c1e21" stroke-width="2.6" stroke-linecap="round"/>
               <path d="M118 82c10 6 23 5 32-2" fill="none" stroke="#1c1e21" stroke-width="2.6" stroke-linecap="round"/>`;
    }

    let mouth;
    if (mood === 'veryhappy') {
      mouth = `<path d="M86 154c4 9 10 9 14 0c4 9 10 9 14 0" fill="none" stroke="#1c1e21" stroke-width="2.6" stroke-linecap="round"/>`;
    } else if (mood === 'happy') {
      mouth = `<path d="M88 154c3.5 8 9 8 12 0c3.5 8 9 8 12 0" fill="none" stroke="#1c1e21" stroke-width="2.5" stroke-linecap="round"/>`;
    } else if (mood === 'neutral') {
      mouth = `<path d="M94 155c2.6 5 5.4 5 8 0c2.6 5 5.4 5 8 0" fill="none" stroke="#1c1e21" stroke-width="2.2" stroke-linecap="round"/>`;
    } else if (mood === 'sad') {
      mouth = `<path d="M90 160c3.2-2.4 6.5 2.8 10 0c3.2-2.6 6.5 2.6 10 0" fill="none" stroke="#1c1e21" stroke-width="2.3" stroke-linecap="round"/>`;
    } else {
      /* verysad: typischer Anime-Schmollmund (へ), kein Lächeln */
      mouth = `<path d="M88 160l12-9 12 9" fill="none" stroke="#1c1e21" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }

    const blushOp = happyish ? '.8' : (mood === 'neutral' ? '.55' : '.4');
    const blushLines = happyish ? `
      <g class="panda-blush-lines" stroke="#e8a9a4" stroke-width="1.7" stroke-linecap="round" opacity=".7">
        <path d="M30 128l6.5 5.5M26 135l6.5 5.5M35 123l6 5"/>
        <path d="M164 128l6.5-5.5M168 135l6.5-5.5M159 123l6-5"/>
      </g>` : '';

    let tears = '';
    if (mood === 'sad') {
      tears = `<path class="panda-tear" d="M48 140c0 0 9 14 0 20-7-2.4-8.2-12.5 0-20z" fill="#9fc0d4" opacity=".95"/>
               <ellipse class="panda-tear" cx="46.6" cy="146" rx="1.7" ry="2.6" fill="#fff" opacity=".45"/>`;
    } else if (mood === 'verysad') {
      tears = `
        <path class="panda-tear-stream" d="M50 138c1 8 0 14-1 20" fill="none" stroke="#9fc0d4" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
        <path class="panda-tear" d="M49 158c0 0 7 11 0 15-5.5-1.8-6.4-9.5 0-15z" fill="#9fc0d4"/>
        <path class="panda-tear-stream" d="M150 138c-1 7 0 13 1 18" fill="none" stroke="#9fc0d4" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>
        <path class="panda-tear" d="M151 154c0 0 6 9 0 12-4.5-1.5-5.4-7.5 0-12z" fill="#9fc0d4" opacity=".85"/>
        <!-- Schweißperle, typisch Anime, an der Schläfe -->
        <g class="panda-sweat">
          <path d="M26 62c0 0 12 22 0 30C14 84 26 62 26 62z" fill="#b7cdd8" stroke="#9bb0bc" stroke-width=".8"/>
          <ellipse cx="24" cy="74" rx="2.4" ry="4" fill="#fff" opacity=".5"/>
        </g>`;
    }

    const extras = mood === 'veryhappy' ? `
        ${heartPath(8, 48, 0.85, 'h1')}
        ${heartPath(154, 24, 0.7, 'h2')}
        ${heartPath(168, 78, 0.45, 'h1')}
        ${kira(22, 92, 8, 's1')}
        ${kira(178, 100, 6, 's2')}
        ${kira(100, 22, 6.5, 's3')}
        ${kira(42, 28, 5, 's2')}
        ${kira(156, 52, 4.5, 's1')}
      ` : (mood === 'happy' ? `
        ${kira(24, 86, 5.5, 's1')}
        ${kira(176, 90, 4.5, 's2')}
      ` : '');

    /* Stummelarme + Bambus. Glücklich hält er eine Stange neben dem Kopf. */
    let arms, held;
    if (happyish) {
      held = `
        <g class="panda-held-bamboo">
          <rect x="150" y="118" width="7" height="92" rx="3" transform="rotate(16 153.5 164)" fill="#6aa57a"/>
          <path d="M151 140h7M152 166h7M153 192h7" stroke="#24352b" stroke-width="1.05" opacity=".35" transform="rotate(16 153.5 164)"/>
          <path d="M172 114c7-8 15-10 15-10s-1.8 10-8.5 16c-2.8 2.4-6.6 3.8-9.6 4.6.2-4 .8-7.4 3.1-10.6z" fill="#8fb89a"/>
          <path d="M166 108c-6.5-5-13-6-13-6s1.2 8 6.8 13c2.4 2.1 5.6 3.2 8 3.6-.2-3.8-1-7.4-1.8-10.6z" fill="#8fb89a"/>
        </g>`;
      arms = `
        <ellipse cx="60" cy="198" rx="16" ry="13" transform="rotate(-22 60 198)" fill="#1c1e21"/>
        <ellipse cx="52" cy="206" rx="11" ry="9" fill="#1c1e21"/>
        <ellipse cx="146" cy="202" rx="16" ry="13" transform="rotate(28 146 202)" fill="#1c1e21"/>
        <ellipse cx="156" cy="210" rx="11" ry="9" fill="#1c1e21"/>`;
    } else if (sadish) {
      held = '';
      arms = `
        <ellipse cx="58" cy="208" rx="15" ry="12" transform="rotate(-6 58 208)" fill="#1c1e21"/>
        <ellipse cx="48" cy="216" rx="10" ry="8.5" fill="#1c1e21"/>
        <ellipse cx="142" cy="208" rx="15" ry="12" transform="rotate(6 142 208)" fill="#1c1e21"/>
        <ellipse cx="152" cy="216" rx="10" ry="8.5" fill="#1c1e21"/>`;
    } else {
      held = '';
      arms = `
        <ellipse cx="64" cy="206" rx="15" ry="12" transform="rotate(-16 64 206)" fill="#1c1e21"/>
        <ellipse cx="60" cy="214" rx="10.5" ry="8.5" fill="#1c1e21"/>
        <ellipse cx="136" cy="206" rx="15" ry="12" transform="rotate(16 136 206)" fill="#1c1e21"/>
        <ellipse cx="140" cy="214" rx="10.5" ry="8.5" fill="#1c1e21"/>`;
    }

    return `<svg class="panda-svg mood-${mood}" viewBox="0 0 200 250" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      ${extras}
      <ellipse class="panda-mat" cx="100" cy="238" rx="62" ry="9" fill="#24352b"/>
      <!-- Kleine runde Ohren -->
      <circle cx="50" cy="40" r="17" fill="#1c1e21"/>
      <circle cx="150" cy="40" r="17" fill="#1c1e21"/>
      <circle cx="52" cy="42" r="7.5" fill="#5a4548"/>
      <circle cx="148" cy="42" r="7.5" fill="#5a4548"/>
      <!-- Winziger, pummeliger Körper -->
      <ellipse cx="100" cy="202" rx="42" ry="28" fill="#f4f0e6"/>
      <ellipse cx="100" cy="206" rx="22" ry="16" fill="#fffaf4" opacity=".7"/>
      ${held}
      ${arms}
      <!-- Stummel-Füße -->
      <ellipse cx="76" cy="226" rx="15" ry="8" fill="#1c1e21"/>
      <ellipse cx="124" cy="226" rx="15" ry="8" fill="#1c1e21"/>
      <!-- Riesen-Kopf -->
      <circle cx="100" cy="108" r="76" fill="#f4f0e6"/>
      <ellipse cx="78" cy="70" rx="28" ry="16" fill="#fff" opacity=".18"/>
      <clipPath id="panda-head-clip"><circle cx="100" cy="108" r="76"/></clipPath>
      <!-- Große Augenflecken -->
      <ellipse cx="68" cy="112" rx="28" ry="34" transform="rotate(-10 68 112)" fill="#1c1e21"/>
      <ellipse cx="132" cy="112" rx="28" ry="34" transform="rotate(10 132 112)" fill="#1c1e21"/>
      <g clip-path="url(#panda-head-clip)">${brows}</g>
      ${eyes}
      <!-- Winzige Nase -->
      <ellipse cx="100" cy="145" rx="4.2" ry="3.1" fill="#1c1e21"/>
      <ellipse cx="98.6" cy="144" rx="1.3" ry="0.9" fill="#efe8dc" opacity=".8"/>
      ${mouth}
      <!-- Rosa Bäckchen -->
      <ellipse cx="40" cy="140" rx="16" ry="11" fill="#f0b4b0" opacity="${blushOp}"/>
      <ellipse cx="160" cy="140" rx="16" ry="11" fill="#f0b4b0" opacity="${blushOp}"/>
      ${blushLines}
      ${tears}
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
    render, bind, pickLine, demoState, svg: pandaSvg
  };
})();
