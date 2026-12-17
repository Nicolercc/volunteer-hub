/**
 * Food Pantry Volunteer App
 * Lives inside the Google Sheet (Extensions > Apps Script).
 * Needs a second file in the same project named "Index" (HTML).
 */

const TABS = {
  settings: 'Settings',
  volunteers: 'Volunteers',
  events: 'Events',
  availability: 'Availability',
  summary: 'Summary'
};

const HEADERS = {
  Settings: ['Setting', 'Value'],
  Volunteers: ['Volunteer ID', 'Name', 'Email'],
  Events: ['Event ID', 'Event name', 'Start date', 'End date', 'Volunteers needed per day'],
  Availability: ['Volunteer ID', 'Name', 'Event ID', 'Event name', 'Phone', 'Secondary phone', 'Days available', 'Submitted'],
  Summary: ['Event name', 'Date', 'Day', 'Needed', 'Signed up', 'Short by', "Who's coming"]
};

/** Adds the "Food Pantry" menu when the Sheet opens. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Food Pantry')
    .addItem('1. Set up tabs and sample data', 'setUpSheet')
    .addItem('2. Send invites', 'sendInvites')
    .addItem('Refresh summary', 'refreshSummary')
    .addToUi();
}

/** Creates any missing tabs. Never overwrites a tab that already exists. */
function setUpSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const myEmail = Session.getEffectiveUser().getEmail();
  const start = new Date();
  start.setDate(start.getDate() + 3);
  const end = new Date(start);
  end.setDate(end.getDate() + 4);

  const samples = {
    Settings: [['Web app URL', '']],
    // Made-up people. All sample emails go to you.
    Volunteers: [
      [Utilities.getUuid(), 'Sample Volunteer A', myEmail],
      [Utilities.getUuid(), 'Sample Volunteer B', myEmail],
      [Utilities.getUuid(), 'Sample Volunteer C', myEmail]
    ],
    Events: [['E1', 'Holiday Food Drive', start, end, 3]]
  };

  Object.keys(HEADERS).forEach(function (name) {
    if (ss.getSheetByName(name)) return;
    const sheet = ss.insertSheet(name);
    // Plain text stops Sheets from turning phones and dates into something else.
    if (name === TABS.availability) sheet.getRange('A:G').setNumberFormat('@');
    if (name === TABS.summary) {
      sheet.getRange('A:C').setNumberFormat('@');
      sheet.getRange('G:G').setNumberFormat('@');
    }
    if (name === TABS.events) sheet.getRange('C:D').setNumberFormat('yyyy-mm-dd');
    sheet.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    const rows = samples[name];
    if (rows) sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  });
  refreshSummary();
}

/** Emails every volunteer a personal link for one event. */
function sendInvites() {
  const ui = SpreadsheetApp.getUi();
  const url = getWebAppUrl_();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) {
    ui.alert('Paste your web app URL into the Settings tab first. It should end in /exec.');
    return;
  }

  const answer = ui.prompt('Send invites', 'Event ID (from the Events tab):', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const event = findEvent_(answer.getResponseText().trim());
  if (!event) {
    ui.alert('No event with that ID. Check the Events tab.');
    return;
  }

  fillMissingVolunteerIds_();
  const people = getVolunteers_().filter(function (v) { return v.email; });
  if (people.length > MailApp.getRemainingDailyQuota()) {
    ui.alert('You have ' + people.length + ' volunteers but can only send ' +
      MailApp.getRemainingDailyQuota() + ' more emails today. Nothing was sent.');
    return;
  }
  const ok = ui.alert('Send ' + people.length + ' emails for "' + event.name + '"?', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;

  const failed = [];
  people.forEach(function (v) {
    const link = url + '?event=' + encodeURIComponent(event.id) + '&volunteer=' + encodeURIComponent(v.id);
    try {
      MailApp.sendEmail({
        to: v.email,
        subject: 'Can you volunteer at ' + event.name + '?',
        body: 'Hi ' + v.name + ',\n\n' +
          'We are planning ' + event.name + ' (' + event.days[0].label + ' to ' +
          event.days[event.days.length - 1].label + ') and would love your help.\n\n' +
          'Please tell us which days you can make it. Any number of days helps:\n' + link + '\n\n' +
          'This link is just for you, so please do not forward it.\n\n' +
          'Thank you,\nThe food pantry team'
      });
    } catch (err) {
      failed.push(v.name);
    }
  });
  ui.alert('Sent ' + (people.length - failed.length) + ' emails.' +
    (failed.length ? ' Could not send to: ' + failed.join(', ') : ''));
}

/** Serves the availability page. */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const event = findEvent_(params.event);
  const volunteer = findVolunteer_(params.volunteer);
  const page = HtmlService.createTemplateFromFile('Index');
  const data = event && volunteer
    ? { eventId: event.id, eventName: event.name, days: event.days, volunteerId: volunteer.id, volunteerName: volunteer.name }
    : null;
  // Escaping "<" keeps sheet text from being read as HTML.
  page.dataJson = JSON.stringify(data).replace(/</g, '\\u003c');
  return page.evaluate()
    .setTitle('Volunteer availability')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Called by the page. Checks the answer, then saves or replaces it. */
function submitAvailability(form) {
  const event = findEvent_(form && form.eventId);
  const volunteer = findVolunteer_(form && form.volunteerId);
  if (!event || !volunteer) throw new Error('This link is not valid. Please ask the team for a new one.');

  const phone = cleanPhone_(form.phone);
  const phone2 = cleanPhone_(form.phone2);
  if (!phone) throw new Error('Please enter a phone number.');

  const chosen = Array.isArray(form.days) ? form.days : [];
  const days = event.days
    .map(function (d) { return d.iso; })
    .filter(function (iso) { return chosen.indexOf(iso) !== -1; });
  if (!days.length) throw new Error('Please choose at least one day.');

  // The lock stops two people submitting at once from overwriting each other.
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sheet = getSheet_(TABS.availability);
    const rows = sheet.getDataRange().getDisplayValues();
    let target = rows.length + 1;
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === volunteer.id && rows[i][2] === event.id) target = i + 1;
    }
    sheet.getRange(target, 1, 1, 7).setNumberFormat('@');
    sheet.getRange(target, 1, 1, 8).setValues([[
      volunteer.id, volunteer.name, event.id, event.name, phone, phone2, days.join(', '), new Date()
    ]]);
    refreshSummary();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { count: days.length };
}

