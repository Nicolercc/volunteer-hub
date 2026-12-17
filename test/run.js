// Runs Code.gs against a small fake of Google's services.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), crypto = require('crypto');
const pad = n => String(n).padStart(2, '0');
const iso = d => d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? '');
class Sheet {
  constructor() { this.c = []; }
  getLastRow() { let n = 0; this.c.forEach((r, i) => { if (r && r.some(x => x !== '' && x != null)) n = i + 1; }); return n; }
  grid(f) { const n = Math.max(1, this.getLastRow()), w = Math.max(1, ...this.c.map(r => r ? r.length : 0)); return Array.from({ length: n }, (_, i) => Array.from({ length: w }, (_, j) => f((this.c[i] || [])[j] ?? ''))); }
  getDataRange() { return { getValues: () => this.grid(x => x), getDisplayValues: () => this.grid(iso) }; }
  getRange(r, c, h = 1, w = 1) {
    const s = this, o = {
      setNumberFormat: () => o, setFontWeight: () => o,
      setValue: v => o.setValues([[v]]),
      setValues: v => { assert.equal(v.length, h); v.forEach((row, i) => { assert.equal(row.length, w); row.forEach((x, j) => { (s.c[r - 1 + i] ??= [])[c - 1 + j] = x; }); }); return o; },
      clearContent: () => { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (s.c[r - 1 + i]) s.c[r - 1 + i][c - 1 + j] = ''; return o; }
    }; return o;
  }
  setFrozenRows() {}
}
const sheets = {}, mails = [], alerts = [];
let promptText = 'E1', tpl;
const ui = { ButtonSet: {}, Button: { OK: 1, YES: 2 }, alert: m => { alerts.push(m); return 2; }, prompt: () => ({ getSelectedButton: () => 1, getResponseText: () => promptText }) };
const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => sheets[n] = new Sheet(), getSpreadsheetTimeZone: () => 'UTC' };
const ctx = vm.createContext({
  Date, SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ui, flush() {} },
  Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
  Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d, z, f) => f === 'yyyy-MM-dd' ? iso(d) : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' }) },
  MailApp: { getRemainingDailyQuota: () => 100, sendEmail: m => mails.push(m) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  HtmlService: { createTemplateFromFile: () => tpl = { evaluate() { const o = { setTitle: () => o, addMetaTag: () => o }; return o; } } }
});
vm.runInContext(fs.readFileSync(__dirname + '/../src/Code.gs', 'utf8'), ctx);
ctx.setUpSheet();
const days = ctx.getEvents_()[0].days; assert.equal(days.length, 5);
ctx.sendInvites(); assert.equal(mails.length, 0); // no URL yet
sheets.Settings.c[1][1] = 'https://script.google.com/macros/s/abc/exec';
sheets.Volunteers.c.push(['', 'New Person', 'n@example.com']);
ctx.sendInvites(); assert.equal(mails.length, 4); assert(sheets.Volunteers.c[4][0]);
const link = new URL(mails[0].body.match(/https:\S+/)[0]), p = Object.fromEntries(link.searchParams);
ctx.doGet({ parameter: p }); const page = tpl.dataJson; assert(JSON.parse(page).days.length === 5);
ctx.doGet({ parameter: { event: 'E1', volunteer: 'nope' } }); assert.equal(tpl.dataJson, 'null');
ctx.doGet(); assert.equal(tpl.dataJson, 'null');
const f = { eventId: 'E1', volunteerId: p.volunteer, phone: '555-555-0100', phone2: '(555) 555-0101', days: [days[0].iso, days[2].iso, days[4].iso] };
ctx.submitAvailability(f);
assert.deepEqual(sheets.Summary.grid(x => x).slice(1).map(r => r[4]), [1, 0, 1, 0, 1]);
ctx.submitAvailability({ ...f, phone2: '', days: [days[1].iso] }); // replaces
assert.equal(sheets.Availability.getLastRow(), 2);
ctx.submitAvailability({ ...f, volunteerId: sheets.Volunteers.c[2][0], days: [days[1].iso, '1999-01-01'] });
assert.deepEqual(sheets.Summary.grid(x => x).slice(1).map(r => r[4]), [0, 2, 0, 0, 0]);
assert.equal(sheets.Summary.c[2][5], 1);
for (const bad of [{ phone: '' }, { phone: '=1+1' }, { phone: '123' }, { phone2: 'abc' }, { days: [] }, { days: ['1999-01-01'] }, { volunteerId: 'x' }])
  assert.throws(() => ctx.submitAvailability({ ...f, ...bad }));
console.log('ALL PASS\n' + JSON.stringify(sheets.Summary.c[2]));
fs.writeFileSync(__dirname + '/page.html', fs.readFileSync(__dirname + '/../src/Index.html', 'utf8').replace('<?!= dataJson ?>', page)
  .replace('<script>', '<script>window.google={script:{run:{withSuccessHandler(s){this.s=s;return this},withFailureHandler(){return this},submitAvailability(f){window.sent=f;this.s({count:f.days.length})}}}};</script><script>'));
