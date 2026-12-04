(function () {
  const A = App; A.nav('einstellungen');
  (function profileCard() {
    const me = A.profile(); if (!me) return;
    const seit = me.seit ? new Date(me.seit).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' }) : '';
    const card = document.createElement('div'); card.className = 'card'; card.id = 'profil';
    card.innerHTML = `<div class="profile-card">${A.avatarHtml(me)}<div><h2>${A.esc(me.name)} ${me.emoji}</h2><p class="small">Auf diesem Gerät angemeldet${seit ? ' seit ' + A.esc(seit) : ''}. Nach 7 Tagen ohne Nutzung wird die PIN wieder abgefragt.</p></div></div>
      <button type="button" class="sec" id="logout">Abmelden / Profil wechseln</button>`;
    const h1 = document.querySelector('main h1'); const sub = h1.nextElementSibling;
    (sub && sub.classList.contains('sub') ? sub : h1).after(card);
    card.querySelector('#logout').addEventListener('click', () => window.Profil.logout());
    /* Befehle per Sprache: nur in Kamis Profil */
    if (me.id === 'kami') {
      const bf = document.createElement('a'); bf.className = 'card bf-link'; bf.href = 'befehle.html'; bf.id = 'befehle-link';
      bf.innerHTML = '<span class="bf-link-ic" aria-hidden="true">🎙️</span><span><b>Befehle</b><small>Per Sprache sagen, was in der App passieren soll – z. B. Termin eintragen oder etwas auf die Einkaufsliste setzen.</small></span><span class="bf-link-go" aria-hidden="true">›</span>';
      card.after(bf);
    }
  })();
  const $ = id => document.getElementById(id);
  const msg = (t, c) => { $('msg').className = 'msg show ' + c; $('msg').textContent = t; };
  function status() { $('status').innerHTML = A.getToken() ? '<b>🔑 Token ist auf diesem Gerät gespeichert.</b> Du kannst unten testen oder ihn ersetzen.' : '<b>⚠️ Noch kein Token eingetragen.</b> Folge der Anleitung unten und füge den Token ein.'; }
  status();
  $('save').onclick = async () => {
    const t = $('tok').value.trim();
    if (!t && !A.getToken()) return msg('Bitte zuerst den Token einfügen.', 'err');
    if (t) { if (!/^(github_pat_|ghp_)/.test(t)) return msg('Das sieht nicht wie ein Token aus. Er beginnt mit „github_pat_“.', 'err'); A.setToken(t); $('tok').value = ''; }
    msg('Teste Verbindung …', 'info');
    try { const { data } = await A.load(); msg(`Verbunden ✓ ${data.entries.length} Einträge gefunden. Weiter zur Startseite …`, 'ok'); status(); setTimeout(() => location.href = 'index.html', 1500); }
    catch (e) { msg(e.message, 'err'); }
  };
  $('del').onclick = () => { if (confirm('Token wirklich von diesem Gerät löschen?')) { A.clearToken(); status(); msg('Token gelöscht.', 'ok'); } };
})();
