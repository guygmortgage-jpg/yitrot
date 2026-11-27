(function () {
  var $ = function (id) { return document.getElementById(id); };
  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  var q = new URLSearchParams(location.search);
  if (q.get('k')) { store('hs-key', q.get('k')); history.replaceState(null, '', location.pathname); }
  var KEY = load('hs-key');
  if (!KEY) { $('nokey').hidden = false; return; }
  $('app').hidden = false;

  var base = location.href.replace(/[^/]*([?#].*)?$/, '');
  var typeName = { fee: 'ייעוץ וליווי פיננסי', family: 'ליווי כלכלי למשפחה' };

  /* price summary */
  function type() { return document.querySelector('input[name="type"]:checked').value; }
  function sum() {
    var f = +$('fee').value || 0, v = +$('vat').value || 0;
    $('sum').innerHTML = f ? 'בהסכם יופיע: <b>' + HS.money(f) + ' ₪ + מע״מ</b>' + ($('showTotal').checked ? ' (סה״כ <b>' + HS.money(f * (1 + v / 100)) + ' ₪</b> כולל מע״מ)' : '') +
      ' · מקדמה 50%: ' + HS.money(f / 2) + ' ₪ + מע״מ' : 'מקלידים שכר טרחה ורואים כאן איך זה ייראה בהסכם.';
  }
  ['fee', 'vat', 'showTotal'].forEach(function (id) { $(id).addEventListener('input', sum); });
  document.querySelectorAll('input[name="type"]').forEach(function (r) {
    r.addEventListener('change', function () { if (type() === 'family' && !$('fee').value) $('fee').value = 2900; sum(); });
  });
  sum();

  /* Guy's signature, kept on this device */
  var guyPad = HS.pad($('guyPad'));
  var guySig = '';
  function showSig() {
    $('guySaved').style.display = guySig ? 'block' : 'none';
    if (guySig) $('guySaved').src = guySig;
    $('guyPad').parentNode.style.display = guySig ? 'none' : '';
    $('sigBtns').style.display = guySig ? '' : 'none';
    $('saveSigWrap').style.display = guySig ? 'none' : '';
  }
  $('clearGuy').addEventListener('click', function () { guyPad.clear(); });
  $('guySaved').insertAdjacentHTML('afterend', '<p class="row-btns" id="sigBtns" style="justify-content:center;margin-top:6px"><button type="button" class="btn ghost small" id="resign">החלפת החתימה</button></p>' +
    '<p class="row-btns" id="saveSigWrap" style="justify-content:center;margin-top:10px"><button type="button" class="btn small" id="saveSig">שמירת החתימה הקבועה</button></p><p class="status" id="sigStatus"></p>');
  $('resign').addEventListener('click', function () { guySig = ''; guyPad.clear(); showSig(); });
  $('saveSig').addEventListener('click', function () {
    if (guyPad.empty() || guyPad.tooShort()) { $('sigStatus').textContent = 'חתמו קודם בתוך המסגרת.'; return; }
    var sig = guyPad.data();
    $('saveSig').disabled = true; $('sigStatus').textContent = 'שומר…';
    HS.call('hsSetSig', KEY, sig).then(function () { guySig = sig; showSig(); $('sigStatus').textContent = 'החתימה נשמרה. היא תיכנס לכל הסכם מעכשיו.'; })
      .catch(function () { $('sigStatus').textContent = 'לא הצלחתי לשמור. נסו שוב.'; })
      .then(function () { $('saveSig').disabled = false; });
  });
  HS.call('hsGetSig', KEY).then(function (s) { guySig = s || ''; showSig(); }).catch(function () { showSig(); });
  showSig();

  function setStatus(t, bad) { $('status').textContent = t; $('status').className = 'status' + (bad ? ' bad' : ''); }

  $('create').addEventListener('click', function () {
    var fee = +$('fee').value;
    if (!fee || fee < 100) { setStatus('חסר שכר טרחה.', true); $('fee').focus(); return; }
    if (!guySig) { setStatus('קודם שומרים את החתימה הקבועה שלך (סעיף 3).', true); return; }
    var deal = { type: type(), fee: fee, vat: +$('vat').value || 0, showTotal: $('showTotal').checked,
      notes: $('notes').value.trim(), hint: $('hint').value.trim() };
    $('create').disabled = true; setStatus('יוצר קישור…');
    HS.call('hsCreate', KEY, deal).then(function (id) {
      var url = base + '?d=' + id;
      $('link').textContent = url;
      $('open').href = url;
      var text = (deal.hint ? 'היי ' + deal.hint + ', ' : 'היי, ') + 'מצרף את ההסכם שלנו לחתימה דיגיטלית. ממלאים שם, ת״ז ונייד, קוראים וחותמים באצבע. זה לוקח 2 דקות:\n' + url;
      $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(text);
      $('out').hidden = false;
      setStatus('הקישור מוכן. אפשר לשלוח ללקוח.');
      list();
    }).catch(function (e) {
      setStatus(/key/.test(String(e)) ? 'הקוד האישי לא תקין. פתחו את הדף מהקישור האישי.' : 'לא הצלחתי ליצור קישור. נסו שוב.', true);
    }).then(function () { $('create').disabled = false; });
  });

  $('copy').addEventListener('click', function () {
    var t = $('link').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { $('copy').textContent = 'הועתק ✓'; },
      function () { getSelection().selectAllChildren($('link')); $('copy').textContent = 'סמנו והעתיקו'; });
    setTimeout(function () { $('copy').textContent = 'העתקת הקישור'; }, 2500);
  });

  function list() {
    HS.call('hsList', KEY).then(function (rows) {
      if (!rows.length) { $('list').textContent = 'עוד אין הסכמים.'; return; }
      $('list').innerHTML = '<table class="list"><tr><th>לקוח</th><th>הסכם</th><th>נוצר</th><th>מצב</th></tr>' + rows.map(function (r) {
        return '<tr><td>' + HS.esc(r.names || r.hint || '—') + '</td><td>' + (typeName[r.type] || '') + '<br><small>' + HS.money(r.fee) + ' ₪ + מע״מ</small></td><td>' + HS.esc(r.created) +
          '</td><td>' + (r.signed ? '<span class="tag ok">נחתם ' + HS.esc(r.signedAt) + '</span>' : '<span class="tag wait">ממתין</span><br><a href="' + base + '?d=' + r.id + '" target="_blank" rel="noopener">קישור</a>') + '</td></tr>';
      }).join('') + '</table>';
    }).catch(function () { $('list').textContent = 'לא הצלחתי לטעון את הרשימה.'; });
  }
  $('refresh').addEventListener('click', list);
  list();
})();
