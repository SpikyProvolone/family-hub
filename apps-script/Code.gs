/**
 * Family Hub: the Google side.
 *
 * This script lives inside the family's own Google Sheet (Extensions, then
 * Apps Script). It hands the wall page one bundle of JSON: calendar events
 * for the coming days, the setup tabs of the Sheet, and the shared state
 * (check-offs, dinner picks, lists, chore money, photos, school posts). It
 * also takes small changes back. When school mail is turned on it reads
 * school emails (read only) once an hour and keeps one row per post.
 *
 * Nothing personal is written in this file. Calendar addresses live in the
 * Sheet's Calendars tab and the passphrase lives in Script Properties.
 *
 * After pasting a new version: save, reload the Sheet, run Family Hub,
 * 1. Set up the tabs, and accept any new Google permissions FIRST. Only then
 * publish it again: Deploy, Manage deployments, the pencil, Version: New
 * version, Deploy. Publishing before the permissions are accepted makes
 * every screen say it cannot reach Google until they are.
 */

var VERSION = "1.1.0";

/* What this script can do beyond 1.0.0. The page only turns a feature on
   when it is listed here, so a page talking to an older script still works. */
var FEATURES = ["list-del", "dinner-none", "chores2", "photos", "school", "pay"];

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
  "School":         ["Id", "Received", "From", "For", "Title", "Text", "Kind", "Dates", "Link", "Reviewed"]
};

/* Tabs handed to the page as they are. Calendars is deliberately not here:
   calendar addresses never leave the Sheet. */
var SENT_TO_PAGE = ["Settings", "People", "Event rules", "Routines", "Chores", "Dinners", "Quick add"];

var SETTING_ROWS = ["Family name", "Town", "Latitude", "Longitude", "Grocery note", "Grocery order day", "No dinner pick text", "Pay per check", "School mail search"];

