/**
 * Family Hub: the Google side.
 *
 * This script lives inside the family's own Google Sheet (Extensions, then
 * Apps Script). It hands the wall page one bundle of JSON: calendar events
 * for the coming days, the setup tabs of the Sheet, and the shared state
 * (check-offs, dinner picks, lists). It also takes small changes back.
 *
 * Nothing personal is written in this file. Calendar addresses live in the
 * Sheet's Calendars tab and the passphrase lives in Script Properties.
 *
 * After any change to this code the web app must be published again:
 * Deploy, Manage deployments, the pencil, Version: New version, Deploy.
 */

var VERSION = "1.0.0";

var HEADERS = {
  "Settings":    ["Setting", "Value"],
  "People":      ["Name", "Short", "Color", "Kid?", "Also called"],
  "Calendars":   ["Calendar address", "Belongs to", "Note"],
  "Event rules": ["When the title has", "Show as", "Practice?", "Pack", "Who"],
  "Routines":    ["Time of day", "Who", "Emoji", "Task", "Days", "Jacket hint?"],
  "Chores":      ["Who", "Day", "Emoji", "Chore", "Skip on practice days?"],
  "Dinners":     ["Week of", "Dinner", "Short name", "Emoji", "Note", "Easy?"],
  "Quick add":   ["Emoji", "Item"],
  "Lists":       ["List", "Item", "Done", "Id", "Added"],
  "State":       ["Key", "Value", "Updated"]
};

/* Tabs handed to the page as they are. Calendars is deliberately not here:
   calendar addresses never leave the Sheet. */
var SENT_TO_PAGE = ["Settings", "People", "Event rules", "Routines", "Chores", "Dinners", "Quick add"];

var SETTING_ROWS = ["Family name", "Town", "Latitude", "Longitude", "Grocery note", "Grocery order day", "No dinner pick text"];

var HINTS = {
  "People":      "One row per person. Short is the one or two letters shown in their circle. Color is optional, like #2E5E91. Put yes in Kid? for each child. Also called is optional: other names that appear in calendar titles, separated by commas.",
  "Calendars":   "One row per Google calendar to show. Use the menu Family Hub, Check my calendars to see the addresses this account can read. Belongs to is a name from the People tab, or Everyone, or House.",
  "Event rules": "Optional. When a calendar title contains the words in the first column: Show as is a shorter name, Practice? yes turns that evening into a practice night, Pack is a comma list of things to bring, Who is a name from People.",
  "Routines":    "Time of day is Morning, After school, Evening, or Practice night. Who is a kid's name or All kids. Days is blank for every day, or School days, or Weekends.",
  "Chores":      "Day is a day name like Monday, several like Mon, Wed, or Every day, School days, Weekends.",
  "Dinners":     "Week of is the Sunday that week starts, like 12/6/2026. Leave it blank to show a dinner every week.",
  "Lists":       "The wall and the phones write here. List is Grocery or To-do. You can add rows by hand: leave Id blank.",
  "State":       "Kept by the script. Best left alone."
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
  if (action === "ping") return { ok: true, version: VERSION, now: fmt_(new Date(), "yyyy-MM-dd'T'HH:mm:ss") };
  if (!passOk_(req.key)) return { ok: false, error: "passphrase" };

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (action === "all") {
    var tabs = {};
    SENT_TO_PAGE.forEach(function (name) { tabs[name] = rows_(ss, name); });
    var cal = events_(ss, String(req.from || ""), Number(req.days) || 8, req.fresh === true || req.fresh === "1");
    var both = shared_(ss);
    return {
      ok: true, version: VERSION, now: fmt_(new Date(), "yyyy-MM-dd'T'HH:mm:ss"), zone: Session.getScriptTimeZone(),
      tabs: tabs, events: cal.events, problems: cal.problems, lists: both.lists, state: both.state
    };
  }
  if (action === "state") {
    var now = shared_(ss);
    return { ok: true, lists: now.lists, state: now.state };
  }
  if (action === "op") {
    applyOps_(ss, req.ops);
    var after = shared_(ss);
    return { ok: true, lists: after.lists, state: after.state };
  }
  return { ok: false, error: "unknown action" };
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

/* Write one row as plain text, so "1/2" stays "1/2" and nothing turns into
   a date or a formula. */
function appendText_(sh, row) {
  var r = sh.getLastRow() + 1;
  if (r > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
  sh.getRange(r, 1, 1, row.length).setNumberFormat("@").setValues([row]);
  return r;
}

function clean_(text, max) {
  return String(text == null ? "" : text).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").replace(/^[=+@\s]+/, "").trim().slice(0, max);
}

function newId_() {
  return "i" + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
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
    var store = stateStore_(ss);
    ops.slice(0, 200).forEach(function (op) {
      if (!op) return;
      var t = String(op.t || "");
      if (t === "check") {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(op.date))) return;
        var key = clean_(op.key, 120);
        if (!key) return;
        var checks = store.open("checks:" + op.date);
        if (op.on) checks[key] = 1; else delete checks[key];
      } else if (t === "dinner") {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(op.week))) return;
        var id = clean_(op.id, 80), day = Math.floor(Number(op.d));
        if (!id) return;
        var picks = store.open("dinner:" + op.week);
        if (op.s === "tonight" && day >= 0 && day <= 6) {
          Object.keys(picks).forEach(function (other) { if (picks[other] && picks[other].s === "tonight" && picks[other].d === day) delete picks[other]; });
          picks[id] = { s: "tonight", d: day };
        } else if (op.s === "made" && day >= 0 && day <= 6) {
          picks[id] = { s: "made", d: day };
        } else {
          delete picks[id];
        }
      } else if (t.indexOf("list-") === 0) {
        listOp_(ss, op);
      }
    });
    store.save();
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

/* Drop check-offs and dinner picks more than three weeks old. */
function prune_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return;
  var cutoff = fmt_(new Date(Date.now() - 21 * 86400000), "yyyy-MM-dd");
  var keys = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (var i = keys.length - 1; i >= 0; i--) {
    var m = /:(\d{4}-\d{2}-\d{2})$/.exec(keys[i][0]);
    if (m && m[1] < cutoff) sh.deleteRow(i + 2);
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
    appendText_(sh, [list === "grocery" ? "Grocery" : "To-do", text, "", id, fmt_(new Date(), "MM/dd/yyyy HH:mm")]);
  } else if (op.t === "list-set") {
    for (i = 0; i < vals.length; i++) {
      if (vals[i][3] && vals[i][3] === String(op.id)) {
        sh.getRange(i + 2, 3).setNumberFormat("@").setValue(op.done ? "yes" : "");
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
   Setup, and the Family Hub menu in the Sheet
   =================================================================== */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Family Hub")
    .addItem("1. Set up the tabs", "menuSetup")
    .addItem("2. Check my calendars", "menuCalendars")
    .addItem("3. Show the passphrase", "menuPassphrase")
    .addSeparator()
    .addItem("Make a new passphrase", "menuNewPassphrase")
    .addToUi();
}

/* Safe to run more than once: it only adds what is missing. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var head = HEADERS[name];
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat("@");
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
    sh.setFrozenRows(1);
    if (HINTS[name]) sh.getRange(1, 1).setNote(HINTS[name]);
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
