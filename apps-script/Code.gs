/**
 * Family Hub: the Google side.
 *
 * This script lives inside the family's own Google Sheet (Extensions, then
 * Apps Script). It hands the wall page one bundle of JSON: calendar events
 * for the coming days, the setup tabs of the Sheet, and the shared state
 * (check-offs, dinner picks, lists, chore money, photos, school posts). It
 * also takes small changes back, hands out a month of calendar events for
 * the Month view, past check-offs for the Look back screen, and the Food
 * summary that the Sunday meal planning writes into the Sheet (for Grocery
 * & Meals). When school mail is turned on it reads school emails (read
 * only) once an hour and keeps one row per post, with the dates it finds.
 *
 * Nothing personal is written in this file. Calendar addresses live in the
 * Sheet's Calendars tab and the passphrase lives in Script Properties.
 *
 * Updating from 1.1.0 to 1.2.0: paste this file over the old Code.gs and
 * save. Then publish it again: Deploy, Manage deployments, the pencil,
 * Version: New version, Deploy. There are no new permissions, and Set up the
 * tabs is not needed (running it anyway is harmless). On its first request
 * the new version brings the header rows and their hints up to date by
 * itself and adds the Food summary tab; no data rows are touched. School
 * posts already on the School tab are read again with the new sorting and
 * dates at the next hourly check (or right away with Check school mail
 * now), and keep their Got it marks.
 *
 * Coming from 1.0.0: paste this file and appsscript.json too (1.1.0 changed
 * it: Project Settings, Show "appsscript.json" manifest file), save, reload
 * the Sheet, run Family Hub, 1. Set up the tabs, and accept the new Google
 * permissions FIRST. Only then publish it again as above. Publishing before
 * the permissions are accepted makes every screen say it cannot reach
 * Google until they are.
 */

var VERSION = "1.2.0";

/* What this script can do beyond 1.0.0. The page only turns a feature on
   when it is listed here, so a page talking to an older script still works. */
var FEATURES = ["list-del", "dinner-none", "chores2", "photos", "school", "pay", "checks-n", "history", "month", "food", "school-dates"];

var HEADERS = {
  "Settings":       ["Setting", "Value"],
  "People":         ["Name", "Short", "Color", "Kid?", "Also called"],
  "Calendars":      ["Calendar address", "Belongs to", "Note"],
  "Event rules":    ["When the title has", "Show as", "Practice?", "Pack", "Who"],
  "Routines":       ["Time of day", "Who", "Emoji", "Task", "Days", "Jacket hint?"],
  "Chores":         ["Who", "When", "Emoji", "Chore", "Skip on practice days?", "Checks"],
  "Dinners":        ["Week of", "Dinner", "Short name", "Emoji", "Note", "Easy?", "Day"],
  "Quick add":      ["Emoji", "Item"],
  "Lists":          ["List", "Item", "Done", "Id", "Added"],
  "State":          ["Key", "Value", "Updated"],
  "Chore log":      ["Date", "Name", "Chore", "Checks", "Amount", "Paid on"],
  "Photos":         ["Name", "Picture", "Updated"],
  "School senders": ["Sender or title has", "For", "Teacher?"],
  "School":         ["Id", "Received", "From", "For", "Title", "Text", "Kind", "Dates", "Link", "Reviewed"],
  "Food summary":   ["Part", "Data", "Updated"]
};

/* Tabs handed to the page as they are. Calendars is deliberately not here:
   calendar addresses never leave the Sheet. Food summary is not here either:
   it is big, so the page asks for it on its own (action food). */
var SENT_TO_PAGE = ["Settings", "People", "Event rules", "Routines", "Chores", "Dinners", "Quick add"];

var SETTING_ROWS = ["Family name", "Town", "Latitude", "Longitude", "Grocery note", "Grocery order day", "No dinner pick text", "Pay per check", "School mail search"];

var HINTS = {
  "Settings":       "One setting per row. Pay per check is what one chore check earns, like 0.50. Blank means 0.50. School mail search is the Gmail search used to find school mail. Blank means from:parentsquare.com newer_than:21d.",
  "People":         "One row per person. Short is the one or two letters shown in their circle. Color is optional, like #2E5E91. Put yes in Kid? for each child. Also called is optional: other names that appear in calendar titles, separated by commas.",
  "Calendars":      "One row per Google calendar to show. Use the menu Family Hub, Check my calendars to see the addresses this account can read. Belongs to is a name from the People tab, or Everyone, or House. Leave it blank to show that calendar's events without a name.",
  "Event rules":    "Optional. When a calendar title contains the words in the first column: Show as is a shorter name, Practice? yes turns that evening into a practice night, Pack is a comma list of things to bring, Who is a name from People.",
  "Routines":       "Time of day is Morning, After school, Evening, or Practice night. Who is a kid's name or All kids. Days is blank for every day, or School days, or Weekends.",
  "Chores":         "Who is a kid's name. Both, All kids, or blank means each kid does their own. Shared means one job either kid can do, or both together. A chore name that starts with Shared works the same way, and one that starts with Solo means each kid does their own. " +
                    "When is blank or Every day, School days, Weekends, day names like Mon, Thu, Once a week, Once a month, a day of the month like 15th, a weekday of the month like 1st Saturday or Last Friday, or As needed. " +
                    "Once a week and Once a month chores show every day until they are done once. As needed chores only show when a parent hands one out from a phone. Skip on practice days? yes hides the chore on practice days. " +
                    "Checks is how many checks the chore is worth: blank is 1, and 0 means no money, like homework. Each check earns the Pay per check amount from Settings, and the Chore log keeps it until a parent marks it paid.",
  "Dinners":        "Week of is the Sunday that week starts, like 12/6/2026. Leave it blank to show a dinner every week. Day is optional: the night it is planned for, like Tuesday or Tue. The wall can move a dinner to another night.",
  "Lists":          "The wall and the phones write here. List is Grocery or To-do. You can add rows by hand: leave Id blank.",
  "State":          "Kept by the script. Best left alone. It keeps about a year of chore check-offs, so Look back on the kids' screen can show past weeks, and about a year of dinner Mark made taps for the Sunday meal planning. It also remembers the school dates someone took off the calendar.",
  "Chore log":      "Kept by the hub. One row for each chore check that earns money. When a parent taps Paid on a phone, today's date goes in Paid on for every open row of that kid. You can type a date in Paid on by hand too. Rows older than 400 days are cleared.",
  "Photos":         "Kept by the hub. Pictures are chosen on the Connect screen: tap the Updated stamp on the wall or a phone. Delete a row to remove that picture.",
  "School senders": "One row per teacher or keyword. Sender or title has is a word found in the poster's name, the class group, or the post title, like a teacher's last name. For is a kid's name from People. Teacher? yes means everything they post needs a look. From anyone else, a post needs a look only when its title asks for something, like a sign up, a form or no school. Newsletters need a look for a week.",
  "School":         "Kept by the script from school mail. Reviewed is yes once someone taps Got it. Rows older than 120 days are cleared. Turn it on with the menu Family Hub, Turn on school mail.",
  "Food summary":   "Filled by the Sunday meal planning. Best left alone."
};

/* ===================================================================
   The two doors: the page reads with POST (and GET for a quick ping).
   =================================================================== */
function doGet(e) {
  return answer_(function () { return route_((e && e.parameter) || {}); });
}

function doPost(e) {
  return answer_(function () {
    var body = {};
    if (e && e.postData && e.postData.contents) body = JSON.parse(e.postData.contents);
    return route_(body || {});
  });
}

function answer_(work) {
  var out;
  try { out = work(); }
  catch (err) { out = { ok: false, error: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route_(req) {
  var action = String(req.action || "ping");
  if (action === "ping") return { ok: true, version: VERSION, features: FEATURES, now: fmt_(new Date(), "yyyy-MM-dd'T'HH:mm:ss") };
  if (!passOk_(req.key)) return { ok: false, error: "passphrase" };

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  safe_(function () { redress_(ss); }, null);
  if (action === "all") {
    var tabs = {};
    SENT_TO_PAGE.forEach(function (name) { tabs[name] = rows_(ss, name); });
    var cal = events_(ss, String(req.from || ""), Number(req.days) || 8, req.fresh === true || req.fresh === "1");
    var both = shared_(ss);
    return {
      ok: true, version: VERSION, features: FEATURES, now: fmt_(new Date(), "yyyy-MM-dd'T'HH:mm:ss"), zone: Session.getScriptTimeZone(),
      tabs: tabs, events: cal.events, problems: cal.problems, lists: both.lists, state: both.state,
      pay: safe_(function () { return payTotals_(ss, true); }, {}),
      photos: safe_(function () { return photos_(ss); }, {}),
      school: safe_(function () { return schoolList_(ss); }, [])
    };
  }
  if (action === "state") {
    var now = shared_(ss);
    return { ok: true, lists: now.lists, state: now.state, pay: safe_(function () { return payTotals_(ss); }, {}) };
  }
  if (action === "op") {
    applyOps_(ss, req.ops);
    var after = shared_(ss);
    return { ok: true, lists: after.lists, state: after.state, pay: safe_(function () { return payTotals_(ss); }, {}) };
  }
  if (action === "events") {
    /* Only calendar events, for any stretch of up to 42 days (the Month view). */
    var more = events_(ss, String(req.from || ""), Number(req.days) || 8, req.fresh === true || req.fresh === "1");
    return { ok: true, events: more.events, problems: more.problems };
  }
  if (action === "history") return history_(ss, String(req.from || ""), String(req.to || ""));
  if (action === "food") return { ok: true, food: food_(ss, req.fresh === true || req.fresh === "1") };
  return { ok: false, error: "unknown action" };
}

/* The extras (money, photos, school) must never take the whole wall down:
   if one of those tabs is damaged, that part is just empty. */
function safe_(work, empty) {
  try { return work(); }
  catch (err) { console.error(err); return empty; }
}

/* ===================================================================
   Passphrase
   =================================================================== */
function passOk_(given) {
  var real = PropertiesService.getScriptProperties().getProperty("HUB_PASSPHRASE");
  if (!real || !given) return false;
  var a = String(given).toLowerCase().replace(/[^a-z0-9]/g, "");
  var b = String(real).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function newPassphrase_() {
  var letters = "abcdefghjkmnpqrstuvwxyz23456789";   /* no 0, o, 1, l, i */
  var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  var out = "";
  for (var i = 0; i < 16; i++) {
    out += letters.charAt(parseInt(hex.substr(i * 3, 3), 16) % letters.length);
    if (i % 4 === 3 && i < 15) out += "-";
  }
  return out;
}

/* ===================================================================
   Reading the Sheet
   =================================================================== */
function fmt_(date, pattern) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), pattern);
}

function yes_(v) {
  return /^(y|yes|true|x|1|done)$/i.test(String(v || "").trim());
}

function listName_(v) {
  var s = String(v || "").toLowerCase().replace(/[^a-z]/g, "");
  if (s.indexOf("groc") === 0) return "grocery";
  if (s.indexOf("todo") === 0) return "todo";
  return "";
}

/* Data rows of a tab as text, header row left out, blank rows dropped. */
function rows_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) return [];
  var last = sh.getLastRow();
  if (last < 2) return [];
  var width = Math.min(HEADERS[name].length, sh.getMaxColumns());
  return sh.getRange(2, 1, last - 1, width).getDisplayValues().filter(function (r) {
    return r.join("").replace(/\s/g, "") !== "";
  });
}

/* A tab the script keeps for itself. Made on the spot if a Sheet that was
   set up with an older version does not have it yet. */
function tab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (sh) return sh;
  sh = ss.insertSheet(name, ss.getNumSheets());
  dress_(sh, name);
  return sh;
}

/* Header row, text format, frozen top row and the hint. Only row 1 is
   written, so the rows below stay as they are. */
function dress_(sh, name) {
  sh.getRange(1, 1, sh.getMaxRows(), HEADERS[name].length).setNumberFormat("@");
  head_(sh, name);
  if (sh.getMaxRows() > 1) {
    var below = sh.getMaxRows() - 1;
    if (name === "Chore log") {
      sh.getRange(2, 4, below, 1).setNumberFormat("0");
      sh.getRange(2, 5, below, 1).setNumberFormat("0.00");
    }
    /* Pictures and post text are long: keep each row one line high. */
    if (name === "Photos") sh.getRange(2, 2, below, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    if (name === "School") sh.getRange(2, 6, below, 3).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    if (name === "Food summary") sh.getRange(2, 2, below, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }
}

/* Row 1 alone: the header names (bold, frozen) and the hint. */
function head_(sh, name) {
  var head = HEADERS[name];
  sh.getRange(1, 1, 1, head.length).setNumberFormat("@").setValues([head]).setFontWeight("bold");
  sh.setFrozenRows(1);
  if (HINTS[name]) sh.getRange(1, 1).setNote(HINTS[name]);
}

/* The update steps skip Set up the tabs, so the first request of a new
   version brings row 1 of every tab (headers and hints) up to date by
   itself, once, and adds the Food summary tab when it is missing. Data
   rows, Settings values and the passphrase are never touched. The version
   it did this for is kept in the script property dressedVersion. */
function redress_(ss) {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty("dressedVersion") === VERSION) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;   /* busy: a later request does it */
  try {
    if (props.getProperty("dressedVersion") === VERSION) return;
    Object.keys(HEADERS).forEach(function (name) {
      var sh = ss.getSheetByName(name);
      if (sh) safe_(function () { head_(sh, name); }, null);
    });
    /* A Sheet at its cell limit cannot take a new tab. That must not stop
       the version being kept, or every poll would dress every tab again;
       the food call makes the tab when it can. */
    safe_(function () { tab_(ss, "Food summary"); }, null);
    props.setProperty("dressedVersion", VERSION);
  } finally { lock.releaseLock(); }
}

/* One value from the Settings tab, matched by its label. */
function setting_(ss, label) {
  var want = String(label).toLowerCase(), rows = rows_(ss, "Settings");
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toLowerCase() === want) return String(rows[i][1] || "").trim();
  }
  return "";
}

/* Write one row as plain text, so "1/2" stays "1/2" and nothing turns into
   a date or a formula. */
function appendText_(sh, row) {
  var r = sh.getLastRow() + 1;
  if (r > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
  sh.getRange(r, 1, 1, row.length).setNumberFormat("@").setValues([row]);
  return r;
}

function clean_(text, max) {
  var s = noFormula_(String(text == null ? "" : text).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ")).trim(), cut = s.slice(0, max);
  /* never half an emoji at the cut */
  return cut.length < s.length && /[\ud800-\udbff]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/* Text that starts with = + or @ loses those marks, so the Sheet can never
   take it for a formula. */
function noFormula_(text) {
  return String(text == null ? "" : text).replace(/^[=+@\s]+/, "");
}

/* Names typed by people: case and extra spaces do not matter. */
function same_(a, b) {
  var x = String(a == null ? "" : a).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  return x !== "" && x === String(b == null ? "" : b).replace(/[<>]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

function newId_() {
  return "i" + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
}

function isDay_(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v));
}

/* "2026-12-07" plus n days, by the calendar alone (no clock, no time zone),
   so a day never slips when the clocks change. */
function dayAdd_(iso, n) {
  return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
}

/* "2026-12" plus n months. */
function monthAdd_(ym, n) {
  return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);
}

/* A real day on the calendar, not just the right shape ("2026-02-30" is not). */
function realDay_(v) {
  return isDay_(v) && dayAdd_(String(v), 0) === String(v);
}

/* "12/07/2026 14:52" or "2026-12-07" (with or without a time) to a Date. */
function stampDate_(v) {
  var s = String(v == null ? "" : v).trim();
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/.exec(s);
  if (m) return new Date(+m[3], +m[1] - 1, +m[2], +(m[4] || 0), +(m[5] || 0));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(s);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  return null;
}

/* ===================================================================
   Calendar
   =================================================================== */
function events_(ss, from, days, fresh) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(from);
  var today = new Date();
  var start = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  days = Math.max(1, Math.min(42, Math.floor(days)));
  var end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);

  var cache = CacheService.getScriptCache();
  var cacheKey = "ev|" + fmt_(start, "yyyy-MM-dd") + "|" + days;
  if (!fresh) {
    var hit = null;
    try { hit = cache.get(cacheKey); } catch (down) { /* the cache is not answering: read the calendars */ }
    if (hit) { try { return JSON.parse(hit); } catch (ignore) { /* read it again below */ } }
  }

  var events = [], problems = [], seen = {};
  var NO = CalendarApp.GuestStatus.NO;
  rows_(ss, "Calendars").forEach(function (row, n) {
    /* A blank Belongs to means no one: those events come with who [] and
       show without a name. */
    var id = String(row[0] || "").trim(), who = String(row[1] || "").trim();
    if (!id) return;
    var cal = null, list = null;
    try { cal = CalendarApp.getCalendarById(id); } catch (e1) { cal = null; }
    if (!cal) { problems.push("Calendars tab, row " + (n + 2) + ": this account cannot see that calendar."); return; }
    try { list = cal.getEvents(start, end); }
    catch (e2) { problems.push("Calendars tab, row " + (n + 2) + ": " + e2.message); return; }

    list.forEach(function (ev) {
      /* Leave out anything the calendar's owner said no to. */
      try { var g = ev.getGuestByEmail(id); if (g && g.getGuestStatus() === NO) return; } catch (e3) { /* not a guest list we can read */ }
      var allDay = ev.isAllDayEvent();
      var s = allDay ? ev.getAllDayStartDate() : ev.getStartTime();
      var e = allDay ? new Date(ev.getAllDayEndDate().getTime() - 60000) : ev.getEndTime();
      var item = {
        title: ev.getTitle() || "Busy", allDay: allDay,
        date: fmt_(s, "yyyy-MM-dd"), start: allDay ? "" : fmt_(s, "HH:mm"),
        endDate: fmt_(e, "yyyy-MM-dd"), end: allDay ? "" : fmt_(e, "HH:mm"),
        who: who ? [who] : []
      };
      /* The same event on two calendars shows once, for both people. */
      var k = ev.getId() + "|" + item.date + "|" + item.start;
      if (seen[k]) { if (who && seen[k].who.indexOf(who) < 0) seen[k].who.push(who); return; }
      seen[k] = item;
      events.push(item);
    });
  });

  var out = { events: events, problems: problems };
  var text = JSON.stringify(out);
  if (text.length < 90000) { try { cache.put(cacheKey, text, 300); } catch (ignore2) { /* too big to cache, fine */ } }
  return out;
}

/* ===================================================================
   Shared state: check-offs and dinner picks (State tab), lists (Lists tab)
   =================================================================== */
/* The State part of every poll stays small: check-offs, hand-outs and
   dinner picks from two weeks back to two weeks ahead, once a month memory
   for this month and last, and any key without a date. Day plans never go
   out here (the Look back asks for them with history). */
