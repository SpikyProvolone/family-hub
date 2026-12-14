# Family Hub

A wall-mounted family organizer that runs as one web page: today's schedule, the week ahead and a month calendar, kid routines and chores with chore money, a look back at past weeks of chores, school news with its dates on the calendar, shared lists, and Grocery & Meals (the dinner plan, past weeks of dinners and the family's favorites), with live weather. Built for an always-on tablet in the kitchen, and it works on phones too.

## How it works

- `index.html` is the whole app. Plain HTML, CSS and JavaScript. No build step, no framework, nothing to install.
- It ships with a made-up sample household, so it runs anywhere as a demo. The sample has a month of made-up events, about six weeks of made-up chore days and about three months of made-up dinners and grocery trips, so Month, Look back, Past weeks and Favorites have something to show.
- A real household's calendar, chores, lists and dinners live in that family's own Google Calendar and Google Sheet. A small Google Apps Script in `apps-script/` hands them to the page as JSON. Each device is given the script address and a passphrase once, and keeps them on that device only.

## The screens

- **Home**: the time, the weather, what is next today (or tomorrow, in the evening), tonight's dinner, the lists, and how each kid is doing.
- **Week**: Sunday to Saturday, with events, weather for the days ahead and each night's dinner. Days already gone this week are faded. A switch at the top picks **This week**, **Next week** or **Month**. On the wall, tapping a day opens everything on it, like the Month. On a phone, Week opens at today. Dates found in school posts show after the calendar's own events (see School mail below).
- **Month** (in the Week switch): a calendar of the whole month with every event, and the school dates after them. The arrows go up to 12 months either way, and Today comes back to this month. On the wall each day shows its first events and how many more there are; tap a day to see all of it. On a phone each day shows colored dots, and tapping a day lists its events under the calendar. The last few months you looked at are kept on the device, so they still show after a reload with no internet.
- **The kids' tab** shows the kids' first initials (R & W in the sample). It has a **Today / School / Look back** switch at the top. Today is each kid's routines and chores, with what that kid has earned and not been paid yet. School is the school news (see School mail below). Look back is how the chores went in past weeks (see Look back below). When school posts need a look, the tab shows how many.
- **Lists**: the grocery list and the family to-do list. Tap an item to check it off. **Edit** (it reads Done while it is on) lets you tap an item to take it off the list. Clear and Edit both give you a few seconds to tap Put back, which brings back everything taken off in those seconds, each in its old place.
- **Grocery & Meals** (Meals on a phone): a switch at the top picks **This week**, **Past weeks** or **Favorites** (see Grocery & Meals below).
- **Settings**: the cog in the bottom bar on the wall, or at the top right on a phone. The Updated stamp opens it too (see Settings below).

