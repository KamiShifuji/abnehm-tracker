/* Kamis Portion nur fürs gemeinsame Abendessen um 17:00.
   Frühstück, Mittag und Snacks bleiben ausschließlich Connys Plan.
   Connys Werte ändern sich nicht. */
(function () {
  const E = {
    reis100: { name: 'Reis, trocken', amt: '100 g (ca. 250 g gekocht)', kcal: 350, protein: 8, shop: 'reis', g: 100 },
    reis80: { name: 'Reis, trocken', amt: '80 g (ca. 200 g gekocht)', kcal: 280, protein: 6, shop: 'reis', g: 80 },
    kart400: { name: 'Kartoffeln', amt: '400 g (gekocht)', kcal: 320, protein: 8, shop: 'kartoffeln', g: 400 },
    kart300: { name: 'Kartoffeln', amt: '300 g (gekocht)', kcal: 240, protein: 6, shop: 'kartoffeln', g: 300 },
    kart200: { name: 'Kartoffeln', amt: '200 g (gekocht)', kcal: 160, protein: 4, shop: 'kartoffeln', g: 200 },
    brot70: { name: 'Brot', amt: '2 Scheiben (ca. 70 g)', kcal: 170, protein: 6, shop: 'brot', g: 70 },
    nudeln100: { name: 'Vollkornnudeln, trocken', amt: '100 g (ca. 250 g gekocht)', kcal: 350, protein: 13, shop: 'nudeln', g: 100 },
    oil10: { name: 'Rapsöl oder Olivenöl', amt: '10 g (2 TL)', kcal: 90, protein: 0, shop: 'oil', g: 10 }
  };

  /* scale bewusst nah an Connys Abend-Portion, damit kein extra teures Fleisch nötig ist.
     Sättigung kommt von Reis, Kartoffeln und Brot. */
  const dinner = {
    'haehnchen-gemuese': {
      scale: 1.5,
      extras: [E.reis100, E.brot70, E.oil10],
      note: 'Dieselbe Pfanne in Connys Abend-Menge, dazu ein großer Teller Reis (100 g trocken) und 2 Scheiben Brot.'
    },
    'ofenlachs': {
      scale: 1.5,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Dieselbe Lachsmenge wie Connys Abend-Portion, dazu 400 g Kartoffeln und Brot.'
    },
    'hack-spinat': {
      scale: 1,
      extras: [E.reis100, E.kart300, E.oil10],
      note: 'Dieselbe Hackmenge, dazu ein großer Teller Reis und 300 g Kartoffeln.'
    },
    'gefuellte-paprika': {
      scale: 1.25,
      extras: [E.reis80, E.kart300, E.oil10],
      note: 'Dieselbe gefüllte Paprika wie Connys Portion, dazu Reis und 300 g Kartoffeln.'
    },
    'seelachs-gemuese': {
      scale: 1.5,
      extras: [E.reis100, E.kart300, E.oil10],
      note: 'Etwas mehr Seelachs aus dem TK-Beutel, dazu ein großer Teller Reis und Kartoffeln.'
    },
    'frikadellen': {
      scale: 1.25,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Dieselbe Menge Frikadellen wie Connys Abend-Portion, dazu 400 g Kartoffeln und Brot.'
    },
    'haehnchen-paprika': {
      scale: 1,
      extras: [E.reis100, E.brot70, E.kart200, E.oil10],
      note: 'Dieselbe Geschnetzeltes-Pfanne, dazu Reis, 200 g Kartoffeln und 2 Scheiben Brot.'
    },
    'hack-zucchini': {
      scale: 1.25,
      extras: [E.reis100, E.kart200, E.oil10],
      note: 'Dieselbe Hack-Zucchini-Pfanne, dazu Reis und 200 g Kartoffeln.'
    },
    'haendl-zoodles': {
      scale: 1.25,
      extras: [E.reis100, E.brot70, E.oil10],
      note: 'Dieselbe Hähnchenmenge, dazu ein großer Teller Reis und Brot. Die Zucchini kann mit ins Gemüse.'
    },
    'haehnchen-brokkoli': {
      scale: 1.5,
      extras: [E.reis100, E.brot70, E.oil10],
      note: 'Dieselbe Pfanne in Connys Abend-Menge, dazu Reis und 2 Scheiben Brot.'
    },
    'hendl-tomaten-gulasch': {
      scale: 1.5,
      extras: [E.reis100, E.kart200, E.oil10],
      note: 'Dieselbe Gulasch-Portion, dazu Reis und 200 g Kartoffeln.'
    },
    'puten-champignon-pfanne': {
      scale: 1.25,
      extras: [E.nudeln100, E.brot70, E.oil10],
      note: 'Dasselbe Putengeschnetzelte in etwas größerer Menge, dazu ein großer Teller Vollkornnudeln und 2 Scheiben Brot.'
    },
    'puten-kuerbis-ofen': {
      scale: 1.25,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Dieselbe Blechpfanne in etwas größerer Menge, dazu 400 g Kartoffeln (mit aufs Blech) und Brot.'
    },
    'huehnerkeule-rote-rueben': {
      scale: 1.5,
      extras: [E.kart300, E.brot70, E.oil10],
      note: 'Drei Keulen statt zwei, dazu 300 g Kartoffeln (mit aufs Blech) und 2 Scheiben Brot.'
    },
    'kraut-faschiertes-pfandl': {
      scale: 1.25,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Dasselbe Kraut-Pfandl in etwas größerer Menge, dazu 400 g Pellkartoffeln und Brot.'
    },
    'hack-karfiol-curry': {
      scale: 1.25,
      extras: [E.reis100, E.kart200, E.oil10],
      note: 'Dasselbe Curry in etwas größerer Menge, dazu ein großer Teller Reis und 200 g Kartoffeln.'
    },
    'putenschnitzel-kohlrabi': {
      scale: 1.25,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Dasselbe Schnitzel in etwas größerer Menge, dazu 400 g Pellkartoffeln und Brot.'
    },
    'hackbraten-karotten': {
      scale: 1.25,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Etwas größere Hackbraten, dazu 400 g Pellkartoffeln und Brot.'
    },
    'seelachs-kraut': {
      scale: 1.5,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Mehr Seelachs aus dem TK-Beutel, dazu 400 g Pellkartoffeln und Brot.'
    },
    'erdaepfel-frittata': {
      scale: 1.5,
      extras: [E.kart200, E.brot70, E.oil10],
      note: 'Frittata mit 4–5 Eiern, dazu 200 g Pellkartoffeln und 2 Scheiben Brot.'
    },
    'hendl-kohlrabi-pfanne': {
      scale: 1.25,
      extras: [E.reis100, E.kart200, E.oil10],
      note: 'Dieselbe Pfanne in etwas größerer Menge, dazu ein großer Teller Reis und 200 g Kartoffeln.'
    },
    'hack-wok-pfanne': {
      scale: 1.25,
      extras: [E.reis100, E.kart200, E.oil10],
      note: 'Dieselbe Pfanne in etwas größerer Menge, dazu ein großer Teller Reis und 200 g Kartoffeln.'
    },
    'paprikahendl-erdaepfel': {
      scale: 1.5,
      extras: [E.reis80, E.kart200, E.oil10],
      note: 'Größere Portion Paprikahendl, dazu Reis und 200 g Kartoffeln.'
    },
    'puten-gemuese-spiesse': {
      scale: 1.25,
      extras: [E.kart400, E.brot70, E.oil10],
      note: 'Dieselben Spieße in etwas größerer Menge, dazu 400 g Pellkartoffeln und Brot.'
    },
    'rind-brokkoli': {
      scale: 1.5,
      extras: [E.reis100, E.brot70, E.oil10],
      note: 'Dieselbe Pfanne in etwas größerer Menge, dazu Reis und Brot.'
    }
  };

  (window.RECIPES || []).forEach(r => {
    if (dinner[r.id]) r.kami = dinner[r.id];
  });

  window.scaleAmt = function (amt, sc) {
    if (!amt || !sc || Math.abs(sc - 1) < 1e-9) return amt;
    const frac = { '½': 0.5, '⅓': 1 / 3, '¼': 0.25, '¾': 0.75, '⅔': 2 / 3 };
    return String(amt).replace(/(\d+(?:[.,]\d+)?|½|⅓|¼|¾|⅔)/g, m => {
      const n = frac[m] != null ? frac[m] : parseFloat(String(m).replace(',', '.'));
      if (!isFinite(n)) return m;
      const v = n * sc;
      const r = Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Math.round(v * 10) / 10;
      return String(r).replace('.', ',');
    });
  };


  /* Haushaltsmengen: Rezeptdaten bleiben intern in g/ml (Nährwerte + Einkaufsliste rechnen damit),
     angezeigt wird aber "½ Zucchini", "1 Handvoll Cherrytomaten", "5 EL Skyr" usw.
     Gramm nur, wo es Sinn ergibt (Reis/Linsen trocken, Proteinpulver). */
  const FR = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
  function frac(x, thirds) {
    if (x < 0.2) x = 0.25;
    let best = null;
    const whole = Math.floor(x);
    for (let w = Math.max(0, whole - 1); w <= whole + 1; w++) {
      FR.forEach(([f, t]) => {
        if (!thirds && (t === '⅓' || t === '⅔')) return;
        const v = w + f; if (v <= 0) return;
        const d = Math.abs(v - x);
        if (!best || d < best.d - 1e-9) best = { d, s: (w ? String(w) : '') + t };
      });
    }
    return best.s;
  }
  const rnd = x => Math.max(1, Math.round(x));
  const ca = g => `ca. ${Math.round(g / 5) * 5} g`;
  const piece = (per, opt) => (g, n) => {
    const x = g / per; const f = frac(x, opt && opt.thirds);
    const word = opt && opt.word ? (f === '1' || f === '' ? opt.word : (opt.words || opt.word)) + ' ' : '';
    return `${f} ${word}${n}`;
  };
  const unit = (per, one, many, extra) => (g, n) => {
    const k = g / per; const f = k >= 3 ? String(Math.round(k)) : frac(k);
    return `${f} ${f === '1' || /^[¼⅓½⅔¾]$/.test(f) ? one : many} ${n}${extra ? extra(g) : ''}`;
  };
  const HH = [
    [/proteinpulver/i, (g, n) => `${frac(g / 30)} Messlöffel ${n} (${Math.round(g)} g)`],
    [/zucchini/i, piece(250, { thirds: true })],
    [/paprikapulver/i, null],
    [/paprika/i, piece(150, { thirds: true })],
    [/cherrytomaten/i, (g, n) => `${rnd(g / 13)} ${n} (${frac(g / 80)} Handvoll)`],
    [/passierte tomaten/i, (g, n) => `${frac(g / 500, true)} Packung ${n} (500 g)`],
    [/stückige tomaten/i, (g, n) => `${frac(g / 400, true)} Dose ${n}`],
    [/tomatenmark/i, unit(15, 'EL', 'EL')],
    [/^tomate/i, piece(100)],
    [/gurke/i, piece(350, { thirds: true })],
    [/karotte/i, piece(80)],
    [/zwiebel/i, (g, n) => `${frac(g / 60)} kleine ${n}`],
    [/sellerie/i, (g, n) => `${frac(g / 40)} Stange ${n}`],
    [/brokkoli/i, unit(75, 'Handvoll', 'Handvoll')],
    [/spinat/i, (g, n) => /frisch(er)? blatt|^frischer/i.test(n) || !/tk/i.test(n) ? unit(25, 'Handvoll', 'Handvoll')(g, n) : unit(30, 'Handvoll', 'Handvoll')(g, n)],
    [/blattsalat/i, unit(30, 'Handvoll', 'Handvoll')],
    [/beeren/i, unit(50, 'Handvoll', 'Handvoll')],
    [/apfel|birne/i, piece(150)],
    [/banane/i, piece(110)],
    [/kiwi/i, (g, n) => `${frac(Math.max(1, Math.round(g / 70)))} ${n}`],
    [/kartoffel|erdäpfel/i, (g, n) => { const k = g / 100; return `${k >= 1.4 ? Math.round(k) : frac(k)} ${k >= 1.4 ? 'mittelgroße' : 'mittelgroße'} ${n}`; }],
    [/hähnchenbrust|hendlbrust/i, (g, n) => `${frac(g / 150)} ${n.replace(/Hähnchenbrust/, 'Hendlbrust')} (1 Filet ≈ 150 g)`],
    [/champignon/i, unit(60, 'Handvoll', 'Handvoll')],
    [/kürbis|kuerbis/i, unit(130, 'Tasse', 'Tassen')],
    [/karfiol|blumenkohl/i, piece(600, { thirds: true })],
    [/kohlrabi/i, piece(300)],
    [/rote rüben|rote rueben/i, unit(80, 'Knolle', 'Knollen')],
    [/weißkraut|weisskraut|kraut/i, unit(70, 'Tasse', 'Tassen')],
    [/pfannengemüse|wok|tk-gemüse/i, unit(60, 'Handvoll', 'Handvoll')],
    [/putenschnitzel|putenfilet/i, (g, n) => `${frac(g / 140)} ${n} (1 Schnitzel ≈ 140 g)`],
    [/putenbrust-aufschnitt|aufschnitt/i, (g, n) => `${rnd(g / 15)} Scheiben ${n}`],
    [/putenschinken/i, (g, n) => `${rnd(g / 15)} Scheiben ${n}`],
    [/putenbrust/i, (g, n) => `${frac(g / 130)} ${n} (1 Schnitzel ≈ 130 g)`],
    [/rinderhack|faschiert/i, (g, n) => `${ca(g)} ${n} (ca. ${frac(g / 500, true)} Packung à 500 g)`],
    [/rinderhüfte|rinderfilet/i, (g, n) => `${frac(g / 150)} ${n} (1 Steak ≈ 150 g)`],
    [/seelachs/i, (g, n) => `${frac(g / 100)} ${n} (1 Filet ≈ 100 g)`],
    [/lachsfilet/i, (g, n) => `${frac(g / 125)} ${n} (1 Stück ≈ 125 g)`],
    [/thunfisch/i, (g, n) => `${frac(g / 130)} Dose ${n}`],
    [/skyr/i, (g, n) => `${rnd(g / 30)} EL ${n} (${frac(g / 500, true)} Becher)`],
    [/magertopfen|quark/i, (g, n) => `${rnd(g / 30)} EL ${n} (${frac(g / 250, true)} Becher)`],
    [/pudding/i, (g, n) => `${frac(g / 200)} Becher ${n}`],
    [/linsen, trocken/i, (g, n) => `${rnd(g / 13)} EL ${n} (${Math.round(g)} g)`],
    [/reis, trocken|reis,? trocken|langkornreis, trocken/i, (g, n) => g < 60 ? `${rnd(g / 15)} EL ${n} (${Math.round(g)} g)` : `${frac(g / 160, true)} Tasse ${n} (ca. ${Math.round(g)} g)`],
    [/gekochter reis/i, unit(15, 'EL', 'EL')],
    [/avocado/i, piece(200, { thirds: true })],
    [/zitronensaft/i, (g, n) => g >= 15 ? `${frac(g / 15)} EL ${n}` : `${rnd(g / 5)} TL ${n}`],
    [/mandelmilch|mandeldrink|espresso|kaffee/i, (g, n) => `${frac(g / 250, true)} Glas ${n} (${Math.round(g)} ml)`],
  ];
  const HAUS_IN_KLAMMER = /(TL|EL|Scheibe|Becher|Dose|Stück|Frucht|kleine|Zehe|Prise|Handvoll)/;
  const nur = s => String(s).replace(/\s*\((?:ca\.\s*)?\d+(?:[.,]\d+)?\s*g\)/g, '').trim();
  // skaliert "1 Stück", "½ TL" usw. und zeigt Brüche statt 1,5 / 0,8
  function schoen(a, sc) {
    if (Math.abs(sc - 1) < 1e-9) return a;
    const F = { '½': 0.5, '⅓': 1 / 3, '¼': 0.25, '¾': 0.75, '⅔': 2 / 3 };
    return String(a).replace(/^(\s*)(\d+(?:[.,]\d+)?|½|⅓|¼|¾|⅔)/, (all, sp, n) => {
      const v = (F[n] != null ? F[n] : parseFloat(n.replace(',', '.'))) * sc;
      return sp + (v >= 3 ? String(Math.round(v)) : frac(v, true));
    });
  }
  window.zutatZeile = function (name, amt, sc) {
    sc = sc || 1;
    const a = String(amt || '');
    const m = a.match(/^\s*(\d+(?:[.,]\d+)?)\s*(g|ml)\b\s*(?:\((.*)\))?\s*$/);
    if (!m) return `${nur(schoen(a, sc))} ${name}`.trim();
    const g = parseFloat(m[1].replace(',', '.')) * sc;
    for (const [re, fn] of HH) {
      if (re.test(name)) {
        if (!fn) break;
        let out = fn(g, name);
        if ((m[3] || '').trim() === 'gekocht' && !/gekocht/.test(out)) out += ' (gekocht)';
        return out.replace(/\s+/g, ' ').trim();
      }
    }
    if (m[3] && HAUS_IN_KLAMMER.test(m[3])) return `${nur(schoen(m[3].replace(/^ca\.\s*/, ''), sc))} ${name}`;
    return `${window.scaleAmt(a, sc)} ${name}`;
  };

  window.kamiOf = function (r) {
    if (!r || !r.kami) return null;
    const k = r.kami;
    const ex = k.extras || [];
    const sc = k.scale || 1;
    return {
      scale: sc,
      extras: ex,
      note: k.note,
      fixed: false,
      name: k.name || 'Variante für Kami',
      kcal: Math.round(r.kcal * sc + ex.reduce((s, e) => s + (e.kcal || 0), 0)),
      protein: Math.round(r.protein * sc + ex.reduce((s, e) => s + (e.protein || 0), 0))
    };
  };
})();
