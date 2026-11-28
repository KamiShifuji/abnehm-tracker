(function () {
  const A = App; A.nav('einstellungen');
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