function shared_(ss) {
  var today = fmt_(new Date(), "yyyy-MM-dd"), lo = dayAdd_(today, -14), hi = dayAdd_(today, 14);
  var thisMonth = today.slice(0, 7), lastMonth = monthAdd_(thisMonth, -1);
  var state = {};
  stateRead_(ss, function (key) {
    if (/^plan:/.test(key)) return false;
    var m = /:(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (m) return m[1] >= lo && m[1] <= hi;
    var mm = /^month:(\d{4}-\d{2})$/.exec(key);
    if (mm) return mm[1] === thisMonth || mm[1] === lastMonth;
    return true;
  }).forEach(function (r) {
    try { state[r[0]] = JSON.parse(r[1]); } catch (ignore) { /* skip a damaged row */ }
  });

  var raw = rows_(ss, "Lists");
  if (raw.some(function (r) { return String(r[1] || "").trim() && !String(r[3] || "").trim(); })) {
    fillListIds_(ss);
    raw = rows_(ss, "Lists");
  }
  var lists = [];
  raw.forEach(function (r) {
    var list = listName_(r[0]), text = String(r[1] || "").trim();
    if (list && text) lists.push({ list: list, t: text, done: yes_(r[2]), id: String(r[3] || "").trim() });
  });
  return { state: state, lists: lists };
}

/* A State key as the script reads it, without spaces a hand may have typed
   around it. Where two rows have the same key, the lower one counts, for
   reading (stateRead_), writing (stateStore_) and pruning alike. */
function stateKey_(v) {
  return String(v == null ? "" : v).trim();
}

/* State rows whose key want() accepts, as [[key, text], ...]. The State tab
   keeps about a year, so only the key column is read in full; then the rows
   asked for are read again, key and value together (nearby rows go in one
   read). Polls hold no lock, so another phone's change can prune rows in
   between and move the rest up: every key read the second time must still
   be the one expected. If one is not, the whole tab is read once more in a
   single read (under the lock when it is free within a few seconds), so a
   value can never land under another row's key. */
function stateRead_(ss, want) {
  var sh = ss.getSheetByName("State");
  if (!sh) return [];
  var last = sh.getLastRow();
  if (last < 2) return [];
  var keys = sh.getRange(2, 1, last - 1, 1).getDisplayValues(), hits = stateHits_(keys, want), out = [];
  for (var a = 0; a < hits.length;) {
    var b = a;
    while (b + 1 < hits.length && hits[b + 1] - hits[b] <= 40) b++;
    var top = hits[a], rows = null;
    try { rows = sh.getRange(top + 2, 1, hits[b] - top + 1, 2).getDisplayValues(); } catch (gone) { rows = null; }   /* rows deleted below: read it all again */
    for (var k = a; k <= b; k++) {
      var key = stateKey_(keys[hits[k]][0]), row = rows && rows[hits[k] - top];
      if (!row || stateKey_(row[0]) !== key) return stateReadAll_(sh, want);
      out.push([key, row[1]]);
    }
    a = b + 1;
  }
  return out;
}

/* The rows want() accepts, by their place in rows, where the lower of two
   rows with the same key counts. */
function stateHits_(rows, want) {
  var lastOf = {}, hits = [];
  rows.forEach(function (r, i) { var key = stateKey_(r[0]); if (key) lastOf[key] = i; });
  rows.forEach(function (r, i) { var key = stateKey_(r[0]); if (key && lastOf[key] === i && want(key)) hits.push(i); });
  return hits;
}

function stateReadAll_(sh, want) {
  var lock = LockService.getScriptLock(), held = false;
  try { held = lock.tryLock(3000); } catch (busy) { held = false; }
  try {
    var last = sh.getLastRow();
    if (last < 2) return [];
    var rows = sh.getRange(2, 1, last - 1, 2).getDisplayValues();
    return stateHits_(rows, want).map(function (i) { return [stateKey_(rows[i][0]), rows[i][1]]; });
  } finally { if (held) lock.releaseLock(); }
}

/* Past days for the Look back, straight from the State tab:
   {ok, days: {"2026-12-07": {checks, assign, plan}}, month: {"2026-12": {...}},
   log: {"2026-12-07": [[name, chore, checks, amount, paid on], ...]}}.
   Only days that have something saved are listed; every month the range
   touches is. log is the Chore log's rows for those days, so a screen can
   tell whether a chore was already paid. At most 62 days (two months) at a
   time. */
function history_(ss, from, to) {
  if (!realDay_(from) || !realDay_(to) || to < from || to > dayAdd_(from, 61)) return { ok: false, error: "range" };
  var days = {}, month = {};
  for (var ym = from.slice(0, 7); ym <= to.slice(0, 7); ym = monthAdd_(ym, 1)) month[ym] = {};
  stateRead_(ss, function (key) {
    var m = /^(checks|assign|plan):(\d{4}-\d{2}-\d{2})$/.exec(key);
    if (m) return m[2] >= from && m[2] <= to;
    m = /^month:(\d{4}-\d{2})$/.exec(key);
    return !!m && month.hasOwnProperty(m[1]);
  }).forEach(function (r) {
    var val = null;
    try { val = JSON.parse(r[1]); } catch (ignore) { return; }   /* skip a damaged row */
    if (!val || typeof val !== "object" || val instanceof Array) return;
    var m = /^(checks|assign|plan):(\d{4}-\d{2}-\d{2})$/.exec(r[0]);
    if (!m) { month[r[0].slice(6)] = val; return; }
    if (!Object.keys(val).length) return;
    var day = days[m[2]] || (days[m[2]] = { checks: {}, assign: {}, plan: {} });
    day[m[1]] = val;
  });
  /* A damaged Chore log only leaves log empty; the days still come back. */
  var log = safe_(function () {
    var out = {};
    rows_(ss, "Chore log").forEach(function (r) {
      var on = logDay_(r[0]), name = String(r[1] || "").trim();
      if (!on || on < from || on > to || !name) return;
      (out[on] || (out[on] = [])).push([name, String(r[2] || "").trim(), num_(r[3]), money_(num_(r[4]), 1000000), String(r[5] || "").trim()]);
    });
    return out;
  }, {});
  return { ok: true, days: days, month: month, log: log };
}

/* Rows somebody typed into the Lists tab by hand get an Id here. */
function fillListIds_(ss) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = ss.getSheetByName("Lists");
    var last = sh.getLastRow();
    if (last < 2) return;
    var vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][1]).trim() && !String(vals[i][3]).trim()) sh.getRange(i + 2, 4).setNumberFormat("@").setValue(newId_());
    }
  } finally { lock.releaseLock(); }
}

function applyOps_(ss, ops) {
  if (!ops || !ops.length) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var store = stateStore_(ss), log = null, done = opsDone_(), fresh = [];
    var chores = function () { return log || (log = choreLog_(ss)); };
    ops.slice(0, 200).forEach(function (op) {
      if (!op) return;
      /* A tap the script has done already (its answer was lost, or two tabs
         sent it) is skipped: a paid sent twice would mark a newer check-off
         paid too. Each tap carries its own tag, q. */
      var q = typeof op.q === "string" ? op.q.slice(0, 40) : "";
      if (q) { if (done.has[q]) return; done.has[q] = 1; fresh.push(q); }
      var t = String(op.t || "");
      if (t === "check" || t === "assign") {
        /* assign hands a chore out for one day, or sets how many checks a
           chore on that day's list is worth; n is that number (2 to 20),
           and anything else (or an older page that sends none) keeps 1.
           It is kept the same way as a check-off. */
        if (!isDay_(op.date)) return;
        var key = clean_(op.key, 120);
        if (!key) return;
        var marks = store.open((t === "check" ? "checks:" : "assign:") + op.date);
        if (op.on) marks[key] = t === "assign" ? checksN_(op.n) : 1; else delete marks[key];
        if (t !== "check") return;
        /* Once a month chores remember the day they were done. */
        if (/^\d{4}-\d{2}$/.test(String(op.m || ""))) {
          var month = store.open("month:" + op.m);
          if (op.on) month[key] = op.date; else delete month[key];
        }
        if (op.pay && typeof op.pay === "object") chores().check(op.date, op.pay, !!op.on);
      } else if (t === "dinner") {
        if (!isDay_(op.week)) return;
        var id = clean_(op.id, 80), day = Math.floor(Number(op.d));
        if (!id) return;
        var picks = store.open("dinner:" + op.week);
        /* "tonight" means planned for night d (any night of the week). */
        if (op.s === "tonight" && day >= 0 && day <= 6) {
          Object.keys(picks).forEach(function (other) { if (picks[other] && picks[other].s === "tonight" && picks[other].d === day) delete picks[other]; });
          picks[id] = { s: "tonight", d: day };
        } else if (op.s === "made" && day >= 0 && day <= 6) {
          picks[id] = { s: "made", d: day };
        } else if (op.s === "none") {
          picks[id] = { s: "none" };   /* taken off the night the Sheet gave it */
        } else {
          delete picks[id];
        }
      } else if (t === "plan") {
        /* What was on each kid's chore list that day, for the Look back. */
        if (!isDay_(op.date)) return;
        var plan = plan_(op.plan);
        if (plan) store.put("plan:" + op.date, plan);
      } else if (t === "paid") {
        chores().paid(clean_(op.name, 60));
      } else if (t === "photo") {
        photoOp_(ss, op);
      } else if (t === "school-seen") {
        schoolSeen_(ss, clean_(op.id, 60), !!op.on);
      } else if (t === "school-date") {
        /* A school date taken off the calendar (on) or put back (off). */
        var pid = clean_(op.id, 60).replace(/\|/g, ""), sd = String(op.d || "");
        if (!pid || !realDay_(sd)) return;
        var hide = store.open("schoolhide");
        if (op.on) hide[pid + "|" + sd] = 1; else delete hide[pid + "|" + sd];
        schoolHideTrim_(hide, pid + "|" + sd);
      } else if (t.indexOf("list-") === 0) {
        listOp_(ss, op);
      }
    });
    store.save();
    if (log) log.done();
    opsDoneKeep_(done, fresh);
  } finally { lock.releaseLock(); }
}

/* The tags of the taps done in the last six hours (the newest 1500), kept
   in the cache under the lock. A cache that does not answer only means a
   tap sent twice is done twice, as before. */
function opsDone_() {
  var list = [];
  try { list = JSON.parse(CacheService.getScriptCache().get("opsDone") || "[]"); } catch (e) { list = []; }
  if (!(list instanceof Array)) list = [];
  var has = Object.create(null);
  list.forEach(function (q) { has[q] = 1; });
  return { list: list, has: has };
}
function opsDoneKeep_(done, fresh) {
  if (!fresh.length) return;
  try { CacheService.getScriptCache().put("opsDone", JSON.stringify(done.list.concat(fresh).slice(-1500)), 21600); } catch (e) { /* fine without it */ }
}

/* The State tab for changes. Only the key column is read up front; a row's
   value is read when it is opened. put() replaces a value whole. */
function stateStore_(ss) {
  var sh = ss.getSheetByName("State");
  if (!sh) throw new Error("The State tab is missing. Run Family Hub, Set up the tabs.");
  var last = sh.getLastRow();
  var keys = last > 1 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues() : [];
  var rowOf = {}, open = {};
  keys.forEach(function (r, i) { var key = stateKey_(r[0]); if (key) rowOf[key] = i + 2; });
  return {
    open: function (key) {
      if (!open[key]) {
        var obj = {};
        var text = rowOf[key] ? sh.getRange(rowOf[key], 2, 1, 1).getDisplayValues()[0][0] : "";
        try { obj = JSON.parse(text || "{}") || {}; } catch (ignore) { obj = {}; }
        if (typeof obj !== "object" || obj instanceof Array) obj = {};
        open[key] = obj;
      }
      return open[key];
    },
    put: function (key, obj) { open[key] = obj; },
    save: function () {
      var stamp = fmt_(new Date(), "MM/dd/yyyy HH:mm"), added = false;
      Object.keys(open).forEach(function (key) {
        var json = JSON.stringify(open[key]);
        if (rowOf[key]) sh.getRange(rowOf[key], 2, 1, 2).setNumberFormat("@").setValues([[json, stamp]]);
        else { rowOf[key] = appendText_(sh, [key, json, stamp]); added = true; }
      });
      if (added) prune_(sh);
    }
  };
}

/* Check-offs, hand-outs and day plans are kept 400 days (the Look back goes
   a year back), dinner picks and Mark made taps 400 days too (the Sunday
   meal planning reads last week's), and month memory about 13 months. Any
   other row is left alone. */
function prune_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return;
  var today = fmt_(new Date(), "yyyy-MM-dd");
  var cut = { checks: dayAdd_(today, -400), assign: dayAdd_(today, -400), plan: dayAdd_(today, -400), dinner: dayAdd_(today, -400) };
  var monthCut = dayAdd_(today, -395).slice(0, 7);
  var keys = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (var i = keys.length - 1; i >= 0; i--) {
    var key = stateKey_(keys[i][0]), m = /^(checks|assign|plan|dinner):(\d{4}-\d{2}-\d{2})$/.exec(key), mm = /^month:(\d{4}-\d{2})$/.exec(key);
    if ((m && m[2] < cut[m[1]]) || (mm && mm[1] < monthCut)) sh.deleteRow(i + 2);
  }
}

/* How many checks a hand-out is worth: a whole number from 2 to 20, or 1. */
function checksN_(n) {
  var x = typeof n === "string" && /^\s*\d+\s*$/.test(n) ? Number(n) : n;
  return typeof x === "number" && x === Math.floor(x) && x >= 2 && x <= 20 ? x : 1;
}

/* A day plan from the page, cleaned:
   {"<kid id>": [[id, title, emoji, checks, flags], ...], ...}, at most 12
   kids and 40 chores each. checks is a whole number (above 20 counts as
   20); flags keeps only the letters s w m n x. Anything else that does not
   fit is left out, and a plan that is still too big is not kept at all. */
function plan_(raw) {
  if (!raw || typeof raw !== "object" || raw instanceof Array) return null;
  var out = {}, kids = 0;
  Object.keys(raw).forEach(function (kid) {
    var list = raw[kid];
    if (kids >= 12 || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$/.test(kid) || !(list instanceof Array)) return;
    var items = [];
    for (var i = 0; i < list.length && items.length < 40; i++) {
      var it = planItem_(list[i]);
      if (it) items.push(it);
    }
    /* A kid with no chores that day keeps her empty list; one whose chores
       were all malformed is left out, so it never reads as a day off. */
    if (list.length && !items.length) return;
    out[kid] = items;
    kids++;
  });
  if (!kids || JSON.stringify(out).length > 20000) return null;
  return out;
}

function planItem_(it) {
  if (!(it instanceof Array)) return null;
  var id = typeof it[0] === "string" || typeof it[0] === "number" ? clean_(it[0], 80) : "";
  var title = typeof it[1] === "string" || typeof it[1] === "number" ? clean_(it[1], 80) : "";
  var emoji = typeof it[2] === "string" ? clean_(it[2], 16) : "";
  var checks = typeof it[3] === "string" && /^\s*\d+\s*$/.test(it[3]) ? Number(it[3]) : it[3];
  var flags = it[4] == null ? "" : it[4];
  if (!id || !title || typeof checks !== "number" || checks !== Math.floor(checks) || checks < 0 || typeof flags !== "string") return null;
  return [id, title, emoji, Math.min(20, checks), flags.replace(/[^swmnx]/g, "").slice(0, 8)];
}

function listOp_(ss, op) {
  var sh = ss.getSheetByName("Lists");
  if (!sh) throw new Error("The Lists tab is missing. Run Family Hub, Set up the tabs.");
  var list = listName_(op.list);
  if (!list) return;
  var last = sh.getLastRow();
  var vals = last > 1 ? sh.getRange(2, 1, last - 1, 5).getDisplayValues() : [];
  var i;

  if (op.t === "list-add") {
    var text = clean_(op.text, 80);
    if (!text) return;
    for (i = 0; i < vals.length; i++) {
      if (listName_(vals[i][0]) === list && String(vals[i][1]).trim().toLowerCase() === text.toLowerCase()) {
        sh.getRange(i + 2, 3).setNumberFormat("@").setValue("");   /* already there: bring it back */
        return;
      }
    }
    var id = clean_(op.id, 40).replace(/[^A-Za-z0-9]/g, "");
    if (!/^[A-Za-z]/.test(id)) id = newId_();
    var row = [list === "grocery" ? "Grocery" : "To-do", text, "", id, fmt_(new Date(), "MM/dd/yyyy HH:mm")];
    /* Put back after a removal: in front of the item that followed it, so
       it keeps its old place. Without one, it goes at the end. */
    var before = String(op.before || "");
    for (i = 0; before && i < vals.length; i++) {
      if (vals[i][3] === before && listName_(vals[i][0]) === list) {
        sh.insertRowBefore(i + 2);
        sh.getRange(i + 3, 1, 1, 5).copyTo(sh.getRange(i + 2, 1, 1, 5), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
        sh.getRange(i + 2, 1, 1, 5).setNumberFormat("@").setValues([row]);
        return;
      }
    }
    appendText_(sh, row);
  } else if (op.t === "list-set") {
    for (i = 0; i < vals.length; i++) {
      if (vals[i][3] && vals[i][3] === String(op.id)) {
        sh.getRange(i + 2, 3).setNumberFormat("@").setValue(op.done ? "yes" : "");
        return;
      }
    }
  } else if (op.t === "list-del") {
    for (i = 0; i < vals.length; i++) {
      if (vals[i][3] && vals[i][3] === String(op.id)) {
        sh.deleteRow(i + 2);
        return;
      }
    }
  } else if (op.t === "list-clear") {
    for (i = vals.length - 1; i >= 0; i--) {
      if (listName_(vals[i][0]) === list && yes_(vals[i][2])) sh.deleteRow(i + 2);
    }
  }
}

/* ===================================================================
   Chore money: the Chore log tab. One row per paid chore check, and
   Paid on is filled in when a parent marks it paid.
   =================================================================== */
function money_(v, max) {
  var n = Number(v);
  if (!isFinite(n) || n < 0) n = 0;
  return Math.round(Math.min(n, max) * 100) / 100;
}

function num_(v) {
  var n = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
  return isFinite(n) ? n : 0;
}

/* "2026-12-07" to "12/07/2026", the way dates read in the Sheet. */
function usDay_(iso) {
  return iso.slice(5, 7) + "/" + iso.slice(8, 10) + "/" + iso.slice(0, 4);
}

/* A Chore log date as typed or kept, back to "2026-12-07". */
function logDay_(v) {
  var d = stampDate_(v);
  if (!d) return "";
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}

function choreLog_(ss) {
  var sh = tab_(ss, "Chore log");
  var last = sh.getLastRow();
  var rows = last > 1 ? sh.getRange(2, 1, last - 1, 6).getDisplayValues() : [];
  var changed = false, added = false;

  function find(day, name, chore, openOnly) {
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i];
      if (logDay_(r[0]) === day && same_(r[1], name) && same_(r[2], chore) && (!openOnly || !String(r[5]).trim())) return i;
    }
    return -1;
  }

  return {
    /* One row per kid, chore and day: a check sent twice still pays once,
       and taking a check back only removes a row that is not paid yet. */
    check: function (day, pay, on) {
      var name = clean_(pay.name, 60), chore = clean_(pay.chore, 80);
      if (!name || !chore) return;
      if (on) {
        var checks = Math.round(money_(pay.checks, 50)), amount = money_(pay.amount, 1000);
        if (!(amount > 0) || find(day, name, chore, false) >= 0) return;
        var r = sh.getLastRow() + 1;
        if (r > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
        sh.getRange(r, 1, 1, 6).setNumberFormats([["@", "@", "@", "0", "0.00", "@"]])
          .setValues([[usDay_(day), name, chore, checks, amount, ""]]);
        while (rows.length < r - 2) rows.push(["", "", "", "", "", ""]);
        rows[r - 2] = [usDay_(day), name, chore, String(checks), amount.toFixed(2), ""];
        changed = true; added = true;
      } else {
        var i = find(day, name, chore, true);
        if (i < 0) return;
        sh.deleteRow(i + 2);
        rows.splice(i, 1);
        changed = true;
      }
    },
    paid: function (name) {
      if (!name) return;
      var cells = [];
      rows.forEach(function (r, i) {
        if (same_(r[1], name) && !String(r[5]).trim() && num_(r[4]) !== 0) { cells.push("F" + (i + 2)); r[5] = "paid"; }
      });
      if (!cells.length) return;
      sh.getRangeList(cells).setNumberFormat("@").setValue(fmt_(new Date(), "MM/dd/yyyy"));
      changed = true;
    },
    done: function () {
      if (added) pruneLog_(sh);
      /* The rows are written first, then the totals get a new version, so
         a copy worked out from the old rows is never read again. */
      if (changed) { SpreadsheetApp.flush(); payVersionUp_(); }
    }
  };
}

