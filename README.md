# Family Hub

A wall-mounted family organizer that runs as one web page: today's schedule, the week ahead, kid routines and chores with chore money, school news, shared lists, and the dinner plan, with live weather. Built for an always-on tablet in the kitchen, and it works on phones too.

## How it works

- `index.html` is the whole app. Plain HTML, CSS and JavaScript. No build step, no framework, nothing to install.
- It ships with a made-up sample household, so it runs anywhere as a demo.
- A real household's calendar, chores, lists and dinners live in that family's own Google Calendar and Google Sheet. A small Google Apps Script in `apps-script/` hands them to the page as JSON. Each device is given the script address and a passphrase once, and keeps them on that device only.

## The screens

- **Home**: the time, the weather, what is next today (or tomorrow, in the evening), tonight's dinner, the lists, and how each kid is doing.
- **Week**: today first, then the next six days, with events, weather and each night's dinner.
- **The kids' tab** shows the kids' first initials (R & W in the sample). It has a **Today / School** switch at the top. Today is each kid's routines and chores, with what that kid has earned and not been paid yet. School is the school news (see School mail below). When school posts need a look, the tab shows how many.
- **Lists**: the grocery list and the family to-do list. Tap an item to check it off. **Edit** (it reads Done while it is on) lets you tap an item to take it off the list. Clear and Edit both give you a few seconds to tap Put back, which brings back everything taken off in those seconds, each in its old place.
- **Dinner**: the week's dinners and the night each one is planned for. Tap a dinner to pick its night or mark it made. Tap a night at the bottom to pick its dinner. A dinner marked made keeps its night until someone taps Not made yet.
- **Connect** (tap the Updated stamp): connects the screen to your Sheet, and once it is connected, a **Photos** card where you choose a photo for anyone on the People tab. The photo shows inside that person's circle everywhere.

Phones get two things the wall does not: **Give a chore** at the end of each kid's chores, and the **Paid** button for chore money. A phone can also open a school post in ParentSquare. The wall never leaves the page.

## Connecting a real household

1. Make a new Google Sheet. Open Extensions, then Apps Script, and paste in `apps-script/Code.gs`. In Project Settings, turn on "Show appsscript.json manifest file" and paste in `apps-script/appsscript.json` (set the time zone to yours).
2. Reload the Sheet. A Family Hub menu appears. Run "1. Set up the tabs", fill in People and Calendars, then run "2. Check my calendars".
3. In Apps Script choose Deploy, New deployment, Web app, run as yourself, access for anyone. Copy the web app address that ends in `/exec`.
4. Open the page, tap the "Updated" stamp in the corner, and enter that address and the passphrase ("3. Show the passphrase" in the menu). The screen tests the connection and then shows the family.
5. Optional: fill in the School senders tab and run "4. Turn on school mail" (see School mail below).

Every screen polls for changes, so a chore checked on the wall shows up on the phones within a minute. If the internet drops, the page keeps showing the last copy it saved and sends any taps once it is back.

The script asks Google for the narrowest access that works: read-only calendar, only the one Sheet it lives in, read-only Gmail for school mail, and permission to set up its own hourly mail check.

## Updating the Google script

When `apps-script/` changes (version 1.1.0 is a change like this), do these steps once:

1. In Apps Script, paste in both `Code.gs` and `appsscript.json` again, replacing what is there, and save.
2. Reload the Sheet and run Family Hub, "1. Set up the tabs". It adds the new tabs, columns and settings and leaves your rows alone. Google asks for the new permissions here (read-only Gmail and the hourly check). If it says Google hasn't verified this app, that is normal for a script you wrote yourself: choose Advanced, then Go to the project, then allow.
3. For school news: fill in the School senders tab, then run "4. Turn on school mail". Run it from the Google account that gets the school emails, since it reads the mailbox of whoever turns it on.
4. Publish the new version: Deploy, Manage deployments, the pencil, Version: New version, Deploy. The web app address stays the same, so every screen stays connected. Do this after step 2, never before: until the new permissions are accepted, every screen says it cannot reach Google.

The page also works with an older script. It just hides what that script cannot do yet: Edit on the lists, photos, chore money, handing out chores, and the School switch.

## The Sheet's tabs

Each tab's header cell has a note that explains it. You fill in:

