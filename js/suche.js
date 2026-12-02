/* Suche: Apps, Rezepte, Einkaufsliste und (mit Token) Termine – alles im Browser. */
(async function () {
  const A = App; A.nav('suche');
  const root = document.getElementById('root'), q = document.getElementById('q');
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  const now = A.viennaNow();
  let shop = null, cal = null;
  fetch('data/einkaufsliste.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { shop = d; run(); }).catch(() => {});
  if (A.getToken()) Fam.loadCal().then(r => { cal = r.data; run(); }).catch(() => {});

  const hl = (txt, terms) => { let h = A.esc(txt); terms.forEach(t => { if (t.length < 2) return; const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'); h = h.replace(re, '<mark>$1</mark>'); }); return h; };
  function row(href, ic, color, title, sub, terms) {
    return `<a class="res" href="${href}"><span class="res-ic" style="--c:${color}">${typeof ic === 'string' && A.ICONS[ic] ? A.icon(ic) : ic}</span><span class="res-tx"><b>${hl(title, terms)}</b>${sub ? `<small>${A.esc(sub)}</small>` : ''}</span><span class="go" aria-hidden="true">›</span></a>`;
  }
  function run() {
    const raw = q.value.trim();
    const terms = norm(raw).split(/\s+/).filter(Boolean);
    const match = hay => terms.every(t => norm(hay).includes(t));
    if (!terms.length) {
      root.innerHTML = `<h2 class="res-h">Alle Apps</h2><div class="res-list">${A.sichtbareApps().map(a => row(a.href, a.icon, a.color, a.title, '', [])).join('')}</div>
        <p class="small res-hint">Tipp: Suche nach einem Rezept („Lachs“), einer Zutat, einem Artikel auf der Einkaufsliste oder einem Termin.</p>`;
      return;
    }
    const sec = [];
    const apps = A.sichtbareApps().filter(a => match(a.title + ' ' + a.label + ' ' + a.words));
    if (apps.length) sec.push(['Apps', apps.map(a => row(a.href, a.icon, a.color, a.title, '', terms))]);
    const recs = (window.RECIPES || []).filter(r => match(r.name + ' ' + (r.cats || []).join(' ') + ' ' + (r.ing || []).map(i => i[0]).join(' ')));
    if (recs.length) sec.push(['Rezepte', recs.slice(0, 25).map(r => {
      const ingHit = (r.ing || []).map(i => i[0]).find(i => terms.some(t => norm(i).includes(t)) && !terms.every(t => norm(r.name).includes(t)));
      return row('rezepte.html?rezept=' + encodeURIComponent(r.id), 'food', '#FF7A50', r.name, `${(r.cats || []).join(', ')} · ca. ${r.kcal} kcal · ${r.protein} g Eiweiß${ingHit ? ' · enthält ' + ingHit : ''}`, terms);
    })]);
    if (shop) {
      const items = [];
      shop.stores.forEach(st => st.items.forEach(it => { if (match(it.name + ' ' + it.gruppe + ' ' + st.name)) items.push(row('einkaufsliste.html', 'cart', '#FF9F0A', it.name, `${st.name} · ${it.gruppe} · ${it.anzahl > 1 ? it.anzahl + ' × ' : ''}${it.menge}`, terms)); }));
      if (items.length) sec.push(['Einkaufsliste', items]);
    }
    if (cal) {
      const occ = Fam.expand(cal.termine, now.date, A.addDays(now.date, 120));
      const seen = new Set(), hits = [];
      occ.forEach(o => { if (seen.has(o.t.id)) return; if (match(o.t.titel + ' ' + (o.t.ort || '') + ' ' + (o.t.notiz || '') + ' ' + (Fam.PEOPLE[o.t.wer] || {}).name)) { seen.add(o.t.id); hits.push(o); } });
      if (hits.length) sec.push(['Termine', hits.map(o => row('kalender.html?datum=' + o.date, 'calendar', (Fam.PEOPLE[o.t.wer] || Fam.PEOPLE.familie).color, o.t.titel, `${Fam.dayLabel(o.date, now.date)} · ${Fam.timeTxt(o.t)}${o.t.wiederholung ? ' · ' + Fam.repeatTxt(o.t.wiederholung) : ''}`, terms))]);
    }
    root.innerHTML = sec.length ? sec.map(([h, rows]) => `<h2 class="res-h">${h} <span>${rows.length}</span></h2><div class="res-list">${rows.join('')}</div>`).join('')
      : `<div class="card"><p>Nichts gefunden für „${A.esc(raw)}“.</p><p class="small">Gesucht wird in Apps, Rezepten (Name und Zutaten), der Einkaufsliste${A.getToken() ? ' und den Terminen' : ''}.</p></div>`;
  }
  const qs = new URLSearchParams(location.search).get('q');
  if (qs) q.value = qs;
  q.addEventListener('input', run);
  run();
  if (!qs && matchMedia('(min-width: 700px)').matches) q.focus();
})();
