# Family Hub

A wall-mounted family organizer that runs as one web page: today's schedule, the week ahead, kid routines and chores, shared lists, and the dinner plan, with live weather. Built for an always-on tablet in the kitchen, and it works on phones too.

## How it works

- `index.html` is the whole app. Plain HTML, CSS and JavaScript. No build step, no framework, nothing to install.
- It ships with a made-up sample household, so it runs anywhere as a demo.
- A real household's calendar, chores, lists and dinners live in that family's own Google Calendar and Google Sheet. A small Google Apps Script in `apps-script/` hands them to the page as JSON. Each device is given the script address and a passphrase once, and keeps them on that device only.

## Connecting a real household

1. Make a new Google Sheet. Open Extensions, then Apps Script, and paste in `apps-script/Code.gs`. In Project Settings, turn on "Show appsscript.json manifest file" and paste in `apps-script/appsscript.json` (set the time zone to yours).
2. Reload the Sheet. A Family Hub menu appears. Run "Set up the tabs", fill in People and Calendars, then run "Check my calendars".
3. In Apps Script choose Deploy, New deployment, Web app, run as yourself, access for anyone. Copy the web app address that ends in `/exec`.
4. Open the page, tap the "Updated" stamp in the corner, and enter that address and the passphrase from the Family Hub menu. The screen tests the connection and then shows the family.

Every screen polls for changes, so a chore checked on the wall shows up on the phones within a minute. If the internet drops, the page keeps showing the last copy it saved and sends any taps once it is back.

The script asks Google for the narrowest access that works: read-only calendar, only the one Sheet it lives in, read-only Gmail for school mail, and permission to set up its own hourly mail check.

## Updating the Google script

When `apps-script/` changes, paste both files in again, save, reload the Sheet, and run Family Hub, Set up the tabs. It adds any new tabs, columns and settings and leaves your rows alone. Google asks for any new permissions at that point. Then publish again: Deploy, Manage deployments, the pencil, Version: New version, Deploy. The page also works with an older script. It just hides what that script cannot do yet.

## The Sheet's tabs

Each tab's header cell has a note that explains it. You fill in:

- **Settings**: family name, town, latitude and longitude for the weather, the grocery note and order day, the text for a night with no dinner, **Pay per check** (what one chore check earns, blank means 0.50) and **School mail search**.
- **People**, **Calendars**, **Event rules**, **Routines**, **Quick add**: who is who, which calendars to show, and the daily routines.
- **Chores**: Who, When, Emoji, Chore, Skip on practice days?, Checks. Who is a kid's name, Both (each kid does their own) or Shared (one job either kid can do, shown to both). A chore name that starts with Shared works like Shared, and one that starts with Solo works like Both. When can be every day, school days, weekends, day names, Once a week, Once a month, a day of the month like 15th, a weekday of the month like Last Friday, or As needed (a parent hands it out from a phone). Checks is what the chore is worth: blank is 1, and 0 means no money.
- **Dinners**: the week's dinners. Day is optional: the night it is planned for.
- **School senders**: one row per teacher or keyword, the kid it belongs to, and Teacher? yes when everything that teacher posts needs a look.

The hub keeps the rest: **Lists** and **State** (the shared lists, check-offs and dinner picks), **Chore log** (one row per chore check that earns money, marked when a parent taps Paid on a phone), **Photos** (a small round picture for anyone on People, chosen on the Connect screen) and **School** (one row per school post).

## Chores and chore money

Each kid's panel on the wall shows what that kid has earned and not been paid yet, the same way for every kid. A shared chore counts as done for both kids once either one checks it. If the other kid did it, the tile says who, and tapping it adds a check for helping too. Only a kid who taps earns for it.

On a phone, each kid's chores end with Give a chore, which hands out any chore for today (As needed ones are listed first) and can take one back. The Paid button asks before it clears what that kid has earned, and the Chore log keeps the record. With an older script, the page leaves out money and handing out chores.

## School mail

The hub can read school emails from ParentSquare and show the posts that need a look, with any dates it finds in them. In the Sheet, run Family Hub, Turn on school mail. It reads the mail once, then checks again every hour (Check school mail now does it on the spot). It only reads mail that matches the School mail search setting, never sends or changes mail, and never keeps the sign-in part of a post's link.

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
- `?decor=off` stops the falling snow and holds the string lights still, to rest a screen that is always on (this one also works on the wall itself)

## Target device

The wall screen is a Fire HD 10 (2021) running a kiosk browser on the system WebView, which is frozen at Chromium 120. Keep the page free of anything newer than Chrome 120.

## Seasons

Colors and decorations come from a token pack chosen by the `data-season` attribute on the `<html>` tag. The first pack is `christmas`. The snow, the string lights and the countdown to Christmas only show with that pack.
