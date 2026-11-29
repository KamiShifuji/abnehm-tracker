/* Essenszeiten und Slot-Meta. Der Wochenplan selbst liegt in data/wochenplan.json
   und wird von rezepte.js geladen (vom Generator build_week.py erzeugt).
   Tagesstruktur seit KW 49/2026: Shake plus + Hauptmahlzeit fix, zwei optionale Snacks. */
(function () {
  window.MEAL_SCHEDULE = [
    { cats: ['Frühstück'], time: 'ab 9:00', text: 'Shake plus ab 9:00 – darf bis Mittag nebenbei getrunken werden.' },
    { cats: ['Snack'], time: 'ca. 12–13 oder 20:00', text: 'Optionaler Mini-Snack ca. 12–13 Uhr oder Abend-Snack ca. 20:00 – nur wenn du magst.' },
    { cats: ['Abendessen'], time: '17:00', text: 'Hauptmahlzeit um 17:00, gemeinsam. Was nicht reinpasst: einpacken und um 20:00 essen.' },
    { cats: ['Mittag'], time: 'nach Lust', text: 'Gerade nicht im Wochenplan – zum Nachkochen, z. B. statt der Hauptmahlzeit.' }
  ];
  window.SLOT_META = {
    fruehstueck: { label: 'Shake plus', time: 'ab 9:00 (bis Mittag)', sort: 1 },
    zwischen: { label: 'Mini-Snack', time: 'ca. 12–13 Uhr', sort: 2, optional: true },
    abend: { label: 'Hauptmahlzeit', time: '17:00', sort: 3, hint: 'Gemeinsam mit Kami (er isst die größere Variante).' },
    spaet: { label: 'Abend-Snack / Teil 2', time: 'ca. 20:00', sort: 4, optional: true }
  };
})();
