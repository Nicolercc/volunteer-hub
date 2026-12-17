# Holiday Hands · Coordinator handoff

The volunteer entry point is `prototype/holiday-hands-angel.html` in the isolated `holiday-hands-ui` checkout, branch `feat/holiday-hands-angel`. It has no build step. Mount the file as a static asset beside your coordinator page. For a local demo, run `python3 -m http.server 8080 --bind 127.0.0.1` in the directory containing both pages. Open both with the same browser profile, protocol, host and port. Direct file URLs can isolate storage. Separate devices need a backend.

## Paste into Claude Code

Own only the coordinator screen. Serve the existing volunteer HTML and coordinator UI on the same origin. Read the array at localStorage key `holidayHands.signups.v1` on initial load, window focus and storage changes for that key. A missing key means an empty list. Handle malformed data without writing over it. Merge by ID with fictional fixtures, refreshing changed records in place. Preserve array order for equally qualified volunteers. Never infer contact details. Only assign requested shifts and respect roles, languages and canLift. Keep schedule approval in separate coordinator state. Use simulated messaging. Leave the volunteer HTML intact.

## Example record

```json
{
  "id": "example-id",
  "name": "Maria",
  "shifts": ["8–11 AM", "2–5 PM"],
  "roles": ["Packing"],
  "languages": ["English", "Spanish"],
  "canLift": true,
  "status": "requested"
}
```

- Shift strings use an en dash. The middle shift is `11 AM–2 PM`.
- Roles are Unloading, Packing, Distribution line, Check-in and Interpreter.
- Languages are English, Spanish, Bengali, Punjabi, Hindi/Urdu and Other.
- The volunteer tab remembers the active record via sessionStorage key `holidayHands.currentSignupId`. The roster is in localStorage. Edits replace a record in place. Use the signup ID as the identity, even when two volunteers share a first name.

## Live demo check

Open the coordinator first. In a second tab submit the example above using the fictional first name Maria. Confirm the roster gains one row and both shifts are available. Return to Change shifts, remove the morning shift, select No for lifting and resubmit. Confirm the same ID appears once, with only 2–5 PM and canLift false. Download the card and inspect the time.

DOM tests passed for the record example, validations, repeated clicks, cancelled edits, resubmission, malformed storage and retry controls. Canvas and download calls were simulated at three artwork widths. Visual layout, the PNG pixels and coordinator refresh still need browser verification.
