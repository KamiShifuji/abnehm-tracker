(async function () {
  const A = App; A.nav('heute');
  const root = document.getElementById('root');
  const journalP = A.loadJournal().catch(() => ({ data: A.emptyJournal() }));
  const data = await A.ensureData(root);
  const journal = (await journalP).data || A.emptyJournal();
  const demoMood = Panda.demoFromQuery();
  if (!data && !demoMood) return;
  const now = A.viennaNow();
  const q = new URLSearchParams(location.search);
  const S = A.CFG.slots;
  let sel = { date: q.get('date') || now.date, slot: q.get('slot') || A.defaultSlot(now) };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sel.date) || !S[sel.slot]) sel = { date: now.date, slot: A.defaultSlot(now) };
  let bouncePanda = false;

  function pandaHtml() {
    return Panda.render({ weightData: data, journal, now, demo: demoMood });
  }
  function mountPanda(wrap) {
    const card = wrap.querySelector('.panda-card');
    if (bouncePanda && card) card.dataset.bounce = '1';
    bouncePanda = false;
    Panda.bind(card);
  }

  function render() {
    if (demoMood) { const b = document.querySelector('.checkin-banner'); if (b) b.remove(); }
    if (!data) {
      root.innerHTML = pandaHtml();
      mountPanda(root);
      return;
    }
    const sum = A.summary(data);
    const t = s => A.find(data, now.date, s);
    const slotBox = s => {
      const e = t(s), due = A.isDue(now.date, s, now);
      return `<div class="slot ${e ? 'done' : due ? 'miss' : ''}">${S[s].label} · ${S[s].time}<b>${e ? A.fmt1(e.weight) + ' kg ✓' : due ? 'offen' : 'ab ' + S[s].time}</b></div>`;
    };
    const ws = A.weekStart(now.date);
    const rows = A.weekSlots(data, ws, now);
    let missing = 0;
    const cell = (r, s) => {
      const c = r.slots[s]; const link = `index.html?date=${r.date}&slot=${s}`;
      if (c.status === 'done') return `<a class="done" href="${link}">${A.fmt1(c.entry.weight)}</a>`;
      if (c.status === 'miss') { missing++; return `<a class="miss" href="${link}">fehlt</a>`; }
      return `<span class="c">–</span>`;
    };
    const grid = '<div class="wk">' + rows.map(r => `<div class="h">${A.wdShort(r.date)}</div>`).join('') +
      rows.map(r => cell(r, 'morgens')).join('') + rows.map(r => cell(r, 'abends')).join('') + '</div>';
    const prog = Math.max(0, Math.min(100, sum.lost / (sum.start.weight - sum.goal) * 100));
    root.innerHTML = `
    <div class="card"><h2>Gewicht eintragen</h2>
      <form id="f" novalidate>
        <label for="date">Datum</label><input type="date" id="date" value="${sel.date}" max="${now.date}" min="${data.start.date}">
        <label>Wann?</label>
        <div class="seg"><input type="radio" name="slot" id="s1" value="morgens" ${sel.slot === 'morgens' ? 'checked' : ''}><label for="s1">☀️ Morgens</label>
        <input type="radio" name="slot" id="s2" value="abends" ${sel.slot === 'abends' ? 'checked' : ''}><label for="s2">🌙 Abends</label></div>
        <label for="w">Gewicht in kg</label>
        <input type="text" id="w" class="big" inputmode="decimal" placeholder="000,0" autocomplete="off">
        <div id="hint" class="small"></div>
        <button type="submit" id="go">Speichern</button>
        <div id="msg" class="msg"></div>
      </form></div>
    <div class="card"><h2>Heute</h2><div class="slots">${slotBox('morgens')}${slotBox('abends')}</div></div>
    <div class="card card-week ${missing ? 'bad' : 'ok'}"><h2>Diese Woche ${missing ? '· ' + missing + ' fehlt' + (missing > 1 ? 'en' : '') : '· alles eingetragen 🎉'}</h2>
      <div style="margin-bottom:8px" class="small">Oben morgens, unten abends. Tippen zum Nachtragen oder Korrigieren.</div>${grid}</div>
    <div class="stats">
      <div class="stat"><small>Start</small><b>${A.fmt1(sum.start.weight)} kg</b></div>
      <div class="stat"><small>Aktuell</small><b>${A.fmt1(sum.cur)} kg</b></div>
      <div class="stat"><small>Geschafft</small><b class="${sum.lost > 0 ? 'down' : ''}">${A.fmt1(sum.lost)} kg</b></div>
      <div class="stat"><small>Noch bis ${A.fmt1(sum.goal)} kg</small><b>${A.fmt1(sum.toGo)} kg</b></div>
      <div class="stat wide"><small>Fortschritt zum Ziel</small><div class="bar"><div style="width:${prog}%"></div></div></div>
    </div>`;
    root.innerHTML = pandaHtml() + A.checkinProgressHtml(journal, now) + root.innerHTML;
    mountPanda(root);
    bind();
  }
  function bind() {
    const f = document.getElementById('f'), w = document.getElementById('w'), msg = document.getElementById('msg'), hint = document.getElementById('hint');
    const cur = () => ({ date: f.date.value, slot: f.slot.value });
    const refresh = () => {
      const c = cur(), e = A.find(data, c.date, c.slot);
      if (e) { w.value = A.fmt1(e.weight); hint.textContent = `Schon eingetragen (${A.fmt1(e.weight)} kg) – Speichern überschreibt den Wert.`; }
      else { w.value = ''; hint.textContent = ''; }
    };
    f.date.addEventListener('change', refresh); f.querySelectorAll('[name=slot]').forEach(r => r.addEventListener('change', refresh));
    refresh();
    const show = (t, cls) => { msg.className = 'msg show ' + cls; msg.textContent = t; };
    f.addEventListener('submit', async ev => {
      ev.preventDefault();
      const c = cur(), val = A.parseWeight(w.value);
      if (!c.date || c.date > now.date) return show('Bitte ein Datum bis heute wählen.', 'err');
      if (c.date < data.start.date) return show('Vor dem Start (' + A.dmy(data.start.date) + ') kann nichts eingetragen werden.', 'err');
      if (!(val >= 40 && val <= 300)) return show('Bitte ein Gewicht zwischen 40 und 300 kg eingeben, z. B. 121,4', 'err');
      const last = A.summary(data).cur;
      if (Math.abs(val - last) > 3 && !confirm(`Das sind ${A.fmt1(Math.abs(val - last))} kg Unterschied zum letzten Wert (${A.fmt1(last)} kg). Wirklich ${A.fmt1(val)} kg speichern?`)) return;
      const btn = document.getElementById('go'); btn.disabled = true; btn.textContent = 'Speichere …';
      try {
        const nd = await A.saveEntry(c.date, c.slot, val);
        Object.assign(data, nd);
        history.replaceState(null, '', 'index.html');
        sel = { date: now.date, slot: A.defaultSlot(now) };
        bouncePanda = true;
        render();
        const m = document.getElementById('msg'); m.className = 'msg show ok'; m.textContent = `Gespeichert: ${A.fmt1(val)} kg ✓ Super gemacht!`;
      } catch (e) { btn.disabled = false; btn.textContent = 'Speichern'; show(e.message, 'err'); }
    });
  }
  render();
})();
