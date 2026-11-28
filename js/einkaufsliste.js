/* Einkaufsliste: liest data/einkaufsliste.json (gleiche Datei nutzt post_shopping.py).
   Häkchen werden nur auf diesem Gerät gespeichert (localStorage), je Listen-Stand. */
(async function () {
  const A = App; A.nav('einkauf');
  const root = document.getElementById('root'), sub = document.getElementById('sub');
  const esc = A.esc;
  const eur = n => n.toFixed(2).replace('.', ',') + ' €';
  let data;
  try {
    const r = await fetch('data/einkaufsliste.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
  } catch (e) {
    sub.textContent = '';
    root.innerHTML = `<div class="card bad"><h2>Die Liste konnte nicht geladen werden</h2><p>${esc(e.message)}</p><button onclick="location.reload()">Nochmal versuchen</button></div>`;
    return;
  }
  const KEY = 'abnehm_einkauf_v1:' + data.stand;
  let checked = {};
  try { checked = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { checked = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(checked)); } catch (e) {} };
  const lineSum = it => it.anzahl * it.einzelpreis;
  const dmy = iso => { const [y, m, d] = iso.split('-'); return `${+d}.${+m}.${y}`; };
  sub.textContent = `Stand ${dmy(data.stand)} · Einkauf am ${data.einkauf}`;

  function render() {
    let allItems = 0, allDone = 0, grand = 0, left = 0, anyCa = false;
    const storeHtml = data.stores.map(st => {
      const groups = [];
      st.items.forEach(it => { let g = groups.find(x => x.name === it.gruppe); if (!g) groups.push(g = { name: it.gruppe, items: [] }); g.items.push(it); });
      const total = st.items.reduce((s, it) => s + lineSum(it), 0);
      const done = st.items.filter(it => checked[it.id]).length;
      const leftSt = st.items.reduce((s, it) => s + (checked[it.id] ? 0 : lineSum(it)), 0);
      allItems += st.items.length; allDone += done; grand += total; left += leftSt;
      if (st.items.some(it => it.ca)) anyCa = true;
      const rows = groups.map(g => {
        const gs = g.items.reduce((s, it) => s + lineSum(it), 0);
        return `<h3 class="grp">${esc(g.name)} <span>${eur(gs)}</span></h3><ul class="shop">` + g.items.map(it => {
          const on = !!checked[it.id];
          const qty = it.anzahl > 1 ? `${it.anzahl} × ${esc(it.menge)} à ${it.ca ? 'ca. ' : ''}${eur(it.einzelpreis)}` : esc(it.menge);
          return `<li class="${on ? 'done' : ''}"><label class="row"><input type="checkbox" data-id="${esc(it.id)}" ${on ? 'checked' : ''}>
            <span class="what"><b>${esc(it.name)}</b><small>${qty}</small>${it.hinweis ? `<small class="hint">${esc(it.hinweis)}</small>` : ''}</span>
            <span class="price">${it.ca ? '<i>ca.</i> ' : ''}${eur(lineSum(it))}</span></label></li>`;
        }).join('') + '</ul>';
      }).join('');
      return `<section class="card store"><div class="store-head"><h2>${esc(st.emoji || '')} ${esc(st.name)}</h2><span class="badge ${done === st.items.length ? 'ok' : 'grey'}">${done}/${st.items.length} im Wagen</span></div>
        ${st.begruendung ? `<p class="small">${esc(st.begruendung)}</p>` : ''}${rows}
        <div class="total"><span>Summe ${esc(st.name)}</span><b>${eur(total)}</b></div></section>`;
    }).join('');
    const opt = (data.optional || []).length ? `<section class="card"><h2>Optional (nur 1 Rezept)</h2><ul class="plain">` +
      data.optional.map(o => `<li><b>${esc(o.name)}</b> <span class="small">· ${o.ca ? 'ca. ' : ''}${eur(o.preis)} · ${esc(o.hinweis)}</span></li>`).join('') + '</ul><p class="small">Nicht in der Summe enthalten.</p></section>' : '';
    const need = (data.bei_bedarf || []).length ? `<section class="card"><h2>Bei Bedarf (Vorrat prüfen)</h2><p class="small">Gewürze und Öl sollten zuhause sein – nicht in der Summe enthalten:</p><p>${data.bei_bedarf.map(esc).join(' · ')}</p></section>` : '';
    const src = `<section class="card small"><b>Preise:</b> Stand ${dmy(data.stand)}. „ca.“ = geschätzt oder aus älteren Preisen (Hofer, Herbst 2025) hochgerechnet. Aktionen und Preise in der Filiale können abweichen.<br>
      <b>Quellen:</b> ${(data.quellen || []).map(esc).join('; ')}.</section>`;
    root.innerHTML = `<div class="card ok sumbox"><div><small>Gesamt${anyCa ? ' (ca.)' : ''}</small><b>${eur(grand)}</b></div><div><small>Noch offen</small><b>${eur(left)}</b></div><div><small>Im Wagen</small><b>${allDone}/${allItems}</b></div></div>
      <p class="small hint0">${esc(data.hinweis || '')}</p>${storeHtml}${opt}${need}
      <button class="sec" id="reset" type="button">Alle Häkchen zurücksetzen</button>${src}`;
    root.querySelectorAll('input[type=checkbox]').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) checked[cb.dataset.id] = true; else delete checked[cb.dataset.id];
      save(); const y = window.scrollY; render(); window.scrollTo(0, y);
    }));
    document.getElementById('reset').addEventListener('click', () => { if (confirm('Alle Häkchen entfernen?')) { checked = {}; save(); render(); } });
  }
  render();
})();