/* Keep the log to the last 400 days. Checked at most once a day. */
function pruneLog_(sh) {
  var cache = CacheService.getScriptCache(), today = fmt_(new Date(), "yyyy-MM-dd");
  try { if (cache.get("logPruned") === today) return; } catch (down) { return; }   /* the cache is not answering: another day */
  var last = sh.getLastRow();
  if (last > 1) {
    var cutoff = fmt_(new Date(Date.now() - 400 * 86400000), "yyyy-MM-dd");
    var dates = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
    for (var i = dates.length - 1; i >= 0; i--) {
      var d = logDay_(dates[i][0]);
      if (d && d < cutoff) sh.deleteRow(i + 2);
    }
  }
  try { cache.put("logPruned", today, 21600); } catch (ignore) { /* fine without it */ }
}

/* The saved totals carry a version number that goes up with every change
   to the Chore log made through the hub. A quick read that raced a change
   can only save its copy under the old number, which nobody asks for again. */
function payVersion_() {
  try { return PropertiesService.getScriptProperties().getProperty("PAY_VERSION") || "0"; }
  catch (err) { return "x" + Date.now(); }   /* cannot tell: work it out fresh */
}

function payVersionUp_() {
  /* The time plus a random tail, so two changes in the same millisecond
     still get different numbers. */
  try { PropertiesService.getScriptProperties().setProperty("PAY_VERSION", Date.now() + "." + Math.random().toString(36).slice(2, 8)); }
  catch (err) { console.error(err); }
}

/* What each kid has earned and not been paid yet:
   {"<name>": {amount: 3.5, checks: 7}}. A name that has only paid rows
   shows 0, so the wall can say so. Saved for a minute between reads; a
   change typed into the Chore log by hand shows within that minute. */
function payTotals_(ss, fresh) {
  var cache = CacheService.getScriptCache(), key = "pay|" + payVersion_();
  if (!fresh) {
    var hit = null;
    try { hit = cache.get(key); } catch (down) { /* the cache is not answering: work it out */ }
    if (hit) { try { return JSON.parse(hit); } catch (ignore) { /* work it out again below */ } }
  }
  var out = {};
  rows_(ss, "Chore log").forEach(function (r) {
    var name = String(r[1] || "").trim();
    if (!name) return;
    var p = out[name] || (out[name] = { amount: 0, checks: 0 });
    if (String(r[5] || "").trim()) return;
    p.amount += num_(r[4]);
    p.checks += num_(r[3]);
  });
  Object.keys(out).forEach(function (k) {
    out[k].amount = Math.round(out[k].amount * 100) / 100;
    out[k].checks = Math.round(out[k].checks * 100) / 100;
  });
  try { cache.put(key, JSON.stringify(out), 60); } catch (ignore2) { /* fine without it */ }
  return out;
}

/* ===================================================================
   Photos: one small round picture per person, as a JPEG data URL.
   =================================================================== */
var PHOTO_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
var PHOTO_MAX = 45000;   /* a Sheet cell holds 50,000 characters */

function photos_(ss) {
  var out = {};
  rows_(ss, "Photos").forEach(function (r) {
    var name = String(r[0] || "").trim(), img = String(r[1] || "").trim();
    if (name && img.length <= PHOTO_MAX && PHOTO_RE.test(img)) out[name] = img;
  });
  return out;
}

/* Only for someone on the People tab. img "" removes the picture. */
function photoOp_(ss, op) {
  var img = String(op.img == null ? "" : op.img);
  if (img && (img.length > PHOTO_MAX || !PHOTO_RE.test(img))) return;
  var who = "";
  rows_(ss, "People").some(function (r) { if (same_(r[0], op.name)) { who = String(r[0]).trim(); return true; } return false; });
  if (!who) return;
  var sh = tab_(ss, "Photos");
  var last = sh.getLastRow();
  var names = last > 1 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues() : [];
  var hits = [];
  names.forEach(function (r, i) { if (same_(r[0], who)) hits.push(i + 2); });
  var keep = (img && hits.length) ? hits.shift() : 0;
  for (var j = hits.length - 1; j >= 0; j--) sh.deleteRow(hits[j]);   /* hits are all below keep */
  if (!img) return;
  var row = [who, img, fmt_(new Date(), "MM/dd/yyyy HH:mm")];
  if (keep) sh.getRange(keep, 1, 1, 3).setNumberFormat("@").setValues([row]);
  else appendText_(sh, row);
}

/* ===================================================================
   Food summary: written once a week by the Sunday meal planning (rows
   weeks, meals and groceries, each one JSON cell), handed to the page on
   its own (action food) for Grocery & Meals.
   =================================================================== */
var FOOD_PARTS = { weeks: "list", meals: "object", groceries: "object" };

/* {updated, weeks, meals, groceries}. Each part is read on its own, so a
   cell that does not read as JSON (or is the wrong shape) only loses that
   part: it is left out, and so is a part with no row. updated is the
   newest Updated date as yyyy-MM-dd ("" when there is none). Kept 10
   minutes, since the tab changes once a week. fresh skips the kept copy:
   the page asks that way when the Sunday meal planning has just changed
   the Dinners tab, so the new summary shows without the wait. A missing
   tab is made again with its header, and gives only updated "". */
function food_(ss, fresh) {
  var cache = CacheService.getScriptCache(), hit = null;
  if (!fresh) { try { hit = cache.get("food"); } catch (down) { /* the cache is not answering: read the tab */ } }
  if (hit) { try { return JSON.parse(hit); } catch (ignore) { /* read the tab */ } }
  var out = { updated: "" }, newest = null;
  if (!ss.getSheetByName("Food summary")) {
    var lock = LockService.getScriptLock();
    if (lock.tryLock(5000)) {
      try { tab_(ss, "Food summary"); } finally { lock.releaseLock(); }
    }
    return out;
  }
  rows_(ss, "Food summary").forEach(function (r) {
    var part = String(r[0] || "").trim().toLowerCase();
    if (!FOOD_PARTS.hasOwnProperty(part)) return;
    var at = stampDate_(r[2]);
    if (at && (!newest || at > newest)) newest = at;
    var data = null;
    try { data = JSON.parse(String(r[1] || "")); } catch (broken) { return; }
    var list = data instanceof Array;
    if (FOOD_PARTS[part] === "list" ? !list : (!data || typeof data !== "object" || list)) return;
    out[part] = data;
  });
  if (newest) out.updated = fmt_(newest, "yyyy-MM-dd");
  var text = JSON.stringify(out);
  /* The cache counts bytes, not characters (100 KB at most), so even a
     shorter answer can be refused: it is still sent, just not kept. */
  if (text.length < 90000) { try { cache.put("food", text, 600); } catch (big) { /* fine without it */ } }
  return out;
}

/* ===================================================================
   School: posts kept in the School tab, handed to the page.
   =================================================================== */
var SCHOOL_SEARCH = "from:parentsquare.com newer_than:21d";
var SCHOOL_KINDS = ["action", "info", "newsletter"];

/* Goes up by one whenever the mail parser below reads posts differently.
   The next schoolSync() then reads the whole search window again and
   rewrites those School rows by Id, keeping Reviewed, so posts already
   kept get the new sorting, text and dates on their own. The version that
   last did this is the script property SCHOOL_PARSER. */
var PARSER_VERSION = 2;

/* The last 60 days, newest first. Each date is {date, time, what, label}
   plus end ("yyyy-MM-dd") when it is a span of days; rows kept by 1.1.0
   have no label (the page falls back to what, then the title). */
function schoolList_(ss) {
  var cutoff = Date.now() - 60 * 86400000, out = [];
  rows_(ss, "School").forEach(function (r) {
    var id = String(r[0] || "").trim(), at = stampDate_(r[1]);
    if (!id || !at || at.getTime() < cutoff) return;
    var dates = [];
    try { dates = JSON.parse(r[7] || "[]"); } catch (ignore) { dates = []; }
    if (!(dates instanceof Array)) dates = [];
    var kind = String(r[6] || "").trim().toLowerCase();
    out.push({
      id: id, at: fmt_(at, "yyyy-MM-dd'T'HH:mm:ss"), from: String(r[2] || "").trim(), "for": String(r[3] || "").trim(),
      title: String(r[4] || "").trim(), text: String(r[5] || "").trim(),
      kind: SCHOOL_KINDS.indexOf(kind) >= 0 ? kind : "info",
      dates: dates.map(schoolDate_).filter(Boolean),
      link: String(r[8] || "").trim().split("?")[0].split("#")[0],   /* never a sign-in token */
      seen: yes_(r[9])
    });
  });
  out.sort(function (a, b) { return a.at < b.at ? 1 : (a.at > b.at ? -1 : 0); });
  return out;
}

/* One date of a School row as the page gets it. end only for a real span
   (after date, at most 31 days on). */
function schoolDate_(d) {
  if (!d || typeof d !== "object" || !realDay_(d.date)) return null;
  var out = { date: d.date };
  if (realDay_(d.end) && d.end > d.date && d.end <= dayAdd_(d.date, 31)) out.end = d.end;
  out.time = String(d.time == null ? "" : d.time);
  out.what = String(d.what == null ? "" : d.what);
  out.label = String(d.label == null ? "" : d.label);
  return out;
}

/* The State key schoolhide: {"<post id>|<yyyy-mm-dd>": 1} for every school
   date taken off the calendar. Dates more than 120 days old go when it is
   written, and it never holds more than 400 (the oldest dates go first,
   never the one just changed). */
function schoolHideTrim_(hide, keep) {
  var cut = dayAdd_(fmt_(new Date(), "yyyy-MM-dd"), -120), dayOf = function (k) { var m = /\|(\d{4}-\d{2}-\d{2})$/.exec(k); return m ? m[1] : ""; };
  Object.keys(hide).forEach(function (k) { if (k !== keep && dayOf(k) < cut) delete hide[k]; });
  var all = Object.keys(hide);
  if (all.length <= 400) return;
  all.filter(function (k) { return k !== keep; })
    .sort(function (a, b) { var x = dayOf(a), y = dayOf(b); return x < y ? -1 : (x > y ? 1 : (a < b ? -1 : 1)); })
    .slice(0, all.length - 400)
    .forEach(function (k) { delete hide[k]; });
}

function schoolSeen_(ss, id, on) {
  if (!id) return;
  var sh = ss.getSheetByName("School");
  if (!sh || sh.getLastRow() < 2) return;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === id) {
      sh.getRange(i + 2, 10).setNumberFormat("@").setValue(on ? "yes" : "");
      return;
    }
  }
}

function schoolSenders_(ss) {
  return rows_(ss, "School senders").map(function (r) {
    return { has: String(r[0] || "").trim().toLowerCase(), name: String(r[1] || "").trim(), teacher: yes_(r[2]) };
  }).filter(function (s) { return s.has; });
}

/* Reads new school mail and adds one School row per post. Public, so the
   hourly trigger can call it. Gives back how many posts it added.
   After a parser change (PARSER_VERSION) it reads every mail the search
   finds once more and rewrites those rows by Id, keeping Reviewed. */
function schoolSync() {
  if (typeof Gmail === "undefined") throw new Error("The Gmail service is off. Paste in the new appsscript.json, save, and try again.");
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var q = setting_(ss, "School mail search") || SCHOOL_SEARCH;
  var found = Gmail.Users.Messages.list("me", { q: q, maxResults: 60 });
  var list = (found && found.messages) || [];

  /* Mail read before is skipped: by the School tab, and by a short memory
     for mail whose posts were all already there. Not when the parser is
     new: then everything found is read again, once. */
  var props = PropertiesService.getScriptProperties();
  var reread = props.getProperty("SCHOOL_PARSER") !== String(PARSER_VERSION);
  var remembered = String(props.getProperty("SCHOOL_SEEN") || "").split(",").filter(Boolean);
  var done = {}, links = {};
  if (!reread) remembered.forEach(function (id) { done[id] = 1; });
  rows_(ss, "School").forEach(function (r) {
    var id = String(r[0] || "").trim();
    if (id && !reread) done[id.split("-")[0]] = 1;
    if (String(r[8] || "").trim()) links[String(r[8]).trim()] = id;
  });

  var senders = schoolSenders_(ss), rows = [], fresh = [], missed = 0;
  list.forEach(function (m) {
    if (!m || !m.id || done[m.id]) return;
    var full;
    try { full = Gmail.Users.Messages.get("me", m.id, { format: "full" }); }
    catch (e1) { console.error(e1); missed++; return; }   /* tried again next hour */
    fresh.push(m.id);
    var posts = [];
    try { posts = schoolPosts_(mailOf_(full), senders); }
    catch (e2) { console.error(e2); return; }
    posts.forEach(function (p) {
      /* The same post can come twice (its own mail and a digest): the
         first one kept stays. */
      if (p.link && links.hasOwnProperty(p.link) && links[p.link] !== p.id) return;
      if (p.link) links[p.link] = p.id;
      rows.push(schoolRow_(p));
    });
  });

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var added = [];
  try {
    var sh = tab_(ss, "School");
    /* Two runs can overlap (the hourly check and "Check school mail now").
       Look again inside the lock so the same post is never added twice. */
    var last = sh.getLastRow();
    var kept = last > 1 ? sh.getRange(2, 1, last - 1, 10).getDisplayValues() : [];
    var have = {}, haveLinks = {};
    kept.forEach(function (r, i) {
      var id = String(r[0] || "").trim();
      if (id) have[id] = i;
      if (String(r[8] || "").trim()) haveLinks[String(r[8]).trim()] = id;
    });
    rows.forEach(function (row) {
      if (have.hasOwnProperty(row[0])) {
        /* Read again by a newer parser: columns Id to Link are rewritten,
           Reviewed (the hub's own mark) stays as it is. */
        var i = have[row[0]], now = row.slice(0, 9);
        if (reread && i >= 0 && now.join("\u0001") !== kept[i].slice(0, 9).join("\u0001")) sh.getRange(i + 2, 1, 1, 9).setNumberFormat("@").setValues([now]);
        return;
      }
      if (row[8] && haveLinks.hasOwnProperty(row[8]) && haveLinks[row[8]] !== row[0]) return;
      if (row[8]) haveLinks[row[8]] = row[0];
      have[row[0]] = -1;
      added.push(row);
    });
    added.sort(function (a, b) { return stampDate_(a[1]) - stampDate_(b[1]); });
    if (added.length) {
      var r = sh.getLastRow() + 1;
      if (r + added.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), added.length + 20);
      sh.getRange(r, 1, added.length, 10).setNumberFormat("@").setValues(added);
    }
    pruneSchool_(sh);
  } finally { lock.releaseLock(); }

  if (reread && !missed) props.setProperty("SCHOOL_PARSER", String(PARSER_VERSION));
  if (fresh.length) {
    var ids = [], once = {};
    fresh.concat(remembered).forEach(function (id) { if (!once[id]) { once[id] = 1; ids.push(id); } });
    props.setProperty("SCHOOL_SEEN", ids.slice(0, 300).join(","));
  }
  return added.length;
}

/* A post as a School row. Words from outside mail never start with = + or
   @, so the Sheet can never read one as a formula (the same guard as every
   op). */
function schoolRow_(p) {
  return [p.id, fmt_(p.at, "MM/dd/yyyy HH:mm"), noFormula_(p.from), noFormula_(p["for"]), noFormula_(p.title), noFormula_(p.text), p.kind, JSON.stringify(p.dates), p.link, ""];
}

/* Drop School rows more than 120 days old. */
function pruneSchool_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return;
  var cutoff = Date.now() - 120 * 86400000;
  var stamps = sh.getRange(2, 2, last - 1, 1).getDisplayValues();
  for (var i = stamps.length - 1; i >= 0; i--) {
    var d = stampDate_(stamps[i][0]);
    if (d && d.getTime() < cutoff) sh.deleteRow(i + 2);
  }
}

/* A Gmail API message (format full) to {id, from, subject, date, text, html}. */
function mailOf_(msg) {
  var p = (msg && msg.payload) || {}, head = {}, parts = { text: "", html: "" };
  (p.headers || []).forEach(function (h) { head[String(h.name).toLowerCase()] = String(h.value || ""); });
  partsOf_(p, parts);
  return {
    id: String(msg.id), from: head.from || "", subject: head.subject || "",
    date: new Date(Number(msg.internalDate) || Date.now()), text: parts.text, html: parts.html
  };
}

function partsOf_(part, out) {
  if (!part) return;
  if (part.parts && part.parts.length) { part.parts.forEach(function (x) { partsOf_(x, out); }); return; }
  if (part.filename || !part.body || part.body.data == null) return;   /* attachments are left alone */
  var type = String(part.mimeType || "").toLowerCase();
  if (type === "text/plain" && !out.text) out.text = bodyText_(part.body.data);
  else if (type === "text/html" && !out.html) out.html = bodyText_(part.body.data);
}

