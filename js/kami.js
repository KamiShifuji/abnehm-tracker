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
