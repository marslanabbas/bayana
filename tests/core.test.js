const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/core.js');

function base() {
  return C.cleanState({ venue: { name: 'Royal Marquee', kind: 'marquee', phone: '0300 1234567', rent: 50000,
    halls: [{ id: 'h1', name: 'Hall A' }, { id: 'h2', name: 'Hall B' }],
    slots: [{ id: 'l', name: 'Lunch', time: '12–4' }, { id: 'd', name: 'Dinner', time: '7–11' }, { id: 'f', name: 'Poora din', time: '', full: true }],
    menus: [{ name: 'Menu A', perHead: 1500 }] } });
}
function bk(o) { return C.cleanBooking(Object.assign({ client: 'Ahmed', date: '2027-01-10', slot: 'd', hall: 'h1', status: 'confirmed' }, o)); }

test('helpers: numbers, phone, money, dates', () => {
  assert.strictEqual(C.num('2,50,000'), 250000);
  assert.ok(isNaN(C.num('x')));
  assert.strictEqual(C.normalizePhone('0321-1234567'), '923211234567');
  assert.strictEqual(C.money(250000), 'Rs 250,000');
  assert.strictEqual(C.daysBetween('2026-12-27', '2027-01-10'), 14);
  assert.strictEqual(C.longDate('2027-01-10'), 'Itwaar, 10 January 2027');
  assert.strictEqual(C.dayLabel('2026-12-28', '2026-12-27'), 'Kal, Peer, 28 Dec');
});

test('venue cleaning: defaults, limits, menus', () => {
  const v = C.cleanVenue({ name: ' Green Farm ', kind: 'farmhouse' });
  assert.strictEqual(v.name, 'Green Farm');
  assert.strictEqual(v.halls[0].name, 'Farmhouse');
  assert.deepStrictEqual(v.slots.map(s => s.name), ['Lunch', 'Dinner']);
  const many = C.cleanVenue({ name: 'X', halls: Array.from({ length: 9 }, (_, i) => ({ name: 'H' + i })) });
  assert.strictEqual(many.halls.length, 5);
  assert.strictEqual(C.validateVenue({ name: '' }).ok, false);
  assert.ok(C.validateVenue({ name: 'X', phone: '12' }).errors.phone);
  assert.strictEqual(C.validateVenue({ name: 'X', phone: '', rent: '' }).ok, true);
});

test('booking total, paid, due', () => {
  const b = bk({ rent: 50000, guests: 300, perHead: 1500, extras: [{ name: 'Decor', amt: 80000 }, { name: '', amt: 5 }], discount: 30000,
    pays: [{ date: '2026-12-27', amt: 100000 }, { date: 'bad', amt: 5 }] });
  assert.strictEqual(b.extras.length, 1);
  assert.strictEqual(b.pays.length, 1);
  assert.strictEqual(C.total(b), 50000 + 450000 + 80000 - 30000);
  assert.strictEqual(C.paid(b), 100000);
  assert.strictEqual(C.due(b), 450000);
  assert.strictEqual(C.total(bk({ rent: 100, discount: 500 })), 0);
});

test('clashes: same hall+slot, full day, other hall, cancelled', () => {
  const s = base();
  s.books.push(bk({ id: 'a' }));
  assert.strictEqual(C.clashes(s, bk({ id: 'n' })).length, 1);
  assert.strictEqual(C.clashes(s, bk({ id: 'n', hall: 'h2' })).length, 0);
  assert.strictEqual(C.clashes(s, bk({ id: 'n', slot: 'l' })).length, 0);
  assert.strictEqual(C.clashes(s, bk({ id: 'n', slot: 'f' })).length, 1);     // full day vs dinner
  assert.strictEqual(C.clashes(s, bk({ id: 'a' })).length, 0);                // itself
  s.books[0].status = 'cancelled';
  assert.strictEqual(C.clashes(s, bk({ id: 'n' })).length, 0);
  s.books.push(bk({ id: 'f', slot: 'f', date: '2027-01-11', status: 'hold' }));
  assert.strictEqual(C.clashes(s, bk({ id: 'n', slot: 'l', date: '2027-01-11' })).length, 1);
});

