/* Fester Wochenplan Mo–So (wiederholt sich jede Woche). IDs verweisen auf RECIPES.
   scale = Conny-Portion (Vielfaches der Rezeptmenge), sides = Beilagen (IDs aus RECIPES).
   Ziel pro Tag: ca. 1.200–1.300 kcal und ca. 110–130 g Eiweiß.
   Reihenfolge der Mahlzeiten = Uhrzeit. */
(function () {
  const F = r => ({ slot: 'fruehstueck', label: 'Frühstück', time: '9:00', sort: 1, recipe: r });
  const M = (r, scale, sides) => ({ slot: 'mittag', label: 'Mittag', time: 'ca. 12:30', sort: 2, recipe: r, scale, sides });
  const S1 = r => ({ slot: 'snack', label: 'Snack 1', time: 'ca. 15:00', sort: 3, recipe: r });
  const A = (r, scale, sides) => ({ slot: 'abend', label: 'Abendessen', time: '17:00', sort: 4, hint: 'Gemeinsames Abendessen: Conny ihre Portion, Kami die größere Variante (nur diese Mahlzeit).', recipe: r, scale, sides });
  const S2 = r => ({ slot: 'snack2', label: 'Snack 2', time: 'ca. 19:00', sort: 5, hint: 'Leicht, mindestens 2 Stunden vor dem Schlafengehen.', recipe: r });
  window.WEEK_PLAN = [
    { meals: [F('cremig-mandelmilch'), M('thunfisch-salat', 1, ['avocado-beilage']), S1('obst-teller'), A('haehnchen-gemuese', 1.5, ['avocado-beilage']), S2('reiswaffel-pute')] },
    { meals: [F('beeren-shake'), M('haehnchen-gemuese', 1, []), S1('eier-paprika'), A('ofenlachs', 1.5, ['reis-beilage']), S2('skyr-kraeuter')] },
    { meals: [F('sattmacher-skyr'), M('haendl-salat', 1, ['kartoffeln-beilage']), S1('gemuese-eier-muffins'), A('hack-spinat', 1, ['avocado-beilage']), S2('obst-teller')] },
    { meals: [F('mokka-style'), M('huehnersuppe', 1, []), S1('gemuese-eier-muffins'), A('gefuellte-paprika', 1.25, ['avocado-beilage']), S2('reiswaffel-pute')] },
    { meals: [F('schoko-erdnuss'), M('linsen-eintopf', 1.25, []), S1('skyr-beeren'), A('seelachs-gemuese', 1.25, ['reis-beilage', 'avocado-beilage']), S2('obst-teller')] },
    { meals: [F('bananen-shake'), M('haendl-zoodles', 1.25, []), S1('eier-paprika'), A('frikadellen', 1.25, ['obst-beilage']), S2('reiswaffel-pute')] },
    { meals: [F('gruener-shake'), M('hack-zucchini', 1.25, ['kartoffeln-beilage']), S1('eier-paprika'), A('haehnchen-paprika', 1, ['avocado-beilage']), S2('skyr-kraeuter')] }
  ];
  /* Ideale Essenszeiten, auch für die Rezeptkarten nach Kategorie. */
  window.MEAL_SCHEDULE = [
    { cats: ['Frühstück'], time: '9:00', text: 'Ideale Zeit: 9:00 (Frühstücks-Shake).' },
    { cats: ['Mittag'], time: 'ca. 12:30', text: 'Ideale Zeit: ca. 12:30.' },
    { cats: ['Snack'], time: 'ca. 15:00 oder 19:00', text: 'Snack 1 ca. 15:00, Snack 2 ca. 19:00 (leicht, mindestens 2 Stunden vor dem Schlafengehen).' },
    { cats: ['Abendessen'], time: '17:00', text: 'Ideale Zeit: 17:00, gemeinsam.' }
  ];
})();
