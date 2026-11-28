(function () {
  App.nav('rezepte');
  const cats = ['Alle', 'Frühstück', 'Mittag', 'Abendessen', 'Snack'];
  let cat = 'Alle', q = '';
  const chips = document.getElementById('chips');
  chips.innerHTML = cats.map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('');
  chips.onclick = e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; chips.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  document.getElementById('q').oninput = e => { q = e.target.value.toLowerCase(); draw(); };
  const esc = App.esc;
  function draw() {
    const list = RECIPES.filter(r => (cat === 'Alle' || r.cats.includes(cat)) && (!q || (r.name + ' ' + r.ing.map(i => i[0]).join(' ')).toLowerCase().includes(q)));
    const note = document.getElementById('breakfast-note');
    if (note) note.classList.toggle('hide', cat !== 'Frühstück');
    document.getElementById('count').textContent = list.length + ' Rezept' + (list.length === 1 ? '' : 'e');
    document.getElementById('list').innerHTML = list.map(r => `<div class="card rec"><h3>${esc(r.name)}</h3>
      <div class="meta"><span class="pill">⏱ ${r.time} Min.</span><span class="pill k">ca. ${r.kcal} kcal</span><span class="pill p">ca. ${r.protein} g Eiweiß</span>${r.iron ? '<span class="pill">🩸 eisenreich</span>' : ''}${r.cats.map(c => `<span class="pill">${c}</span>`).join('')}</div>
      <details><summary>Zutaten &amp; Zubereitung</summary>
      <b>Zutaten (1 Portion)</b><ul>${r.ing.map(i => `<li>${esc(i[1])} ${esc(i[0])}</li>`).join('')}</ul>
      <b>Zubereitung</b><ol>${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      ${r.partner ? `<p class="note">👫 <b>Für den Partner:</b> ${esc(r.partner)}</p>` : ''}
      ${r.note ? `<p class="note">💡 ${esc(r.note)}</p>` : ''}</details></div>`).join('') || '<div class="card">Nichts gefunden.</div>';
  }
  draw();
})();