var HINTS = {
  "Settings":       "One setting per row. Pay per check is what one chore check earns, like 0.50. Blank means 0.50. School mail search is the Gmail search used to find school mail. Blank means from:parentsquare.com newer_than:21d.",
  "People":         "One row per person. Short is the one or two letters shown in their circle. Color is optional, like #2E5E91. Put yes in Kid? for each child. Also called is optional: other names that appear in calendar titles, separated by commas.",
  "Calendars":      "One row per Google calendar to show. Use the menu Family Hub, Check my calendars to see the addresses this account can read. Belongs to is a name from the People tab, or Everyone, or House.",
  "Event rules":    "Optional. When a calendar title contains the words in the first column: Show as is a shorter name, Practice? yes turns that evening into a practice night, Pack is a comma list of things to bring, Who is a name from People.",
  "Routines":       "Time of day is Morning, After school, Evening, or Practice night. Who is a kid's name or All kids. Days is blank for every day, or School days, or Weekends.",
  "Chores":         "Who is a kid's name. Both, All kids, or blank means each kid does their own. Shared means one job either kid can do, or both together. A chore name that starts with Shared works the same way, and one that starts with Solo means each kid does their own. " +
                    "When is blank or Every day, School days, Weekends, day names like Mon, Thu, Once a week, Once a month, a day of the month like 15th, a weekday of the month like 1st Saturday or Last Friday, or As needed. " +
                    "Once a week and Once a month chores show every day until they are done once. As needed chores only show when a parent hands one out from a phone. Skip on practice days? yes hides the chore on practice days. " +
                    "Checks is how many checks the chore is worth: blank is 1, and 0 means no money, like homework. Each check earns the Pay per check amount from Settings, and the Chore log keeps it until a parent marks it paid.",
  "Dinners":        "Week of is the Sunday that week starts, like 12/6/2026. Leave it blank to show a dinner every week. Day is optional: the night it is planned for, like Tuesday or Tue. The wall can move a dinner to another night.",
  "Lists":          "The wall and the phones write here. List is Grocery or To-do. You can add rows by hand: leave Id blank.",
  "State":          "Kept by the script. Best left alone.",
  "Chore log":      "Kept by the hub. One row for each chore check that earns money. When a parent taps Paid on a phone, today's date goes in Paid on for every open row of that kid. You can type a date in Paid on by hand too. Rows older than 400 days are cleared.",
  "Photos":         "Kept by the hub. Pictures are chosen on the Connect screen: tap the Updated stamp on the wall or a phone. Delete a row to remove that picture.",
  "School senders": "One row per teacher or keyword. Sender or title has is a word found in the poster's name, the class group, or the post title, like a teacher's last name. For is a kid's name from People. Teacher? yes means everything they post needs a look, except newsletters.",
  "School":         "Kept by the script from school mail. Reviewed is yes once someone taps Got it. Rows older than 120 days are cleared. Turn it on with the menu Family Hub, Turn on school mail."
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
  var head = HEADERS[name];
  sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat("@");
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
  sh.setFrozenRows(1);
  if (HINTS[name]) sh.getRange(1, 1).setNote(HINTS[name]);
  if (sh.getMaxRows() > 1) {
    var below = sh.getMaxRows() - 1;
    if (name === "Chore log") {
      sh.getRange(2, 4, below, 1).setNumberFormat("0");
      sh.getRange(2, 5, below, 1).setNumberFormat("0.00");
    }
    /* Pictures and post text are long: keep each row one line high. */
    if (name === "Photos") sh.getRange(2, 2, below, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    if (name === "School") sh.getRange(2, 6, below, 3).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  }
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
  return noFormula_(String(text == null ? "" : text).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ")).trim().slice(0, max);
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
  days = Math.max(1, Math.min(31, Math.floor(days)));
  var end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days);

  var cache = CacheService.getScriptCache();
  var cacheKey = "ev|" + fmt_(start, "yyyy-MM-dd") + "|" + days;
  if (!fresh) {
    var hit = cache.get(cacheKey);
    if (hit) { try { return JSON.parse(hit); } catch (ignore) { /* read it again below */ } }
  }

  var events = [], problems = [], seen = {};
  var NO = CalendarApp.GuestStatus.NO;
  rows_(ss, "Calendars").forEach(function (row, n) {
    var id = String(row[0] || "").trim(), who = String(row[1] || "").trim() || "Everyone";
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
        who: [who]
      };
      /* The same event on two calendars shows once, for both people. */
      var k = ev.getId() + "|" + item.date + "|" + item.start;
      if (seen[k]) { if (seen[k].who.indexOf(who) < 0) seen[k].who.push(who); return; }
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
function shared_(ss) {
  var state = {};
  rows_(ss, "State").forEach(function (r) {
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
    var store = stateStore_(ss), log = null;
    var chores = function () { return log || (log = choreLog_(ss)); };
    ops.slice(0, 200).forEach(function (op) {
      if (!op) return;
      var t = String(op.t || "");
      if (t === "check" || t === "assign") {
        /* assign hands an As needed chore out for one day; it is kept the
           same way as a check-off. */
        if (!isDay_(op.date)) return;
        var key = clean_(op.key, 120);
        if (!key) return;
        var marks = store.open((t === "check" ? "checks:" : "assign:") + op.date);
        if (op.on) marks[key] = 1; else delete marks[key];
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
      } else if (t === "paid") {
        chores().paid(clean_(op.name, 60));
      } else if (t === "photo") {
        photoOp_(ss, op);
      } else if (t === "school-seen") {
        schoolSeen_(ss, clean_(op.id, 60), !!op.on);
      } else if (t.indexOf("list-") === 0) {
        listOp_(ss, op);
      }
    });
    store.save();
    if (log) log.done();
  } finally { lock.releaseLock(); }
}

function stateStore_(ss) {
  var sh = ss.getSheetByName("State");
  if (!sh) throw new Error("The State tab is missing. Run Family Hub, Set up the tabs.");
  var last = sh.getLastRow();
  var vals = last > 1 ? sh.getRange(2, 1, last - 1, 2).getDisplayValues() : [];
  var rowOf = {}, text = {}, open = {};
  vals.forEach(function (r, i) { if (r[0]) { rowOf[r[0]] = i + 2; text[r[0]] = r[1]; } });
  return {
    open: function (key) {
      if (!open[key]) {
        var obj = {};
        try { obj = JSON.parse(text[key] || "{}") || {}; } catch (ignore) { obj = {}; }
        if (typeof obj !== "object" || obj instanceof Array) obj = {};
        open[key] = obj;
      }
      return open[key];
    },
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

/* Drop check-offs, hand-outs and dinner picks more than three weeks old,
   and month memory more than two months old. */
function prune_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return;
  var cutoff = fmt_(new Date(Date.now() - 21 * 86400000), "yyyy-MM-dd");
  var monthCut = fmt_(new Date(Date.now() - 62 * 86400000), "yyyy-MM");
  var keys = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (var i = keys.length - 1; i >= 0; i--) {
    var m = /:(\d{4}-\d{2}-\d{2})$/.exec(keys[i][0]), mm = /^month:(\d{4}-\d{2})$/.exec(keys[i][0]);
    if ((m && m[1] < cutoff) || (mm && mm[1] < monthCut)) sh.deleteRow(i + 2);
  }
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
  if (cache.get("logPruned") === today) return;
  var last = sh.getLastRow();
  if (last > 1) {
    var cutoff = fmt_(new Date(Date.now() - 400 * 86400000), "yyyy-MM-dd");
    var dates = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
    for (var i = dates.length - 1; i >= 0; i--) {
      var d = logDay_(dates[i][0]);
      if (d && d < cutoff) sh.deleteRow(i + 2);
    }
  }
  cache.put("logPruned", today, 21600);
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
    var hit = cache.get(key);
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
   School: posts kept in the School tab, handed to the page.
   =================================================================== */
var SCHOOL_SEARCH = "from:parentsquare.com newer_than:21d";
var SCHOOL_KINDS = ["action", "info", "newsletter"];

/* The last 60 days, newest first. */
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
      dates: dates.filter(function (d) { return d && isDay_(d.date); }),
      link: String(r[8] || "").trim().split("?")[0].split("#")[0],   /* never a sign-in token */
      seen: yes_(r[9])
    });
  });
  out.sort(function (a, b) { return a.at < b.at ? 1 : (a.at > b.at ? -1 : 0); });
  return out;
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
   hourly trigger can call it. Gives back how many posts it added. */
function schoolSync() {
  if (typeof Gmail === "undefined") throw new Error("The Gmail service is off. Paste in the new appsscript.json, save, and try again.");
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var q = setting_(ss, "School mail search") || SCHOOL_SEARCH;
  var found = Gmail.Users.Messages.list("me", { q: q, maxResults: 60 });
  var list = (found && found.messages) || [];

  /* Mail read before is skipped: by the School tab, and by a short memory
     for mail whose posts were all already there. */
  var props = PropertiesService.getScriptProperties();
  var remembered = String(props.getProperty("SCHOOL_SEEN") || "").split(",").filter(Boolean);
  var done = {}, links = {};
  remembered.forEach(function (id) { done[id] = 1; });
  rows_(ss, "School").forEach(function (r) {
    var id = String(r[0] || "").trim();
    if (id) done[id.split("-")[0]] = 1;
    if (String(r[8] || "").trim()) links[String(r[8]).trim()] = 1;
  });

  var senders = schoolSenders_(ss), rows = [], fresh = [];
  list.forEach(function (m) {
    if (!m || !m.id || done[m.id]) return;
    var full;
    try { full = Gmail.Users.Messages.get("me", m.id, { format: "full" }); }
    catch (e1) { console.error(e1); return; }   /* tried again next hour */
    fresh.push(m.id);
    var posts = [];
    try { posts = schoolPosts_(mailOf_(full), senders); }
    catch (e2) { console.error(e2); return; }
    posts.forEach(function (p) {
      if (p.link && links[p.link]) return;
      if (p.link) links[p.link] = 1;
      /* Words from outside mail never start with = + or @, so the Sheet can
         never read one as a formula (the same guard as every op). */
      rows.push([p.id, fmt_(p.at, "MM/dd/yyyy HH:mm"), noFormula_(p.from), noFormula_(p["for"]), noFormula_(p.title), noFormula_(p.text), p.kind, JSON.stringify(p.dates), p.link, ""]);
    });
  });
  rows.sort(function (a, b) { return stampDate_(a[1]) - stampDate_(b[1]); });

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = tab_(ss, "School");
    /* Two runs can overlap (the hourly check and "Check school mail now").
       Look again inside the lock so the same post is never added twice. */
    var have = {}, haveLinks = {};
    rows_(ss, "School").forEach(function (r) {
      have[String(r[0] || "").trim()] = 1;
      if (String(r[8] || "").trim()) haveLinks[String(r[8]).trim()] = 1;
    });
    rows = rows.filter(function (r) { return !have[r[0]] && !(r[8] && haveLinks[r[8]]); });
    if (rows.length) {
      var r = sh.getLastRow() + 1;
      if (r + rows.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 20);
      sh.getRange(r, 1, rows.length, 10).setNumberFormat("@").setValues(rows);
    }
    pruneSchool_(sh);
  } finally { lock.releaseLock(); }

  if (fresh.length) props.setProperty("SCHOOL_SEEN", fresh.concat(remembered).slice(0, 300).join(","));
  return rows.length;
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
var PS_END = /^(to see the (post|message|full)|to (reply|respond)\b|you received this (email|message)|view (?:(?:this|the) )?(?:full )?(?:post|message)\b|(?:open|view) (?:it )?(?:in|on) parentsquare|-{5,}$|_{5,}$)/i;
var PS_ACTION = /\b(sign[\s-]?ups?|volunteer\w*|rsvp|regist(er|ers|ered|ering|ration)|permission|forms?|conferences?|meetings?|field trips?|party|parties|picture day|early release|no school|deadlines?|due)\b/i;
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
      kind: psKind_(title, body[0] || "", all, who.teacher),
      dates: psDates_([title].concat(body), p.at),
      link: link
    };
  });
}

