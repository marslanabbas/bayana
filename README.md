# Bayana — booking diary for marquees, halls and farmhouses

Day 7 of the 100-day SaaS challenge. Live: https://marslanabbas.github.io/bayana/

A free, no-signup booking diary for small venues in Pakistan: shaadi halls, marquees and farmhouses.

- **No double booking.** You cannot save a second booking for a hall, date and slot that is already booked or on hold. A "full day" slot blocks every other slot that day.
- **Bayana and payments.** Each booking shows its total (rent + guests × per-head + extras − discount), every payment and the amount still due. A WhatsApp receipt goes out after each payment.
- **Quotes.** Build a per-head quote and send it on WhatsApp before the client decides.
- **Holds.** Put a date on hold until a set day. The app warns you when a hold has run out.
- **Free-dates link.** Share it on WhatsApp or in your Instagram bio. Clients see which dates and slots are free for the next 120 days and can ask about one on WhatsApp. The link is a snapshot, so share it again after new bookings.
- **Hisaab.** Monthly bookings, booked value and amount due, cash received by payment date, and a list of dues with WhatsApp reminders.
- **Data.** Backup and restore as a JSON file, and a CSV export.

## Privacy

All data stays in the browser's localStorage on the owner's phone. There is no server, no account and no tracking. The free-dates link holds only the venue name, its hall and slot names, the WhatsApp number (if set) and which slots are taken. It never contains client names or amounts.

## Code

- `js/core.js` holds the pure logic (UMD module), tested with `node --test tests/core.test.js`.
- `js/app.js` holds the UI. User text is only ever set with `textContent`.
- The CSP allows only same-origin scripts and styles, with no inline code.