/** Rebuilds the Summary tab: one row per event day. Claude reads this tab. */
function refreshSummary() {
  const answers = getSheet_(TABS.availability).getDataRange().getDisplayValues().slice(1);
  const out = [];
  getEvents_().forEach(function (event) {
    event.days.forEach(function (day) {
      const coming = answers.filter(function (r) {
        return r[2] === event.id && r[6].split(', ').indexOf(day.iso) !== -1;
      });
      const people = coming.map(function (r) {
        return r[1] + ' (' + r[4] + (r[5] ? ', backup ' + r[5] : '') + ')';
      });
      out.push([event.name, day.iso, day.label, event.needed, coming.length,
        Math.max(0, event.needed - coming.length), people.join('; ')]);
    });
  });

  const sheet = getSheet_(TABS.summary);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.Summary.length).clearContent();
  }
  if (out.length) sheet.getRange(2, 1, out.length, HEADERS.Summary.length).setValues(out);
}

// ---------- Helpers ----------

function getSheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('The "' + name + '" tab is missing. Run "Set up tabs" first.');
  return sheet;
}

function getWebAppUrl_() {
  const row = getSheet_(TABS.settings).getDataRange().getDisplayValues()
    .filter(function (r) { return r[0] === 'Web app URL'; })[0];
  return row ? row[1].trim() : '';
}

function getVolunteers_() {
  return getSheet_(TABS.volunteers).getDataRange().getDisplayValues().slice(1)
    .filter(function (r) { return r[1]; })
    .map(function (r) { return { id: r[0], name: r[1], email: r[2].trim() }; });
}

function findVolunteer_(id) {
  if (!id) return null;
  return getVolunteers_().filter(function (v) { return v.id === id; })[0] || null;
}

/** New volunteers only need a name and email; this fills in their ID. */
function fillMissingVolunteerIds_() {
  const sheet = getSheet_(TABS.volunteers);
  sheet.getDataRange().getDisplayValues().forEach(function (r, i) {
    if (i > 0 && r[1] && !r[0]) sheet.getRange(i + 1, 1).setValue(Utilities.getUuid());
  });
}

function getEvents_() {
  const zone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  return getSheet_(TABS.events).getDataRange().getValues().slice(1)
    .filter(function (r) { return r[0] && r[2] instanceof Date && r[3] instanceof Date; })
    .map(function (r) {
      return {
        id: String(r[0]),
        name: String(r[1]),
        days: listDays_(
          Utilities.formatDate(r[2], zone, 'yyyy-MM-dd'),
          Utilities.formatDate(r[3], zone, 'yyyy-MM-dd')),
        needed: Number(r[4]) || 0
      };
    })
    .filter(function (e) { return e.days.length; });
}

function findEvent_(id) {
  if (!id) return null;
  return getEvents_().filter(function (e) { return e.id === id; })[0] || null;
}

/** Every day from start to end, inclusive. Capped at 31 days. */
function listDays_(startIso, endIso) {
  const days = [];
  const d = new Date(startIso + 'T12:00:00Z');
  const end = new Date(endIso + 'T12:00:00Z');
  while (d <= end && days.length < 31) {
    days.push({
      iso: Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd'),
      label: Utilities.formatDate(d, 'UTC', 'EEEE, MMM d')
    });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}

function cleanPhone_(value) {
  const phone = String(value || '').trim();
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!/^[+(\d][\d\s().-]*$/.test(phone) || digits.length < 10 || digits.length > 15) {
    throw new Error('Please enter phone numbers with the area code, like 555-555-0100.');
  }
  return phone;
}
