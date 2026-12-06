# Family Hub

A wall-mounted family organizer that runs as one web page: today's schedule, the week ahead, kid routines and chores, shared lists, and the dinner plan, with live weather. Built for an always-on tablet in the kitchen, and it works on phones too.

## How it works

- `index.html` is the whole app. Plain HTML, CSS and JavaScript. No build step, no framework, nothing to install.
- It ships with a made-up sample household, so it runs anywhere as a demo.
- A real household's calendar, chores, lists and dinners live in that family's own Google Calendar and Google Sheet. A small Google Apps Script in `apps-script/` hands them to the page as JSON. Each device is given the script address and a passphrase once, and keeps them on that device only.

## Privacy

This repository is public, so nothing personal belongs in it: no names, no addresses, no calendar details, no passphrases, no script addresses. Real data stays in the family's own Google account. The `local/` folder is ignored by git and is only used for previewing on your own computer.

## Preview on your computer

From this folder:

```
python -m http.server 8766
```

Then open `http://localhost:8766`. Useful switches on the end of the address:

- `?sample=1` shows the sample household, exactly as the public site does
- `?demoDay=0` through `?demoDay=6` pretends it is Sunday through Saturday
- `?demoTime=morning`, `afternoon`, `evening`, or a time like `?demoTime=18:45`

## Target device

The wall screen is a Fire HD 10 (2021) running a kiosk browser on the system WebView, which is frozen at Chromium 120. Keep the page free of anything newer than Chrome 120.

## Seasons

Colors and decorations come from a token pack chosen by the `data-season` attribute on the `<html>` tag. The first pack is `christmas`.
