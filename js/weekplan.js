/* Essenszeiten und Slot-Meta. Der Wochenplan selbst liegt in data/wochenplan.json
   und wird von rezepte.js geladen (vom Generator build_week.py erzeugt). */
(function () {
  window.MEAL_SCHEDULE = [
    { cats: ['Frühstück'], time: '9:00', text: 'Ideale Zeit: 9:00 (Frühstücks-Shake).' },
    { cats: ['Mittag'], time: 'ca. 12:30', text: 'Ideale Zeit: ca. 12:30.' },
    { cats: ['Snack'], time: 'ca. 15:00 oder 19:00', text: 'Snack 1 ca. 15:00, Snack 2 ca. 19:00 (leicht, mindestens 2 Stunden vor dem Schlafengehen).' },
    { cats: ['Abendessen'], time: '17:00', text: 'Ideale Zeit: 17:00, gemeinsam.' }
  ];
  window.SLOT_META = {
    fruehstueck: { label: 'Frühstück', time: '9:00', sort: 1 },
    mittag: { label: 'Mittag', time: 'ca. 12:30', sort: 2 },
    snack: { label: 'Snack 1', time: 'ca. 15:00', sort: 3 },
    abend: { label: 'Abendessen', time: '17:00', sort: 4, hint: 'Gemeinsames Abendessen: Conny ihre Portion, Kami die größere Variante (nur diese Mahlzeit).' },
    snack2: { label: 'Snack 2', time: 'ca. 19:00', sort: 5, hint: 'Leicht, mindestens 2 Stunden vor dem Schlafengehen.' }
  };
})();
