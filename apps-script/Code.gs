// Volunteer Angels: saves sign-ups from the Vercel page into this Google Sheet.
// Paste into Apps Script (any project), then Deploy > New deployment > Web app.
// Writes to the team Sheet "food-pantry-app".
const SHEET_ID = '1DGJtV13BfBGn6NoO01zQZ9PJl07iIAjLdn-9oSiuqNc';

function doGet() {
  // Live gaps for the page: [{day, need, have}]
  const rows = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Summary').getRange('A2:D6').getValues();
  const out = rows.map((r, i) => ({ day: i + 1, need: Number(r[2]), have: Number(r[3]) }));
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    const name = String(d.name || '').trim().slice(0, 100);
    const email = String(d.email || '').trim().slice(0, 150);
    const phone = String(d.phone || '').trim().slice(0, 30);
    const phone2 = String(d.phone2 || '').trim().slice(0, 30);
    const days = (d.days || []).map(Number).filter(n => n >= 1 && n <= 5);
    const skills = (d.skills || []).map(String).join(', ').slice(0, 200);
    if (!name || !email || !phone || !days.length) return json({ ok: false, error: 'missing fields' });

    const ss = SpreadsheetApp.openById(SHEET_ID);
    const vol = ss.getSheetByName('Volunteers');
    const avail = ss.getSheetByName('Availability');
    const log = ss.getSheetByName('Outreach Log');

    // Reuse the volunteer if the email is already there, else add a new one.
    const volData = vol.getRange(2, 1, Math.max(vol.getLastRow() - 1, 1), 3).getValues();
    let idx = volData.findIndex(r => String(r[2]).toLowerCase() === email.toLowerCase());
    let id;
    if (idx >= 0) {
      id = volData[idx][0];
      vol.getRange(idx + 2, 4, 1, 4).setValues([[phone, phone2, skills, 'Confirmed']]);
    } else {
      const n = volData.filter(r => r[0]).length + 1;
      id = 'V' + String(n).padStart(2, '0');
      vol.getRange(n + 1, 1, 1, 7).setValues([[id, name, email, phone, phone2, skills, 'Confirmed']]);
    }

    // Availability: update their row, or write the first empty row (checkboxes fill to row 200).
    const ids = avail.getRange(2, 1, 199, 1).getValues().map(r => r[0]);
    let row = ids.indexOf(id);
    row = row >= 0 ? row + 2 : ids.indexOf('') + 2;
    const flags = [1, 2, 3, 4, 5].map(n => days.includes(n));
    const now = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd HH:mm');
    avail.getRange(row, 1, 1, 9).setValues([[id, name, phone].concat(flags, [now])]);

    log.appendRow([now.slice(0, 10), id, name, 'Signed up on Volunteer Angels page for Day ' + days.join(', '), 'Website']);
    return json({ ok: true, id: id });
  } finally {
    lock.releaseLock();
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