- **Settings**: one setting per row. Family name, Town, Latitude and Longitude (for the weather), Grocery note, Grocery order day, No dinner pick text (what a night with no dinner says), **Pay per check** (what one chore check earns, like 0.50; blank means 0.50) and **School mail search** (the Gmail search that finds school mail; blank means mail from ParentSquare in the last 21 days).
- **People**: Name, Short (the letters in their circle), Color, Kid? (yes for each child) and Also called (other names used in calendar titles).
- **Calendars**, **Event rules**, **Routines**, **Quick add**: which calendars to show, short names and packing lists for events, the daily routines, and the grocery quick-add buttons.
- **Chores**: Who, When, Emoji, Chore, Skip on practice days?, Checks.
  - Who is a kid's name, Both (each kid does their own) or Shared (one job either kid can do, shown to both). A chore name that starts with Shared works like Shared, and one that starts with Solo works like Both.
  - When can be blank (every day), School days, Weekends, day names like Mon, Thu, Once a week, Once a month, a day of the month like 15th, a weekday of the month like 1st Saturday or Last Friday, or As needed (a parent hands it out from a phone). This column used to be called Day, and old tabs still work.
  - Checks is what the chore is worth: blank is 1, and 0 means no money.
- **Dinners**: Week of (the Sunday that week starts, or blank for every week), Dinner, Short name, Emoji, Note, Easy?, and **Day** (optional: the night it is planned for, like Tue). Next week's dinners show on the Week screen.
- **School senders**: Sender or title has (a word found in the sender's name, the class group or the post title, like a teacher's last name), For (a kid's name from People) and Teacher? (yes when everything that teacher posts needs a look, except newsletters).

The hub keeps the rest, so they are best left alone:

- **Lists** and **State**: the shared lists, check-offs, chores handed out, and dinner picks.
- **Chore log**: Date, Name, Chore, Checks, Amount, Paid on. One row per chore check that earns money. Paid on gets a date when a parent taps Paid on a phone. Rows older than 400 days are cleared.
- **Photos**: Name, Picture, Updated. A small round picture for anyone on People. Delete a row to remove that picture.
- **School**: Id, Received, From, For, Title, Text, Kind, Dates, Link, Reviewed. One row per school post. Kind is action (needs a look), info or newsletter. Reviewed is yes once someone taps Got it. Rows older than 120 days are cleared.

## Chores and chore money

Each kid's panel on the wall shows what that kid has earned and not been paid yet, the same way for every kid. A shared chore counts as done for both kids once either one checks it. If the other kid did it, the tile says who, and tapping it adds a check for helping too. Only a kid who taps earns for it.

On a phone, each kid's chores end with Give a chore, which hands out any chore for today (As needed ones are listed first) and can take one back. The Paid button asks before it clears what that kid has earned, and the Chore log keeps the record. With an older script, the page leaves out money and handing out chores.

## School mail

The hub can read school emails from ParentSquare and show the posts that need a look, with any dates it finds in them. In the Sheet, run Family Hub, "4. Turn on school mail". It reads the mail once, then checks again every hour ("Check school mail now" does it on the spot, and "Turn off school mail" stops the hourly check). It reads the mailbox of whoever turns it on. It only reads mail that matches the School mail search setting, never sends or changes mail, and never keeps the sign-in part of a post's link.

On the kids' tab, switch from Today to School:

- **Needs a look**: posts that ask something of you, newest first, with the dates in them and a **Got it** button. The School switch and the kids' tab count these.
- **Coming up**: every date found in any post over the next three weeks, in order.
- **Everything else**: the last two weeks of news, newsletters, and posts you already marked Got it. **See older** opens every post the hub has kept.

Tap any post to read all of it. A post you marked Got it can be put back with **Put back**. On a phone the post also has an **Open in ParentSquare** button.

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
- `?demoFill=1` fills the sample with a lived-in day: check-offs, crossed-off list items and dinner picks
- `?demo=1` keeps the Demo button on a connected screen, for trying the demo controls with real data
- `?decor=off` stops the falling snow and holds the string lights still, to rest a screen that is always on (this one also works on the wall itself)

Each screen has its own address too: `#home`, `#week`, `#kids` (Today), `#school`, `#lists`, `#dinner` and `#setup`.

## Target device

The wall screen is a Fire HD 10 (2021) running a kiosk browser on the system WebView, which is frozen at Chromium 120. Keep the page free of anything newer than Chrome 120.

## Seasons

Colors and decorations come from a token pack chosen by the `data-season` attribute on the `<html>` tag. The first pack is `christmas`. The snow, the string lights and the countdown to Christmas only show with that pack.
