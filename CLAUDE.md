# Food Pantry Volunteer App: Claude Code Handoff

Date: 2026-12-16 | Owner: Marc, with a Pursuit hackathon team | Build budget: about 1 hour

## Your job

Get this app running in a real Google account, test it end to end, and fix what breaks. The code is already written. **Do not rewrite it or change the stack** unless something cannot work.

Start by asking Marc two things:
1. Is there already a Google Sheet with this script in it, or should you create one?
2. Which Google account should own it? (Personal Gmail is safest; school or work accounts may block public pages.)

## What the app does

1. A team member clicks **Food Pantry > 2. Send invites** in a Google Sheet and enters an event ID.
2. Each volunteer gets an email with a personal link.
3. The link opens a page where they enter a phone number, an optional secondary phone, and check any combination of event days.
4. The answer is saved to the Sheet. Submitting again replaces the earlier answer.
5. The Summary tab shows who is coming each day, how to reach them, and how many people are still needed.
6. A team member asks Claude, through its Google Drive connector, "Which days are short on volunteers?"

## Stack and why

- **Google Sheet:** the team wants the data in a spreadsheet, so it is also the database.
- **Google Apps Script:** sends email, hosts the page, and writes rows. No server or API keys.
- **Claude's Google Drive connector:** meets the hackathon's "use an API or MCP" rule. The team chose this. It is set up in Claude's settings, not in this code, and the web page does not call it.

## Files

| File | Purpose |
|---|---|
| `src/Code.gs` | Server code: menu, setup, invites, saving, summary |
| `src/Index.html` | Volunteer page |
| `src/appsscript.json` | Settings: time zone, and a web app that runs as the owner and is open to anyone |
| `test/run.js` | Tests with fake Google services. Run `node test/run.js` |

**Current status:** tests pass against the fakes, and the page was checked in a phone-sized browser. **Nothing has run in a real Google account yet.**

## Data

| Tab | Columns |
|---|---|
| Settings | Setting, Value (holds `Web app URL`) |
| Volunteers | Volunteer ID, Name, Email |
| Events | Event ID, Event name, Start date, End date, Volunteers needed per day |
| Availability | Volunteer ID, Name, Event ID, Event name, Phone, Secondary phone, Days available, Submitted |
| Summary | Event name, Date, Day, Needed, Signed up, Short by, Who's coming |

The page sends `submitAvailability({ eventId, volunteerId, phone, phone2, days })`, where `days` is a list of `YYYY-MM-DD` strings.

Code finds columns by position. If you change a column, update `HEADERS`, every place that reads it, and the test.

## Setup steps

Steps marked **[Marc]** need his browser or sign-in. Stop and ask him. Never ask him to paste a password or token.

1. Run `node test/run.js`. It should print `ALL PASS`.
2. Check `node --version`. clasp, Google's command-line tool for Apps Script, needs Node 22 or later. Install it with `npm install -g @google/clasp`.
3. **[Marc]** Turn on the Apps Script API at https://script.google.com/home/usersettings.
4. **[Marc]** Run `clasp login` and pick the account that will own the Sheet.
5. Connect the project. Back up `src/` first, because these commands may overwrite local files such as `appsscript.json`; restore them afterward.
   - **No Sheet yet:** `clasp create-script --type sheets --title "Food Pantry Volunteers" --rootDir src`
   - **Sheet exists:** get the script ID from Apps Script > Project Settings, then `clasp clone-script <scriptId> --rootDir src`. Show Marc any differences from these files before continuing.
   - Confirm that `.clasp.json` points to `src`, so the test file is never uploaded.
6. Run `clasp push`. **It replaces everything in the online project.** If Marc already had a script there, get his OK first.
7. **[Marc]** Open the Sheet (`clasp open-container`), reload it, and choose **Food Pantry > 1. Set up tabs and sample data**. He approves the permissions. An "unverified app" warning is normal for his own script.
8. Run `clasp create-deployment --description "v1"` and note the deployment ID.
9. **[Marc]** Paste `https://script.google.com/macros/s/<deploymentId>/exec` into the Settings tab, beside `Web app URL`.
10. Run the checks below.

**After any code change:** `clasp push`, then `clasp update-deployment <deploymentId>`. Reusing the ID keeps emailed links working. A push alone does not update the live page.

If clasp is blocked or takes more than about 10 minutes, switch to pasting: Sheet > Extensions > Apps Script, paste in both files (name the HTML file `Index`), then Deploy > New deployment > Web app, run as **Me**, access **Anyone**.

Check `clasp --help` if a command fails. Names changed between versions 2 and 3; these are version 3.

## Done when

- [ ] The link opens in an incognito window without a Google sign-in
- [ ] Sending invites for `E1` delivers three sample emails to the Sheet owner
- [ ] Choosing days 1, 3, and 5 on a phone updates the right Summary rows
- [ ] Submitting again from the same link replaces the answer and adds no second row
- [ ] No phone number, or no days, shows a clear error
- [ ] A changed or broken link shows "This link isn't working"
- [ ] Phone numbers appear in the Sheet exactly as typed
- [ ] Claude, with Google Drive connected to the same account, correctly names the short days from the Summary tab

## Rules

- **Git:** never push to a repo, and never delete anything from one, without asking Marc first.
- **Emails:** ask before sending to anyone other than the Sheet owner.
- **Data:** use made-up people and phone numbers. Keep the Sheet private to the team.
- **Secrets:** never commit `.clasprc.json`; it holds sign-in tokens. Ask before committing `.clasp.json`, which holds the script ID.
- **Names:** use the same field names in the page, the server code, and the tests.
- **Explain:** say briefly why before adding a tool or changing a design decision.

## Known limits

- Personal Gmail accounts can email about 100 recipients a day.
- Anyone holding a volunteer's link can submit as that volunteer. Fine for a demo; there are no logins.
- Submitting does not prefill earlier answers.
- Editing Events does not update Summary until **Refresh summary** is clicked or someone submits.
- Events are capped at 31 days.

## Out of scope

Logins, reminders, text messages, a separate admin dashboard, shift times within a day, and a volunteer sign-up page.

## Still open

- Organizers need to confirm that using the connector in the workflow meets the API/MCP rule. If not, the backup is an API call from Apps Script: the Claude API if someone has a key (send only days and headcounts, and keep the key in Script Properties), or the Open-Meteo weather API, which needs no key.
- The team has not formally approved these defaults: whole days, an existing volunteer list, and an optional secondary phone. Build with them unless Marc says otherwise.