function psSingle_(lines, subject, sender, when) {
  var start = -1, m = null, i, k;
  for (i = 0; i < lines.length && i < 15; i++) {
    m = /^(.+?) posted (?:in|to) (.+)$/i.exec(lines[i]);
    if (m) { start = i; break; }
  }
  var title = "";
  if (start >= 0) {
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
  return { author: m ? psAuthor_(m[1], sender) : sender, group: m ? m[2] : "", title: title || subject, body: body, at: when, region: lines };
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
    if (!body.length && (psSame_(l, subject) || psSame_(l, school) || /^new message from\b/i.test(l) || /\bsent you a (new )?message\b/i.test(l))) continue;
    body.push(l);
  }
  return { author: author, group: school, title: "Message from " + psLine_(author), body: body, at: when, region: lines };
}

/* "Sunday, Dec 6 at 9:53 AM" (a digest's post time) to a Date, never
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

/* Who the post is for: the first School senders row found in the author,
   the group or the title. */
function psFor_(senders, fields) {
  var hay = fields.map(function (f) { return String(f || "").toLowerCase(); }).join("\n");
  for (var i = 0; i < senders.length; i++) {
    if (senders[i].has && hay.indexOf(senders[i].has) >= 0) return { name: senders[i].name, teacher: !!senders[i].teacher };
  }
  return { name: "", teacher: false };
}

