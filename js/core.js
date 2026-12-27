/* Bayana core: pure logic, no DOM. Used by the page and by node tests.
   Dates are local "YYYY-MM-DD". A booking takes one hall for one slot on one date.
   A "full day" slot clashes with every other slot of that hall on that date. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BayanaCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIVE_URL = 'https://marslanabbas.github.io/bayana/';
  var DAYS = ['Itwaar', 'Peer', 'Mangal', 'Budh', 'Jumeraat', 'Juma', 'Hafta'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var EVENTS = ['Mehndi', 'Barat', 'Walima', 'Nikah', 'Birthday', 'Dawat', 'Corporate', 'Other'];
  var STATUSES = ['hold', 'confirmed', 'done', 'cancelled'];
  var AVAIL_DAYS = 120;
  var MAX_HALLS = 5, MAX_SLOTS = 4, MAX_MENUS = 12;

  /* ---------- small helpers ---------- */
  function str(v, max) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  }
  function num(v) {
    if (typeof v === 'string') v = v.replace(/,/g, '').trim();
    if (v === '' || v == null) return 0;
    var n = Number(v);
    return isFinite(n) && n >= 0 ? Math.round(n) : NaN;
  }
  function money(n) { var r = Math.round(n || 0); return (r < 0 ? '-Rs ' : 'Rs ') + Math.abs(r).toLocaleString('en-US'); }
  function normalizePhone(s) {
    var d = String(s == null ? '' : s).replace(/\D/g, '');
    if (d.indexOf('0092') === 0) d = d.slice(2);
    if (d.length === 11 && d.indexOf('03') === 0) d = '92' + d.slice(1);
    else if (d.length === 10 && d.charAt(0) === '3') d = '92' + d;
    return /^923\d{9}$/.test(d) ? d : null;
  }
  function prettyPhone(p92) { return p92 ? '0' + p92.slice(2, 5) + ' ' + p92.slice(5) : ''; }
  function waLink(phone92, text) { return 'https://wa.me/' + (phone92 || '') + '?text=' + encodeURIComponent(text); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ---------- dates ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDate(k) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || ''));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return dateKey(d) === k ? d : null;
  }
  function addDays(k, n) { var d = parseDate(k); d.setDate(d.getDate() + n); return dateKey(d); }
  function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
  function ymOf(k) { return k.slice(0, 7); }
  function daysInMonth(ym) { return new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); }
  function addMonths(ym, n) { var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function monthLabel(ym) { return MONTHS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4); }
  function dayLabel(k, today) {
    var d = parseDate(k), s = DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3);
    if (today && k === today) return 'Aaj, ' + s;
    if (today && k === addDays(today, 1)) return 'Kal, ' + s;
    return s;
  }
  function longDate(k) { var d = parseDate(k); return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }

  /* ---------- venue ---------- */
  function defaultSlots() { return [{ id: 's1', name: 'Lunch', time: '12–4', full: false }, { id: 's2', name: 'Dinner', time: '7–11', full: false }]; }
  function cleanVenue(v) {
    v = v || {};
    var kind = ['marquee', 'hall', 'farmhouse', 'other'].indexOf(v.kind) >= 0 ? v.kind : 'marquee';
    var hseen = {}, halls = (Array.isArray(v.halls) ? v.halls : []).slice(0, MAX_HALLS).map(function (h, i) {
      return { id: str(h && h.id, 20) || 'h' + (i + 1), name: str(h && h.name, 30) };
    }).filter(function (h) { if (!h.name || hseen[h.id]) return false; hseen[h.id] = 1; return true; });
    if (!halls.length) halls = [{ id: 'h1', name: kind === 'farmhouse' ? 'Farmhouse' : 'Main Hall' }];
    var sseen = {}, slots = (Array.isArray(v.slots) ? v.slots : []).slice(0, MAX_SLOTS).map(function (s, i) {
      return { id: str(s && s.id, 20) || 's' + (i + 1), name: str(s && s.name, 20), time: str(s && s.time, 20), full: !!(s && s.full) };
    }).filter(function (s) { if (!s.name || sseen[s.id]) return false; sseen[s.id] = 1; return true; });
    if (!slots.length) slots = defaultSlots();
    var menus = (Array.isArray(v.menus) ? v.menus : []).slice(0, MAX_MENUS).map(function (m) {
      var p = num(m && m.perHead); return { name: str(m && m.name, 30), perHead: isNaN(p) ? 0 : p };
    }).filter(function (m) { return m.name; });
    var rent = num(v.rent);
    return { name: str(v.name, 50), kind: kind, phone: normalizePhone(v.phone) || '', halls: halls, slots: slots, menus: menus, rent: isNaN(rent) ? 0 : rent };
  }
  function validateVenue(v) {
    var e = {};
    if (!str(v.name, 50)) e.name = 'Venue ka naam likhein.';
    if (str(v.phone, 30) && !normalizePhone(v.phone)) e.phone = 'Number 03XX XXXXXXX jaisa likhein.';
    var r = num(v.rent); if (isNaN(r)) e.rent = 'Kiraya Rs mein likhein (ya khali chhor dein).';
    return { ok: !Object.keys(e).length, errors: e };
  }
  function slotOf(venue, id) { return venue.slots.filter(function (s) { return s.id === id; })[0] || null; }
  function hallOf(venue, id) { return venue.halls.filter(function (h) { return h.id === id; })[0] || null; }

  /* ---------- bookings ---------- */
  function cleanPay(p) {
    p = p || {}; var a = num(p.amt);
    return { id: str(p.id, 30) || uid(), date: parseDate(p.date) ? p.date : '', amt: isNaN(a) ? 0 : a, note: str(p.note, 60) };
  }
  function cleanBooking(b) {
    b = b || {};
    function n(v) { var x = num(v); return isNaN(x) ? 0 : x; }
    var extras = (Array.isArray(b.extras) ? b.extras : []).slice(0, 12).map(function (x) { return { name: str(x && x.name, 30), amt: n(x && x.amt) }; })
      .filter(function (x) { return x.name && x.amt > 0; });
    var pays = (Array.isArray(b.pays) ? b.pays : []).map(cleanPay).filter(function (p) { return p.date && p.amt > 0; });
    return {
      id: str(b.id, 30) || uid(),
      client: str(b.client, 50), phone: normalizePhone(b.phone) || '',
      date: parseDate(b.date) ? b.date : '', slot: str(b.slot, 20), hall: str(b.hall, 20),
      event: str(b.event, 30), guests: n(b.guests), menu: str(b.menu, 30), perHead: n(b.perHead), rent: n(b.rent),
      extras: extras, discount: n(b.discount),
      status: STATUSES.indexOf(b.status) >= 0 ? b.status : 'confirmed',
      holdTill: parseDate(b.holdTill) ? b.holdTill : '',
      note: str(b.note, 200), pays: pays
    };
  }
  function total(b) {
    var t = b.rent + b.guests * b.perHead + b.extras.reduce(function (s, x) { return s + x.amt; }, 0) - b.discount;
    return Math.max(0, Math.round(t));
  }
  function paid(b) { return b.pays.reduce(function (s, p) { return s + p.amt; }, 0); }
  function due(b) { return total(b) - paid(b); }
  function active(b) { return b.status === 'hold' || b.status === 'confirmed' || b.status === 'done'; }
  /* Bookings that take the same hall at the same time. */
  function clashes(state, b) {
    var s = slotOf(state.venue, b.slot);
    return state.books.filter(function (o) {
      if (o.id === b.id || !active(o) || o.date !== b.date || o.hall !== b.hall) return false;
      if (o.slot === b.slot) return true;
      var os = slotOf(state.venue, o.slot);
      return !!((s && s.full) || (os && os.full));
    });
  }
  function validateBooking(state, b) {
    var e = {};
    if (!str(b.client, 50)) e.client = 'Client ka naam likhein.';
    if (str(b.phone, 30) && !normalizePhone(b.phone)) e.phone = 'Number 03XX XXXXXXX jaisa likhein, ya khali chhor dein.';
    if (!parseDate(b.date)) e.date = 'Tareekh chunein.';
    if (!slotOf(state.venue, b.slot)) e.slot = 'Time (slot) chunein.';
    if (!hallOf(state.venue, b.hall)) e.hall = 'Hall chunein.';
    ['guests', 'perHead', 'rent', 'discount'].forEach(function (k) { if (isNaN(num(b[k]))) e[k] = 'Sirf number likhein.'; });
    if (b.status === 'hold' && b.holdTill && parseDate(b.holdTill) && b.date && b.holdTill > b.date) e.holdTill = 'Hold event ki tareekh se pehle khatam ho.';
    if (!e.date && !e.slot && !e.hall && (b.status === 'hold' || b.status === 'confirmed')) {
      var c = clashes(state, cleanBooking(b));
      if (c.length) e.clash = 'Yeh time pehle se ' + c[0].client + ' ke naam ' + (c[0].status === 'hold' ? 'hold' : 'book') + ' hai.';
    }
    return { ok: !Object.keys(e).length, errors: e };
  }
  function sortBooks(list, state) {
    var order = {}; state.venue.slots.forEach(function (s, i) { order[s.id] = i; });
    return list.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (order[a.slot] || 0) - (order[b.slot] || 0); });
  }
  function onDate(state, date) { return sortBooks(state.books.filter(function (b) { return b.date === date && active(b); }), state); }
  /* What is in each hall × slot on a date. */
  function dayGrid(state, date) {
    var list = onDate(state, date);
    return state.venue.halls.map(function (h) {
      return { hall: h, slots: state.venue.slots.map(function (s) {
        var b = list.filter(function (x) { return x.hall === h.id && (x.slot === s.id || (slotOf(state.venue, x.slot) || {}).full || s.full); })[0] || null;
        return { slot: s, booking: b };
      }) };
    });
  }
  /* Per day in a month: how many slot cells are taken / on hold. */
  function monthMarks(state, ym) {
    var n = daysInMonth(ym), out = [], cells = state.venue.halls.length * state.venue.slots.length;
    for (var i = 1; i <= n; i++) {
      var d = ym + '-' + pad(i), g = dayGrid(state, d), conf = 0, hold = 0;
      g.forEach(function (h) { h.slots.forEach(function (c) { if (c.booking) { if (c.booking.status === 'hold') hold++; else conf++; } }); });
      out.push({ date: d, conf: conf, hold: hold, free: cells - conf - hold, cells: cells });
    }
    return out;
  }
  function upcoming(state, today) {
    return sortBooks(state.books.filter(function (b) { return b.date >= today && (b.status === 'hold' || b.status === 'confirmed'); }), state);
  }
  function duesList(state, today) {
    return sortBooks(state.books.filter(function (b) { return (b.status === 'confirmed' || b.status === 'done') && due(b) > 0; }), state)
      .sort(function (a, b) { var A = a.date >= today, B = b.date >= today; return A === B ? 0 : A ? 1 : -1; });   // past events with money left first
  }
  function expiredHolds(state, today) { return state.books.filter(function (b) { return b.status === 'hold' && b.holdTill && b.holdTill < today; }); }
  function monthSummary(state, ym) {
    var t = { count: 0, value: 0, paid: 0, due: 0, guests: 0, holds: 0 };
    state.books.forEach(function (b) {
      if (ymOf(b.date) !== ym || b.status === 'cancelled') return;
      if (b.status === 'hold') { t.holds++; return; }
      t.count++; t.value += total(b); t.paid += paid(b); t.due += Math.max(0, due(b)); t.guests += b.guests;
    });
    return t;
  }
  /* Money received in a month, by payment date (cash in hand). */
  function cashIn(state, ym) {
    var s = 0; state.books.forEach(function (b) { b.pays.forEach(function (p) { if (ymOf(p.date) === ym) s += p.amt; }); }); return s;
  }

  /* ---------- messages (Roman Urdu) ---------- */
  function slotText(venue, b) {
    var s = slotOf(venue, b.slot), h = hallOf(venue, b.hall);
    return (s ? s.name + (s.time ? ' (' + s.time + ')' : '') : '') + (venue.halls.length > 1 && h ? ', ' + h.name : '');
  }
  function lines(venue, b) {
    var L = [];
    L.push('Tareekh: ' + longDate(b.date));
    L.push('Time: ' + slotText(venue, b));
    if (b.event) L.push('Event: ' + b.event);
    if (b.guests) L.push('Mehmaan: ' + b.guests);
    L.push('');
    if (b.rent) L.push('Kiraya: ' + money(b.rent));
    if (b.guests && b.perHead) L.push((b.menu ? b.menu + ': ' : 'Khana: ') + b.guests + ' × ' + money(b.perHead) + ' = ' + money(b.guests * b.perHead));
    b.extras.forEach(function (x) { L.push(x.name + ': ' + money(x.amt)); });
    if (b.discount) L.push('Discount: −' + money(b.discount));
    L.push('*Kul: ' + money(total(b)) + '*');
    return L;
  }
  function quoteText(venue, b) {
    var L = ['Assalam o Alaikum' + (b.client ? ' ' + b.client : '') + ',', '', '*' + venue.name + '*: booking quote', ''];
    L = L.concat(lines(venue, b));
    L.push('', 'Date pakki karne ke liye bayana de kar booking confirm kar lein. Shukriya!');
    return L.join('\n');
  }
  function receiptText(venue, b, pay) {
    var L = ['Assalam o Alaikum ' + b.client + ',', '', '*' + venue.name + '*: payment receipt ✔', ''];
    if (pay) L.push('Wasool: *' + money(pay.amt) + '* (' + longDate(pay.date) + (pay.note ? ', ' + pay.note : '') + ')', '');
    L = L.concat(lines(venue, b));
    L.push('Ab tak wasool: ' + money(paid(b)));
    var d = due(b);
    L.push(d > 0 ? '*Baqi: ' + money(d) + '*' : d < 0 ? '*Zyada wasool: ' + money(-d) + '*' : '*Poori payment ho gayi ✔*');
    L.push('', 'Aap ki date hamare paas ' + (b.status === 'hold' ? 'hold' : 'pakki') + ' hai. Shukriya!');
    return L.join('\n');
  }
  function dueReminderText(venue, b, today) {
    var days = daysBetween(today, b.date);
    var when = days > 1 ? days + ' din baad' : days === 1 ? 'kal' : days === 0 ? 'aaj' : '';
    return 'Assalam o Alaikum ' + b.client + ',\n\n' + venue.name + ' ki taraf se yaad-dihani: aap ka ' + (b.event || 'event') + ' ' +
      (when ? when + ' (' + longDate(b.date) + ')' : longDate(b.date) + ' ko tha') + '. Baqi raqam ' + money(due(b)) + ' hai.' +
      (days >= 0 ? ' Event se pehle ada kar dein.' : ' Jab sahulat ho ada kar dein.') + '\n\nShukriya!';
  }

  /* ---------- free-dates link (base64url JSON in the hash) ---------- */
  function b64urlEncode(text) {
    var bytes = unescape(encodeURIComponent(text));
    var b = typeof btoa === 'function' ? btoa(bytes) : Buffer.from(bytes, 'binary').toString('base64');
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(code) {
    var b = code.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var bytes = typeof atob === 'function' ? atob(b) : Buffer.from(b, 'base64').toString('binary');
    return decodeURIComponent(escape(bytes));
  }
  /* Bits: day-major, then hall, then slot. 1 = taken (confirmed or on hold). */
  function encodeAvail(state, from, days) {
    days = days || AVAIL_DAYS;
    var v = state.venue, bits = '';
    for (var i = 0; i < days; i++) {
      var list = onDate(state, addDays(from, i));   // exact slot only; isFree works out full-day clashes
      v.halls.forEach(function (h) { v.slots.forEach(function (sl) { bits += list.some(function (b) { return b.hall === h.id && b.slot === sl.id; }) ? '1' : '0'; }); });
    }
    var hex = '';
    for (var j = 0; j < bits.length; j += 4) hex += parseInt((bits.slice(j, j + 4) + '000').slice(0, 4), 2).toString(16);
    var o = { v: 1, n: v.name, k: v.kind, p: v.phone, h: v.halls.map(function (h) { return h.name; }), s: v.slots.map(function (s) { return [s.name, s.time, s.full ? 1 : 0]; }), f: from, d: days, b: hex };
    return b64urlEncode(JSON.stringify(o));
  }
  function decodeAvail(code) {
    try {
      var o = JSON.parse(b64urlDecode(String(code || '')));
      if (!o || o.v !== 1 || !parseDate(o.f) || !Array.isArray(o.h) || !Array.isArray(o.s) || typeof o.b !== 'string') return null;
      var halls = o.h.slice(0, MAX_HALLS).map(function (n) { return str(n, 30); }), slots = o.s.slice(0, MAX_SLOTS).map(function (s) { return { name: str(s && s[0], 20), time: str(s && s[1], 20), full: !!(s && s[2]) }; });
      var days = Math.min(Math.max(1, Math.round(Number(o.d) || 0)), 400);
      if (!halls.length || !slots.length || !/^[0-9a-f]*$/.test(o.b)) return null;
      var bits = o.b.split('').map(function (c) { return ('000' + parseInt(c, 16).toString(2)).slice(-4); }).join('');
      var per = halls.length * slots.length;
      if (bits.length < days * per) return null;
      var taken = [];
      for (var i = 0; i < days; i++) {
        var row = [];
        for (var h = 0; h < halls.length; h++) { var r = []; for (var s = 0; s < slots.length; s++) r.push(bits.charAt(i * per + h * slots.length + s) === '1'); row.push(r); }
        taken.push(row);
      }
      return { name: str(o.n, 50), kind: o.k, phone: normalizePhone(o.p) || '', halls: halls, slots: slots, from: o.f, days: days, taken: taken };
    } catch (e) { return null; }
  }
  function isFree(av, dayIndex, hall, slot) {
    if (dayIndex < 0 || dayIndex >= av.days) return false;
    var row = av.taken[dayIndex][hall];
    if (row[slot]) return false;
    if (av.slots[slot].full) return row.every(function (x) { return !x; });
    return !av.slots.some(function (s, i) { return s.full && row[i]; });
  }
  function availLink(state, from, base) { return (base || LIVE_URL) + '#a=' + encodeAvail(state, from); }
  function parseHash(hash) {
    var m = /^#a=([A-Za-z0-9_-]+)$/.exec(String(hash || ''));
    return m ? m[1] : null;
  }
  function inquiryText(av, date, hall, slot, f) {
    var s = av.slots[slot];
    var L = ['Assalam o Alaikum!', '', '*' + av.name + '* ki booking ke baare mein:', '',
      'Tareekh: ' + longDate(date), 'Time: ' + s.name + (s.time ? ' (' + s.time + ')' : '') + (av.halls.length > 1 ? ', ' + av.halls[hall] : '')];
    if (f && f.event) L.push('Event: ' + str(f.event, 30));
    if (f && f.guests) L.push('Mehmaan: ' + str(f.guests, 8));
    if (f && f.name) L.push('Naam: ' + str(f.name, 50));
    L.push('', 'Kya yeh date available hai? Rate bata dein. Shukriya!');
    return L.join('\n');
  }

  /* ---------- state, backup, csv ---------- */
  function cleanState(o) {
    o = o || {};
    var venue = cleanVenue(o.venue), seen = {};
    var books = (Array.isArray(o.books) ? o.books : []).slice(0, 5000).map(cleanBooking).filter(function (b) {
      if (!b.client || !b.date || seen[b.id]) return false; seen[b.id] = 1; return true;
    });
    return { venue: venue, books: books };
  }
  function backupText(state, now) { return JSON.stringify({ app: 'bayana', version: 1, saved: (now || new Date()).toISOString(), venue: state.venue, books: state.books }); }
  function parseBackup(text) {
    try { var o = JSON.parse(text); if (!o || o.app !== 'bayana' || !Array.isArray(o.books)) return null; return cleanState(o); } catch (e) { return null; }
  }
  function cell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(state) {
    var v = state.venue, rows = [['Date', 'Slot', 'Hall', 'Client', 'Phone', 'Event', 'Guests', 'Total', 'Paid', 'Due', 'Status', 'Note']];
    sortBooks(state.books, state).forEach(function (b) {
      rows.push([b.date, (slotOf(v, b.slot) || {}).name || '', (hallOf(v, b.hall) || {}).name || '', b.client, prettyPhone(b.phone), b.event, b.guests, total(b), paid(b), due(b), b.status, b.note]);
    });
    return rows.map(function (r) { return r.map(cell).join(','); }).join('\n');
  }

  return {
    LIVE_URL: LIVE_URL, DAYS: DAYS, MONTHS: MONTHS, EVENTS: EVENTS, STATUSES: STATUSES, AVAIL_DAYS: AVAIL_DAYS, MAX_HALLS: MAX_HALLS, MAX_SLOTS: MAX_SLOTS,
    str: str, num: num, money: money, normalizePhone: normalizePhone, prettyPhone: prettyPhone, waLink: waLink, uid: uid,
    dateKey: dateKey, parseDate: parseDate, addDays: addDays, daysBetween: daysBetween, ymOf: ymOf, daysInMonth: daysInMonth, addMonths: addMonths, monthLabel: monthLabel, dayLabel: dayLabel, longDate: longDate,
    cleanVenue: cleanVenue, validateVenue: validateVenue, slotOf: slotOf, hallOf: hallOf,
    cleanBooking: cleanBooking, cleanPay: cleanPay, total: total, paid: paid, due: due, active: active, clashes: clashes, validateBooking: validateBooking,
    onDate: onDate, dayGrid: dayGrid, monthMarks: monthMarks, upcoming: upcoming, duesList: duesList, expiredHolds: expiredHolds, monthSummary: monthSummary, cashIn: cashIn,
    slotText: slotText, quoteText: quoteText, receiptText: receiptText, dueReminderText: dueReminderText,
    encodeAvail: encodeAvail, decodeAvail: decodeAvail, isFree: isFree, availLink: availLink, parseHash: parseHash, inquiryText: inquiryText,
    cleanState: cleanState, backupText: backupText, parseBackup: parseBackup, csv: csv
  };
});
