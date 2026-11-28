/* Fester Wochenplan Mo–So (wiederholt sich jede Woche). IDs verweisen auf RECIPES.
   scale = Conny-Portion (Vielfaches der Rezeptmenge), sides = Beilagen (IDs aus RECIPES).
   Ziel pro Tag: ca. 1.200–1.300 kcal und ca. 110–130 g Eiweiß. */
(function () {
  const F = r => ({ slot: 'fruehstueck', label: 'Frühstück', time: 'ca. 9:00', recipe: r });
  const M = (r, scale, sides) => ({ slot: 'mittag', label: 'Mittag', time: '', recipe: r, scale, sides });
  const A = (r, scale, sides) => ({ slot: 'abend', label: 'Abendessen', time: '17:00 (gemeinsam)', recipe: r, scale, sides });
  const S1 = r => ({ slot: 'snack', label: 'Snack 1', time: 'Nachmittag, fest geplant', recipe: r });
  const S2 = r => ({ slot: 'snack2', label: 'Snack 2', time: 'Abend, fest geplant', recipe: r });
  window.WEEK_PLAN = [
    { meals: [F('cremig-mandelmilch'), M('thunfisch-salat', 1, ['avocado-beilage']), A('haehnchen-gemuese', 1.5, ['avocado-beilage']), S1('obst-teller'), S2('reiswaffel-pute')] },
    { meals: [F('beeren-shake'), M('haehnchen-gemuese', 1, []), A('ofenlachs', 1.5, ['reis-beilage']), S1('eier-paprika'), S2('skyr-kraeuter')] },
    { meals: [F('sattmacher-skyr'), M('haendl-salat', 1, ['kartoffeln-beilage']), A('hack-spinat', 1, ['avocado-beilage']), S1('gemuese-eier-muffins'), S2('obst-teller')] },
    { meals: [F('mokka-style'), M('huehnersuppe', 1, []), A('gefuellte-paprika', 1.25, ['avocado-beilage']), S1('gemuese-eier-muffins'), S2('reiswaffel-pute')] },
    { meals: [F('schoko-erdnuss'), M('linsen-eintopf', 1.25, []), A('seelachs-gemuese', 1.25, ['reis-beilage', 'avocado-beilage']), S1('skyr-beeren'), S2('obst-teller')] },
    { meals: [F('bananen-shake'), M('garnelen-zoodles', 1.25, []), A('frikadellen', 1.25, ['obst-beilage']), S1('eier-paprika'), S2('reiswaffel-pute')] },
    { meals: [F('gruener-shake'), M('hack-zucchini', 1.25, ['kartoffeln-beilage']), A('haehnchen-paprika', 1, ['avocado-beilage']), S1('eier-paprika'), S2('skyr-kraeuter')] }
  ];
})();