/* Gmail hands body data over as web-safe base64 (or, in some cases, as
   bytes already). Either way it comes back as text. */
function bodyText_(data) {
  var bytes = data;
  if (typeof data === "string") {
    var s = data;
    while (s.length % 4) s += "=";
    bytes = Utilities.base64DecodeWebSafe(s);
  }
  return Utilities.newBlob(bytes).getDataAsString("UTF-8");
}

/* ===================================================================
   School mail parser. Plain JavaScript with no Google calls, so it can be
   tried outside Apps Script. Three ParentSquare shapes are known:
   a single post ("<Author> posted in <Group>"), a daily digest (numbered
   posts, each with "Posted by <Author> on <when> in <Group>"), and a
   direct message ("New message from <Author> in <School>").
   =================================================================== */
var PS_LINK = /https?:\/\/(?:www\.)?parentsquare\.com\/(?:feeds|posts)\/\d+/i;
/* Where a post's own words stop: the mail's small print, the buttons, a
   direct message's quoted history, and a sign up's list of who signed up. */
var PS_END = /^(to see the (post|message|full)|to (reply|respond)\b|you received this (email|message)|view (?:(?:this|the) )?(?:full )?(?:post|message)\b|(?:open|view) (?:it )?(?:in|on) parentsquare|view or reply\b|view event\b|previous message:?$|thank you to these people for signing up|-{5,}$|_{5,}$)/i;

/* Sorting a post (owner's rules, 12/11/2026). The body never decides:
   1. newsletter: the TITLE or the FIRST LINE has newsletter wording (any
      sender, teacher and principal alike);
   2. action: a teacher's post (School senders, Teacher? yes);
   3. action: anyone else's post whose TITLE asks for something;
   4. info: everything else (district news, fundraisers, reminders). */
var PS_NEWSLETTER = new RegExp("\\b(?:" + [
  "news ?letters?",                    /* Newsletter, Weekly Newsletter, News letter */
  "weekly wrap[ -]?ups?",              /* Weekly Wrap up, Weekly Wrap-up, Weekly Wrapup */
  "wrap-ups?", "wrapups?",             /* Friday Wrap-Up (the noun, not "let's wrap up") */
  "weekly updates?",
  "weeks? in review",
  "weekly recaps?",
  "this week in"                       /* This Week in Room 9 */
].join("|") + ")\\b", "i");
var PS_ASK = new RegExp("\\b(?:" + [
  "sign[ -]?ups?",                     /* sign up, sign-up, signup */
  "volunteer(?:s|ing|ed)?",
  "rsvp",
  "regist(?:er|ers|ered|ering|ration)",
  "permission (?:slips?|forms?)",
  "forms? (?:are |is )?due",
  "conferences?",
  "field trips?",
  "picture day",
  "early release",
  "no school",
  "schools? (?:is |are |will be )?closed",
  "schools? closures?",
  "deadlines?",
  "due (?:by|date)",
  "(?:parents?|family|families)(?:['\u2019]s?)? (?:night(?! out)|meetings?|conferences?)"   /* a "night out" is an evening of childcare, not a meeting; phones type a curly ' */
].join("|") + ")\\b", "i");

var PS_MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
var PS_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
var PS_ENTITIES = {
  nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'",
  lsquo: "'", rsquo: "'", ldquo: "\"", rdquo: "\"", ndash: "-", mdash: "-", hellip: "...",
  bull: "*", middot: "*", zwnj: "", zwj: "", shy: ""
};

/* One email in, its posts out:
   [{id, at, from, group, for, title, text, kind, dates, link}].
   mail is {id, from, subject, date, text, html}; senders is the School
   senders tab as [{has, name, teacher}]. */
function schoolPosts_(mail, senders) {
  var text = String(mail.text || "");
  if (!text.replace(/\s/g, "")) text = psHtmlText_(mail.html);
  /* A text part with HTML left in it (the district's editor) is read as
     HTML first, before psClean_ can turn a comment's -- into a dash. */
  else if (PS_HTML_BITS.test(text)) text = psHtmlText_(text);
  /* An update to a post starts with its own time in brackets, glued to
     the line before: "...see you soon![Tuesday, Oct 6 at 8:15 AM]Hello all". */
  text = text.replace(PS_UPDATE_STAMP, "\n\n");
  var lines = text.replace(/\r\n?/g, "\n").split("\n").map(function (l) { return l.replace(/[ \t\u00a0]+/g, " ").trim(); });
  var subject = psLine_(mail.subject), sender = psSender_(mail.from);
  var when = mail.date instanceof Date ? mail.date : new Date(mail.date || Date.now());
  var digest = /\bdigest:/i.test(subject), dm = /^new message from (.+?) in (.+)$/i.exec(subject), raw = [];
  if (digest) raw = psDigest_(lines, when);
  if (!raw.length && dm) raw = [psDirect_(lines, dm[1], dm[2], subject, when)];
  if (!raw.length) raw = [psSingle_(lines, subject, sender, when)];

  return raw.map(function (p, n) {
    var body = p.body.map(psClean_).filter(Boolean);
    var title = psCut_(psClean_(p.title), 150) || psCut_(psClean_(subject), 150) || "School post";
    var all = body.join(" ");
    var who = psFor_(senders || [], [p.author, p.group, title]);
    var link = psLink_(p.region.join("\n")) || (raw.length === 1 ? psLink_(text + "\n" + String(mail.html || "")) : "");
    return {
      id: digest ? mail.id + "-" + (n + 1) : String(mail.id),
      at: p.at,
      from: psCut_(psClean_(p.author), 80) || sender || "School",
      group: psClean_(p.group),
      "for": who.name,
      title: title,
      text: psCut_(all, 700),
      kind: psKind_(title, body[0] || "", who.teacher),
      dates: psDates_([title].concat(body), p.at, title),
      link: link
    };
  });
}

/* The time an update to a post was sent: "[Tuesday, Oct 6 at 8:15 AM]".
   Never a link's words: "[Friday, Oct 23 at 2 PM](https://...)" is a date. */
var PS_UPDATE_STAMP = /\[(?:sun|mon|tues|wednes|thurs|fri|satur)day,? [a-z]{3,9}\.? \d{1,2}(?:,? \d{4})?(?: at \d{1,2}(?::\d{2})? ?[ap]\.?m\.?)?\](?!\()/gi;

/* HTML tags or comments inside a text part. */
var PS_HTML_BITS = /<!--|<\/?(?:td|tr|th|table|tbody|thead|div|span|p|br|strong|b|u|em|i|font|center|img|a|o:p|v:[a-z]+)\b[^>]*>/i;

function psSingle_(lines, subject, sender, when) {
  var start = -1, m = null, upd = null, i, k;
  for (i = 0; i < lines.length && i < 15; i++) {
    /* "<Author> posted in <Group>", or a sign up's "Reminder that <Author>
       shared a sign up in <Group>". */
    m = /^(?:reminder that )?(.+?) (?:posted|shared an? (?:sign[\s-]?up|form|event|poll|survey)) (?:in|to) (.+)$/i.exec(lines[i]);
    if (m) { start = i; break; }
    /* An update to an earlier post: "<Author> sent an update about <Title>". */
    upd = /^(.+?) sent an update (?:about|on|to) (.+)$/i.exec(lines[i]);
    if (upd) { start = i; break; }
  }
  var title = "";
  if (upd) {
    k = start + 1;
    title = upd[2];
  } else if (start >= 0) {
    k = start + 1;
    while (k < lines.length && !lines[k]) k++;
    if (k < lines.length && !PS_END.test(lines[k])) title = lines[k++];
  } else {
    k = 0;
  }
  var body = [];
  for (; k < lines.length && !PS_END.test(lines[k]); k++) {
    if (!lines[k] || (!body.length && psSame_(lines[k], subject))) continue;
    body.push(lines[k]);
  }
  return { author: m ? psAuthor_(m[1], sender) : (upd ? psAuthor_(upd[1], sender) : sender), group: m ? m[2] : "", title: title || subject, body: body, at: when, region: lines };
}

/* Some mail puts the school's name in front of "<Author> posted in" on
   the same line. The sender's own name ("<Author> via ParentSquare") says
   where the author starts. */
function psAuthor_(author, sender) {
  var a = String(author || "").trim(), s = String(sender || "").trim();
  if (!s || a.length <= s.length || psSame_(a, s)) return a;
  return a.toLowerCase().slice(-s.length - 1) === " " + s.toLowerCase() ? a.slice(-s.length) : a;
}

function psDigest_(lines, when) {
  var heads = [];
  lines.forEach(function (l, i) {
    var m = /^posted by (.+?) on (.+?)(?: in (.+))?$/i.exec(l);
    if (!m) return;
    var t = i - 1;
    while (t >= 0 && !lines[t]) t--;
    if (t >= 0) heads.push({ t: t, i: i, m: m });
  });
  return heads.map(function (h, n) {
    var stop = n + 1 < heads.length ? heads[n + 1].t : lines.length, body = [];
    for (var j = h.i + 1; j < stop && !PS_END.test(lines[j]); j++) if (lines[j]) body.push(lines[j]);
    return {
      author: h.m[1], group: h.m[3] || "", title: lines[h.t].replace(/^\d+[.)]\s*/, ""),
      body: body, at: psPostedAt_(h.m[2], when), region: lines.slice(h.t, stop)
    };
  });
}

function psDirect_(lines, author, school, subject, when) {
  var body = [];
  for (var k = 0; k < lines.length && !PS_END.test(lines[k]); k++) {
    var l = lines[k];
    if (!l) continue;
    if (!body.length && (psSame_(l, subject) || psSame_(l, school) || /^new message from\b/i.test(l) || /\bsent you a (new )?message\b/i.test(l) || /\breplied to (?:your|the) conversation\b/i.test(l))) continue;
    body.push(l);
  }
  return { author: author, group: school, title: "Message from " + psLine_(author), body: body, at: when, region: lines };
}

/* "Monday, Oct 5 at 4:20 PM" (a digest's post time) to a Date, never
   later than the email itself. */
function psPostedAt_(s, when) {
  var base = psDay_(when, 0), day = null, m;
  s = String(s || "");
  if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b(?:,?\s+(\d{4}))?/i.exec(s))) {
    day = new Date(m[3] ? +m[3] : base.getFullYear(), PS_MONTHS[m[1].toLowerCase()], +m[2]);
    if (!m[3] && day.getTime() > base.getTime() + 86400000) day = new Date(day.getFullYear() - 1, day.getMonth(), day.getDate());
  } else if (/\byesterday\b/i.test(s)) {
    day = psDay_(base, -1);
  } else if (/\btoday\b/i.test(s)) {
    day = base;
  } else if ((m = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(s))) {
    day = psDay_(base, -((base.getDay() - PS_WEEKDAYS.indexOf(m[1].toLowerCase()) + 7) % 7));
  }
  if (!day) return when;
  var c = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s?m\b/i.exec(s);
  var h = c ? (+c[1] % 12) + (c[3].toLowerCase() === "p" ? 12 : 0) : 0;
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, c ? +(c[2] || 0) : 0);
}

/* Who the post is for: the School senders row found in the author first,
   then in the class group, then in the title. fields is [author, group,
   title]. A group counts only when every class it lists has the word: a
   music or art teacher's post to a dozen classes names every class in
   its group line, and is for no one in particular. The word counts only
   on its own, never inside a longer one: "lane" is not in "Delaney". */
function psFor_(senders, fields) {
  var author = String(fields[0] || "").toLowerCase(), title = String(fields[2] || "").toLowerCase();
  /* a comma before an initial ("Lane, T.") is inside one class's name */
  var classes = String(fields[1] || "").toLowerCase().split(/,(?!\s*[a-z]\.)/).map(function (c) { return c.trim(); }).filter(Boolean);
  var tests = [
    function (has) { return psWord_(author, has); },
    function (has) { return classes.length > 0 && classes.every(function (c) { return psWord_(c, has); }); },
    function (has) { return psWord_(title, has); }
  ];
  for (var t = 0; t < tests.length; t++) {
    for (var i = 0; i < senders.length; i++) {
      if (senders[i].has && tests[t](senders[i].has)) return { name: senders[i].name, teacher: !!senders[i].teacher };
    }
  }
  return { name: "", teacher: false };
}

/* True when has (lower case) is in s (lower case) as a word of its own:
   no letter or digit right before or after it ("Room 2 Lane-4" has lane,
   "Brookes" has no brook). */
function psWord_(s, has) {
  for (var at = s.indexOf(has); at >= 0; at = s.indexOf(has, at + 1)) {
    if (!/[a-z0-9\u00c0-\u024f]/.test(s.charAt(at - 1)) && !/[a-z0-9\u00c0-\u024f]/.test(s.charAt(at + has.length))) return true;
  }
  return false;
}

/* The kind of a post: action, info or newsletter (the rules are above
   PS_NEWSLETTER). first is the first line of the post's text. */
function psKind_(title, first, teacher) {
  return psKindWhy_(title, first, teacher).kind;
}

/* The same, with the words that decided it, for the tests and reports:
   {kind, why}, why like "teacher", "newsletter title: weekly wrap up",
   "title: no school" or "no ask in title". */
function psKindWhy_(title, first, teacher) {
  var m = PS_NEWSLETTER.exec(String(title || ""));
  if (m) return { kind: "newsletter", why: "newsletter title: " + m[0].toLowerCase() };
  if ((m = PS_NEWSLETTER.exec(String(first || "")))) return { kind: "newsletter", why: "newsletter first line: " + m[0].toLowerCase() };
  if (teacher) return { kind: "action", why: "teacher" };
  if ((m = PS_ASK.exec(String(title || "")))) return { kind: "action", why: "title: " + m[0].toLowerCase() };
  return { kind: "info", why: "no ask in title" };
}

/* The post's own address with nothing after it: the part after ? is a
   sign-in token and is never kept. */
function psLink_(s) {
  var m = PS_LINK.exec(String(s || ""));
  return m ? m[0].replace(/^http:/i, "https:") : "";
}

function psEntities_(s) {
  return String(s == null ? "" : s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, code) {
    var c = code.toLowerCase();
    if (c.charAt(0) === "#") {
      var n = c.charAt(1) === "x" ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10);
      if (n === 160) return " ";
      if (n === 8211 || n === 8212) return "-";
      return (n > 31 && n < 0x110000) ? String.fromCodePoint(n) : " ";
    }
    return PS_ENTITIES.hasOwnProperty(c) ? PS_ENTITIES[c] : all;
  });
}

/* HTML mail to plain lines: block tags become line breaks, other tags go,
   entities are decoded. A link to the post keeps its address, so the post's
   own link can still be found, and so does a bare <https://...> from a
   text part that had HTML in it. */