function psKind_(title, first, all, teacher) {
  if (/newsletter/i.test(title) || /newsletter/i.test(first)) return "newsletter";
  if (teacher || PS_ACTION.test(title + " " + all)) return "action";
  return "info";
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
   own link can still be found. */
function psHtmlText_(html) {
  var s = psHidden_(String(html || "")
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

/* One line of post text, cleaned: no pictures, no addresses, sentences
   that ran together get their space back ("!Our" becomes "! Our"). */
function psClean_(line) {
  return psEntities_(line)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)\s]*\)/g, "$1")
    .replace(/https?:\/\/[^\s)>\]]*[^\s)>\].,;:!?'"]/gi, " ")
    .replace(/\bwww\.[^\s)>\]]*[^\s)>\].,;:!?'"]/gi, " ")
    .replace(/\[\s*\]|\(\s*\)/g, " ")
    .replace(/\s+([.,;:!?])(?=\s|$)/g, "$1")
    .replace(/\*\*|__/g, "")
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
    .replace(/\b(?:on\s+)?(?:next|this|coming)\s+(?:week(?:end)?|month)\b/gi, " ")
    .replace(/\b(?:this\s+(?:morning|afternoon|evening)|today(?:'s)?|tonight(?:'s)?|tomorrow(?:'s)?(?:\s+(?:morning|afternoon|evening|night))?)(?![\w'])/gi, " ")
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
    .replace(/\b(jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun|mr|mrs|ms|dr|st)\./gi, "$1")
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

/* True when a weekday sits right beside a written date ("Friday, Dec 18"
   or "Dec 18 (Friday)"): the written date wins. */