test('booking validation incl. clash and hold date', () => {
  const s = base();
  const e = C.validateBooking(s, { client: '', date: '', slot: 'x', hall: 'x', guests: 'abc' }).errors;
  assert.deepStrictEqual(Object.keys(e).sort(), ['client', 'date', 'guests', 'hall', 'slot']);
  s.books.push(bk({ id: 'a', client: 'Bilal' }));
  const c = C.validateBooking(s, { client: 'Sara', date: '2027-01-10', slot: 'd', hall: 'h1', status: 'confirmed' });
  assert.match(c.errors.clash, /Bilal ke naam book/);
  assert.strictEqual(C.validateBooking(s, { client: 'Sara', date: '2027-01-10', slot: 'd', hall: 'h1', status: 'cancelled' }).ok, true);
  assert.ok(C.validateBooking(s, { client: 'Sara', date: '2027-01-12', slot: 'd', hall: 'h1', status: 'hold', holdTill: '2027-01-20' }).errors.holdTill);
});

test('day grid and month marks', () => {
  const s = base();
  s.books.push(bk({ id: 'a' }), bk({ id: 'b', hall: 'h2', slot: 'l', status: 'hold' }), bk({ id: 'c', slot: 'l', status: 'cancelled' }));
  const g = C.dayGrid(s, '2027-01-10');
  assert.strictEqual(g[0].slots[1].booking.id, 'a');       // Hall A dinner
  assert.strictEqual(g[0].slots[0].booking, null);         // Hall A lunch free (cancelled ignored)
  assert.strictEqual(g[0].slots[2].booking.id, 'a');       // full day is not free
  const m = C.monthMarks(s, '2027-01')[9];
  assert.strictEqual(m.cells, 6);
  assert.strictEqual(m.conf, 2);
  assert.strictEqual(m.hold, 2);
  assert.strictEqual(m.free, 2);
});

test('upcoming, dues, expired holds, month summary, cash in', () => {
  const s = base();
  s.books.push(
    bk({ id: 'p', date: '2026-12-20', status: 'done', rent: 100000, pays: [{ date: '2026-12-01', amt: 60000 }] }),
    bk({ id: 'u', date: '2027-01-10', rent: 200000, guests: 100, pays: [{ date: '2026-12-26', amt: 50000 }] }),
    bk({ id: 'h', date: '2027-01-05', status: 'hold', holdTill: '2026-12-25', rent: 80000 }),
    bk({ id: 'x', date: '2027-01-06', status: 'cancelled', rent: 999 })
  );
  assert.deepStrictEqual(C.upcoming(s, '2026-12-27').map(b => b.id), ['h', 'u']);
  assert.deepStrictEqual(C.duesList(s, '2026-12-27').map(b => b.id), ['p', 'u']);   // holds are not dues yet
  assert.deepStrictEqual(C.expiredHolds(s, '2026-12-27').map(b => b.id), ['h']);
  const jan = C.monthSummary(s, '2027-01');
  assert.deepStrictEqual(jan, { count: 1, value: 200000, paid: 50000, due: 150000, guests: 100, holds: 1 });
  assert.strictEqual(C.cashIn(s, '2026-12'), 110000);
});

