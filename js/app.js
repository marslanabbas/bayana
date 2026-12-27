/* Bayana UI. User text always goes in through textContent. */
(function () {
  'use strict';
  var C = window.BayanaCore;
  var KEY = 'bayana.v1', DEMO_KEY = 'bayana.demo', BACKUP_KEY = 'bayana.lastBackup';
  var WD = ['It', 'Pe', 'Ma', 'Bu', 'Ju', 'Jm', 'Ha'];
  var ST = { hold: ['Hold', 'hold'], confirmed: ['Pakki', 'conf'], done: ['Ho gaya', 'done'], cancelled: ['Cancel', 'cancel'] };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function h(tag, a, kids) {
    var el = document.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k === 'text') el.textContent = v; else if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var tt; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, 3000); }
  function oldCopy(text) { var ta = h('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(function () { oldCopy(text); });
    oldCopy(text); return Promise.resolve();
  }
  function openUrl(u) { var w = window.open(u, '_blank', 'noopener'); if (!w) location.href = u; }
  function sendWa(phone, text) { openUrl(C.waLink(phone, text)); if (!phone) toast('Number nahi hai: WhatsApp mein contact chunein.'); }
  function errs(map, e) { Object.keys(map).forEach(function (k) { $(map[k]).textContent = e[k] || ''; }); }
  function download(name, text, type) {
    var a = h('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function tag(st) { return h('span', { class: 'tag ' + ST[st][1], text: ST[st][0] }); }
  function shortMon(k) { return C.MONTHS[+k.slice(5, 7) - 1].slice(0, 3); }

  /* ---------- state ---------- */
  var state, today, view = { tab: 'cal', month: null, sel: null, filter: 'up', hmonth: null, vid: null, avMonth: null };
  function load() { try { state = C.cleanState(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { state = C.cleanState(null); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('Save nahi hua: phone ki storage full ho sakti hai.'); } }
  function isDemo() { return localStorage.getItem(DEMO_KEY) === '1'; }
  function hasSetup() { return !!state.venue.name; }
  function book(id) { return state.books.filter(function (b) { return b.id === id; })[0]; }
  function refreshToday() {
    var t = C.dateKey(new Date());
    if (t !== today) { today = t; view.month = C.ymOf(t); view.sel = t; view.hmonth = C.ymOf(t); }
  }

  /* ---------- routing ---------- */
  function show(id) {
    ['welcome', 'app', 'avail', 'badLink'].forEach(function (x) { $('#' + x).hidden = x !== id; });
    var owner = id === 'app';
    $('#top').hidden = !owner; $('#tabs').hidden = !owner;
    $('#demoBar').hidden = !owner || !isDemo();
  }
  function route() {
    $$('dialog[open]').forEach(function (d) { d.close(); });
    var code = C.parseHash(location.hash);
    if (code) return renderAvail(code);
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (!hasSetup()) { show('welcome'); document.title = 'Bayana — Free hall, marquee aur farmhouse booking diary'; return; }
    show('app'); document.title = 'Bayana — ' + state.venue.name;
    render();
  }

  /* ================= OWNER ================= */
  function render() {
    refreshToday();
    $('#venueName').textContent = state.venue.name + ' · booking diary';
    $$('.tab').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === view.tab)); });
    ['cal', 'books', 'hisaab'].forEach(function (t) { $('#tab-' + t).hidden = t !== view.tab; });
    if (view.tab === 'cal') renderCal(); else if (view.tab === 'books') renderBooks(); else renderHisaab();
    if ($('#dlgView').open) renderView();
  }

  /* ---------- calendar ---------- */
  function renderCal() {
    var ex = C.expiredHolds(state, today), w = $('#holdWarn');
    w.hidden = !ex.length; w.textContent = '';
    if (ex.length) {
      w.appendChild(h('span', { text: '⏰ ' + ex.length + ' hold ki muddat khatam: ' + ex.map(function (b) { return b.client; }).join(', ') + '. Pakki karein ya chhor dein.' }));
      w.appendChild(h('button', { type: 'button', class: 'btn sm ghost', text: 'Dekhein', onclick: function () { view.tab = 'books'; view.filter = 'hold'; render(); } }));
    }
    var up = C.upcoming(state, today), hero = $('#nextHero'); hero.textContent = '';
    if (up.length) {
      var n = up[0], d = C.parseDate(n.date), dd = C.daysBetween(today, n.date);
      hero.appendChild(h('div', { class: 'lbl', text: 'Agla event · ' + (dd === 0 ? 'aaj' : dd === 1 ? 'kal' : dd + ' din baad') + (up.length > 1 ? ' · kul ' + up.length + ' aane wale' : '') }));
      hero.appendChild(h('div', { class: 'next mt1' }, [
        h('div', { class: 'dt' }, [h('b', { text: String(d.getDate()) }), h('span', { text: shortMon(n.date) })]),
        h('div', { class: 'tx' }, [h('div', { class: 't', text: n.client + (n.event ? ' · ' + n.event : '') }),
          h('div', { class: 's', text: C.slotText(state.venue, n) + (n.guests ? ' · ' + n.guests + ' mehmaan' : '') }),
          h('div', { class: 's', text: C.due(n) > 0 ? 'Baqi ' + C.money(C.due(n)) + ' · wasool ' + C.money(C.paid(n)) : 'Poori payment ho gayi ✔' })])
      ]));
      hero.addEventListener('click', function () { openView(n.id); });
    } else {
      hero.appendChild(h('div', { class: 'lbl', text: 'Aane wale events' }));
      hero.appendChild(h('div', { class: 'big', text: '0' }));
      hero.appendChild(h('div', { class: 'sub', text: 'Calendar mein tareekh chunein aur "+ Booking" dabayein.' }));
    }
    var ym = view.month;
    $('#mTitle').textContent = C.monthLabel(ym);
    var mm = C.monthMarks(state, ym), taken = mm.reduce(function (s, x) { return s + (x.conf ? 1 : 0); }, 0);
    $('#mSub').textContent = taken + ' din mein booking · ' + C.money(C.monthSummary(state, ym).value);
    var cal = $('#mcal'); cal.textContent = '';
    WD.forEach(function (x) { cal.appendChild(h('div', { class: 'wd', text: x })); });
    for (var i = 0; i < C.parseDate(ym + '-01').getDay(); i++) cal.appendChild(h('div'));
    mm.forEach(function (m) {
      var bars = h('div', { class: 'bars cols-' + state.venue.slots.length }), cnt = 0;
      C.dayGrid(state, m.date).forEach(function (hh) { hh.slots.forEach(function (c) { if (cnt++ < 20) bars.appendChild(h('i', { class: c.booking ? (c.booking.status === 'hold' ? 'hold' : 'conf') : '' })); }); });
      var label = C.dayLabel(m.date) + ': ' + (m.conf ? m.conf + ' booked' : '') + (m.hold ? ' ' + m.hold + ' hold' : '') + (m.free ? ' ' + m.free + ' khaali' : '');
      cal.appendChild(h('button', { type: 'button', class: 'c' + (m.date < today ? ' past' : '') + (m.date === today ? ' today' : '') + (m.date === view.sel ? ' sel' : ''), 'aria-label': label,
        onclick: function () { view.sel = m.date; renderCal(); } }, [h('span', { class: 'dn', text: String(+m.date.slice(8)) }), bars]));
    });
    renderDay();
  }
  function renderDay() {
    var d = view.sel;
    $('#dpTitle').textContent = C.dayLabel(d, today);
    var list = $('#dpList'); list.textContent = '';
    var many = state.venue.halls.length > 1;
    C.dayGrid(state, d).forEach(function (hh) {
      if (many) list.appendChild(h('div', { class: 'hallname', text: hh.hall.name }));
      hh.slots.forEach(function (c) {
        var st = h('div', { class: 'st' }, [h('b', { text: c.slot.name }), h('span', { text: c.slot.time || (c.slot.full ? 'poora din' : '') })]);
        if (c.booking) {
          var b = c.booking;
          list.appendChild(h('div', { class: 'slotcard booked', role: 'button', tabindex: '0', onclick: function () { openView(b.id); }, onkeydown: function (e) { if (e.key === 'Enter') openView(b.id); } }, [st,
            h('div', { class: 'body' }, [h('div', { class: 'nm', text: b.client + (b.event ? ' · ' + b.event : '') }),
              h('div', { class: 'meta' }, [tag(b.status), b.guests ? h('span', { text: b.guests + ' mehmaan' }) : null,
                C.due(b) > 0 ? h('span', { class: 'tag cancel', text: 'baqi ' + C.money(C.due(b)) }) : h('span', { class: 'tag conf', text: 'paid ✔' })])]),
            h('div', { class: 'amt' }, [h('b', { class: 'num', text: C.money(C.total(b)) })])]));
        } else {
          list.appendChild(h('div', { class: 'slotcard free' }, [st, h('div', { class: 'body', text: d < today ? 'Khaali tha' : 'Khaali' }),
            d < today ? null : h('button', { type: 'button', class: 'btn ghost sm', text: 'Book karein', onclick: function () { openBook(null, { date: d, slot: c.slot.id, hall: hh.hall.id }); } })]));
        }
      });
    });
  }
  function availUrl() { return C.availLink(state, today, location.origin + location.pathname); }

  /* ---------- bookings list ---------- */
  var FILTERS = [['up', 'Aane wale'], ['hold', 'Hold'], ['due', 'Baqi raqam'], ['past', 'Purane'], ['cancelled', 'Cancel']];
  function filtered(f) {
    return state.books.filter(function (b) {
      if (f === 'up') return b.date >= today && (b.status === 'confirmed' || b.status === 'hold');
      if (f === 'hold') return b.status === 'hold';
      if (f === 'due') return (b.status === 'confirmed' || b.status === 'done') && C.due(b) > 0;
      if (f === 'past') return b.status !== 'cancelled' && (b.date < today || b.status === 'done');
      return b.status === 'cancelled';
    });
  }
  function renderBooks() {
    var fb = $('#filters'); fb.textContent = '';
    FILTERS.forEach(function (f) {
      fb.appendChild(h('button', { type: 'button', 'aria-pressed': String(view.filter === f[0]), onclick: function () { view.filter = f[0]; renderBooks(); } }, [f[1], h('span', { class: 'n', text: String(filtered(f[0]).length) })]));
    });
    var q = $('#bookSearch').value.trim().toLowerCase();
    var rows = filtered(view.filter).filter(function (b) { return !q || (b.client + ' ' + b.event + ' ' + b.phone + ' ' + b.note).toLowerCase().indexOf(q) >= 0; });
    rows = rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (view.filter === 'past') rows.reverse();
    var list = $('#bookList'); list.textContent = '';
    if (!rows.length) {
      list.appendChild(h('div', { class: 'card empty' }, [h('b', { text: state.books.length ? 'Yahan koi booking nahi' : 'Abhi koi booking nahi' }),
        h('p', { class: 'small', text: state.books.length ? 'Doosra filter dekhein.' : '"+ Booking" se pehli booking likhein.' })]));
      return;
    }
    var box = h('div', { class: 'list' });
    rows.forEach(function (b) { box.appendChild(bookRow(b)); });
    list.appendChild(box);
  }
  function bookRow(b, extra) {
    var d = C.due(b);
    return h('div', { class: 'item click bcard', role: 'button', tabindex: '0', onclick: function (e) { if (e.target.closest('.btn')) return; openView(b.id); }, onkeydown: function (e) { if (e.key === 'Enter') openView(b.id); } }, [
      h('div', { class: 'when' }, [h('b', { text: String(+b.date.slice(8)) }), h('span', { text: shortMon(b.date) })]),
      h('div', { class: 'who' }, [h('div', { class: 'nm', text: b.client + (b.event ? ' · ' + b.event : '') }),
        h('div', { class: 'meta' }, [h('span', { text: C.DAYS[C.parseDate(b.date).getDay()] + ' · ' + C.slotText(state.venue, b) }), tag(b.status)]), extra || null]),
      h('div', { class: 'amt' }, [h('b', { class: d > 0 ? 'due' : 'adv', text: d > 0 ? C.money(d) : 'Paid ✔' }), h('span', { text: d > 0 ? 'baqi' : C.money(C.total(b)) })])
    ]);
  }

  /* ---------- hisaab ---------- */
  function renderHisaab() {
    var ym = view.hmonth, s = C.monthSummary(state, ym);
    $('#hTitle').textContent = C.monthLabel(ym);
    var st = $('#hStats'); st.textContent = '';
    [['Bookings', String(s.count) + (s.holds ? ' (+' + s.holds + ' hold)' : ''), ''], ['Kul raqam', C.money(s.value), ''], ['Baqi', C.money(s.due), 'red']].forEach(function (x) {
      st.appendChild(h('div', { class: 'stat ' + x[2] }, [h('div', { class: 'l', text: x[0] }), h('div', { class: 'v', text: x[1] })]));
    });
    $('#hCash').textContent = 'Is mahine haath mein aaya (payment ki tareekh se): ' + C.money(C.cashIn(state, ym)) + ' · in events ka wasool: ' + C.money(s.paid);
    var dl = C.duesList(state, today), list = $('#dueList'); list.textContent = '';
    $('#hDueTot').textContent = C.money(dl.reduce(function (t, b) { return t + C.due(b); }, 0));
    if (!dl.length) { list.appendChild(h('div', { class: 'card empty' }, [h('b', { text: 'Kisi ki raqam baqi nahi ✔' })])); return; }
    var box = h('div', { class: 'list' });
    dl.forEach(function (b) {
      box.appendChild(bookRow(b, h('div', { class: 'row mt1' }, [
        h('button', { type: 'button', class: 'btn ghost sm', text: 'Payment', onclick: function () { openPay(b.id); } }),
        h('button', { type: 'button', class: 'btn wa sm', 'aria-label': b.client + ' ko WhatsApp par yaad dilayein', text: 'Yaad', onclick: function () { sendWa(b.phone, C.dueReminderText(state.venue, b, today)); } })
      ])));
    });
    list.appendChild(box);
  }

  /* ---------- booking form ---------- */
  var editId = null, evSel = '';
  var bookErr = { client: '#eBClient', phone: '#eBPhone', date: '#eBDate', slot: '#eBSlot', hall: '#eBHall', guests: '#eBGuests', rent: '#eBRent', perHead: '#eBPerHead', discount: '#eBDiscount', holdTill: '#eBHoldTill', clash: '#eClash' };
  function fillSelect(sel, items, val) {
    sel.textContent = '';
    items.forEach(function (it) { sel.appendChild(h('option', { value: it[0], text: it[1] })); });
    sel.value = val;
  }
  function openBook(id, pre) {
    editId = id; var b = id ? book(id) : null; pre = pre || {};
    var v = state.venue;
    $('#bookT').textContent = b ? 'Booking badlein' : 'Nayi booking';
    $('#bDate').value = b ? b.date : (pre.date || (view.sel >= today ? view.sel : today));
    fillSelect($('#bSlot'), v.slots.map(function (s) { return [s.id, s.name + (s.time ? ' (' + s.time + ')' : '')]; }), b ? b.slot : (pre.slot || v.slots[v.slots.length > 1 ? 1 : 0].id));
    fillSelect($('#bHall'), v.halls.map(function (x) { return [x.id, x.name]; }), b ? b.hall : (pre.hall || v.halls[0].id));
    $('#hallField').hidden = v.halls.length < 2;
    $('#bClient').value = b ? b.client : ''; $('#bPhone').value = b && b.phone ? C.prettyPhone(b.phone) : '';
    evSel = b ? b.event : '';
    var ev = $('#bEvents'); ev.textContent = '';
    C.EVENTS.forEach(function (e) { ev.appendChild(h('button', { type: 'button', 'aria-pressed': String(evSel === e), text: e, onclick: function () { evSel = evSel === e ? '' : e; $$('#bEvents button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.textContent === evSel)); }); } })); });
    $('#bGuests').value = b && b.guests ? b.guests : '';
    $('#bRent').value = b ? (b.rent || '') : (v.rent || '');
    fillSelect($('#bMenu'), [['', v.menus.length ? 'Menu nahi / khud likhein' : 'Koi menu nahi (Settings mein)']].concat(v.menus.map(function (m, i) { return [String(i), m.name + ' · ' + C.money(m.perHead)]; })), '');
    if (b && b.menu) { var mi = v.menus.map(function (m) { return m.name; }).indexOf(b.menu); if (mi >= 0) $('#bMenu').value = String(mi); }
    $('#bPerHead').value = b && b.perHead ? b.perHead : '';
    $('#extraRows').textContent = ''; (b ? b.extras : []).forEach(function (x) { addExtraRow(x.name, x.amt); });
    $('#bDiscount').value = b && b.discount ? b.discount : '';
    $$('input[name=bstatus]').forEach(function (r) { r.checked = r.value === (b ? (b.status === 'hold' ? 'hold' : 'confirmed') : 'confirmed'); });
    $('#bHoldTill').value = b && b.holdTill ? b.holdTill : '';
    $('#bNote').value = b ? b.note : '';
    $('#bFirstPay').value = ''; $('#firstPayField').hidden = !!b;
    errs(bookErr, {});
    holdUi(); liveBook();
    $('#dlgBook').showModal();
  }
  function addExtraRow(name, amt) {
    var row = h('div', { class: 'extra' }, [h('input', { class: 'xn', maxlength: '30', placeholder: 'Decor', 'aria-label': 'Extra ka naam' }), h('input', { class: 'xa', inputmode: 'numeric', placeholder: 'Rs', 'aria-label': 'Extra ki raqam' }),
      h('button', { type: 'button', 'aria-label': 'Extra hatayein', text: '✕', onclick: function () { row.remove(); liveBook(); } })]);
    $('.xn', row).value = name || ''; $('.xa', row).value = amt || '';
    $('#extraRows').appendChild(row);
  }
  function holdUi() {
    var hold = $('input[name=bstatus]:checked').value === 'hold';
    $('#holdField').hidden = !hold;
    if (hold && !$('#bHoldTill').value) { var d = C.addDays(today, 3), ev = $('#bDate').value; $('#bHoldTill').value = ev && ev < d ? ev : d; }
  }
  function formBooking() {
    var old = editId ? book(editId) : null;
    return { id: old ? old.id : '', client: $('#bClient').value, phone: $('#bPhone').value, date: $('#bDate').value, slot: $('#bSlot').value, hall: $('#bHall').value,
      event: evSel, guests: $('#bGuests').value, rent: $('#bRent').value, perHead: $('#bPerHead').value, discount: $('#bDiscount').value,
      menu: $('#bMenu').value === '' ? '' : state.venue.menus[+$('#bMenu').value].name,
      extras: $$('#extraRows .extra').map(function (r) { return { name: $('.xn', r).value, amt: $('.xa', r).value }; }),
      status: $('input[name=bstatus]:checked').value, holdTill: $('input[name=bstatus]:checked').value === 'hold' ? $('#bHoldTill').value : '',
      note: $('#bNote').value, pays: old ? old.pays : [] };
  }
  function liveBook() {
    var raw = formBooking(), b = C.cleanBooking(raw), box = $('#bTotal'); box.textContent = '';
    var rows = [];
    if (b.rent) rows.push(['Kiraya', C.money(b.rent)]);
    if (b.guests && b.perHead) rows.push(['Khana ' + b.guests + ' × ' + C.money(b.perHead), C.money(b.guests * b.perHead)]);
    b.extras.forEach(function (x) { rows.push([x.name, C.money(x.amt)]); });
    if (b.discount) rows.push(['Discount', '−' + C.money(b.discount)]);
    rows.forEach(function (r) { box.appendChild(h('div', {}, [h('span', { text: r[0] }), h('span', { text: r[1] })])); });
    box.appendChild(h('div', { class: 't' }, [h('span', { text: 'Kul' }), h('span', { text: C.money(C.total(b)) })]));
    if (editId) box.appendChild(h('div', {}, [h('span', { text: 'Wasool / baqi' }), h('span', { text: C.money(C.paid(b)) + ' / ' + C.money(C.due(b)) })]));
    var c = b.date && b.slot && b.hall ? C.clashes(state, b) : [];
    $('#eClash').textContent = c.length && (b.status === 'hold' || b.status === 'confirmed') ? '⚠ Yeh time pehle se ' + c[0].client + ' ke naam ' + (c[0].status === 'hold' ? 'hold' : 'book') + ' hai. Doosra time ya hall chunein.' : '';
  }
  function saveBook(ev) {
    ev.preventDefault();
    var raw = formBooking(), v = C.validateBooking(state, raw);
    errs(bookErr, v.errors);
    if (!v.ok) {
      var f = Object.keys(v.errors)[0];
      var fid = { client: '#bClient', phone: '#bPhone', date: '#bDate', slot: '#bSlot', hall: '#bHall', guests: '#bGuests', rent: '#bRent', perHead: '#bPerHead', discount: '#bDiscount', holdTill: '#bHoldTill', clash: '#bDate' }[f];
      $(fid).focus(); if (f === 'clash') $('#eClash').scrollIntoView({ block: 'nearest' });
      return;
    }
    var old = editId ? book(editId) : null, b = C.cleanBooking(raw);
    if (old) { b.id = old.id; if (old.status === 'done' && b.status === 'confirmed') b.status = 'done'; state.books[state.books.indexOf(old)] = b; }
    else {
      var fp = C.num($('#bFirstPay').value);
      if (fp > 0) b.pays.push(C.cleanPay({ date: today, amt: fp, note: 'bayana' }));
      state.books.push(b);
    }
    save(); $('#dlgBook').close();
    view.sel = b.date; view.month = C.ymOf(b.date);
    toast(old ? 'Booking save ho gayi.' : 'Booking ho gayi: ' + C.dayLabel(b.date) + ', ' + C.slotText(state.venue, b) + '.');
    render();
    if (!old) openView(b.id);
  }

  /* ---------- booking detail ---------- */
  function openView(id) { view.vid = id; renderView(); if (!$('#dlgView').open) $('#dlgView').showModal(); }
  function renderView() {
    var b = book(view.vid); if (!b) { $('#dlgView').close(); return; }
    $('#viewT').textContent = b.client + (b.event ? ' · ' + b.event : '');
    $('#vMeta').textContent = [C.longDate(b.date), C.slotText(state.venue, b), b.guests ? b.guests + ' mehmaan' : '', b.phone ? C.prettyPhone(b.phone) : 'WhatsApp number nahi',
      ST[b.status][0] + (b.status === 'hold' && b.holdTill ? ' (' + C.dayLabel(b.holdTill) + ' tak)' : ''), b.note].filter(Boolean).join(' · ');
    var rows = [];
    if (b.rent) rows.push(['Kiraya', C.money(b.rent)]);
    if (b.guests && b.perHead) rows.push([(b.menu || 'Khana') + ': ' + b.guests + ' × ' + C.money(b.perHead), C.money(b.guests * b.perHead)]);
    b.extras.forEach(function (x) { rows.push([x.name, C.money(x.amt)]); });
    if (b.discount) rows.push(['Discount', '−' + C.money(b.discount)]);
    rows.push(['Kul', C.money(C.total(b)), 'tot']);
    rows.push(['Wasool', C.money(C.paid(b))]);
    var d = C.due(b);
    rows.push([d > 0 ? 'Baqi' : d < 0 ? 'Zyada wasool' : 'Poori payment ✔', C.money(Math.abs(d)), 'tot ' + (d > 0 ? 'due' : 'adv')]);
    var sum = $('#vSum'); sum.textContent = '';
    rows.forEach(function (r) { sum.appendChild(h('div', { class: r[2] || '' }, [h('span', { text: r[0] }), h('span', { text: r[1] })])); });
    var pays = $('#vPays'); pays.textContent = '';
    if (b.pays.length) {
      pays.appendChild(h('div', { class: 'sec-t', text: 'Payments' }));
      b.pays.slice().sort(function (x, y) { return x.date < y.date ? -1 : 1; }).forEach(function (p) {
        pays.appendChild(h('div', { class: 'pay' }, [h('span', { text: C.dayLabel(p.date) + (p.note ? ' · ' + p.note : '') }),
          h('span', { class: 'row' }, [h('b', { class: 'num', text: C.money(p.amt) }), h('button', { type: 'button', class: 'linkish', text: 'Hatayein', onclick: function () {
            if (!confirm(C.money(p.amt) + ' ki payment hata dein?')) return;
            b.pays = b.pays.filter(function (x) { return x.id !== p.id; }); save(); render(); toast('Payment hata di.');
          } })])]));
      });
    }
    var st = $('#vStatus'); st.textContent = '';
    function sbtn(label, cls, fn) { st.appendChild(h('button', { type: 'button', class: 'btn sm ' + cls, text: label, onclick: fn })); }
    if (b.status === 'hold') sbtn('Pakki karein', '', function () { setStatus(b, 'confirmed'); });
    if (b.status === 'confirmed' && b.date <= today) sbtn('Event ho gaya', 'ghost', function () { setStatus(b, 'done'); });
    if (d > 0 && (b.status === 'confirmed' || b.status === 'done')) sbtn('Baqi yaad dilayein', 'ghost', function () { sendWa(b.phone, C.dueReminderText(state.venue, b, today)); });
    if (b.status !== 'cancelled' && b.status !== 'done') sbtn('Quote', 'ghost', function () { sendWa(b.phone, C.quoteText(state.venue, b)); });
    if (b.status === 'hold' || b.status === 'confirmed') sbtn(b.status === 'hold' ? 'Hold chhor dein' : 'Cancel', 'danger', function () {
      if (!confirm(b.client + ' ki booking cancel karein? Date khaali ho jayegi.' + (C.paid(b) ? ' (' + C.money(C.paid(b)) + ' wasool hai: wapsi ka faisla aap ka.)' : ''))) return;
      setStatus(b, 'cancelled');
    });
    if (b.status === 'cancelled') sbtn('Wapas laayein', 'ghost', function () {
      var c = C.clashes(state, Object.assign({}, b, { status: 'confirmed' }));
      if (c.length) { toast('Ab yeh time ' + c[0].client + ' ke paas hai.'); return; }
      setStatus(b, 'confirmed');
    });
    sbtn('Delete', 'danger', function () {
      if (!confirm('Yeh booking aur us ki payments hamesha ke liye mita dein? Yeh wapas nahi aayegi.')) return;
      state.books = state.books.filter(function (x) { return x.id !== b.id; }); save(); $('#dlgView').close(); render(); toast('Booking mita di.');
    });
    $('#vSend').textContent = b.pays.length ? 'Receipt WhatsApp' : 'Quote WhatsApp';
  }
  function setStatus(b, s) { b.status = s; if (s !== 'hold') b.holdTill = ''; save(); render(); toast('Status: ' + ST[s][0]); }

  /* ---------- payments ---------- */
  var payId = null;
  function openPay(id) {
    payId = id; var b = book(id), d = C.due(b);
    $('#payInfo').textContent = b.client + ' · ' + C.dayLabel(b.date) + ': ' + (d > 0 ? C.money(d) + ' baqi hai' : 'koi baqi nahi');
    $('#pAmt').value = d > 0 ? d : ''; $('#pDate').value = today; $('#pNote').value = '';
    errs({ amt: '#ePAmt', date: '#ePDate' }, {});
    $('#dlgPay').showModal(); setTimeout(function () { $('#pAmt').select(); }, 50);
  }
  function savePay(ev) {
    ev.preventDefault();
    var a = C.num($('#pAmt').value), e = {};
    if (isNaN(a) || a <= 0) e.amt = 'Raqam Rs mein likhein.';
    if (!C.parseDate($('#pDate').value)) e.date = 'Tareekh chunein.';
    errs({ amt: '#ePAmt', date: '#ePDate' }, e);
    if (Object.keys(e).length) return;
    var b = book(payId), p = C.cleanPay({ date: $('#pDate').value, amt: a, note: $('#pNote').value });
    b.pays.push(p); save(); $('#dlgPay').close(); render();
    toast(C.money(a) + ' wasool. ' + (C.due(b) > 0 ? 'Baqi ' + C.money(C.due(b)) : 'Poori payment ✔'));
    sendWa(b.phone, C.receiptText(state.venue, b, p));
  }

  /* ---------- settings ---------- */
  var firstSetup = false, draft = null;
  function openSettings(kind) {
    firstSetup = !hasSetup();
    var v = state.venue;
    draft = JSON.parse(JSON.stringify(v));
    if (firstSetup) {
      draft.kind = kind || 'marquee';
      if (draft.kind === 'farmhouse') { draft.halls = [{ id: 'h1', name: 'Farmhouse' }]; draft.slots = [{ id: 's1', name: 'Din', time: '10–6', full: false }, { id: 's2', name: 'Raat', time: '8–6', full: false }, { id: 's3', name: '24 ghante', time: '', full: true }]; draft.rent = 30000; }
      else { draft.halls = [{ id: 'h1', name: 'Main Hall' }]; draft.slots = [{ id: 's1', name: 'Lunch', time: '12–4', full: false }, { id: 's2', name: 'Dinner', time: '7–11', full: false }]; draft.rent = 50000; draft.menus = [{ name: 'Menu A', perHead: 1500 }]; }
    }
    $$('input[name=kind]').forEach(function (r) { r.checked = r.value === (draft.kind === 'farmhouse' ? 'farmhouse' : 'marquee'); });
    $('#vName').value = v.name; $('#vPhone').value = v.phone ? C.prettyPhone(v.phone) : ''; $('#vRent').value = draft.rent || '';
    $('#vName').placeholder = draft.kind === 'farmhouse' ? 'Green Valley Farmhouse' : 'Royal Marquee';
    $('#setT').textContent = firstSetup ? 'Apni venue banayein' : 'Venue ki settings';
    $('#setMore').hidden = firstSetup;
    var lb = localStorage.getItem(BACKUP_KEY);
    $('#backupInfo').textContent = 'Data sirf is phone ke browser mein hai. Hafte mein ek baar backup download kar lein. ' + (lb ? 'Aakhri backup: ' + C.dayLabel(lb) + '.' : 'Abhi tak koi backup nahi liya.');
    errs({ name: '#eVName', phone: '#eVPhone', rent: '#eVRent' }, {});
    drawRows();
    $('#dlgSet').showModal();
  }
  function used(field, id) { return state.books.some(function (b) { return b[field] === id && b.status !== 'cancelled'; }); }
  function drawRows() {
    var hr = $('#hallRows'); hr.textContent = '';
    draft.halls.forEach(function (x, i) {
      var inp = h('input', { maxlength: '30', 'aria-label': 'Hall ka naam', value: x.name, oninput: function () { x.name = this.value; } });
      hr.appendChild(h('div', { class: 'erow two' }, [inp, h('button', { type: 'button', class: 'x', 'aria-label': 'Hall hatayein', text: '✕', onclick: function () {
        if (draft.halls.length < 2) { toast('Kam se kam ek hall zaroori hai.'); return; }
        if (used('hall', x.id)) { toast(x.name + ' mein bookings hain: pehle unhein badlein.'); return; }
        draft.halls.splice(i, 1); drawRows(); } })]));
    });
    $('#addHall').hidden = draft.halls.length >= C.MAX_HALLS;
    var sr = $('#slotRows'); sr.textContent = '';
    draft.slots.forEach(function (x, i) {
      var full = h('input', { type: 'checkbox', onchange: function () { x.full = this.checked; } }); full.checked = x.full;
      sr.appendChild(h('div', { class: 'erow' }, [h('input', { maxlength: '20', 'aria-label': 'Slot ka naam', value: x.name, oninput: function () { x.name = this.value; } }),
        h('input', { maxlength: '20', 'aria-label': 'Slot ka time', placeholder: '7–11', value: x.time, oninput: function () { x.time = this.value; } }),
        h('span', { class: 'row' }, [h('label', {}, [full, 'Poora din']), h('button', { type: 'button', class: 'x', 'aria-label': 'Slot hatayein', text: '✕', onclick: function () {
          if (draft.slots.length < 2) { toast('Kam se kam ek slot zaroori hai.'); return; }
          if (used('slot', x.id)) { toast(x.name + ' mein bookings hain: pehle unhein badlein.'); return; }
          draft.slots.splice(i, 1); drawRows(); } })])]));
    });
    $('#addSlot').hidden = draft.slots.length >= C.MAX_SLOTS;
    var mr = $('#menuRows'); mr.textContent = '';
    draft.menus.forEach(function (x, i) {
      mr.appendChild(h('div', { class: 'erow' }, [h('input', { maxlength: '30', 'aria-label': 'Menu ka naam', value: x.name, oninput: function () { x.name = this.value; } }),
        h('input', { inputmode: 'numeric', 'aria-label': 'Per head Rs', placeholder: 'Rs per head', value: x.perHead || '', oninput: function () { x.perHead = this.value; } }),
        h('button', { type: 'button', class: 'x', 'aria-label': 'Menu hatayein', text: '✕', onclick: function () { draft.menus.splice(i, 1); drawRows(); } })]));
    });
  }
  function saveSettings(ev) {
    ev.preventDefault();
    var raw = { name: $('#vName').value, phone: $('#vPhone').value, rent: $('#vRent').value };
    var v = C.validateVenue(raw); errs({ name: '#eVName', phone: '#eVPhone', rent: '#eVRent' }, v.errors);
    if (!v.ok) return;
    draft.halls.forEach(function (x, i) { if (!C.str(x.name, 30)) x.name = 'Hall ' + (i + 1); });
    draft.slots.forEach(function (x, i) { if (!C.str(x.name, 20)) x.name = 'Slot ' + (i + 1); });
    state.venue = C.cleanVenue({ name: raw.name, phone: raw.phone, rent: raw.rent, kind: $('input[name=kind]:checked').value, halls: draft.halls, slots: draft.slots, menus: draft.menus });
    save(); $('#dlgSet').close();
    if (firstSetup) { route(); toast('Venue ban gayi! Ab calendar mein tareekh chun kar pehli booking likhein.'); }
    else { toast('Settings save ho gayin.'); route(); }
  }

  /* ---------- demo ---------- */
  function demoState() {
    var s = C.cleanState({ venue: { name: 'Shehnai Marquee', kind: 'marquee', phone: '', rent: 60000,
      halls: [{ id: 'h1', name: 'Hall A' }, { id: 'h2', name: 'Hall B' }],
      slots: [{ id: 's1', name: 'Lunch', time: '12–4' }, { id: 's2', name: 'Dinner', time: '7–11' }],
      menus: [{ name: 'Menu A', perHead: 1600 }, { name: 'Menu B', perHead: 2200 }] } });
    function d(n) { return C.addDays(today, n); }
    var list = [
      ['Ahmed Raza', 'Barat', 3, 's2', 'h1', 350, 1, 80000, 'confirmed', [[-20, 150000, 'bayana'], [-2, 200000, 'JazzCash']]],
      ['Sana Malik', 'Mehndi', 2, 's2', 'h1', 250, 0, 0, 'confirmed', [[-15, 100000, 'bayana']]],
      ['Bilal Khan', 'Walima', 4, 's1', 'h1', 400, 1, 50000, 'confirmed', [[-30, 200000, 'bayana']]],
      ['Fatima Noor', 'Birthday', 5, 's1', 'h2', 80, 0, 0, 'hold', []],
      ['Usman Tariq', 'Barat', 9, 's2', 'h1', 500, 1, 120000, 'confirmed', [[-25, 250000, 'bayana']]],
      ['Hina Javed', 'Nikah', 9, 's1', 'h2', 150, 0, 20000, 'confirmed', [[-6, 50000, 'cash']]],
      ['Corporate Dinner', 'Corporate', 12, 's2', 'h2', 120, 1, 0, 'hold', []],
      ['Zain Ali', 'Walima', 16, 's2', 'h1', 300, 0, 60000, 'confirmed', [[-3, 100000, 'bayana']]],
      ['Ayesha Siddiqui', 'Mehndi', 21, 's2', 'h2', 220, 0, 40000, 'confirmed', []],
      ['Kamran Shah', 'Dawat', -4, 's1', 'h1', 180, 0, 0, 'done', [[-30, 100000, 'bayana'], [-4, 248000, 'cash']]],
      ['Rabia Iqbal', 'Barat', -6, 's2', 'h1', 300, 1, 70000, 'done', [[-40, 200000, 'bayana'], [-6, 500000, 'cash']]]
    ];
    list.forEach(function (x, i) {
      var menu = s.venue.menus[x[6]];
      var b = C.cleanBooking({ id: 'd' + i, client: x[0], event: x[1], date: d(x[2]), slot: x[3], hall: x[4], guests: x[5], menu: menu.name, perHead: menu.perHead,
        rent: 60000, extras: x[7] ? [{ name: 'Decor', amt: x[7] }] : [], status: x[8], holdTill: x[8] === 'hold' ? d(i === 3 ? -1 : 2) : '',
        pays: x[9].map(function (p) { return { date: d(p[0]), amt: p[1], note: p[2] }; }) });
      s.books.push(b);
    });
    return s;
  }

  /* ================= CLIENT FREE-DATES PAGE ================= */
  var av = null, avSel = null;
  function renderAvail(code) {
    av = C.decodeAvail(code);
    if (!av) { show('badLink'); return; }
    show('avail');
    refreshToday();
    document.title = av.name + ' · khaali tareekhein';
    $('#avShop').textContent = av.name; $('#avShop2').textContent = av.name;
    $('#avSub').textContent = 'Khaali tareekhein · ' + C.longDate(av.from) + ' ko update hua';
    var first = av.from > today ? av.from : today;
    view.avMonth = C.ymOf(first); avSel = null;
    drawAvail();
  }
  function avIndex(k) { return C.daysBetween(av.from, k); }
  function drawAvail() {
    var ym = view.avMonth, last = C.addDays(av.from, av.days - 1);
    $('#avMonth').textContent = C.monthLabel(ym);
    $('#avPrev').disabled = ym <= C.ymOf(av.from > today ? av.from : today);
    $('#avNext').disabled = ym >= C.ymOf(last);
    var cal = $('#avCal'); cal.textContent = '';
    WD.forEach(function (x) { cal.appendChild(h('div', { class: 'wd', text: x })); });
    for (var i = 0; i < C.parseDate(ym + '-01').getDay(); i++) cal.appendChild(h('div'));
    for (var dn = 1; dn <= C.daysInMonth(ym); dn++) {
      (function (k) {
        var idx = avIndex(k), inRange = idx >= 0 && idx < av.days && k >= today;
        var bars = h('div', { class: 'bars cols-' + av.slots.length }), free = 0, cells = 0;
        if (inRange) av.halls.forEach(function (_, hi) { av.slots.forEach(function (_, si) { var f = C.isFree(av, idx, hi, si); if (f) free++; cells++; if (cells <= 20) bars.appendChild(h('i', { class: f ? 'conf' : '' })); }); });
        var cls = 'c' + (!inRange ? ' past' : free === 0 ? ' nofree' : free === cells ? ' allfree' : '') + (k === avSel ? ' sel' : '');
        cal.appendChild(h('button', { type: 'button', class: cls, disabled: !inRange, 'aria-label': C.dayLabel(k) + (inRange ? ': ' + free + ' khaali slot' : ''),
          onclick: function () { avSel = k; drawAvail(); } }, [h('span', { class: 'dn', text: String(+k.slice(8)) }), bars]));
      })(ym + '-' + (dn < 10 ? '0' : '') + dn);
    }
    var box = $('#avDay'); box.textContent = '';
    if (!avSel) { box.appendChild(h('p', { class: 'small center mt1', text: 'Hari pattiyon wali tareekh par tap karein.' })); return; }
    var idx = avIndex(avSel), wrap = h('div', { class: 'av-slots' });
    wrap.appendChild(h('div', { class: 'dp-h mt1' }, [h('h3', { text: C.longDate(avSel) })]));
    av.halls.forEach(function (hn, hi) {
      av.slots.forEach(function (s, si) {
        var f = C.isFree(av, idx, hi, si);
        wrap.appendChild(h('div', { class: 'av-slot ' + (f ? 'free' : 'taken') }, [
          h('span', {}, [h('b', { text: s.name }), ' ' + (s.time || (s.full ? 'poora din' : '')) + (av.halls.length > 1 ? ' · ' + hn : '')]),
          f ? h('button', { type: 'button', class: 'btn sm wa', text: 'Poochein', onclick: function () { askForm(wrap, hi, si); } }) : h('span', { class: 'tag done', text: 'Book' })
        ]));
      });
    });
    box.appendChild(wrap);
  }
  function askForm(wrap, hi, si) {
    var old = $('#askBox'); if (old) old.remove();
    var name = h('input', { maxlength: '50', placeholder: 'Aap ka naam', 'aria-label': 'Aap ka naam' });
    var guests = h('input', { inputmode: 'numeric', maxlength: '6', placeholder: '200', 'aria-label': 'Mehmaan' });
    var evs = h('select', { 'aria-label': 'Event' }, [h('option', { value: '', text: 'Event chunein' })].concat(C.EVENTS.map(function (e) { return h('option', { value: e, text: e }); })));
    var boxEl = h('div', { class: 'box mt1', id: 'askBox' }, [
      h('b', { text: av.slots[si].name + (av.halls.length > 1 ? ' · ' + av.halls[hi] : '') + ' ke liye poochein' }),
      h('div', { class: 'grid2 mt1' }, [h('label', { class: 'field' }, [h('span', { text: 'Naam' }), name]), h('label', { class: 'field' }, [h('span', { text: 'Mehmaan' }), guests])]),
      h('label', { class: 'field' }, [h('span', { text: 'Event' }), evs]),
      h('button', { type: 'button', class: 'btn wa full', text: av.phone ? 'WhatsApp par poochein' : 'Message copy karein', onclick: function () {
        var t = C.inquiryText(av, avSel, hi, si, { name: name.value, guests: guests.value, event: evs.value });
        if (av.phone) openUrl(C.waLink(av.phone, t));
        else copy(t).then(function () { toast('Message copy ho gaya: venue ko bhej dein.'); });
      } })
    ]);
    wrap.appendChild(boxEl); name.focus();
  }

  /* ================= wiring ================= */
  function init() {
    load(); refreshToday();
    $$('[data-close]').forEach(function (b) { b.addEventListener('click', function () { b.closest('dialog').close(); }); });
    $('#startHall').addEventListener('click', function () { openSettings('marquee'); });
    $('#startFarm').addEventListener('click', function () { openSettings('farmhouse'); });
    $('#tryDemo').addEventListener('click', function () { state = demoState(); save(); localStorage.setItem(DEMO_KEY, '1'); route(); toast('Example marquee khul gayi. Har cheez tap kar ke dekhein.'); });
    $('#clearDemo').addEventListener('click', function () {
      if (!confirm('Example data mita kar apni venue shuru karein?')) return;
      localStorage.removeItem(DEMO_KEY); state = C.cleanState(null); save(); view.tab = 'cal'; route();
    });
    $('#openSettings').addEventListener('click', function () { openSettings(); });
    $('#setForm').addEventListener('submit', saveSettings);
    $('#addHall').addEventListener('click', function () { draft.halls.push({ id: 'h' + C.uid(), name: 'Hall ' + (draft.halls.length + 1) }); drawRows(); });
    $('#addSlot').addEventListener('click', function () { draft.slots.push({ id: 's' + C.uid(), name: '', time: '', full: false }); drawRows(); });
    $('#addMenu').addEventListener('click', function () { draft.menus.push({ name: '', perHead: '' }); drawRows(); });
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { view.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }); });
    $('#mPrev').addEventListener('click', function () { view.month = C.addMonths(view.month, -1); renderCal(); });
    $('#mNext').addEventListener('click', function () { view.month = C.addMonths(view.month, 1); renderCal(); });
    $('#dpAdd').addEventListener('click', function () { openBook(null, { date: view.sel >= today ? view.sel : today }); });
    $('#addBook').addEventListener('click', function () { openBook(null); });
    $('#bookSearch').addEventListener('input', renderBooks);
    $('#hPrev').addEventListener('click', function () { view.hmonth = C.addMonths(view.hmonth, -1); renderHisaab(); });
    $('#hNext').addEventListener('click', function () { view.hmonth = C.addMonths(view.hmonth, 1); renderHisaab(); });
    $('#csvBtn').addEventListener('click', function () { download('bayana-bookings-' + today + '.csv', '\ufeff' + C.csv(state), 'text/csv'); });
    $('#avShare').addEventListener('click', function () {
      sendWa('', state.venue.name + ': khaali tareekhein dekhein aur booking ke liye poochein 👇\n' + availUrl());
    });
    $('#avCopy').addEventListener('click', function () { copy(availUrl()).then(function () { toast('Link copy ho gaya. Instagram bio ya WhatsApp status par lagayein.'); }); });
    $('#avOpen').addEventListener('click', function () { openUrl(availUrl()); });
    if (!state.venue.phone) $('#avShare').title = 'Settings mein apna WhatsApp number likhein taake client seedha aap ko message kare.';
    $('#bookForm').addEventListener('submit', saveBook);
    $('#bookForm').addEventListener('input', liveBook);
    $('#bookForm').addEventListener('change', liveBook);
    $$('input[name=bstatus]').forEach(function (r) { r.addEventListener('change', function () { holdUi(); liveBook(); }); });
    $('#bMenu').addEventListener('change', function () { var m = state.venue.menus[+this.value]; if (this.value !== '' && m) $('#bPerHead').value = m.perHead; liveBook(); });
    $('#addExtra').addEventListener('click', function () { addExtraRow('', ''); $('#extraRows .extra:last-child .xn').focus(); });
    $('#bQuote').addEventListener('click', function () { var b = C.cleanBooking(formBooking()); if (!b.date) { toast('Pehle tareekh chunein.'); return; } sendWa(b.phone, C.quoteText(state.venue, b)); });
    $('#vEdit').addEventListener('click', function () { var id = view.vid; $('#dlgView').close(); openBook(id); });
    $('#vPay').addEventListener('click', function () { openPay(view.vid); });
    $('#vSend').addEventListener('click', function () { var b = book(view.vid); var last = b.pays.slice().sort(function (x, y) { return x.date < y.date ? -1 : 1; }).pop();
      sendWa(b.phone, b.pays.length ? C.receiptText(state.venue, b, last) : C.quoteText(state.venue, b)); });
    $('#payForm').addEventListener('submit', savePay);
    $('#avPrev').addEventListener('click', function () { view.avMonth = C.addMonths(view.avMonth, -1); avSel = null; drawAvail(); });
    $('#avNext').addEventListener('click', function () { view.avMonth = C.addMonths(view.avMonth, 1); avSel = null; drawAvail(); });
    $('#doBackup').addEventListener('click', function () {
      download('bayana-backup-' + today + '.json', C.backupText(state), 'application/json');
      localStorage.setItem(BACKUP_KEY, today); toast('Backup download ho gaya. Is file ko WhatsApp par khud ko bhej kar rakh lein.');
    });
    $('#restoreFile').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return; var input = this;
      f.text().then(function (t) {
        var s = C.parseBackup(t); input.value = '';
        if (!s) { toast('Yeh Bayana ki backup file nahi hai.'); return; }
        if (!confirm('Backup mein ' + s.books.length + ' bookings hain. Abhi wala data is se badal jayega. Theek hai?')) return;
        state = s; save(); localStorage.removeItem(DEMO_KEY); route(); toast('Backup wapas lag gaya.');
      });
    });
    $('#wipe').addEventListener('click', function () {
      if (!confirm('Sari bookings aur payments is phone se mit jayengi. Pehle backup le liya? Mita dein?')) return;
      localStorage.removeItem(KEY); localStorage.removeItem(DEMO_KEY); load(); view.tab = 'cal'; route();
    });
    window.addEventListener('hashchange', route);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !$('#app').hidden) render(); });
    route();
  }
  init();
})();
