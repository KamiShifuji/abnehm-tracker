/* Kamis Portionen: dasselbe Gericht, größere Mengen und Beilagen.
   Connys Werte bleiben unverändert. */
(function () {
  const E = {
    reis80: { name: 'Reis, trocken', amt: '80 g (ca. 200 g gekocht)', kcal: 280, protein: 6, shop: 'reis', g: 80 },
    reis70: { name: 'Reis, trocken', amt: '70 g (ca. 175 g gekocht)', kcal: 245, protein: 5, shop: 'reis', g: 70 },
    kart300: { name: 'Kartoffeln', amt: '300 g (gekocht)', kcal: 240, protein: 6, shop: 'kartoffeln', g: 300 },
    kart250: { name: 'Kartoffeln', amt: '250 g (gekocht)', kcal: 200, protein: 5, shop: 'kartoffeln', g: 250 },
    kart200: { name: 'Kartoffeln', amt: '200 g (gekocht)', kcal: 160, protein: 4, shop: 'kartoffeln', g: 200 },
    brot105: { name: 'Brot', amt: '3 Scheiben (ca. 105 g)', kcal: 255, protein: 9, shop: 'brot', g: 105 },
    brot80: { name: 'Brot', amt: '2–3 Scheiben (ca. 80 g)', kcal: 195, protein: 7, shop: 'brot', g: 80 },
    brot70: { name: 'Brot', amt: '2 Scheiben (ca. 70 g)', kcal: 170, protein: 6, shop: 'brot', g: 70 },
    brot50: { name: 'Brot', amt: '1–2 Scheiben (ca. 50 g)', kcal: 120, protein: 4, shop: 'brot', g: 50 },
    oil10: { name: 'Rapsöl oder Olivenöl', amt: '10 g (2 TL)', kcal: 90, protein: 0, shop: 'oil', g: 10 },
    oil5: { name: 'Rapsöl oder Olivenöl', amt: '5 g (1 TL)', kcal: 45, protein: 0, shop: 'oil', g: 5 },
    oil20: { name: 'Öl oder Butter', amt: '20 g (für Eier und Brot)', kcal: 180, protein: 0, shop: 'oil', g: 20 },
    skyr200: { name: 'Skyr natur', amt: '200 g', kcal: 120, protein: 20, shop: 'skyr', g: 200 },
    pute50: { name: 'Putenaufschnitt', amt: '50 g', kcal: 80, protein: 12, shop: 'putenaufschnitt', g: 50 },
    paprika80: { name: 'Paprika oder Tomate', amt: '80 g', kcal: 25, protein: 1, shop: 'paprika', g: 80 },
    eier2: { name: 'Eier', amt: '2 Stück', kcal: 160, protein: 14, shop: 'eier', n: 2 }
  };

  window.KAMI_BREAKFAST = {
    name: 'Herzhaftes Frühstück für Kami',
    fixed: true,
    kcal: 610,
    protein: 36,
    scale: 1,
    extras: [E.brot105, E.eier2, E.pute50, E.paprika80, E.oil10],
    note: 'Während Conny ihren Shake trinkt: 3 Scheiben Brot, 2 Eier, 50 g Putenaufschnitt, etwas Paprika oder Tomate und etwas Butter oder Öl. Ca. 610 kcal und 36 g Eiweiß. So kommt er mit Mittag, Abendessen und Snacks auf ca. 3.000–3.500 kcal – passend zu 1.500–2.000 kcal Mehrverbrauch bei der Arbeit.'
  };

  const dinner = {
    'haehnchen-gemuese': {
      scale: 2,
      extras: [E.reis80, E.brot70, E.oil10],
      note: 'Dieselbe Pfanne, doppelte Fleisch- und Gemüsemenge. Dazu ein großer Teller Reis (80 g trocken) und 2 Scheiben Brot.'
    },
    'ofenlachs': {
      scale: 2,
      extras: [E.kart300, E.brot70, E.oil5],
      note: 'Doppelte Lachs- und Gemüsemenge, dazu 300 g Kartoffeln und 2 Scheiben Brot.'
    },
    'hack-spinat': {
      scale: 2.2,
      extras: [E.reis80, E.brot70, E.oil10],
      note: 'Etwas mehr als die doppelte Hackmenge (ca. 220 g), dazu Reis und Brot.'
    },
    'gefuellte-paprika': {
      scale: 2,
      extras: [E.kart250, E.brot70, E.oil5],
      note: '2 gefüllte Paprika, dazu 250 g Kartoffeln und Brot.'
    },
    'seelachs-gemuese': {
      scale: 2,
      extras: [E.reis80, E.brot70, E.oil10],
      note: 'Doppelte Fisch- und Gemüsemenge, dazu ein großer Teller Reis und Brot.'
    },
    'frikadellen': {
      scale: 2,
      extras: [E.kart300, E.brot70, E.oil5],
      note: 'Ca. 4 Frikadellen (280 g Hack), dazu 300 g Kartoffeln und Brot.'
    },
    'haehnchen-paprika': {
      scale: 2,
      extras: [E.reis80, E.brot70, E.oil10],
      note: 'Doppelte Fleisch- und Paprikamenge, dazu Reis und 2 Scheiben Brot.'
    },
    'rind-brokkoli': {
      scale: 2,
      extras: [E.reis80, E.brot70, E.oil10],
      note: 'Doppelte Fleisch- und Gemüsemenge, dazu Reis und Brot.'
    }
  };

  const lunch = {
    'thunfisch-salat': {
      scale: 2,
      extras: [E.brot80, E.oil5],
      note: 'Doppelte Menge, gut zum Mitnehmen. Dazu 2–3 Scheiben Brot.'
    },
    'haendl-salat': {
      scale: 2,
      extras: [E.brot80, E.kart200],
      note: 'Doppelte Salat- und Hähnchenmenge, dazu Brot und 200 g Kartoffeln. Gut zum Mitnehmen.'
    },
    'huehnersuppe': {
      scale: 2,
      extras: [E.reis70, E.brot70],
      note: 'Doppelte Suppe, mit 70 g Reis (trocken) darin gekocht und Brot dazu.'
    },
    'linsen-eintopf': {
      scale: 1.8,
      extras: [E.reis70, E.brot70],
      note: 'Größere Portion Eintopf, dazu Reis und Brot. Gut zum Mitnehmen.'
    },
    'haendl-zoodles': {
      scale: 2,
      extras: [E.reis80, E.brot50],
      note: 'Doppelte Hähnchenmenge, dazu Reis oder Nudeln (statt nur Zoodles) und Brot. Die Zucchini kann mit ins Gemüse.'
    },
    'hack-zucchini': {
      scale: 2,
      extras: [E.reis70, E.brot70],
      note: 'Doppelte Hackmenge, dazu Reis und Brot.'
    }
  };

  const snack = {
    'eier-paprika': {
      scale: 2,
      extras: [E.brot70],
      note: '4 Eier, mehr Paprika und 2 Scheiben Brot.'
    },
    'obst-teller': {
      scale: 2,
      extras: [E.skyr200, E.brot50],
      note: 'Etwas mehr Obst, dazu 200 g Skyr und Brot, damit es als Snack wirklich satt macht.'
    },
    'gemuese-eier-muffins': {
      scale: 1.5,
      extras: [E.brot50],
      note: 'Eineinhalbmal so viele Muffins (aus ca. 5 Eiern) und 1–2 Scheiben Brot dazu.'
    },
    'skyr-kraeuter': {
      scale: 1.7,
      extras: [E.brot70],
      note: 'Ca. 250 g Skyr mit mehr Gurke und 2 Scheiben Brot.'
    },
    'reiswaffel-pute': {
      scale: 2,
      extras: [E.brot70],
      note: 'Doppelte Menge Aufschnitt, dazu 2 Scheiben Brot (Reiswaffeln nach Wunsch).'
    },
    'skyr-beeren': {
      scale: 1.5,
      extras: [E.brot70],
      note: '300 g Skyr mit Beeren und 2 Scheiben Brot.'
    },
    'puten-paprika': {
      scale: 1.5,
      extras: [E.brot70],
      note: '150 g Putenbrust, mehr Gemüse und 2 Scheiben Brot.'
    },
    'beeren-protein-shake': {
      scale: 1,
      extras: [E.brot70, E.pute50],
      note: 'Den Shake wie angegeben, dazu Brot und Aufschnitt.'
    },
    'eiskaffee-shake': {
      scale: 1,
      extras: [E.brot70, E.pute50],
      note: 'Den Shake wie angegeben, dazu Brot und Aufschnitt.'
    }
  };

  /* Hähnchen-Gemüse ist Mittag und Abendessen: Abend-Variante ist die volle,
     Mittag im Plan nutzt dieselbe (er kann die große Portion mitnehmen). */
  const map = Object.assign({}, dinner, lunch, snack);

  (window.RECIPES || []).forEach(r => {
    if (r.cats && r.cats.includes('Frühstück')) {
      r.kami = Object.assign({ name: window.KAMI_BREAKFAST.name }, window.KAMI_BREAKFAST);
    } else if (map[r.id]) {
      r.kami = map[r.id];
    }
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

  window.kamiOf = function (r) {
    if (!r || !r.kami) return null;
    const k = r.kami;
    const ex = k.extras || [];
    if (k.fixed) {
      return {
        kcal: k.kcal,
        protein: k.protein,
        scale: k.scale || 1,
        extras: ex,
        note: k.note,
        fixed: true,
        name: k.name || 'Variante für Kami'
      };
    }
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