test('quote, receipt and reminder messages', () => {
  const s = base();
  const b = bk({ client: 'Ahmed', event: 'Barat', guests: 300, menu: 'Menu A', perHead: 1500, rent: 50000, extras: [{ name: 'Decor', amt: 80000 }], discount: 30000 });
  const q = C.quoteText(s.venue, b);
  assert.match(q, /\*Royal Marquee\*: booking quote/);
  assert.match(q, /Tareekh: Itwaar, 10 January 2027/);
  assert.match(q, /Time: Dinner \(7–11\), Hall A/);
  assert.match(q, /Menu A: 300 × Rs 1,500 = Rs 450,000/);
  assert.match(q, /Discount: −Rs 30,000/);
  assert.match(q, /\*Kul: Rs 550,000\*/);
  b.pays.push(C.cleanPay({ date: '2026-12-27', amt: 100000, note: 'JazzCash' }));
  const r = C.receiptText(s.venue, b, b.pays[0]);
  assert.match(r, /Wasool: \*Rs 100,000\* \(Itwaar, 27 December 2026, JazzCash\)/);
  assert.match(r, /\*Baqi: Rs 450,000\*/);
  assert.match(r, /date hamare paas pakki hai/);
  assert.match(C.dueReminderText(s.venue, b, '2027-01-07'), /Barat 3 din baad .*Baqi raqam Rs 450,000/);
  assert.match(C.dueReminderText(s.venue, b, '2027-01-12'), /ko tha.*Jab sahulat/);
});

test('free-dates link round trip and isFree', () => {
  const s = base();
  s.books.push(bk({ id: 'a', date: '2027-01-02' }), bk({ id: 'b', date: '2027-01-03', slot: 'f', hall: 'h2', status: 'hold' }), bk({ id: 'c', date: '2027-01-04', status: 'cancelled' }));
  const link = C.availLink(s, '2027-01-01');
  const av = C.decodeAvail(C.parseHash(link.slice(link.indexOf('#'))));
  assert.strictEqual(av.name, 'Royal Marquee');
  assert.strictEqual(av.phone, '923001234567');
  assert.deepStrictEqual(av.halls, ['Hall A', 'Hall B']);
  assert.strictEqual(av.days, C.AVAIL_DAYS);
  assert.strictEqual(C.isFree(av, 1, 0, 1), false);   // Jan 2, Hall A dinner
  assert.strictEqual(C.isFree(av, 1, 0, 0), true);    // Jan 2, Hall A lunch
  assert.strictEqual(C.isFree(av, 1, 0, 2), false);   // full day not free when dinner taken
  assert.strictEqual(C.isFree(av, 2, 1, 0), false);   // Jan 3, Hall B lunch blocked by full-day hold
  assert.strictEqual(C.isFree(av, 3, 0, 1), true);    // cancelled frees it
  assert.strictEqual(C.isFree(av, 999, 0, 0), false);
  assert.strictEqual(C.decodeAvail('garbage'), null);
  assert.strictEqual(C.parseHash('#s=abc'), null);
  const t = C.inquiryText(av, '2027-01-02', 0, 0, { event: 'Mehndi', guests: '200', name: 'Sara' });
  assert.match(t, /\*Royal Marquee\* ki booking/);
  assert.match(t, /Time: Lunch \(12–4\), Hall A/);
  assert.match(t, /Event: Mehndi\nMehmaan: 200\nNaam: Sara/);
});

test('state cleaning, backup, csv', () => {
  const s = base();
  s.books.push(bk({ id: 'a', client: '=cmd()', rent: 1000 }));
  const dirty = JSON.parse(C.backupText(s));
  dirty.books.push({ id: 'a', client: 'dup', date: '2027-01-01' }, { client: '', date: '2027-01-01' }, { client: 'X', date: 'bad' });
  const back = C.parseBackup(JSON.stringify(dirty));
  assert.strictEqual(back.books.length, 1);
  assert.strictEqual(back.venue.halls.length, 2);
  assert.strictEqual(C.parseBackup('{"app":"rozana","books":[]}'), null);
  assert.strictEqual(C.parseBackup('nope'), null);
  const lines = C.csv(back).split('\n');
  assert.strictEqual(lines[0], 'Date,Slot,Hall,Client,Phone,Event,Guests,Total,Paid,Due,Status,Note');
  assert.match(lines[1], /^2027-01-10,Dinner,Hall A,'=cmd\(\),,,0,1000,0,1000,confirmed,$/);
});
