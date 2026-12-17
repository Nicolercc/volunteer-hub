/**
 * Volunteer Angels sign-up receiver.
 *
 * WHAT THIS DOES: the sign-up page (site/index.html) sends each form submission here.
 * This script writes it into the volunteer Google Sheet:
 *   - Volunteers tab:   one row per person (a returning email updates their row instead)
 *   - Availability tab: their Day 1..Day 5 checkboxes, so the Summary tab counts them
 *   - Outreach Log tab: one line saying they signed up on the event page
 *
 * HOW TO INSTALL (one time, by someone who can edit the Sheet):
 *   1. Open the Sheet > Extensions > Apps Script. Paste this whole file in, Save.
 *   2. Deploy > New deployment > type "Web app".
 *      Execute as: Me.  Who has access: Anyone.  Click Deploy and approve.
 *   3. Copy the Web app URL (ends in /exec) into SHEET_ENDPOINT in site/index.html.
 *   If you edit this file later: Deploy > Manage deployments > edit > New version.
 *
 * SAFE TO EDIT: the tab names and SKILL_NAMES below. Don't rename columns in the Sheet
 * without changing the row layouts in writeVolunteer_ and writeAvailability_.
 */

const SHEET_ID = '1QNfaEgLiSdcBOiwedsCUKa4GvCIpiUOJLHYr7eXZQWM';
const TAB_VOLUNTEERS = 'Volunteers';
const TAB_AVAILABILITY = 'Availability';
const TAB_LOG = 'Outreach Log';

// The page's skill chips, translated to the words the Sheet already uses.
const SKILL_NAMES = { 'Driver with a car': 'Driver' };

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000); // two people submitting at once must not get the same ID or row
  try {
    const d = JSON.parse(e.postData.contents);
    const err = validate_(d);
    if (err) return reply_({ ok: false, error: err });

    const ss = SpreadsheetApp.openById(SHEET_ID);
    const tz = ss.getSpreadsheetTimeZone();
    const now = new Date();
    const skills = (d.skills || []).map(s => SKILL_NAMES[s] || s).join(', ');

    const id = writeVolunteer_(ss.getSheetByName(TAB_VOLUNTEERS), d, skills);
    writeAvailability_(ss.getSheetByName(TAB_AVAILABILITY), id, d,
      Utilities.formatDate(now, tz, 'yyyy-MM-dd H:mm'));
    ss.getSheetByName(TAB_LOG).appendRow([
      Utilities.formatDate(now, tz, 'yyyy-MM-dd'), id, d.name,
      'Signed up on event page for ' + d.days.map(n => 'Day ' + n).join(', ') +
        (skills ? ' (' + skills + ')' : ''),
      'Sign-up page',
    ]);
    return reply_({ ok: true, id: id });
  } catch (x) {
    return reply_({ ok: false, error: String(x) });
  } finally {
    lock.releaseLock();
  }
}

// Lets you open the /exec URL in a browser to check the deployment is live.
function doGet() { return reply_({ ok: true, message: 'Volunteer sign-up endpoint is running.' }); }

function validate_(d) {
  if (!d || !String(d.name || '').trim()) return 'Missing name';
  if (!/^\S+@\S+\.\S+$/.test(d.email || '')) return 'Bad email';
  if (!Array.isArray(d.days) || !d.days.length) return 'No days picked';
  if (d.days.some(n => [1, 2, 3, 4, 5].indexOf(Number(n)) < 0)) return 'Unknown day';
  d.days = d.days.map(Number);
  return '';
}

// Volunteers: ID | Name | Email | Phone | Secondary Phone | Skills | Status
// Same email as an existing row = same person: update that row and keep their ID.
function writeVolunteer_(sh, d, skills) {
  const rows = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 3).getValues();
  const email = d.email.trim().toLowerCase();
  let maxNum = 0;
  for (let i = 0; i < rows.length; i++) {
    const m = /^V(\d+)$/.exec(rows[i][0]);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
    if (rows[i][0] && String(rows[i][2]).trim().toLowerCase() === email) {
      const r = i + 2;
      sh.getRange(r, 2, 1, 6).setValues([[d.name, d.email, d.phone, d.phone2 || '',
        skills || sh.getRange(r, 6).getValue(), 'Confirmed']]);
      return rows[i][0];
    }
  }
  const id = 'V' + String(maxNum + 1).padStart(2, '0');
  sh.appendRow([id, d.name, d.email, d.phone, d.phone2 || '', skills, 'Confirmed']);
  return id;
}

// Availability: ID | Name | Phone | Day 1..Day 5 | Submitted
// The day columns have checkboxes pre-filled down to row 200, so appendRow would land
// below them. Instead write into the person's existing row, or the first row with no ID.
function writeAvailability_(sh, id, d, stamp) {
  const last = sh.getMaxRows();
  const ids = sh.getRange(2, 1, last - 1, 1).getValues().map(r => r[0]);
  let idx = ids.indexOf(id);
  if (idx < 0) idx = ids.findIndex(v => v === '' || v === null);
  if (idx < 0) { sh.insertRowAfter(last); idx = last - 1; }
  const r = idx + 2;
  const prev = sh.getRange(r, 4, 1, 5).getValues()[0];
  const days = [1, 2, 3, 4, 5].map((n, i) => d.days.indexOf(n) >= 0 || prev[i] === true);
  sh.getRange(r, 1, 1, 9).setValues([[id, d.name, d.phone].concat(days, [stamp])]);
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