An event from a calendar whose Belongs to is blank (see The Sheet's tabs) shows just what it is: its title and time, with no name and no circle, everywhere it appears.

Phones get things the wall does not: **Give a chore** at the end of each kid's chores, the **Paid** button for chore money, and fixing a day in Look back. A phone can also open a school post in ParentSquare. The wall never leaves the page.

The wall goes back to Home after two minutes with no taps, so it never stays on next week, another month, a past week or Settings.

## Connecting a real household

1. Make a new Google Sheet. Open Extensions, then Apps Script, and paste in `apps-script/Code.gs`. In Project Settings, turn on "Show appsscript.json manifest file" and paste in `apps-script/appsscript.json` (set the time zone to yours).
2. Reload the Sheet. A Family Hub menu appears. Run "1. Set up the tabs", fill in People and Calendars, then run "2. Check my calendars".
3. In Apps Script choose Deploy, New deployment, Web app, run as yourself, access for anyone. Copy the web app address that ends in `/exec`.
4. Open the page, tap the cog (in the bottom bar on the wall, at the top right on a phone), and enter that address and the passphrase ("3. Show the passphrase" in the menu). The screen tests the connection and then shows the family.
5. Optional: fill in the School senders tab and run "4. Turn on school mail" (see School mail below).
6. Optional: have your weekly meal planning fill in the Food summary tab (see Grocery & Meals below).

Every screen polls for changes, so a chore checked on the wall shows up on the phones within a minute. If the internet drops, the page keeps showing the last copy it saved and sends any taps once it is back.

The script asks Google for the narrowest access that works: read-only calendar, only the one Sheet it lives in, read-only Gmail for school mail, and permission to set up its own hourly mail check.

## Settings

Tap the cog to open Settings. On a connected screen it shows, in this order:

- **Check the connection**: asks the script for this week and next and says how many calendar events it found, or what is wrong.
- **Reload this screen**: loads the page fresh. This is how to pick up a new version on the wall, which has no address bar. It is new in page 1.2, so the update from 1.1 to 1.2 needs another way once (see Updating the Google script).
- A small version line, like "Page 1.2.2 · Google script 1.2.0".
- **Family photos**: choose a photo for anyone on the People tab. It shows inside that person's circle everywhere.
- **Set up another screen**: a link that connects another screen by itself. It carries the passphrase, so send it only to yourself. For a Home Screen icon on an iPhone, open the icon, tap the cog at the top, and paste the link there.
- **Disconnect this screen**: asks to make sure, then forgets the script address, the passphrase and everything this screen saved, and goes back to the sample.
- **Back to Home**.

On the wall, Set up another screen and Disconnect this screen only work with a press and hold of 2 seconds (the button fills up while you hold, or counts down when the device asks for less motion), so a passing tap never changes anything. On a phone they are plain taps. A screen that is not connected yet shows **Connect this screen** instead, with Reload this screen too.

## Updating the Google script

The script is at version 1.2.0. To update from 1.1.0:

1. In Apps Script, paste in `Code.gs` again, replacing what is there, and save. `appsscript.json` has not changed.
2. Publish the new version: Deploy, Manage deployments, the pencil, Version: New version, Deploy. The web app address stays the same, so every screen stays connected.
3. Once the new `index.html` is live too, load it on the wall and on every phone. Pick a quiet moment, when nobody is in the middle of a chore. An open screen keeps running the page it loaded until then, and an old page does chores the old way: a chore moved to a sister for the day stays where the Sheet puts it, and a chore worth extra checks pays its usual Checks.
   - **The wall**: the 1.1 page has no Reload this screen yet, and no address bar. Use the kiosk browser's own reload (most kiosk browsers have one in their menu or settings), or close the kiosk browser and open it again, or restart the tablet. If none of those works, there is a last resort on the wall itself: tap Updated in the bottom bar to open Settings, tap **Setup link for another screen**, then **Copy the link**. Then tap **Disconnect this screen** and **Yes, disconnect**: the screen loads the new page and shows the sample. Tap the cog, then press and hold the first box and paste the link there: the screen connects by itself. Do this only while the wall says Updated, so no taps are still waiting to be sent.
   - **Every phone**: close the Home Screen icon and open it again, or reload the page in the browser.
   - From 1.2 on, every screen has **Reload this screen** in Settings, so a later update is one tap there.

There are no new permissions, and there is no need to run Set up the tabs (running it anyway is harmless). The first time a screen reaches the new version, the script brings every tab's header and note up to date and adds the Food summary tab, leaving your rows alone. At its next hourly check it reads the school posts in the School mail search again with the newer sorting and date finding ("Check school mail now" does it right away), and every Got it stays as it was.

Coming from 1.0.0, do these steps once instead:

1. In Apps Script, paste in both `Code.gs` and `appsscript.json` again, replacing what is there, and save.
2. Reload the Sheet and run Family Hub, "1. Set up the tabs". It adds the new tabs, columns and settings and leaves your rows alone. Google asks for the new permissions here (read-only Gmail and the hourly check). If it says Google hasn't verified this app, that is normal for a script you wrote yourself: choose Advanced, then Go to the project, then allow.
3. For school news: fill in the School senders tab, then run "4. Turn on school mail". Run it from the Google account that gets the school emails, since it reads the mailbox of whoever turns it on.
4. Publish the new version as above. Do this after step 2, never before: until the new permissions are accepted, every screen says it cannot reach Google.
5. Reload every screen, as in step 3 above.

The page also works with an older script. It just hides what that script cannot do yet. With 1.1.0 it hides Month, Look back, Past weeks and Favorites (the Grocery & Meals switch shows only This week), Take off for school dates (the dates still show), the ×2 and ×3 marks, Other chores, and the choices in Give a chore (who gets it, how many checks, and Who did it); Give a chore still hands out and takes back chores as before. A routine set to Every 2 days shows every day with a script older than 1.2.0. A 1.1.0 script also still shows the events of a calendar with a blank Belongs to under Everyone. With 1.0.0 it also hides Edit on the lists, photos, chore money, handing out chores, and the School switch.

## The Sheet's tabs

Each tab's header cell has a note that explains it. You fill in:

- **Settings**: one setting per row. Family name, Town, Latitude and Longitude (for the weather), Grocery note, Grocery order day, No dinner pick text (what a night with no dinner says), **Pay per check** (what one chore check earns, like 0.50; blank means 0.50) and **School mail search** (the Gmail search that finds school mail; blank means mail from ParentSquare in the last 21 days).
- **People**: Name, Short (the letters in their circle), Color, Kid? (yes for each child) and Also called (other names used in calendar titles).
- **Calendars**, **Event rules**, **Routines**, **Quick add**: which calendars to show, short names and packing lists for events, the daily routines, and the grocery quick-add buttons. On Calendars, Belongs to is a name from the People tab, or Everyone, or House. Leave it blank to show that calendar's events without a name. An event that names a kid in its title, or that an Event rules row gives a Who, still shows that kid.
  - On Routines, Days can be blank (every day), School days, Weekends, or Every 2 days (also Every other day, and Every 3 days up to Every 7 days). After a kid checks one off, it skips her list on the days in between and is back the day it is due, for each kid on her own. If that day goes by without a check, it comes back first with a small bell and "Tonight for sure" ("Today for sure" on a Morning or After school routine). The bell stays until she does it, for up to 8 days after her last check.
- **Chores**: Who, When, Emoji, Chore, Skip on practice days?, Checks.
  - Who is a kid's name, Both (each kid does their own) or Shared (one job either kid can do, shown to both). A chore name that starts with Shared works like Shared, and one that starts with Solo works like Both.
  - When can be blank (every day), School days, Weekends, day names like Mon, Thu, Once a week, Once a month, a day of the month like 15th, a weekday of the month like 1st Saturday or Last Friday, or As needed (a parent hands it out from a phone). This column used to be called Day, and old tabs still work.
  - Checks is what the chore is worth: blank is 1, and 0 means no money.
- **Dinners**: Week of (the Sunday that week starts, or blank for every week), Dinner, Short name, Emoji, Note, Easy?, and **Day** (optional: the night it is planned for, like Tue). Next week's dinners show on the Week screen. Last week's rows can stay until the new week is planned; Past weeks shows them with the Mark made taps from that week.
- **School senders**: Sender or title has (a word found in the sender's name, the class group or the post title, like a teacher's last name), For (a kid's name from People) and Teacher? (yes for a teacher: everything that teacher posts needs a look, though a newsletter only during its first week).

The hub keeps the rest, so they are best left alone:

- **Lists** and **State**: the shared lists, check-offs, chores handed out for a day, dinner picks, school dates taken off the calendar, and what was on each kid's chore list each day. State keeps about a year of check-offs and chore lists, so Look back can show past weeks, and about 400 days of Mark made taps.
- **Chore log**: Date, Name, Chore, Checks, Amount, Paid on. One row per chore check that earns money, dated the day the chore was done. Paid on gets a date when a parent taps Paid on a phone. Rows older than 400 days are cleared.
- **Photos**: Name, Picture, Updated. A small round picture for anyone on People. Delete a row to remove that picture.
- **School**: Id, Received, From, For, Title, Text, Kind, Dates, Link, Reviewed. One row per school post. Kind is action (needs a look), info or newsletter. Dates holds the dates found in the post. Reviewed is yes once someone taps Got it. Rows older than 120 days are cleared.
- **Food summary**: Part, Data, Updated. Your weekly meal planning writes it and the hub only reads it (see Grocery & Meals below).

## Chores and chore money

Each kid's panel on the wall shows what that kid has earned and not been paid yet, the same way for every kid. A shared chore counts as done for both kids once either one checks it. If the other kid did it, the tile says who, and tapping it adds a check for helping too. Only a kid who taps earns for it. A chore worth more than one check today shows ×2, ×3 and so on, on its picture.

On a phone, each kid's chores end with **Give a chore**. It lists her own chores first (As needed ones at the top), then her sister's under Other chores. Tap any of them to choose, for today only:

- **Who today**: either kid by name, **Each does her own** (both get their own copy, like Both in the Sheet) or **Team job** (one job either kid can do, like Shared in the Sheet). A Both chore starts on Each does her own, a Shared chore on Team job, and any other chore on her name. A chore already on her list today starts on who has it. A line under the choice says what it means, like "Each girl gets her own and earns for hers."
- **How many checks?**: 1 to 5, and + for up to 10. For a chore already on her list today this reads **Worth today**.

The button says what it gives, like "Give it, 3 checks, $1.50". When it moves a chore from one kid to the other for the day, the note after it says so, like "Tidy toys moved to Riley today". **Take it back** undoes a chore handed out for today. A chore that practice skips can still be given. The Chores tab stays the plan for every other day.

A chore already checked off today opens **Who did it** instead: pick the kid who really did it, or **Both helped** (each gets the check and earns for it). The check-off and the money move with it. If the kid it moves from was already paid for it, the sheet says so, and that money stays paid. Its checks stay as they were. When one kid has checked off her own copy, her sister can still be given one too, but the chore cannot become a Team job that day.

The **Paid** button asks before it clears what that kid has earned, and the Chore log keeps the record.

## Look back

On the kids' tab, switch to **Look back** to see how the chores went. **Week** and **Month** pick the view, the arrows step back (up to 52 weeks or 12 months) and forward, and This week or This month jumps back to now.

- **Week**: a grid for each kid, side by side on the wall and one under the other on a phone. One row per chore she had that week, one column per day. A filled circle is done (a shared chore her sister did shows her sister's circle), a soft ring is a chore that was on her list and not checked off, and an empty spot means it was not on her list that day. A once a week chore shows the day it was done, or Not this week (Not yet this week while the week is still going). The bottom row counts each day, like 3 of 4. Days still to come this week are faded. On a phone the row of days stays at the top while you scroll down a kid's chores.
- **Month**: each kid's chores for the month with Done X of Y and a small bar, the ones done least first, and a small calendar that shows which days were all done, some done, not checked off, or had nothing saved (faded). Tap a day to see its week. While the month is still going, Done X of Y leaves out what can still be done (today's chores, and a once a week or once a month chore not done yet), and a chore with nothing to count yet says Not yet.

Each day's list is saved as the day goes, so Look back shows a chore under the kid who had it that day, even after Who today moved it. For a day with no saved list (before version 1.2.0, or a day no screen was online) it uses today's Chores tab rules, and the top says "Some days use today's chore list". Further back than anything saved, it says so.

**Fixing a forgotten check**: on a phone, tap the day in her grid (for Not this week, the sheet asks which day). The sheet shows the chore, the day and what it was worth that day, with **Mark it done** or **Take it back**, and Who did it for a chore that is already done. The money lands on the day the chore was done, so the Chore log and what she has earned stay right. On the wall Look back is only for looking: tapping a day says a grown-up can fix it from a phone.

## Grocery & Meals

The switch at the top of Grocery & Meals picks:

- **This week**: the week's dinners and the night each one is planned for. Tap a dinner to pick its night or mark it made. Tap a night at the bottom to pick its dinner. A dinner marked made keeps its night until someone taps Not made yet.
- **Past weeks**: each week's dinners in menu order, each with a mark: a check for made, an open circle for not made, a small dot for still planned and a dash for no record, then any extras under a thin line. A week with no dinner plan still gets its place, a dashed one that says Nothing planned, and a long run of such weeks (more than eight, like a summer off) shares one dashed place that names its first and last week. The wall shows four weeks side by side, the newest on the right, and the arrows step four weeks at a time. A phone shows the weeks one under the other, newest first, eight at a time with **Show older weeks**. This week, and last week while the Dinners tab still holds it, come from the Dinners tab with the Mark made taps from every screen, so a dinner marked made tonight shows here right away. On those two weeks a dinner without a Made tap is still planned this week, and not made last week, since that week is over.
- **Favorites**: two rows of cards. **Meals**: Most made (the top 3, how many times, and the last week made), Made lately (the last weeks with a dinner made), and Cook nights made (a bar for each week, dinners made out of dinners planned, with the weeks where every dinner got made). **Groceries**: Most in the cart (how many of the last trips each item was in), More lately (items showing up more than they used to) and Not lately (regulars that have dropped off).

Past weeks and Favorites come from the Food summary tab. The hub never works these out itself: whatever does your weekly meal planning (you by hand, a script, or an assistant that can write to the Sheet) fills in the tab, and the hub shows it. Each screen keeps the last copy it got and asks again at most once an hour. Right after the meal planning, when last week's dinners are gone from the Dinners tab but the copy it has is from before this week, it asks every 5 minutes instead, until the new summary is in. With no internet it shows that copy with a small "Saved from" time. Until the tab has rows, both say "This fills in after Sunday's meal planning." Nothing about money ever shows here.

### The Food summary tab

The header row is `Part | Data | Updated`, with up to three rows under it: `weeks`, `meals` and `groceries`. Data is the JSON text of that part in one cell (keep it under 45,000 characters). Updated is the date the row was written. A part that is missing, or that does not read as JSON of the right shape, is simply left out, and the cards for it say they fill in later. Dates inside the JSON are written `yyyy-mm-dd`, and a week is named by its Sunday.

**weeks**: the weeks newest first (up to a year of them), each with its dinners in menu order and any extras (`[]` when there are none). A status is `made`, `not_made`, `planned` or `unknown`.

```json
[
  { "week": "2026-11-29",
    "nights": [ { "name": "Lemon Chicken Pasta", "status": "made" },
                { "name": "Turkey Chili", "status": "not_made" } ],
    "extras": [ { "name": "Hot cocoa", "kind": "drink", "status": "made" } ] }
]
```

**meals**: `top` is up to 5 dinners by how many times they were made, with the last week each was made. `recent` is the last 3 weeks with a dinner made, newest first. `nights` is the last 8 weeks where every dinner ended up made or not made, oldest first. `perfect` lists every week where all of at least 2 dinners were made, oldest first (the page shows the 3 newest). `since` is the first week with a real outcome for every dinner.

```json
{ "since": "2026-06-14",
  "top": [ { "name": "Beef Tacos", "made": 5, "last": "2026-11-15" } ],
  "recent": [ { "week": "2026-11-29", "made": ["Lemon Chicken Pasta", "Sheet Pan Fajitas"] } ],
  "nights": [ { "week": "2026-10-18", "made": 1, "planned": 2 } ],
  "perfect": ["2026-09-13", "2026-11-22"] }
```

**groceries**: `trips` is how many grocery trips the numbers come from, between `since` and `last`. `top` is up to 8 items by how many of the last `window` trips they were in (the page shows 6). `rising` is up to 8 items in more of the recent trips than before, and `fading` up to 8 regulars that dropped off: `recent` of the last `of` trips, against `before` of the `beforeOf` trips before those. The page shows 3 of each, and More lately skips anything already in Most in the cart.

```json
{ "trips": 48, "since": "2026-01-04", "last": "2026-12-05", "window": 12,
  "top": [ { "item": "Apples", "n": 10 } ],
  "rising": [ { "item": "Clementines", "recent": 8, "of": 10, "before": 6, "beforeOf": 38 } ],
  "fading": [ { "item": "Orange juice", "recent": 0, "of": 10, "before": 22, "beforeOf": 38 } ] }
```

Keep money out of the tab altogether: no prices, totals or anything worked out from them. Short, friendly names read best from across the room, about 34 characters at most for a dinner and 22 for a grocery item ("Bread", not the brand and the size).

## School mail

The hub can read school emails from ParentSquare and show the posts that need a look, with any dates it finds in them. In the Sheet, run Family Hub, "4. Turn on school mail". It reads the mail once, then checks again every hour ("Check school mail now" does it on the spot, and "Turn off school mail" stops the hourly check). It reads the mailbox of whoever turns it on. It only reads mail that matches the School mail search setting, never sends or changes mail, and never keeps the sign-in part of a post's link.

On the kids' tab, switch from Today to School:

- **Needs a look**: posts that ask something of you, and newsletters during their first week, newest first, with the dates in them and a **Got it** button. A newsletter nobody marked steps over to Everything else by itself after 7 days, so weekly ones never pile up. The School switch and the kids' tab count these.
- **Coming up**: every date found in any post over the next three weeks, in order, each with a small **Take off** button (a note with **Put back** stays for a few seconds). A row says what the date is, the same words as on the calendar, then when, and the words found with it (or the post's title).
- **Everything else**: the rest of the last two weeks: news, newsletters after their first week, and posts already marked Got it. **See older** opens every post the hub has kept.

Tap any post to read all of it. A post you marked Got it can be put back with **Put back**. On a phone the post also has an **Open in ParentSquare** button.

How the script sorts a post, from its title and first line (never from words deep in the post):

- A newsletter (newsletter, wrap-up, weekly wrap up, weekly update, week in review, weekly recap, this week in) is a newsletter, whoever sent it.
- Anything else from a sender marked Teacher? on School senders needs a look.
- From anyone else, a post needs a look only when its title asks for something: sign up, volunteer, RSVP, register, a permission slip or form, forms due, conferences, a field trip, picture day, early release, no school, school closed or a school closure, a deadline, due by or due date, or a parent or family night, meeting or conference. Everything else is news.

**Dates on the calendar**: the dates the hub finds in posts also show on the Week screen, the Month and a day's sheet, after the calendar's own events, in a kid's color when the post is for one kid. A date that runs over several days shows as one bar on the Week screen. When a day is full, school dates are the first to fold into its "more". Tap one to open its post, which lists all of the post's dates, with **Take off the calendar** for the one you tapped (**Put back on the calendar** brings it back). A date taken off leaves Coming up and the calendar on every screen. Got it never hides a post's dates.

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

Each screen has its own address too: `#home`, `#week`, `#nextweek`, `#month`, `#kids` (Today), `#school`, `#lookback`, `#lists`, `#dinner` (Grocery & Meals, This week), `#pastweeks`, `#favorites` and `#setup` (Settings). With an older script, `#month` opens the Week screen, `#lookback` opens Today, and `#pastweeks` and `#favorites` open This week.

## Target device

The wall screen is a Fire HD 10 (2021) running a kiosk browser on the system WebView, which is frozen at Chromium 120. Keep the page free of anything newer than Chrome 120.

## Seasons

Colors and decorations come from a token pack chosen by the `data-season` attribute on the `<html>` tag. The first pack is `christmas`. The snow, the string lights and the countdown to Christmas only show with that pack.