function psHtmlText_(html) {
  var s = psHidden_(String(html || "")
    .replace(/<(https?:\/\/[^\s<>"]+)>/gi, " $1 ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1\s*>/gi, " "))
    .replace(/<a\b[^>]*?\bhref\s*=\s*["']?([^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/a\s*>/gi, function (all, href, inner) {
      var url = psEntities_(href), words = inner.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      /* A button like "View Post" gets a line of its own, where the end of
         the post is found. The address goes first, so a period after the
         linked words stays with them. */
      var cta = /^(view|open|see|read|reply|respond)\b/i.test(words) && words.length <= 40;
      return (PS_LINK.test(url) ? " " + url + " " : "") + (cta ? "\n" + inner + "\n" : inner);
    })
    .replace(/<\s*\/?\s*(br|p|div|tr|td|th|li|h[1-6]|ul|ol|table|blockquote|hr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  return psEntities_(s).split("\n").map(function (l) { return l.replace(/[ \t\u00a0]+/g, " ").replace(/ ([!?.,;:])/g, "$1").trim(); })
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* Parts of an HTML mail that are never shown (a hidden preview line that
   repeats the start of the mail, most often) are left out entirely. */
function psHidden_(s) {
  var open = /<([a-z][a-z0-9]*)\b[^>]*?\bstyle\s*=\s*("[^"]*"|'[^']*')[^>]*>/gi, out = "", from = 0, m;
  while ((m = open.exec(s))) {
    if (!/display\s*:\s*none|visibility\s*:\s*hidden|mso-hide\s*:\s*all/i.test(m[2])) continue;
    var tag = m[1].toLowerCase(), end = open.lastIndex;
    if (!/^(br|img|hr|input|meta|link|wbr)$/.test(tag) && !/\/\s*>$/.test(m[0])) {
      var depth = 1, near = new RegExp("<(/?)" + tag + "\\b[^>]*>", "gi"), t;
      near.lastIndex = end;
      while (depth && (t = near.exec(s))) { if (t[1]) depth--; else if (!/\/\s*>$/.test(t[0])) depth++; }
      if (!depth) end = near.lastIndex;   /* no closing tag: only the opening one goes */
    }
    out += s.slice(from, m.index) + " ";
    from = end;
    open.lastIndex = end;
  }
  return out + s.slice(from);
}

/* One line of post text, cleaned: no pictures, no addresses, none of the
   markdown ParentSquare's text part carries (table pipes, ## headings,
   _emphasis_, \* escapes, lone - lines), no "There is 1 attachment" line,
   and sentences that ran together get their space back ("!Our" becomes
   "! Our"). */
function psClean_(line) {
  var s = psEntities_(line);
  if (/^[\s|\-\u2013\u2014_*=#>:]*$/.test(s)) return "";   /* only pipes, dashes and marks */
  if (/^there (?:is|are) \d+ attachments? (?:with|in|on) this (?:post|message)\b/i.test(s.trim())) return "";
  return s
    .replace(/\\([\\`*_{}\[\]()#+\-.!|>~])/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)/g, "$1")
    .replace(/https?:\/\/[^\s)>\]]*[^\s)>\].,;:!?'"]/gi, " ")
    .replace(/\bwww\.[^\s)>\]]*[^\s)>\].,;:!?'"]/gi, " ")
    .replace(/\[\s*\]|\(\s*\)/g, " ")
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/(?:\s*\|){2,}\s*/g, " ")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .replace(/\s+\|\s+/g, " - ")
    .replace(/^\*\*([^*]{2,60}?)\*\*\s+(?=[A-Z0-9])/, function (all, h) { return /[:.!?]$/.test(h) ? h + " " : h + ": "; })
    .replace(/\*\*|__/g, "")
    .replace(/(^|[\s(])_([^_\s](?:[^_]*[^_\s])?)_(?=$|[\s).,;:!?])/g, "$1$2")
    .replace(/\s+([.,;:!?])(?=\s|$)/g, "$1")
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1-$2")
    .replace(/\s*(?:[\u2013\u2014]|-{2,})\s*/g, " - ")
    .replace(/([a-z0-9)][.!?]+)(?=[A-Z])/g, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
}

function psLine_(s) {
  return psEntities_(s).replace(/\s+/g, " ").trim();
}

function psSender_(from) {
  var s = psLine_(String(from || "").replace(/<[^>]*>/g, " ").replace(/"/g, "")).replace(/\s+via parentsquare$/i, "").trim();
  return s.indexOf("@") >= 0 ? "" : s;
}

function psSame_(a, b) {
  var x = String(a || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return x !== "" && x === String(b || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/* A sentence for a date's "what", without its own "next Friday", "this
   week" or "tomorrow": the stored date says when, and those words are
   wrong once the day has passed. (The page does the same to older rows.) */
function psWhat_(s) {
  s = String(s || "")
    .replace(/\b(?:on\s+)?(?:next|this|coming)\s+(?:sun|mon|tues|wednes|thurs|fri|satur)day\b/gi, " ")
    .replace(/\b(?:on\s+)?(?:next|this|coming)\s+(?:week(?:end)?|month)(?:['\u2019]s)?(?![\w'\u2019])/gi, " ")
    .replace(/\b(?:this\s+(?:morning|afternoon|evening)|today(?:['\u2019]s)?|tonight(?:['\u2019]s)?|tomorrow(?:['\u2019]s)?(?:\s+(?:morning|afternoon|evening|night))?)(?![\w'\u2019])/gi, " ")
    .replace(/\(\s*\)/g, " ").replace(/\s+([,.;:!?])/g, "$1").replace(/([,;:])+(?=[,.;:!?])/g, "")
    .replace(/\s+/g, " ").replace(/^[\s,;:.!?-]+|[\s,;:-]+$/g, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* Cut on a word, with "..." when something was left out. */
function psCut_(s, max) {
  s = String(s || "").trim();
  if (s.length <= max) return s;
  var cut = s.slice(0, max - 3), sp = cut.lastIndexOf(" ");
  if (sp > max * 0.6) cut = cut.slice(0, sp);
  return cut.replace(/[\s,;:.!?-]+$/, "") + "...";
}

function psDay_(d, add) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);
}

function psIso_(d) {
  return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}

/* Sentences, without breaking "Jan. 15" or "6 p.m." apart. */
function psSentences_(text) {
  return String(text || "")
    .replace(/\b([ap])\.\s?m\b\.?/gi, "$1m")
    .replace(/\b(jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun|mr|mrs|ms|dr|st|jr|sr|vs)\./gi, "$1")
    /* "1. Monday - Pajama day": a list's number is no sentence of its own */
    .replace(/(^|\n)[ \t]*\d{1,2}[.)][ \t]+(?=\S)/g, "$1")
    .split(/[.!?]+(?=\s|$)|\n/)
    .map(function (s) { return s.trim(); })
    .filter(Boolean);
}

/* A month and day with no year: the year that puts it nearest the post. */
function psMonthDay_(month, day, year, base) {
  if (month == null || day < 1 || day > 31) return null;
  var d = new Date(year || base.getFullYear(), month, day);
  if (d.getMonth() !== month) return null;
  if (!year) {
    var diff = (d.getTime() - base.getTime()) / 86400000;
    if (diff < -60) d = new Date(d.getFullYear() + 1, month, day);
    else if (diff > 300) d = new Date(d.getFullYear() - 1, month, day);
    if (d.getMonth() !== month) return null;
  }
  return d;
}

/* "next Friday" is the Friday of the week after the post's week (weeks
   start on Sunday). "this Friday" is this week's, or the coming one if it
   has gone by. A plain "Friday" is the next Friday from the post day on. */
function psWeekday_(wd, word, base) {
  if (word === "next") return psDay_(base, 7 - base.getDay() + wd);
  if (word === "this" || word === "coming") {
    var d = psDay_(base, wd - base.getDay());
    return d.getTime() < base.getTime() ? psDay_(d, 7) : d;
  }
  return psDay_(base, (wd - base.getDay() + 7) % 7);
}

/* True when a weekday sits right beside a written date ("Tuesday, Oct 13",
   "Tuesday - Oct 13" or "Oct 13 (Tuesday)"): the written date wins. */
function psBeside_(sen, spans, s0, s1) {
  for (var i = 0; i < spans.length; i++) {
    var a = spans[i][0], b = spans[i][1];
    if (a >= s1 && a - s1 <= 4 && /^[\s,(\-\u2013]*$/.test(sen.slice(s1, a))) return true;
    if (b <= s0 && s0 - b <= 4 && /^[\s,()\-\u2013]*$/.test(sen.slice(b, s0))) return true;
  }
  return false;
}

function psClock_(h, mm, ap, laterAp) {
  h = +h;
  if (ap || laterAp) { if (h < 1 || h > 12) return ""; }
  else if (h > 23) return "";
  return h + (mm ? ":" + mm : "") + (ap ? " " + ap.toUpperCase() : "");
}

/* The first time or time range in a sentence: "1:15 to 2", "6 PM". */
function psTime_(s) {
  var re = /\b(\d{1,2})(?::([0-5]\d))?\s*([ap]m)?\s*(?:-|\u2013|\u2014|to|until|till)\s*(\d{1,2})(?::([0-5]\d))?\s*([ap]m)?\b/gi, m;
  while ((m = re.exec(s))) {
    if (!(m[2] || m[3] || m[5] || m[6])) continue;   /* "grades 3-5" is not a time */
    var a = psClock_(m[1], m[2], m[3], m[6]), b = psClock_(m[4], m[5], m[6], "");
    if (a && b) return a + " to " + b;
  }
  re = /\b(\d{1,2})(?::([0-5]\d))?\s*([ap]m)\b|\b(\d{1,2}):([0-5]\d)\b|\b(noon)\b/gi;
  while ((m = re.exec(s))) {
    if (m[6]) return "12 PM";
    var c = m[1] ? psClock_(m[1], m[2], m[3], "") : psClock_(m[4], m[5], "", "");
    if (c) return c;
  }
  return "";
}

/* Up to 6 dates from the title and text, worked out from the post's day:
   [{date: "yyyy-MM-dd", end: "yyyy-MM-dd" (only for a span of days),
     time: "1:15 to 2", what: "<the sentence>", label: "<short name>"}].
   Left out: dates before the post's own day (quoted history), dates more
   than 120 days after it, the mail's own small print ("Message sent on
   ...", "... wrote:", "Posted by ..."), a greeting ("Happy Friday") and the
   week a newsletter is named for ("Oct 5-9 Newsletter"). title is the
   post's title: the label of a post's only date when nothing better is
   found. One day of a post is one date; two things named for it share the
   label: "Art day and Kite contest". */
function psDates_(parts, when, title) {
  var base = psDay_(when, 0), out = [], seen = {}, titleDays = {}, frame = "";
  /* A title that names a day ("Art Show Oct. 14") is that day's label. */
  psSentences_(title).forEach(function (sen) { psFound_(sen, base).forEach(function (f) { titleDays[psIso_(f.d)] = 1; }); });
  parts.forEach(function (part) {
    psSentences_(part).forEach(function (sen) {
      if (PS_META.test(sen)) return;
      /* the lines under "Next week's schedule:" that start with a day */
      var head = PS_WEEK_HEAD.exec(sen);
      frame = head ? head[1].toLowerCase() : frame && PS_DAY_LINE.test(sen) ? frame : "";
      psFound_(sen, base, head ? "" : frame).forEach(function (f) {
        if (f.d.getTime() - base.getTime() > 120 * 86400000) return;
        if ((f.e || f.d).getTime() < base.getTime()) return;
        var key = psIso_(f.d), old = seen[key];
        if (old) {
          if (f.e && !old.end) old.end = psIso_(f.e);
          if (f.time && !old.time) { old.time = f.time; old.what = f.what; old.f = f; }
          old.all.push(f);
          return;
        }
        if (out.length >= 6) return;
        seen[key] = { date: key, end: f.e ? psIso_(f.e) : "", time: f.time, what: f.what, f: f, all: [f] };
        out.push(seen[key]);
      });
    });
  });
  var labels = out.map(function (it) { return psLabelFor_(it.f, out.length, title, !!titleDays[it.date]); });
  /* A label that is no name ("Donate", "Noon to 2 PM") gives way to the
     post's title, unless another date of the post already goes by the
     title: then the title names that day, and would say the wrong thing
     about this one. A sentence does too in a post with one date, and when
     it had to be cut ("If you can stay late to help us..."). Else, in a
     post with more dates, a short sentence stays, without "Please" or an
     "If you can help," before it ("Return permission slips", "Tickets will
     be sold at the door"), unless it is about the title's event: "We will
     go to the zoo" is the Field Trip to the Zoo. So the title does not land
     on a day that is not its event's (a ticket or a hand-out day). A
     sentence cut short keeps its words before a break ("We will send
     permission slips" of "... for the zoo trip home"), if any. */
  var named = psTitleLabel_(title), event = psTitleEvent_(title);
  var taken = !named || labels.some(function (l) { return !psWeakLabel_(l) && l.toLowerCase() === named.toLowerCase(); });
  labels = labels.map(function (l, i) {
    if (!psWeakLabel_(l)) return PS_VAGUE.test(l) && !taken ? named : l;   /* "Deadline": the title says of what */
    var c = out.length > 1 && !PS_LONE.test(l) && !PS_TIME_START.test(l) ? psClauseLabel_(l) : "", h;
    if (/\.\.\.$/.test(c)) {
      h = psLabelHead_(c.slice(0, -3)).replace(/\s+(?:for|to|the|of|and|or|with|at|in|on|from|a|an|our|your|their)$/i, "").trim();
      if (h.length >= 8 && h.length < c.length - 3 && !/^(?:if|as|when|whenever|while|since|because|although|though|unless|once)\b/i.test(h) &&
          !/\b(?:would|will|can|could|should|must|might|may|like|want|need|to|be|is|are)$/i.test(h)) c = psClauseLabel_(psLabel_(h));
    }
    var title1 = !c || PS_LONE.test(c) || PS_TIME_START.test(c) || PS_VAGUE.test(c) || /\.\.\.$/.test(c) || psTitleDay_(c, out[i].f.sen, event);
    return title1 && !taken ? named : c || l;
  });
  /* Two things on one day: "(Monday-Spelling quiz, Thursday-Art day)" in
     a post that also has "a kite contest on Thursday". Each needs a name
     of its own, and both fit in 40. Never on a span of days, which would
     name every day of it, never on the post's title (it names the whole
     post), and never what to bring or wear that day (PS_JOIN_WEAK): that
     gives way to the day's own name ("Bring cookies on Friday" and "Friday
     is our class party" is Class party). */
  var fallback = [String(named).toLowerCase(), psCut_(psLabel_(title), 40).toLowerCase()];
  out.forEach(function (it, i) {
    if (it.all.length < 2 || it.end || psWeakLabel_(labels[i]) || fallback.indexOf(labels[i].toLowerCase()) >= 0) return;
    var bring = PS_JOIN_WEAK.test(labels[i]), names = bring ? [] : [labels[i]];
    it.all.forEach(function (g) {
      if (g === it.f || g.e) return;
      var y = psLabelNear_(g);
      if (!y || psWeakLabel_(y) || PS_JOIN_WEAK.test(y) || PS_VAGUE.test(y)) return;
      y = y.charAt(0).toUpperCase() + y.slice(1);
      if (names.some(function (n) { return psSameThing_(n, y); })) return;
      names.push(y);
    });
    var both = names.join(" and ");
    if (names.length > (bring ? 0 : 1) && both.length <= 40) labels[i] = both;
  });
  return out.map(function (it, i) {
    var d = { date: it.date };
    if (it.end) d.end = it.end;
    d.time = it.time;
    d.what = it.what;
    d.label = labels[i];
    return d;
  });
}

/* The mail's own small print: never a date to keep. */
var PS_META = /\bmessage sent on\b|\bprevious message\b|\breplied to (?:your|the) conversation\b|\bdaily digest created for\b|^posted by\b|^on\b.*\bwrote\s*:?\s*$|\bwrote:\s*$/i;
var PS_MONTH_WORDS = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)";
var PS_DAY_WORDS = "(sunday|monday|tuesday|wednesday|thursday|friday|saturday)";
var PS_SPAN = "\\s*(?:-|\\u2013|\\u2014|to|through|thru)\\s*";
/* A past day: "the note I mailed on Tuesday", "the fair was on Saturday",
   "we had a spelling quiz on Monday" (up to four words between the verb
   and on). psPastOn_ also checks that it is not still to come. */
var PS_PAST_ON = /\b(?:sent|went|was|were|had|did|made|came|got|held|posted|emailed|mailed|enjoyed|celebrated|attended|visited|finished|happened|returned|wrote|shared)\s+((?:[a-z0-9'\u2019-]+\s+){0,4})on\s+$/i;
/* "Thank you for coming to the play on Tuesday": over and done. Not
   "thank you in advance for helping", and not a new part after a comma. */
var PS_THANKS = /\bthank(?:s|\s+you)\b(?:\s+(?!in\s+advance\b)[a-z'\u2019]+){0,3}?\s+for\s+(?:coming|joining|attending|helping)\b[^,;:]*\bon\s+$/i;
/* Just before the verb, words that make it still to come: "will be held
   on Friday", "to be sent home on", "is being posted on", "needs to be
   signed and returned on". */
var PS_TO_COME = /\b(?:(?:will|shall|would|can|could|must|should|might|may|to)\s+(?:[a-z]+\s+)?be|won['\u2019]t\s+be|['\u2019]ll\s+(?:[a-z]+\s+)?be|(?:is|are|am)\s+being)\s+(?:[a-z]+ed\s+(?:and|or)\s+)?$/i;
/* Between the verb and on, words that start something new: "sent home and
   are due on Friday", "sent home to be signed on Monday". */
var PS_NEW_VERB = /\b(?:is|are|am|will|would|shall|can|could|should|must|be|being|need|needs|please)\b|['\u2019]ll\b/i;
/* "Donate Today", "Enroll today!": a button, not a day. */
var PS_CTA = /^\s*(?:make (?:your|a)|give|donate|shop|buy|order|register|sign up|enroll|apply|renew|subscribe|reserve|get (?:your|tickets)|learn more|read more|click|visit|download|support)\b(?:\s+\S+){0,5}\s*$/i;
/* "we had a great time today", "Library books went home today", "Thank you
   for coming today": done. */
var PS_RECAP = /^(?:(?:we|i|they|our class|the kids|students)\s+(?:sent|had|went|did|made|got|enjoyed|celebrated|finished|took|ate|played|saw|visited|learned|practiced|worked)\b|thank(?:s|\s+you)\b(?:\s+(?!in\s+advance\b)[a-z'\u2019]+){0,3}?\s+for\s+(?:coming|joining|attending|helping)\b)/i;
var PS_PAST_TODAY = /\b(?:had|went|was|were|did|made|came|got|enjoyed|celebrated|ate|saw|played|finished|sent|posted)\s+(?:[a-z'\u2019]+\s+)?$/i;
/* After was or were: somebody was asked or chosen for a day still to come,
   "were invited to visit on Friday", "was asked to sing on Wednesday", "was
   rescheduled to happen on Monday". */
var PS_ASKED_TO = /^(?:[a-z]+ly\s+|all\s+|also\s+|just\s+)?(?:invited|asked|told|picked|chosen|selected|scheduled|rescheduled|moved|postponed|planned|meant|due|encouraged|expected|supposed|reminded|allowed|required|signed\s+up)\s+to\b/i;
/* Just before a past form, words that make it now or every time: "Report
   cards are sent home on Friday", "The bee is held on Thursday", "Forms get
   sent home on Monday". */
var PS_NOW_FORM = /\b(?:is|are|am|get|gets)\s+(?:[a-z]+ly\s+)?$/i;
/* A new part of the sentence just before "on": "We went to the zoo and on
   Friday we go to the museum". */
var PS_AND_ON = /\b(?:and|but|then|so)\s+$/i;
/* A sentence that opens with what the class did is about a day gone by,
   however long it runs: "We celebrated the end of our unit on Monday",
   "Our class had the best time at the play on Tuesday". Not when its
   words say what it was for: "we practiced for the concert on Friday". */
var PS_RECAP_ON = /^\s*(?:we|i|they|our class|the class|the kids|students)\s+(?:sent|had|went|did|made|got|enjoyed|celebrated|finished|took|ate|played|saw|visited|learned|practiced|worked|loved|watched)\s+((?:[a-z0-9'\u2019-]+\s+){0,10})on\s+$/i;
var PS_FOR_LATER = /\b(?:for|to|before|until|till|ahead|ready|so)\b/i;
/* "I sent a reminder about the bake sale on Wednesday", "We got a letter about
   the fire station visit on Thursday": the day is the event's, not the
   note's. */
var PS_ABOUT_NOTE = /\b(?:reminders?|notes?|letters?|flyers?|fliers?|e-?mails?|messages?|notices?|forms?|info|information|newsletters?|invitations?|invites?|updates?|announcements?|details|texts?)\b(?:\s+[a-z'\u2019-]+){0,4}?\s+(?:about|regarding|concerning)\s+(?!(?:it|this|that|them|these|those)\b)/i;
/* "Order forms went home Monday": gone by, with or without on. */
var PS_WENT_HOME = /\b(?:sent|went|came)\s+home\s+$/i;

/* True when the words before a weekday say it has gone by. Not when it is
   still to come: "will be held on", "is being sent home on", "sent home
   and are due on", "we had to move the play on Friday", "were invited to
   visit on Friday". */
function psPastOn_(pre) {
  if (PS_THANKS.test(pre)) return true;
  var r = PS_RECAP_ON.exec(pre);
  if (r && !PS_FOR_LATER.test(r[1]) && !PS_NEW_VERB.test(r[1]) && !PS_AND_ON.test(r[1]) && !PS_ABOUT_NOTE.test(r[1])) return true;
  var h = PS_WENT_HOME.exec(pre);
  if (h && !PS_TO_COME.test(pre.slice(0, h.index)) && !PS_NOW_FORM.test(pre.slice(0, h.index))) return true;
  var m = PS_PAST_ON.exec(pre);
  return !!m && !/^had\s+to\b/i.test(m[0]) && !(/^(?:was|were)\b/i.test(m[0]) && PS_ASKED_TO.test(m[1])) && !PS_NEW_VERB.test(m[1]) && !PS_AND_ON.test(m[1]) && !PS_ABOUT_NOTE.test(m[1]) &&
    !PS_TO_COME.test(pre.slice(0, m.index)) && !PS_NOW_FORM.test(pre.slice(0, m.index));
}

/* "The party won't be held on Friday; it moved to Monday": not Friday. A
   day said not to happen, in a sentence that also says the same thing
   moved to another day: "it moved", "it has been moved", "we moved it",
   "the party was moved". Never "isn't until Friday" (that is when it is),
   never a day with no school or class (a date of its own: "We will not
   have school on Monday, so our test moved to Tuesday"), and never when
   something else moved ("since the party moved") or it moved to another
   place ("it moved to the gym"). The move may come first too: "Our party
   has been moved to Friday, so it will no longer be on Thursday". */
var PS_NOT_ON = /\b(?:won['\u2019]t|will\s+not|isn['\u2019]t|is\s+not|aren['\u2019]t|are\s+not|no\s+longer)\b[^;,.]*$/i;
var PS_MOVED_TO = /\b(?:moved|moving|rescheduled|postponed|pushed|changed|switched)\b/i;
/* A day off is a date of its own: "We will not have school on Monday",
   "There won't be school", "School is not in session", "Classes will not
   be held". Not when school or class is only part of a name ("a school
   assembly", "art class"). */
function psKeepsDay_(subject, no) {
  return /\b(?:until|till|in\s+session)\b|\b(?:have|be|hold)\s+(?:any\s+)?(?:school|class|classes)\b/i.test(no) ||
    /(?:^|[;,.]|\b(?:and|but|so|then|since|because)\b)\s*(?:(?:the|our)\s+)?(?:school|class|classes)\s*$/i.test(subject);
}
/* The last word of words before a verb, without 's, 've or 're and the
   helping words: "it's been" and "we've" are "it" and "we". */
function psSubject_(s) {
  return String(s || "").replace(/['\u2019](?:s|ve|re|ll|d)\b/gi, "")
    .replace(/\b(?:will|would|shall|can|could|should|must|might|may|has|have|had|was|were|is|are|am|be|been|being|got|just|now|also|already|still)\b/gi, " ")
    .trim().split(/\s+/).pop().toLowerCase();
}
function psMovedAway_(before, after) {
  var subj = psSubject_(before.split(/[;,]|\b(?:and|but|so|then|since|because)\b/i).pop());
  var text = before + " | " + after, m, re = new RegExp(PS_MOVED_TO.source, "gi");
  while ((m = re.exec(text))) {
    var rest = text.slice(m.index + m[0].length);
    if (/^\s+(?:(?:it|them)\s+)?(?:to|into|in)\s+(?:the|our|a|an)\s+(?!next\b|following\b|week\b|\d)/i.test(rest)) continue;   /* to the gym */
    var said = text.slice(0, m.index).split(/[;,|]|\b(?:and|but|so|then|since|because|as)\b/i).pop();
    if (/(?:\bnot|\bnever|n['\u2019]t)\s+(?:be\s+|been\s+)?$/i.test(said)) continue;   /* "it has not been moved" */
    var who = psSubject_(said);
    var obj = ((/^\s+(?:(?:the|our|your|their|this|that)\s+)?([a-z'\u2019-]+)/i.exec(rest) || [])[1] || "").toLowerCase();
    if (!who || /^(?:it|that|this|date|day)$/.test(who) || (subj && who === subj)) return true;
    if (/^(?:we|i|they|you)$/.test(who) && (/^(?:it|them|that)$/.test(obj) || (subj && obj === subj))) return true;
    /* the move told first, then "it" is not on that day */
    if (m.index < before.length && /^(?:it|this|that)$/.test(subj)) return true;
  }
  return false;
}

/* Words in a part of a sentence that make its day still to come: "This
   week's reading log is due on Monday", "Please return permission slips
   this week for our field trip on Tuesday", "We will finish our unit this
   week and test on Monday". Due, begins, starts and opens only as its
   verb, in a part that is not about what was done: never "due to the
   cold", "open house", "the start of our unit", "got to open presents".
   Need to, has to and have to before a verb are to come ("needs to come
   back by Monday"), and so is a day something moved to or is now on
   ("This week's test moved to Monday", "is now on Monday"). A bare need
   is not, and neither is "students who need to ..." ("students who need
   extra help met with me"). */
var PS_WILL = /\b(?:will|shall|going\s+to|gonna|please|should|must)\b|['\u2019]ll\b/i;
var PS_DUE = /\b(?:due|begins?|starts?|opens?)\b(?!\s+(?:to|house)\b)/i;
var PS_NEED_TO = /(?:^|[^o]\s|[^h]o\s|[^w]ho\s)(?:needs?|has|have)\s+to\s+(?:be\s+)?[a-z]{2,}/i;
var PS_NOW_ON = new RegExp("\\b(?:moved|moving|rescheduled|postponed|pushed|changed|switched)\\b[^,;]*\\b(?:to|until|till)\\s+(?:on\\s+)?" + PS_DAY_WORDS + "|\\b(?:is|are)\\s+now\\s+(?:on\\s+)?" + PS_DAY_WORDS, "i");
function psAhead_(part) {
  if (PS_WILL.test(part) || PS_NEED_TO.test(part) || PS_NOW_ON.test(part)) return true;
  return PS_DUE.test(part.replace(/\bthe\s+(?:start|opening|beginning)\s+of\b/gi, " ")) && !psPastPart_(part, true);
}

/* The part of a sentence a day is in: between the ";" around it, or a ","
   or " and " (but, so, then) where a new part starts, with its own subject
   or day, and at any ", and". In "This week we started our unit on Monday
   and the test will be on Friday", Monday's part has no word that is to
   come, and in "This week's test on Tuesday was a success, and grades will
   be posted soon" the will is not Tuesday's; in "We will finish our unit
   this week and test on Monday" the will is Monday's too. */
function psClause_(sen, s0, s1) {
  var b = psClauseAt_(sen, s0, s1);
  return sen.slice(b[0], b[1]);
}
/* Where that part starts and ends: [from, to]. */
function psClauseAt_(sen, s0, s1) {
  var re = /;|,\s*(?:and|but|so|then)\s+|(,\s*|\s)(?:(?:and|but|so|then)\s+)?(?=(?:we|i|you|they|he|she|it|there|the|a|an|our|your|their|this|that|these|those|my|his|her|its|each|every|all|some|on|next|(?:sun|mon|tues|wednes|thurs|fri|satur)day)\b)/gi;
  var from = 0, to = sen.length, m;
  while ((m = re.exec(sen))) {
    if (m[0] !== ";" && !/,|\b(?:and|but|so|then)\b/i.test(m[0])) continue;   /* a plain space is no break */
    if (m.index + m[0].length <= s0) from = m.index + m[0].length;
    else if (m.index >= s1) { to = m.index; break; }
  }
  return [from, to];
}

/* True when the part a "this week" day is in (s0..s2) tells what was
   done: "and on Wednesday we wrote letters", or a part with no verb of
   its own that goes with a part before it that was done: "This week we
   had our book fair on Monday, and our spelling bee on Wednesday". Not
   "and our test is on Tuesday", and not "This week was busy; spelling
   test on Monday!". */
function psDonePart_(sen, s0, s2) {
  var b = psClauseAt_(sen, s0, s2), lead = sen.slice(b[0], s0), before = sen.slice(0, b[0]);
  if (psPastPart_(sen.slice(b[0], b[1]))) return true;
  return /\band\s*$/i.test(before) && psPastPart_(before) && /^\s*(?:[a-z'\u2019-]+\s+){1,4}$/i.test(lead) &&
    !PS_PAST_VERB.test(lead) && !PS_NOW_VERB.test(lead) && !PS_WILL.test(lead) && !PS_NOW_DUE.test(lead) &&
    /^[\s.,;:!?)]*$/.test(sen.slice(s2, b[1]).replace(/^\s*(?:at|from)\s+[\d:.\sapm-]+/i, ""));
}

/* "Next week's schedule:", "Important dates to remember for next week:"
   or "This week:" on a line of its own names the week of the lines under
   it that are a list of days ("Friday - Pajama day", "2. Friday: Party"),
   until a line that is not: "Friday is the last day to order shirts" is a
   sentence, and its Friday is a plain one. */
var PS_WEEK_HEAD = /^[^.!?:;]{0,60}\b(next|this)\s+week(?:['\u2019]s)?\b[^.!?;]*:\s*$/i;
var PS_DAY_LINE = new RegExp("^[\\s*\\u2022-]*(?:on\\s+)?" + PS_DAY_WORDS + "(?:,?\\s*(?:" + PS_MONTH_WORDS + "\\.?\\s*\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}\\/\\d{1,2}))?\\s*(?:[-:(\\u2013\\u2014]|$)", "i");
/* What may come before a "Next week" that opens its sentence. */
var PS_WEEK_LEAD = /^[\s*\u2022-]*(?:(?:reminder|important|note|update|fyi|also|and|plus|so|then|heads up)\s*[:,!-]?\s*)?$/i;
/* A part of a sentence that says next week itself is off: "Next week is
   winter break", "is our Thanksgiving holiday", "we will be on break",
   "we're off for the holidays", "we are out of school", "there's no
   school", "we have the week off". The break ends that part: "the week
   before break", "Holiday Sweater Week", "learning about holidays" and "a
   short week with three days off" are weeks of school. Not a day off
   either ("no school on Monday"), which is a date of next week. */
var PS_WEEK_OFF = /\b(?:is|are|be|['\u2019]s|['\u2019]re)\s+(?:on\s+)?(?:(?:a|an|our|the|all|just)\s+)?(?:(?!(?:before|after|until|till|about|around|near)\b)[a-z'\u2019-]+\s+){0,2}(?:(?:break|vacation)(?:\s+week)?|holidays?)(?:\s+(?:for|from)\b[^,;]*|\s*\([^)]*\))?[\s!.:)]*$|\b(?:are|is|be|['\u2019]re|['\u2019]s)\s+(?:all\s+)?(?:off|out)(?:\s+(?:all\s+week|the\s+whole\s+week|of\s+school|for\b[^,;]*))?[\s!.:)]*$|\bno\s+(?:school|classes|class)\b|\b(?:school|campus)\s+(?:is|will\s+be)\s+closed\b|\b(?:the|a|next)\s+(?:whole\s+)?week\s+off\b/i;
/* A new part of a sentence for "this week": ";", or ", and" (but, so, or,
   then) before a subject, a determiner or "on <day>", or " and on <day>".
   Also " and" or " so", with or without a comma, before a day that is
   what the part is about ("and Monday is pajama day") or a new subject
   with a verb that is now or to come ("and our test is on Monday", "so
   the book fair is"). Never a list of days: "(Monday-Spelling, and
   Wednesday-Maps)". */
var PS_PART_BREAK = /;|,\s*(?:and|but|so|or|then)\s+(?:(?:we|i|you|they|he|she|it|there|the|a|an|our|your|their|that|these|those|my|his|her|its|each|every|all|some)\b|on\s+(?:sun|mon|tues|wednes|thurs|fri|satur)day\b)|\s(?:and|but|so|then)\s+on\s+(?:sun|mon|tues|wednes|thurs|fri|satur)day\b|,?\s(?:and|but|so|then)\s+(?:sun|mon|tues|wednes|thurs|fri|satur)day\s+(?:is|are|will|starts?|begins?|opens?)\b|\s(?:and|but|so)\s+(?:we|you|they|there|the|a|an|our|your|their|my|his|her)\b(?:\s+[a-z'\u2019-]+){0,4}?\s+(?:is|are|will|has|have|can|gets?|starts?|begins?|opens?)\b/i;
/* A part of a sentence about what was done: a past verb, and nothing that
   is now or to come. "and on Wednesday we wrote letters" is; "and our test
   is on Tuesday" is not. */
var PS_PAST_VERB = /\b(?:was|were|had|did|got|went|made|came|met|kept|took|saw|ate|wrote|sang|ran|won|gave|brought|bought|told|found|left|spent|built|drew|grew|began|taught|caught|felt|heard|sold|sent|held|[a-z]{3,}ed)\b/i;
var PS_NOW_VERB = /\b(?:is|are|am|will|shall|has|have|can|please|need|needs|going\s+to|gonna)\b|['\u2019](?:ll|re)\b|\b(?:it|that|there|here|what)['\u2019]s\b/i;
var PS_NOW_DUE = /\b(?:due|begins?|begin|starts?|opens?|ends?|meets?|comes?|goes|go)\b/i;
/* due is true when "due", "start" or "open" do not count as now: "our
   class got to open presents" is about what was done. */
function psPastPart_(s, due) {
  return PS_PAST_VERB.test(s) && !PS_NOW_VERB.test(s) && (!!due || !PS_NOW_DUE.test(s));
}

/* The same before "today": "Library books went home today" is done, "Spirit
   shirts will be sent home today" is not. */
function psPastToday_(pre) {
  var m = PS_PAST_TODAY.exec(pre);
  return !!m && !PS_TO_COME.test(pre.slice(0, m.index)) && !PS_NOW_FORM.test(pre.slice(0, m.index));
}

/* Words after a number that make it a count or a rank, not a day. */
var PS_NOT_DAY = /^[\s-]*(?:grades?|graders?|period|periods|place|annual|birthday|anniversary|years?|yr|class|classes|times?|students?|kids?|people|minutes?|mins?|hours?|days?|weeks?|semesters?|quarters?|rounds?|floors?|rooms?|street|st|avenue|ave|families|parents|teachers|volunteers|adults|children|more|others?|of)\b/i;
/* After the last day of a list ("Jan 7th and 8th after school", "Jan 12,
   13, and 14 are testing days"): an ordinal is a day unless a count or a
   rank follows it, or a time or a range ("4th through 6th grade"); a plain
   number only before these words. */
var PS_NOT_DAY_AFTER = /^\s*(?:(?:-|\u2013|to|through|thru)\s*\d|(?:o['\u2019]?clock|[ap]\.?m)\b|noon\b|%)/i;
var PS_DAY_AFTER = /^\s*(?:from|at|in|for|after|before|during|between|when|until|till|by|are|is|will|were|was|only|both|too|also|respectively)\b/i;
/* After "and", a plain number that ends the list before a colon, a dash or
   a subject: "Jan 7 and 8: no school", "Jan 12, 13 and 14 we will test". */
var PS_LIST_END = /^\s*(?:[:\u2013\u2014-](?!\s*\d)|(?:we|you|they|there)\b)/i;

/* "moved from Oct 21 to Oct 28": the first date is no longer on. */
var PS_MOVED = /\b(?:moved|postponed|rescheduled|changed|pushed|delayed|switched)\b.*\bfrom\s+(?:(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday),?\s+)?$/i;
/* A weekday something moved away from (before is the sentence up to the
   day, after the rest): "has been moved from Thursday" (to Friday), "is
   now Friday instead of Thursday", and "The concert scheduled for
   Thursday" when its part goes on to say it moved ("has been moved to
   Friday"), not that it moved to another place ("to the gym"). Never "The
   book fair moved to the gym and runs from Monday to Friday". */
var PS_MOVED_FROM = /\b(?:moved|moving|postponed|rescheduled|changed|pushed|delayed|switched)\s+(?:(?!(?:and|but|so|then|to|into)\b)[a-z'\u2019-]+\s+){0,5}from\s+$/i;
function psOldDay_(before, after) {
  if (PS_MOVED_FROM.test(before) || /\b(?:instead\s+of|rather\s+than)\s+$/i.test(before)) return true;
  if (!/\b(?:scheduled|planned|set|slated)\s+(?:for|on)\s+$/i.test(before)) return false;
  var mv = /^(?:(?!,\s*(?:and|but|so|then)\b)[^;])*?\b(?:moved|moving|postponed|rescheduled|changed|pushed|delayed|switched)\b/i.exec(after);
  return !!mv && !/(?:\bnot|\bnever|n['\u2019]t)\s+(?:be\s+|been\s+)?[a-z]+$/i.test(mv[0]) &&
    !/^\s+(?:(?:it|them)\s+)?(?:to|into|in)\s+(?:the|our|a|an)\s+(?!next\b|following\b|week\b|\d)/i.test(after.slice(mv[0].length));
}

/* Every date named in one sentence, in reading order:
   [{at, to, d, e, on, head, time, what, sen}]. at..to is where it is
   written, d its day, e the last day of a span (else null), on is true
   when "on" comes right before it, and head is the first date of "Oct 13th
   and 15th" on the dates after it. frame is "next" or "this" under a
   heading like "Next week's schedule:" (see PS_WEEK_HEAD), else empty. */
function psFound_(sen, base, frame) {
  var found = [], spans = [], m, re, i;
  /* "Oct 7", "Oct 7-16", "Sep 28-October 2", "Mar 9-13, 2027"; never
     "Oct 21 - 1:40 PM" (a time) or "Oct 1 - 4th grade" as a span. */
  re = new RegExp("\\b" + PS_MONTH_WORDS + "\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b" +
    "(?:" + PS_SPAN + "(?:" + PS_MONTH_WORDS + "\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*:\\d|\\s*[ap]\\.?m\\b|\\/|\\s*grade))?" +
    "(?:,?\\s+(\\d{4})\\b)?", "gi");
  while ((m = re.exec(sen))) {
    var y = m[5] ? +m[5] : 0, mo = PS_MONTHS[m[1].slice(0, 3).toLowerCase()], mo2 = null;
    if (m[4]) mo2 = m[3] ? PS_MONTHS[m[3].slice(0, 3).toLowerCase()] : (+m[4] < +m[2] ? (mo + 1) % 12 : mo);
    /* A year after a span is the year it ends: "Dec 28 - Jan 3, 2027"
       starts in 2026. */
    var d1 = psMonthDay_(mo, +m[2], y && m[4] && mo > mo2 ? y - 1 : y, base);
    spans.push([m.index, m.index + m[0].length]);
    if (!d1) continue;
    if (m[4]) {
      if (PS_MOVED.test(sen.slice(0, m.index))) {
        var dm = psSpanEnd_(d1, mo2, +m[4]) || psMonthDay_(mo2, +m[4], y, base);
        if (dm) found.push({ at: m.index, to: m.index + m[0].length, d: dm, e: null });
        continue;
      }
      var e1 = psSpanEnd_(d1, mo2, +m[4]), d4 = e1 ? null : psMonthDay_(mo2, +m[4], y, base);
      found.push({ at: m.index, to: m.index + m[0].length, d: d1, e: e1 });
      /* "Oct 2 - Jan 8" is too long for a span: two dates. */
      if (d4) found.push({ at: m.index + m[0].length, to: m.index + m[0].length, d: d4, e: null });
      continue;
    }
    var head = { at: m.index, to: m.index + m[0].length, d: d1, e: null };
    found.push(head);
    /* "October 13th and 15th", "Mar 2, 3 and 4": more days of that month.
       Each one goes on with the list or ends the clause; an ordinal may
       also come before other words ("7th and 8th after school"), and the
       last plain number before a time, a place or a verb ("and 4 from
       1:45", "13, and 14 are testing days"). A grade or a rank after a
       date is not a day, and neither is a list that ends in one: "Oct 6,
       4th graders will sing", "Oct 6, 3rd period", "Oct 6, 2nd and 3rd
       grade". */
    var from = re.lastIndex, t, more = [], seg = 0;
    while ((t = /^(\s*(?:,\s*(?:and|&|or)?|and|&|or)\s*)(\d{1,2})(st|nd|rd|th)?\b/i.exec(sen.slice(from)))) {
      var rest = sen.slice(from + t[0].length), last = /\b(?:and|or)\b|&/i.test(t[1]);
      var goesOn = /^\s*(?:,|and\b|&|or\b|[.!?;)]|$)/i.test(rest);
      /* The list's last day: after and (or, &), an ordinal before any word
         but a count or a rank, and a plain number before a time, a place, a
         verb, a colon or a dash ("Jan 7 and 8: no school"). After a bare
         comma, only an ordinal before such a word ("Jan 19th, 20th during
         lunch"): "On Jan 5, 2nd nine weeks begins" is one day. */
      var ends = last ? (t[3] ? !PS_NOT_DAY.test(rest) && !PS_NOT_DAY_AFTER.test(rest) : PS_DAY_AFTER.test(rest) || PS_LIST_END.test(rest))
        : !!t[3] && PS_DAY_AFTER.test(rest);
      if (!last) seg = more.length;
      if (!goesOn && !ends) {
        /* A grade or a count takes only the numbers joined to it since the
           last comma: "Jan 21st and 22nd, 1st grade sings" keeps the 22nd,
           "Oct 6, 2nd and 3rd grade" drops the 2nd. */
        if (PS_NOT_DAY.test(rest)) more = more.slice(0, seg);
        break;
      }
      var dn = psMonthDay_(mo, +t[2], y, base);
      if (!dn) break;
      more.push({ at: from + t[1].length, to: from + t[0].length, d: dn, e: null, head: head });
      from += t[0].length;
    }
    more.forEach(function (f) { found.push(f); spans.push([f.at, f.to]); });
    re.lastIndex = more.length ? from : head.to;
  }
  /* "1/22", "1/22/2027", "12/21-1/4" */
  re = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b(?:\s*(?:-|\u2013|\u2014|to|through|thru)\s*(\d{1,2})\/(\d{1,2})(?:\/(?:\d{4}|\d{2}))?\b)?/g;
  while ((m = re.exec(sen))) {
    spans.push([m.index, m.index + m[0].length]);
    /* "1/2 day", "3/4 combo class", "grades 3/4": a fraction or a class,
       not a date. */
    if (!m[3] && m[1].length === 1 && m[2].length === 1) {
      var before = sen.slice(Math.max(0, m.index - 10), m.index);
      var after = sen.slice(m.index + m[0].length, m.index + m[0].length + 10);
      if (/^\s*(-?\s*day|days|cup|cups|combo|class|classes|of|inch|mile|hour|grade)\b/i.test(after) || /(grades?|classes|class)\s*$/i.test(before)) continue;
    }
    var yy = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0;
    var d2 = (+m[1] >= 1 && +m[1] <= 12) ? psMonthDay_(+m[1] - 1, +m[2], yy, base) : null;
    if (!d2) continue;
    var e2 = m[4] && +m[4] >= 1 && +m[4] <= 12 ? psSpanEnd_(d2, +m[4] - 1, +m[5]) : null;
    if (e2 && PS_MOVED.test(sen.slice(0, m.index))) { d2 = e2; e2 = null; }
    found.push({ at: m.index, to: m.index + m[0].length, d: d2, e: e2 });
  }
  /* "Monday, Mar 8 - Friday, Mar 12", "Oct 5 until Oct 16": one span. */
  found.sort(function (a, b) { return a.at - b.at; });
  var between = new RegExp("^\\s*(?:-|\\u2013|\\u2014|to|through|thru|until)\\s*(?:" + PS_DAY_WORDS + ",?\\s*)?$", "i");
  for (i = 0; i + 1 < found.length; i++) {
    var A = found[i], B = found[i + 1];
    if (A.e || B.e || A.head || B.head || !between.test(sen.slice(A.to, B.at))) continue;
    var e = psSpanEnd_(A.d, B.d.getMonth(), B.d.getDate());
    if (!e) continue;
    if (PS_MOVED.test(sen.slice(0, A.at))) { found.splice(i, 1); i--; continue; }
    A.e = e; A.to = B.to;
    found.splice(i + 1, 1);
  }
  var written = spans.slice(), writtenFound = found.slice();
  /* "next week" and "this week" name the week of the plain weekdays after
     them: "Next week we have quizzes (Monday-Spelling quiz, Thursday-Art
     day)". When the sentence starts with "Next week", that is the whole
     sentence ("Next week is a short one; Friday is our class party"),
     unless its part says next week is off: in "Next week is winter break,
     so our cookie swap is on Friday" the swap is this Friday.
     Else only up to a new part of the sentence: in "We start testing next
     week; the play is on Friday" the play is this Friday, and in "This
     week we finished our unit, and our test is on Monday" the test is the
     coming Monday. A later part that tells what was done stays this
     week's: "This week we read two books and on Wednesday we wrote
     letters". Also of a list of weekdays just before "of next week": "on
     Tuesday or Wednesday of next week". Never a day written before them
     ("the play is on Friday, before next week's tests"). "Next week's
     schedule: Monday ..." is next week's too. */
  var weeks = [], wk, weekRe = /\b(next|this)\s+week\b/gi;
  while ((wk = weekRe.exec(sen))) {
    var ww = wk[1].toLowerCase(), wpart = psClause_(sen, wk.index, wk.index + wk[0].length);
    var off = ww === "next" && PS_WEEK_OFF.test(wpart) && !new RegExp("\\b" + PS_DAY_WORDS + "\\b", "i").test(wpart);
    weeks.push({ to: wk.index + wk[0].length, word: ww, off: off, lead: ww === "next" && !off && PS_WEEK_LEAD.test(sen.slice(0, wk.index)) });
  }
  var weekBack = new RegExp("^(?:\\s*(?:,|,?\\s*(?:and|or|&))\\s*(?:on\\s+)?" + PS_DAY_WORDS + ")*\\s+(?:(?:of|during)\\s+)?(next|this)\\s+week\\b(?!['\\u2019]s)", "i");
  var byFrame = false;
  var weekOf = function (s0, s2) {
    var w = "", back;
    byFrame = false;
    weeks.forEach(function (x) {
      if (x.to > s0) return;
      if (x.lead) w = x.word;
      else if (x.off) { if (!/;|,\s*(?:and|but|so|or|then)\s+/i.test(sen.slice(x.to, s0))) w = x.word; }
      else if (x.word === "this") {
        /* "and Monday is pajama day": the day opens a new part of its own */
        var opens = /(?:,\s*|\s)(?:and|but|so|then)\s+$/i.test(sen.slice(x.to, s0)) && /^\s+(?:is|are|will|starts?|begins?|opens?)\b/i.test(sen.slice(s2));
        if (!(opens || PS_PART_BREAK.test(sen.slice(x.to, s2))) || psDonePart_(sen, s0, s2)) w = x.word;
      }
      else if (!/;|,\s*(?:and|but|so|or|then)\s+(?:we|i|you|they|he|she|it|there)\b/i.test(sen.slice(x.to, s0))) w = x.word;
    });
    if (!w && (back = weekBack.exec(sen.slice(s2)))) w = back[2].toLowerCase();
    if (!w && frame) { w = frame; byFrame = true; }
    return w;
  };
  re = new RegExp("\\b(?:(next|this|coming|on)\\s+)?" + PS_DAY_WORDS + "(s)?\\b", "gi");
  while ((m = re.exec(sen))) {
    var s0 = m.index, s1 = m.index + m[0].length;
    spans.push([s0, s1]);
    if (m[3]) continue;   /* "Fridays" is every week, not one day */
    /* "Monday - Friday", "Monday through Friday": a span of days. */
    var r = new RegExp("^" + PS_SPAN + PS_DAY_WORDS + "\\b", "i").exec(sen.slice(s1)), s2 = r ? s1 + r[0].length : s1;
    if (psBeside_(sen, written, s0, s1) || psBeside_(sen, written, s0, s2)) {
      /* the written date says it ("Monday - Friday, Oct 5-9") */
      if (r) { spans.push([s0, s2]); re.lastIndex = s2; }
      continue;
    }
    if (!m[1] && /\b(?:happy|good)\s+$/i.test(sen.slice(0, s0))) continue;   /* a greeting: "Happy Friday" */
    var word = String(m[1] || "").toLowerCase(), wd = PS_WEEKDAYS.indexOf(m[2].toLowerCase());
    /* "last Friday", "the note I mailed on Tuesday": a day gone by. */
    var pre = sen.slice(0, s0) + (word ? word + " " : "");
    if (!word && /\b(?:last|past|previous)\s+$/i.test(pre)) continue;
    if (psPastOn_(pre)) continue;
    /* "The party won't be held on Friday; it moved to Monday": not Friday.
       "We are not moving the party on Friday" keeps it: that move is the
       part said not to happen (see psMovedAway_). */
    var no = PS_NOT_ON.exec(pre);
    if (no && !psKeepsDay_(pre.slice(0, no.index), no[0]) && psMovedAway_(pre.slice(0, no.index), sen.slice(s1))) continue;
    /* "moved from Thursday to Friday", "now Friday instead of Thursday", "The
       concert scheduled for Thursday has been moved to Friday": the old day
       is not on (the new one is read on its own). */
    if (psOldDay_(sen.slice(0, s0), sen.slice(s1))) continue;
    /* A day of a span written earlier in the sentence is already on the
       calendar: "Art week: October 5-9: the studio is open on Tuesday or
       Wednesday of this week". */
    if (!word || word === "on") {
      var span = null;
      writtenFound.forEach(function (W) { if (W.e && W.to <= s0) span = W; });
      if (span && psDay_(span.d, (wd - span.d.getDay() + 7) % 7).getTime() <= span.e.getTime()) {
        if (r) { spans.push([s0, s2]); re.lastIndex = s2; }
        continue;
      }
    }
    var scoped = word === "" || word === "on", how = scoped ? weekOf(s0, s2) : word;
    /* A weekday of "this week" is that week's, even when it has gone by.
       Posted on a Sunday, "next week" is the week that starts the next day
       ("next Friday" written out stays the Friday after that). */
    var thisWeek = how === "this" && word !== "this";
    var dw = thisWeek ? psDay_(base, wd - base.getDay()) : how === "next" && scoped && base.getDay() === 0 ? psDay_(base, wd || 7) : psWeekday_(wd, how, base), ew = null;
    if (r && (PS_WEEKDAYS.indexOf(r[1].toLowerCase()) - wd + 7) % 7 > 0) {
      ew = psDay_(dw, (PS_WEEKDAYS.indexOf(r[1].toLowerCase()) - wd + 7) % 7);
      s1 = s2;
      spans.push([s0, s1]);
      re.lastIndex = s1;
    }
    /* ...and then it is over ("This week the gym is closed on Tuesday"),
       unless its part of the sentence says it is still to come: "This
       week's reading log is due on Monday" is the Monday after. Under a
       "This week:" heading a day gone by is just over. */
    if (thisWeek && (ew || dw).getTime() < base.getTime()) {
      if (byFrame || !psAhead_(psClause_(sen, s0, s1))) continue;
      dw = psDay_(dw, 7);
      if (ew) ew = psDay_(ew, 7);
    }
    found.push({ at: s0, to: s1, d: dw, e: ew, on: word === "on" });
  }
  re = /\b(today|tonight|tomorrow)\b/gi;
  while ((m = re.exec(sen))) {
    spans.push([m.index, m.index + m[0].length]);
    /* "Enroll today" is a button, "we had a great time today" is done:
       neither goes on the calendar. */
    if (m[1].toLowerCase() !== "tomorrow" && (PS_CTA.test(sen) || psPastToday_(sen.slice(0, m.index)) || PS_RECAP.test(sen))) continue;
    found.push({ at: m.index, to: m.index + m[0].length, d: psDay_(base, m[1].toLowerCase() === "tomorrow" ? 1 : 0), e: null });
  }
  /* The week a newsletter is named for: "Oct 5-October 9 Newsletter",
     "Newsletter for the week of Oct 12". */
  found = found.filter(function (f) {
    return !/^\s*(?:weekly\s+)?news\s?letter\b/i.test(sen.slice(f.to)) && !/\bnews\s?letter\s*(?::|for|from)?\s*(?:the\s+)?(?:week\s+of\s+)?$/i.test(sen.slice(0, f.at));
  });
  if (!found.length) return [];

  var blank = sen.split("");
  spans.forEach(function (sp) { for (var k = sp[0]; k < sp[1]; k++) blank[k] = " "; });
  var time = psTime_(blank.join("")), what = psCut_(psWhat_(sen), 60);
  found.sort(function (a, b) { return a.at - b.at; });
  found.forEach(function (f) { f.time = time; f.what = what; f.sen = sen; });
  return found;
}

/* The last day of a span that starts on d: the first such month and day
   after it, at most 31 days on (anything else is not a span). */
function psSpanEnd_(d, month, day) {
  if (month == null || day < 1 || day > 31) return null;
  var e = new Date(d.getFullYear(), month, day);
  if (e.getMonth() !== month) return null;
  if (e.getTime() <= d.getTime()) e = new Date(d.getFullYear() + 1, month, day);
  var n = Math.round((e.getTime() - d.getTime()) / 86400000);
  return n >= 1 && n <= 31 ? e : null;
}

/* Words that lead into an event's name: "we will have game day", "4th
   grade has their science fair", "look forward to the concert". Phones
   type a curly ' in we'll and we're. */
var PS_LEAD_IN = /\b(?:we(?: will|['\u2019]ll)?(?: be)? hav(?:e|ing)|we(?: are|['\u2019]re) having|will(?: be)? hav(?:e|ing)|there(?: will be|['\u2019]ll be| is| are|['\u2019]s)|(?:has|have) (?:their|its|our|a|an)|(?:is|are) having|including|includes?|(?:look|looking) forward to|join us (?:for|at)|celebrat(?:e|ing)|reminder that|(?:are|is|['\u2019]re|will be) going (?:on|to(?: have| hold| host)?)|we(?: will|['\u2019]ll) be|(?:will be |are |is )?attending)\b\s*/gi;
/* A lead-in before a colon that is not a name: "Reminder:", "When:",
   "Families:". */
var PS_GENERIC = /^(?:reminders?|important|updates?|note|please note|fyi|attention|info|information|details|when|where|who|what|why|how|times?|dates?|days?|links?|link to\b.*|news\s?letter|upcoming events?|coming up(?: on)?|today|tomorrow|tonight|this week|next week|save the date|heads up|hi|hello|dear\b.*|good morning|happy\b.*|subject|location|cost|ages?|grades?|families|family|parents?|staff|students|teachers|everyone)$/i;

/* A label that is no name: a lone word that asks or greets ("Donate",
   "Due", "Families"), a time ("Noon to 2 PM"), or a clause ("When you have
   time ...", "Tickets will be sold at the door", "We'll see you there"). */
var PS_LONE = /^(?:order|buy|shop|donate|give|register|enroll|apply|join|bring|send|wear|return|submit|vote|due|families|parents|staff|students|teachers|everyone|hello|hi|welcome|thanks|thank you)$/i;
var PS_TIME_START = /^(?:noon|midnight)\b|^\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\b|(?:to|-|\u2013)\s*\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\b|$))/i;   /* not "3-5 Grade Concert" */
var PS_CLAUSE = /^(?:if|as|when|whenever|while|since|because|although|though|unless|once|so|but|and|or|then|please|let['\u2019]?s|we|i|you|they|he|she|it|there|here)\b|\b(?:will|would|shall|won['\u2019]t|could|should|must|might)\b|['\u2019]ll\b/i;

function psWeakLabel_(s) {
  s = String(s || "").replace(/\.{3}$/, "").trim();
  return !s || PS_LONE.test(s) || PS_TIME_START.test(s) || PS_CLAUSE.test(s);
}

/* The post's title as the label of any of its dates (cut and capitalized
   like the others), or "" for a direct message's made-up "Message from
   ..." and a title that is no name itself ("Reminders"). */
function psTitleLabel_(title) {
  if (/^(?:new )?message from\b/i.test(String(title || ""))) return "";
  var x = psLabel_(title);
  if (!x || PS_GENERIC.test(x) || psWeakLabel_(x)) return "";
  x = psCut_(x, 40);
  return x.charAt(0).toUpperCase() + x.slice(1);
}

/* Words that name no thing of their own, in a title or a label. */
var PS_PLAIN_WORD = /^(?:the|and|our|your|their|for|with|from|all|its|this|next|first|last|day|days|night|week|weeks|weekly|class|grade|school|news|newsletter|update|updates|reminder|reminders|info|information|note|notes|letter|message|wrap|recap|highlights|important|upcoming|event|events)$/;
/* A sentence that opens with no name of its own: "We will go ...", "If
   you have time ...". */
var PS_CLAUSE_OPEN = /^(?:if|as|when|whenever|while|since|because|although|though|unless|once|so|but|and|or|then|let['\u2019]?s|we|i|you|they|he|she|it|there|here)\b/i;

/* The words of a title or label that name things, without a plural s:
   "Yearbook Orders" is [yearbook, order]. */
function psStems_(s) {
  return (String(s || "").toLowerCase().match(/[a-z]+/g) || [])
    .filter(function (w) { return w.length > 2 && !PS_PLAIN_WORD.test(w); })
    .map(function (w) { return w.length > 3 ? w.replace(/ies$/, "y").replace(/([^s])s$/, "$1") : w; });
}

/* The title's event as words to look for, or null for a title like
   "Class News": head is its last word ("Yearbook Orders": order), any is
   every word of it ("Zoo Field Trip": zoo, field or trip). */
function psTitleEvent_(title) {
  var w = psStems_(psTitleLabel_(title));
  return w.length ? { head: new RegExp("\\b" + w[w.length - 1], "i"), any: new RegExp("\\b(?:" + w.join("|") + ")", "i") } : null;
}

/* True when a sentence label is about the title's event, so the title is
   the better name: "The concert will be held in the gym" (Winter Concert)
   by its subject, "We will go to the zoo" (Zoo Field Trip) and "We will
   see you at the concert" by what we go to, have, attend or see. Not
   "Concert tickets will be sold at the office", "You can buy concert
   tickets", "We will send permission slips for the zoo trip home". */
function psTitleDay_(c, sen, event) {
  if (!event) return false;
  var subj = c.split(/\b(?:will|would|shall|won['\u2019]t|could|should|must|might|can|is|are)\b/i)[0].trim();
  if (subj && !PS_CLAUSE_OPEN.test(subj)) return event.head.test(subj.split(/\s+/).pop());
  var go = /\b(?:go(?:ing)?\s+to|went\s+to|have|having|attend(?:ing)?|see|seeing|visit(?:ing)?|join\s+us\s+(?:at|for)|be\s+at|come\s+to)\s+(?:(?:you|everyone|you\s+all|all\s+of\s+you|y['\u2019]all)\s+(?:at|for)\s+)?([^,;.!?]*)/i.exec(sen);
  if (!go) return false;
  var thing = go[1].split(/\s(?:on|at|in|from|for|with|by|before|after|during|until|this|next)\s/i)[0].trim().split(/\s+/).pop();
  return event.any.test(thing || "");
}

/* A sentence label without what is no name: "If you can help, please sign
   up" is Sign up, "Please return permission slips" is Return permission
   slips. */
function psClauseLabel_(s) {
  var parts = String(s || "").split(/,\s*/), last = parts[parts.length - 1];
  s = parts.join(", ");
  if (parts.length > 1 && (/^(?:if|as|when|whenever|once|since|because|while)\b/i.test(s) || /^please\b/i.test(last)) && /[a-z]{3}/i.test(last)) s = last;
  s = s.replace(/^please\s+/i, "").replace(/^(?:and|but|so|then)\s+/i, "");
  /* "The concert will be", "All the pies will be made": once its day is
     cut out, only a subject is left, and that is the name ("Concert",
     "Pies"), or "" when it is none ("It will be"). A day it will not be
     says so: "School will not be held" is No school. */
  var be = /\s+(?:will|would|shall|can|could|should|must|might|may|is|are|was|were)(\s+not)?(?:\s+be(?:\s+(?:held|hosted|made|happening))?)?\s*$/i, not = be.exec(s);
  if (not) {
    s = psLabelOk_(s.slice(0, not.index).replace(/^all\s+/i, ""));
    if (s && not[1]) s = "No " + (/[A-Z]/.test(s.slice(1)) ? s : s.charAt(0).toLowerCase() + s.slice(1));
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* A one-word name that says what kind of note it is, not what happens:
   "Deliveries", "Deadline", "Reminder". The post's title says more. */
var PS_VAGUE = /^(?:deliver(?:y|ies)|deadlines?|reminders?|heads\s+up|info|information|updates?|details|notes?|orders?|pick-?ups?)$/i;

/* True when two labels name the same thing: the words of one are all in
   the other ("Class party", "At the party"; "Field day", "Field day
   games"), or one has no word of its own. "Spelling quiz" and "Map quiz"
   are two things. */
function psSameThing_(a, b) {
  var x = psStems_(a), y = psStems_(b);
  var all = function (p, q) { return p.every(function (w) { return q.indexOf(w) >= 0; }); };
  return !x.length || !y.length || all(x, y) || all(y, x);
}

/* A name that only tells what to bring or do for a day, or how it goes:
   never joined to that day's own name ("Class party", not "Class party
   and Bring cookies"). */
var PS_JOIN_WEAK = /^(?:(?:bring|pack|wear|send|dress|arrive|return|remember|come|sign\s+up|turn\s+in|drop\s+off|pick\s+up)\b|doors?\s+open\b|(?:celebration|event|events|fun|festivities|activities|games)$)/i;

/* A short name for a date, for calendar chips (40 characters at most):
   1. a list of days: "(Monday-Spelling quiz, Thursday-Art day)";
   2. "X on <the day>" (or by, until, is, the week of): "game day on
      Tuesday" is Game day, "our class pumpkin carving on Monday" is Class
      pumpkin carving, and "On Wednesday there will be a book swap" is
      Book swap (X is never a sentence: "Our art show will take place on"
      goes on to 3);
   3. a lead-in before a colon: "Science Fair: Our fair will be ...";
   4. else the post's title when the post has one date or the title names
      this day (never a direct message's made-up "Message from ..."), else
      the sentence, both without their dates and times. psDates_ then puts
      the title in place of a sentence that is no name (psWeakLabel_). */
function psLabelFor_(f, count, title, titleHas) {
  if (f.head) f = { sen: f.sen, at: f.head.at, to: f.head.to, on: f.head.on, what: f.what };
  var sen = f.sen, m, x = psLabelNear_(f);
  /* 3. A name before a colon: "Science Fair: Our fair ...". */
  if (!x && (m = /^\s*([^:]{3,40}?)\s*:(?!\d)/.exec(sen)) && m[0].length <= f.at) {
    var colon = m[1].replace(/\*+/g, "").trim();
    if (!PS_GENERIC.test(colon) && !psHasDate_(colon)) x = psLabelOk_(colon);
  }
  /* 4. The title for a post with one date or a title that names this day,
     else the sentence (without a lead-in like "More info:"). */
  var named = !/^(?:new )?message from\b/i.test(String(title || ""));   /* not a direct message's "Message from X" */
  if (!x && named && (count === 1 || titleHas)) x = psLabel_(title);
  if (!x) x = psLabel_(psLabelAfter_(sen));   /* "the class will be attending an assembly in ..." */
  if (!x) {
    var w = String(f.what || ""), c = /^\s*([^:]{2,40}?)\s*:(?!\d)\s*/.exec(w);
    if (c && PS_GENERIC.test(c[1].replace(/\*+/g, "").trim())) w = w.slice(c[0].length);
    x = psLabel_(w) || psLabel_(title) || String(title || f.what || "School");
  }
  x = psCut_(x, 40);
  return x.charAt(0).toUpperCase() + x.slice(1);
}

/* Rules 1 and 2 of psLabelFor_ (the words right at the day), or "". */
function psLabelNear_(f) {
  if (f.head) f = { sen: f.sen, at: f.head.at, to: f.head.to, on: f.head.on, what: f.what };
  var sen = f.sen, before = sen.slice(0, f.at), after = sen.slice(f.to), m, x = "";
  /* 1. A list of days: "(Monday-Spelling quiz, Thursday-Art day)". */
  m = /^\s*(?:-|\u2013|:)\s*([A-Za-z][^,;()]*?)\s*(?:,|;|\)|\band\b|$)/i.exec(after);
  if (m && !psHasDate_(m[1])) x = psLabelOk_(psLabelHead_(m[1]));
  /* What the day owns: "tomorrow's book swap", "Tomorrow's pajama day is
     a go". */
  if (!x && (m = /^['\u2019]s\s+([^,;:.!?()]+)/.exec(after))) x = psLabelOk_(psLabelHead_(m[1]).split(/\s(?:is|are|was|were|will|has|have)\b/i)[0]);
  /* 2. "X on <day>", or by, until, starting, the week of. */
  if (!x) {
    var b = before.replace(new RegExp(PS_DAY_WORDS + "[\\s,]*$", "i"), "");
    var conn = /\b(?:on|by|until|till|through|starting|beginning|before|is|are|will be|(?:the\s+)?week\s+of)\s+$/i;
    if (f.on || conn.test(b)) {
      /* a colon in a time ("7:30am on Monday") does not end the words */
      var lead = (f.on ? b : b.replace(conn, "")).split(/[,;(\u2013\u2014]|:(?!\d)|\s-\s/).pop();
      /* "art day on Tuesday and the class concert" (on Friday): the words
         after the day before */
      lead = lead.split(new RegExp("\\b" + PS_DAY_WORDS + "\\b\\s*(?:and|&)\\s+", "i")).pop();
      /* "we wrapped up our unit and on Tuesday we begin ...": the words
         before belong to another part of the sentence */
      if (/\b(?:and|but|so|then)\s*$/i.test(lead)) lead = "";
      x = /\S/.test(lead) ? psLabelBefore_(lead) : psLabelAfter_(after);
    }
  }
  /* 2b. A day that opens its part, then "is X": "Friday is our class
     party", "Next week is a short one; Friday is our class party". */
  if (!x && /(?:^|[;:]|,\s*(?:(?:and|but|so|then)\s+)?|\b(?:and|but|so|then))\s*$/i.test(before) &&
      (m = /^\s+(?:is|are|will\s+be)\s+(?:also\s+)?([^,;:.!?()]+)/i.exec(after)) && !psHasDate_(m[1])) x = psLabelOk_(psLabelHead_(m[1]));
  return x;
}

/* "We will have game day" (the words before "on Tuesday") to "game day":
   after the last lead-in, without our/the/a. "Picture day is" loses its
   "is"; anything else with a verb in it is a sentence, not a name. */
function psLabelBefore_(s) {
  var at = -1, m;
  PS_LEAD_IN.lastIndex = 0;
  while ((m = PS_LEAD_IN.exec(s))) at = m.index + m[0].length;
  return psLabelOk_((at >= 0 ? s.slice(at) : s).replace(/\s+(?:is|are)(?:\s+(?:also|still|now))?\s*$/i, ""));
}

/* "there will be a book swap from 1:45" (the words after "On Wednesday")
   to "book swap": after the first lead-in, up to the next break. */
function psLabelAfter_(s) {
  PS_LEAD_IN.lastIndex = 0;
  var m = PS_LEAD_IN.exec(s);
  if (!m) return "";
  return psLabelOk_(psLabelHead_(s.slice(m.index + m[0].length)));
}

/* The name at the start of a phrase, before "from 1:45", "at the gym". */
function psLabelHead_(s) {
  return String(s || "").split(/[,;:(.!?]|\s-\s|\s(?:from|at|starting|beginning|in the|for the|with|until)\s/i)[0];
}

/* A name as a label, or "" when it reads like a sentence instead. */
function psLabelOk_(s) {
  /* "Next week's" goes like "our": its name is what follows. So do "This
     week" ("This week our class party") and an "and" of a new part. */
  s = String(s || "").replace(/\*+/g, "").trim().replace(/^(?:(?:(?:next|this|coming)\s+(?:week(?:end)?|month)(?:['\u2019]s)?|and|but|so|then|or|our|the|a|an|their|its|his|her|your|my|this|that|these|those)\s+)+/i, "")
    .replace(/\s+/g, " ").replace(/^[\s,;:.!?\-]+|[\s,;:.!?\-]+$/g, "");
  if (s.length < 3 || s.length > 40 || !/[a-z]/i.test(s)) return "";
  if (/\b(?:will|would|can|could|may|might|must|should|shall|is|are|was|were|be|been|am|do|does|did|please|need|needs)\b|^(?:we|you|i|they|he|she|it|us)\b|\b(?:us|you|me|them)$/i.test(s)) return "";
  if (PS_LONE.test(s) || PS_TIME_START.test(s)) return "";   /* "Donate", "Noon to 2 PM" */
  return s;
}

/* A title or sentence as a label: without "Reminder:", dates, times,
   today or tomorrow, a "this week" at the end, or an aside that only holds
   a date. "I'll see the kids back at school on Wednesday" is Back at
   school. */
function psLabel_(s) {
  var mon = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?", nth = "\\d{1,2}(?:st|nd|rd|th)?\\b";
  s = String(s || "")
    .replace(/^\s*(?:reminder|important|update|fyi|attention|upcoming event|save the date|coming up(?: on)?|heads up|please note|note|re|fwd)\s*[:!\-]+\s*/i, "")
    .replace(/^\s*(?:we|i)(?:['\u2019]ll| will| can['\u2019]t wait to)?\s+see\s+(?:you|everyone|all of you|y['\u2019]all|the kids|your kids|all the kids)(?:\s+all)?\s+(?=back\b)/i, "")
    .replace(/\(([^)]*)\)/g, function (all, inner) { return /\d/.test(inner) || psHasDate_(inner) ? " " : all; })
    .replace(new RegExp("\\b(?:(?:on|this|next|starting|beginning|from|until|till|by|before|after|through)\\s+)?(?:" + PS_DAY_WORDS + ",?\\s+)?" + mon + "\\s+" + nth +
      "(?:" + PS_SPAN + "(?:" + PS_DAY_WORDS + ",?\\s+)?(?:" + mon + "\\s+)?" + nth + ")?(?:\\s*(?:,|and|&|or)\\s*" + nth + ")*(?:,?\\s+\\d{4}\\b)?", "gi"), " ")
    .replace(/\b(?:on\s+)?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ")
    .replace(/\b(?:(?:at|from)\s+)?\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s*(?:-|\u2013|to|until)\s*\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\b\.?)?|\b(?:at\s+)?\d{1,2}:\d{2}\s*(?:[ap]\.?m\b\.?)?|\b(?:at\s+)?\d{1,2}\s*[ap]\.?m\b\.?/gi, " ")
    .replace(/\b(?:today|tonight|tomorrow)(?:['\u2019]s)?\b/gi, " ")
    .replace(/\b(?:next|this|coming)\s+(?:week(?:end)?|month)['\u2019]s\b/gi, " ")
    .replace(new RegExp("\\b(?:(?:on|this|next|coming)\\s+)?" + PS_DAY_WORDS + "\\s+(?:morning|afternoon|evening|night)\\b", "gi"), " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/["\u201c\u201d]/g, "")
    .replace(/\s+/g, " ");
  var lastDay = new RegExp("\\s*\\b(?:(?:on|this|next|coming)\\s+)?" + PS_DAY_WORDS + "(?:" + PS_SPAN + PS_DAY_WORDS + ")?$", "i");
  for (var i = 0; i < 3; i++) {
    s = s.replace(/^[\s,;:.!?\-]+|[\s,;:.!?\-]+$/g, "").replace(lastDay, "").replace(/\s*\b(?:(?:during|for|of)\s+)?(?:this|next|coming)\s+week(?:end)?$/i, "")
      .replace(/\s+(?:on|at|from|by|until|till|before|after|through|during|of|for|this|next|in|is|are|starting|beginning|and|or|the)$/i, "")
      .replace(/^(?:is|are|was|were|will be)\s+(?:(?:the|a|an|our)\s+)?/i, "");
  }
  return s.trim();
}

function psHasDate_(s) {
  return new RegExp("\\b" + PS_MONTH_WORDS + "\\.?\\s+\\d|\\b\\d{1,2}\\/\\d{1,2}\\b|\\b" + PS_DAY_WORDS + "\\b", "i").test(String(s || ""));
}

/* ===================================================================
   Setup, and the Family Hub menu in the Sheet
   =================================================================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Family Hub")
    .addItem("1. Set up the tabs", "menuSetup")
    .addItem("2. Check my calendars", "menuCalendars")
    .addItem("3. Show the passphrase", "menuPassphrase")
    .addItem("4. Turn on school mail", "menuSchoolOn")
    .addSeparator()
    .addItem("Check school mail now", "menuSchoolNow")
    .addItem("Turn off school mail", "menuSchoolOff")
    .addItem("Make a new passphrase", "menuNewPassphrase")
    .addToUi();
}

/* Safe to run more than once: it only adds what is missing. On a Sheet set
   up with an older version it renames headers in row 1, adds the new
   columns and tabs, and leaves every existing row alone. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (name) {
    dress_(ss.getSheetByName(name) || ss.insertSheet(name, ss.getNumSheets()), name);
  });

  var settings = ss.getSheetByName("Settings");
  var have = rows_(ss, "Settings").map(function (r) { return String(r[0]).trim().toLowerCase(); });
  SETTING_ROWS.forEach(function (label) {
    if (have.indexOf(label.toLowerCase()) < 0) appendText_(settings, [label, ""]);
  });

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("HUB_PASSPHRASE")) props.setProperty("HUB_PASSPHRASE", newPassphrase_());
}

function say_(title, text) {
  var ui = SpreadsheetApp.getUi();
  ui.alert(title, text, ui.ButtonSet.OK);
}

function menuSetup() {
  setup();
  say_("Family Hub", "The tabs are ready. Fill in People and Calendars first, then try Check my calendars.");
}

function menuCalendars() {
  say_("Family Hub calendars", calendarReport_());
}

function menuPassphrase() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("HUB_PASSPHRASE")) props.setProperty("HUB_PASSPHRASE", newPassphrase_());
  say_("Family Hub passphrase", props.getProperty("HUB_PASSPHRASE") + "\n\nType this once on each screen. Keep it in the family.");
}

function menuNewPassphrase() {
  var ui = SpreadsheetApp.getUi();
  var go = ui.alert("Make a new passphrase?", "Every screen will stop updating until you type the new one on it.", ui.ButtonSet.OK_CANCEL);
  if (go !== ui.Button.OK) return;
  PropertiesService.getScriptProperties().setProperty("HUB_PASSPHRASE", newPassphrase_());
  menuPassphrase();
}

/* Reads school mail once (Google asks for permission the first time), then
   sets up one hourly check. */
function menuSchoolOn() {
  setup();
  var added;
  try { added = schoolSync(); }
  catch (e) { say_("School mail", "School mail could not be read yet. " + e.message); return; }
  var on = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "schoolSync"; });
  if (!on) ScriptApp.newTrigger("schoolSync").timeBased().everyHours(1).create();
  say_("School mail", "School mail is on. " + schoolWords_(added) + " The hub checks for new school mail every hour.\n\nIt reads the mailbox of whoever turned it on, so only the person who gets the school emails should do this step.\n\nFill in the School senders tab so each teacher's posts go with the right kid.");
}

/* Stops the hourly check. Rows already on the School tab stay. */
function menuSchoolOff() {
  var n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "schoolSync") { ScriptApp.deleteTrigger(t); n++; }
  });
  say_("School mail", n ? "School mail is off. The hub stops checking for new school mail. Posts already on the School tab stay." : "School mail was already off for your account.");
}

function menuSchoolNow() {
  var added;
  try { added = schoolSync(); }
  catch (e) { say_("School mail", "School mail could not be read. " + e.message); return; }
  say_("School mail", schoolWords_(added));
}

function schoolWords_(n) {
  if (!n) return "There were no new school posts.";
  return n === 1 ? "It found 1 new school post." : "It found " + n + " new school posts.";
}

/* What the Calendars tab can and cannot reach, in plain words. */
function calendarReport_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lines = [];
  var today = new Date();
  var start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  var end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);

  var rows = rows_(ss, "Calendars");
  if (!rows.length) lines.push("The Calendars tab is empty. Copy an address from the list below into it.");
  rows.forEach(function (row, n) {
    var id = String(row[0] || "").trim(), who = String(row[1] || "").trim() || "no name";
    if (!id) return;
    var cal = null;
    try { cal = CalendarApp.getCalendarById(id); } catch (e1) { cal = null; }
    if (!cal) { lines.push("Row " + (n + 2) + " (" + who + "): cannot see this calendar. Check the address, and that it is shared with this Google account."); return; }
    try {
      var list = cal.getEvents(start, end);
      lines.push("Row " + (n + 2) + " (" + who + "): OK, " + list.length + " events in the next 7 days" + (list.length ? ", first one: " + (list[0].getTitle() || "Busy") : "") + ".");
    } catch (e2) { lines.push("Row " + (n + 2) + " (" + who + "): " + e2.message); }
  });

  lines.push("");
  lines.push("Calendars this Google account can read:");
  try {
    CalendarApp.getAllCalendars().forEach(function (c) { lines.push(c.getName() + "  =  " + c.getId()); });
  } catch (e3) { lines.push("Could not list them: " + e3.message); }
  return lines.join("\n");
}
