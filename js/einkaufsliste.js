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
  /* Privater Einkaufsstatus (was laut Kassenbon schon gekauft ist) – nur mit Token, aus dem Daten-Repo */
  let bought = [], extras = [], statusInfo = '';
  if (A.getToken()) {
    try {
      const stat = (await A.loadFile('einkauf_status.json')).data;
      const lst = stat && stat.listen ? stat.listen[data.stand] : null;
      if (lst) {
        const it = lst.items || {};
        data.stores.forEach(st => {
          st.items = st.items.flatMap(x => {
            const s = it[x.id];
            if (!s) return [x];
            if (s.status === 'teilweise' && s.gekauft_anzahl < x.anzahl) {
              bought.push({ item: x, s });
              return [Object.assign({}, x, { anzahl: x.anzahl - s.gekauft_anzahl, teil: true, hinweis: (s.notiz ? s.notiz + ' ' : '') + (x.hinweis || '') })];
            }
            bought.push({ item: x, s });
            return [];
          });
        });
        extras = lst.extras || [];
        statusInfo = 'ok';
      }
    } catch (e) { if (e.status !== 404) statusInfo = 'err'; }
  }
  const KEY = 'abnehm_einkauf_v1:' + data.stand;
  let checked = {};
  try { checked = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { checked = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(checked)); } catch (e) {} };
  const lineSum = it => it.anzahl * it.einzelpreis;
  const dmy = iso => { const [y, m, d] = iso.split('-'); return `${+d}.${+m}.${y}`; };
  sub.textContent = `Preise vom ${dmy(data.stand)} · Einkauf: ${data.einkauf}`;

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
            <span class="what"><b>${esc(it.name)}</b>${it.teil ? '<span class="tag-part">Rest</span>' : ''}<small>${qty}</small>${it.hinweis ? `<small class="hint">${esc(it.hinweis)}</small>` : ''}</span>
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
    const bw = data.budget_woche, bm = data.budget_monat;
    let budget = '';
    if (bw || bm) {
      const over = bw && grand > bw + 0.005;
      const pct = bw ? Math.min(100, grand / bw * 100) : 0;
      const delta = bw ? bw - grand : 0;
      const dtxt = over ? `${eur(Math.abs(delta))} über dem Wochenbudget` : `${eur(delta)} unter dem Wochenbudget`;
      const m4 = bm ? `4 Einkäufe wie diese Liste: ca. ${eur(grand * 4)} von ${eur(bm)}` : '';
      const m5 = bm ? `Bei 5 Einkäufen im Monat wären es ca. ${eur(grand * 5)} – dann Vorrat nutzen oder die Liste etwas kürzen.` : '';
      budget = `<div class="card ${over ? 'warn' : 'ok'} budget"><h2>Budget</h2>
        <p><b>${bought.length ? 'Rest der Liste' : 'Woche'}:</b> ${anyCa ? 'ca. ' : ''}${eur(grand)} von ${eur(bw)} · ${dtxt}</p>${bought.length ? '<p class="small" style="margin:0">Das schon Gekaufte ist hier nicht mehr drin – die echten Ausgaben stehen unter <a href="finanzen.html">Finanzen</a>.</p>' : ''}
        <div class="bar" aria-hidden="true"><div style="width:${pct.toFixed(1)}%"></div></div>
        ${m4 ? `<p class="small" style="margin:.6rem 0 0"><b>Monat:</b> Ziel ${eur(bm)}. ${m4}.</p>` : ''}
        ${m5 ? `<p class="small">${esc(m5)}</p>` : ''}</div>`;
    }
    const shops = { billa: 'Billa', hofer: 'Hofer', spar: 'Spar' };
    const lbl = { gekauft: '', teilweise: '<span class="tag-part">teilweise</span>', ersetzt: '<span class="tag-sub">ersetzt</span>' };
    const boughtHtml = bought.length ? `<details class="card tips bought-card"><summary>✅ Schon gekauft (${bought.length})</summary>
      <p class="small">Laut Kassenbon erledigt – steht oben nicht mehr bzw. nur noch der Rest. Genaue Preise siehe <a href="finanzen.html">Finanzen</a>.</p><ul class="plain">` +
      bought.map(({ item, s }) => `<li><b>${esc(item.name)}</b>${lbl[s.status] || ''}<br><span class="small">→ ${esc(s.artikel || '')} · ${esc(shops[s.laden] || s.laden || '')}${s.datum ? ', ' + dmy(s.datum) : ''}${s.notiz ? ' · ' + esc(s.notiz) : ''}</span></li>`).join('') + '</ul>' +
      (extras.length ? '<p class="small"><b>Zusätzlich gekauft (nicht auf der Liste):</b></p><ul class="plain">' + extras.map(x => `<li><span class="small">${esc(x.artikel)}${x.notiz ? ' · ' + esc(x.notiz) : ''}</span></li>`).join('') + '</ul>' : '') + '</details>' : '';
    const statusNote = statusInfo === 'err' ? '<p class="small hint0">Hinweis: Der Stand „schon gekauft“ konnte nicht geladen werden, darum steht hier die ganze Liste.</p>' : '';
    root.innerHTML = `${statusNote}<div class="card ok sumbox"><div><small>${bought.length ? 'Noch zu kaufen' : 'Gesamt'}${anyCa ? ' (ca.)' : ''}</small><b>${eur(grand)}</b></div><div><small>Wochenbudget</small><b>${bw ? eur(bw) : '–'}</b></div><div><small>Noch offen</small><b>${eur(left)}</b></div><div><small>Im Wagen</small><b>${allDone}/${allItems}</b></div></div>
      ${budget}<p class="small hint0">${esc(data.hinweis || '')}${data.einkauf_hinweis ? ' ' + esc(data.einkauf_hinweis) : ''}</p>${storeHtml}${boughtHtml}${opt}${need}
      <button class="sec" id="reset" type="button">Alle Häkchen zurücksetzen</button>${src}`;
    root.querySelectorAll('input[type=checkbox]').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) checked[cb.dataset.id] = true; else delete checked[cb.dataset.id];
      save(); const y = window.scrollY; render(); window.scrollTo(0, y);
    }));
    document.getElementById('reset').addEventListener('click', () => { if (confirm('Alle Häkchen entfernen?')) { checked = {}; save(); render(); } });
  }
  render();
})();