function psBeside_(sen, spans, s0, s1) {
  for (var i = 0; i < spans.length; i++) {
    var a = spans[i][0], b = spans[i][1];
    if (a >= s1 && a - s1 <= 4 && /^[\s,(]*$/.test(sen.slice(s1, a))) return true;
    if (b <= s0 && s0 - b <= 4 && /^[\s,()]*$/.test(sen.slice(b, s0))) return true;
  }
  return false;
}

function psClock_(h, mm, ap, laterAp) {
  h = +h;
  if (ap || laterAp) { if (h < 1 || h > 12) return ""; }
  else if (h > 23) return "";
  return h + (mm ? ":" + mm : "") + (ap ? " " + ap.toUpperCase() : "");
}

/* The first time or time range in a sentence: "8:30 to 9:15", "6 PM". */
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

/* Up to 4 dates from the title and text, worked out from the post's day:
   [{date: "yyyy-MM-dd", time: "8:30 to 9:15", what: "<the sentence>"}].
   Dates more than 120 days from the post are left out. */
function psDates_(parts, when) {
  var base = psDay_(when, 0), out = [], seen = {};
  parts.forEach(function (part) {
    psSentences_(part).forEach(function (sen) {
      var found = [], spans = [], m, re;
      re = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4})\b)?/gi;
      while ((m = re.exec(sen))) {
        spans.push([m.index, m.index + m[0].length]);
        var d1 = psMonthDay_(PS_MONTHS[m[1].slice(0, 3).toLowerCase()], +m[2], m[3] ? +m[3] : 0, base);
        if (d1) found.push({ at: m.index, d: d1 });
      }
      re = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g;
      while ((m = re.exec(sen))) {
        spans.push([m.index, m.index + m[0].length]);
        /* "1/2 day", "3/4 combo class", "grades 3/4": a fraction or a class,
           not a date. */
        if (!m[3] && m[1].length === 1 && m[2].length === 1) {
          var before = sen.slice(Math.max(0, m.index - 10), m.index);
          var after = sen.slice(m.index + m[0].length, m.index + m[0].length + 10);
          if (/^\s*(-?\s*day|days|cup|cups|combo|class|classes|of|inch|mile|hour|grade)\b/i.test(after) || /(grades?|classes|class)\s*$/i.test(before)) continue;
        }
        var y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0;
        var d2 = (+m[1] >= 1 && +m[1] <= 12) ? psMonthDay_(+m[1] - 1, +m[2], y, base) : null;
        if (d2) found.push({ at: m.index, d: d2 });
      }
      var written = spans.slice();
      re = /\b(?:(next|this|coming|on)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(s)?\b/gi;
      while ((m = re.exec(sen))) {
        if (m[3]) continue;   /* "Fridays" is every week, not one day */
        var s0 = m.index, s1 = m.index + m[0].length;
        spans.push([s0, s1]);
        if (psBeside_(sen, written, s0, s1)) continue;
        found.push({ at: s0, d: psWeekday_(PS_WEEKDAYS.indexOf(m[2].toLowerCase()), String(m[1] || "").toLowerCase(), base) });
      }
      re = /\b(today|tonight|tomorrow)\b/gi;
      while ((m = re.exec(sen))) {
        spans.push([m.index, m.index + m[0].length]);
        found.push({ at: m.index, d: psDay_(base, m[1].toLowerCase() === "tomorrow" ? 1 : 0) });
      }
      if (!found.length) return;

      var blank = sen.split("");
      spans.forEach(function (sp) { for (var i = sp[0]; i < sp[1]; i++) blank[i] = " "; });
      var time = psTime_(blank.join("")), what = psCut_(psWhat_(sen), 60);
      found.sort(function (a, b) { return a.at - b.at; });
      found.forEach(function (f) {
        if (Math.abs(f.d.getTime() - base.getTime()) > 120 * 86400000) return;
        var key = psIso_(f.d);
        if (seen[key]) {
          if (time && !seen[key].time) { seen[key].time = time; seen[key].what = what; }
          return;
        }
        if (out.length >= 4) return;
        seen[key] = { date: key, time: time, what: what };
        out.push(seen[key]);
      });
    });
  });
  return out;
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
    var id = String(row[0] || "").trim(), who = String(row[1] || "").trim() || "Everyone";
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
