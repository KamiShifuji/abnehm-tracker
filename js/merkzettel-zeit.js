/* Merkzettel: Zeitangaben im gesprochenen Text erkennen („morgen um 8“, „in zwei Stunden“, „am Freitag“, „heute Abend“ …).
   Reine Funktion ohne Daten, auch in Node testbar (tests/merkzettel-zeit-test.js).
   MerkZeit.parse(text, {date:'YYYY-MM-DD', minutes:Minuten seit Mitternacht (Wiener Zeit)}) -> {zeit:'YYYY-MM-DDTHH:MM', label, treffer} | null */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.MerkZeit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const WD = { montag: 0, dienstag: 1, mittwoch: 2, donnerstag: 3, freitag: 4, samstag: 5, sonnabend: 5, sonntag: 6 };
  const WD_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const MON = { januar: 1, jänner: 1, jaenner: 1, februar: 2, märz: 3, maerz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
  const UNITS = { null: 0, ein: 1, eins: 1, eine: 1, einer: 1, einem: 1, einen: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12,
    dreizehn: 13, vierzehn: 14, fünfzehn: 15, fuenfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
  const TENS = { zwanzig: 20, dreißig: 30, dreissig: 30, vierzig: 40, fünfzig: 50, fuenfzig: 50 };

  /* Zahl aus Ziffern oder deutschem Zahlwort (0–59), sonst null */
  const norm = x => String(x).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  function num(tok) {
    if (tok == null) return null;
    tok = norm(tok).trim();
    if (/^\d{1,3}$/.test(tok)) return +tok;
    if (Object.prototype.hasOwnProperty.call(UNITS, tok)) return UNITS[tok];
    if (Object.prototype.hasOwnProperty.call(TENS, tok)) return TENS[tok];
    const m = tok.match(/^([a-z]+?)und([a-z]+)$/);
    if (m && Object.prototype.hasOwnProperty.call(UNITS, m[1]) && UNITS[m[1]] < 10 && Object.prototype.hasOwnProperty.call(TENS, m[2])) return UNITS[m[1]] + TENS[m[2]];
    return null;
  }
  const NUMRE = '(\\d{1,3}|[a-z]+)';

  const P = s => new Date(s + 'T00:00:00Z');
  const F = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = P(s); d.setUTCDate(d.getUTCDate() + n); return F(d); };
  const dow = s => (P(s).getUTCDay() + 6) % 7;
  const pad = n => String(n).padStart(2, '0');
  const hm = min => pad(Math.floor(min / 60)) + ':' + pad(min % 60);
  /* absolute Zeit als Minuten seit 1970-01-01 Wien-Wandzeit (ohne Zeitzone, nur zum Rechnen) */
  const abs = (date, minutes) => Math.round(P(date).getTime() / 60000) + minutes;
  const fromAbs = a => { const d = new Date(a * 60000); const date = F(d); return { date, minutes: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
  const iso = (date, minutes) => date + 'T' + hm(minutes);

  function label(r, now) {
    const diff = Math.round((P(r.date) - P(now.date)) / 86400000);
    const t = hm(r.minutes).replace(/^0/, '');
    if (diff === 0) return 'heute ' + t;
    if (diff === 1) return 'morgen ' + t;
    if (diff === 2) return 'übermorgen ' + t;
    const [y, m, d] = r.date.split('-');
    return WD_KURZ[dow(r.date)] + ' ' + (+d) + '.' + (+m) + '. ' + t;
  }

  function parse(text, now) {
    if (!text || !now) return null;
    let t = ' ' + norm(text).replace(/[,;!?]/g, ' ').replace(/\s+/g, ' ') + ' ';
    const treffer = [];
    const take = (re) => { const m = t.match(re); if (m) treffer.push(m[0].trim()); return m; };

    /* 1) relative Dauer: „in zwei Stunden“, „in 30 Minuten“, „in einer halben Stunde“, „in 3 Tagen“ */
    let rel = null;
    let m;
    if ((m = take(/\bin (?:einer )?(?:halben|halbe) stunde\b/))) rel = { min: 30 };
    else if ((m = take(/\bin (?:einer )?(?:viertel ?stunde|viertelstunde)\b/))) rel = { min: 15 };
    else if ((m = take(/\bin (?:einer )?(?:dreiviertel ?stunde|dreiviertelstunde)\b/))) rel = { min: 45 };
    else if ((m = take(/\bin anderthalb stunden\b/))) rel = { min: 90 };
    else if ((m = take(new RegExp('\\bin ' + NUMRE + ' (minuten|minute|min|stunden|stunde|std|tagen|tag|wochen|woche)\\b')))) {
      const n = num(m[1]);
      if (n != null && n > 0) {
        const u = m[2];
        rel = /^min/.test(u) ? { min: n } : /^(stunde|std)/.test(u) ? { min: n * 60 } : /^tag/.test(u) ? { tage: n } : { tage: n * 7 };
      } else treffer.pop();
    }
    if (rel && rel.min) {
      const r = fromAbs(abs(now.date, now.minutes) + rel.min);
      return { zeit: iso(r.date, r.minutes), label: label(r, now), treffer: treffer.join(' + ') };
    }
    t = rel ? t.replace(m[0], ' ') : t;

    /* 2) Tag */
    let day = null, dayPart = null;
    if (rel && rel.tage) day = addDays(now.date, rel.tage);
    else if ((m = take(/\buebermorgen\b/))) day = addDays(now.date, 2);
    else if ((m = take(/\bheute (?:morgen|früh|frueh|vormittag)\b/))) { day = now.date; dayPart = 'frueh'; }
    else if ((m = take(/\bheute\b/))) day = now.date;
    else if ((m = take(/\bmorgen\b(?! ?(?:abend|früh|frueh|vormittag|mittag|nachmittag)\b)|\bmorgen (?:abend|früh|frueh|vormittag|mittag|nachmittag)\b/))) day = addDays(now.date, 1);
    else if ((m = take(/\b(?:am )?(?:(?:naechsten?|kommenden|diesen) )?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)\b/))) {
      const w = WD[m[1]];
      let diff = (w - dow(now.date) + 7) % 7;
      if (diff === 0) diff = 7;
      day = addDays(now.date, diff);
    } else if ((m = take(/\bam wochenende\b/))) day = addDays(now.date, ((5 - dow(now.date)) + 7) % 7 || 7);
    else if ((m = take(/\b(?:in der )?(?:naechste|naechsten|kommende|kommenden) woche\b/))) day = addDays(now.date, 7 - dow(now.date));
    else if ((m = take(/\b(\d{1,2})\. ?(\d{1,2})\.(?: ?(\d{2,4}))?(?!\d)/))) {
      day = datum(+m[1], +m[2], m[3] ? +m[3] : null, now);
      if (!day) treffer.pop(); else t = t.replace(m[0], ' ');
    } else if ((m = take(new RegExp('\\b(\\d{1,2})\\.? (januar|jänner|jaenner|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)\\b')))) {
      day = datum(+m[1], MON[m[2]], null, now);
      if (!day) treffer.pop(); else t = t.replace(m[0], ' ');
    }
    if (!dayPart) {
      if (/\b(?:früh|frueh|morgens|vormittag|vormittags)\b/.test(t)) dayPart = 'frueh';
      else if (/\b(?:mittag|mittags)\b/.test(t)) dayPart = 'mittag';
      else if (/\bnachmittag|nachmittags\b/.test(t)) dayPart = 'nachmittag';
      else if (/\b(?:abend|abends)\b/.test(t)) dayPart = 'abend';
      else if (/\bnachts?\b/.test(t)) dayPart = 'nacht';
    }

    /* 3) Uhrzeit */
    let tm = null, ausdrucklich = false;   // ausdrücklich = „Uhr“ oder hh:mm gesagt
    if ((m = take(/\b(\d{1,2})[:.](\d{2})(?: ?uhr)?\b/))) { tm = [+m[1], +m[2]]; ausdrucklich = true; }
    else if ((m = take(new RegExp('\\b' + NUMRE + ' uhr(?: ' + NUMRE + ')?\\b')))) {
      const h = num(m[1]); let mi = m[2] ? num(m[2]) : 0;
      if (h != null && mi == null) mi = 0;
      if (h != null && mi != null && h <= 24 && mi < 60) { tm = [h, mi]; ausdrucklich = true; } else treffer.pop();
    } else if ((m = take(new RegExp('\\bhalb ' + NUMRE + '\\b')))) {
      const h = num(m[1]); if (h != null && h >= 1 && h <= 12) tm = [h - 1, 30]; else treffer.pop();
    } else if ((m = take(new RegExp('\\bviertel (nach|vor) ' + NUMRE + '\\b')))) {
      const h = num(m[2]); if (h != null && h >= 1 && h <= 12) tm = m[1] === 'nach' ? [h, 15] : [h - 1, 45]; else treffer.pop();
    } else if ((m = take(new RegExp('\\b(?:um|gegen|ab) ' + NUMRE + '\\b(?! ?(?:minuten|stunden|tage|tagen|euro|mal|prozent|%))')))) {
      const h = num(m[1]); if (h != null && h >= 1 && h <= 24) tm = [h, 0]; else treffer.pop();
    }
    if (tm && (tm[0] > 24 || tm[1] > 59)) tm = null;
    if (tm && tm[0] === 24) tm[0] = 0;
    if (!tm && !day) return null;

    let minutes;
    if (tm) {
      minutes = tm[0] * 60 + tm[1];
      if (tm[0] < 12 && (dayPart === 'nachmittag' || dayPart === 'abend' || (dayPart === 'nacht' && tm[0] >= 6))) minutes += 12 * 60;
      else if (tm[0] === 12 && dayPart === 'nacht') minutes = tm[1];
    } else {
      minutes = { frueh: 7 * 60, mittag: 12 * 60, nachmittag: 15 * 60, abend: 18 * 60, nacht: 22 * 60 }[dayPart] || 9 * 60;
    }
    let date = day;
    const nowAbs = abs(now.date, now.minutes);
    if (!date) {
      /* nur Uhrzeit: nächstes Vorkommen; „um 8“ später am Tag: erst die 24-h-Lesart, bei 1–12 Uhr ohne Tageszeit auch nachmittags */
      date = now.date;
      if (abs(date, minutes) <= nowAbs) {
        if (tm && tm[0] < 12 && !ausdrucklich && !dayPart && abs(date, minutes + 720) > nowAbs) minutes += 720;
        else date = addDays(date, 1);
      }
    } else if (abs(date, minutes) <= nowAbs) {
      /* „heute um 8“ bereits vorbei: nachmittags probieren, sonst nichts vorauswählen */
      if (date === now.date && tm && tm[0] < 12 && !dayPart && abs(date, minutes + 720) > nowAbs) minutes += 720;
      else return null;
    }
    const r = { date, minutes };
    return { zeit: iso(r.date, r.minutes), label: label(r, now), treffer: treffer.join(' + ') };
  }

  /* Tag.Monat(.Jahr): nächstes Vorkommen in der Zukunft */
  function datum(d, mo, y, now) {
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    const ny = +now.date.slice(0, 4);
    let yy = y == null ? ny : (y < 100 ? 2000 + y : y);
    let s = `${yy}-${pad(mo)}-${pad(d)}`;
    if (P(s).getUTCMonth() + 1 !== mo) return null;   // z. B. 31.2.
    if (y == null && s < now.date) { yy += 1; s = `${yy}-${pad(mo)}-${pad(d)}`; if (P(s).getUTCMonth() + 1 !== mo) return null; }
    return s;
  }

  return { parse, num, label, iso, addDays };
});
