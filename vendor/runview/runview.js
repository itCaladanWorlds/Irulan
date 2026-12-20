/* runview.js: draws a reduced copy of a run (ix-run-view-0, written by runview.py reduce), after the approved mock-up
   (mockup.html). Brief A17. The one drawing code: runview.py puts it into its page, and Irulan online loads the same file.

     ixRunView.draw(element, view)   view: the parsed JSON. Clears the element; drawing again replaces what was drawn.

   It holds no data, fetches nothing, and sets no style attribute, so it runs where the content policy allows no inline
   style. A page that has an element with the id ix-run-view-0 holding the JSON is drawn by itself. */
"use strict";
(function () {
var stop = null;  /* takes the listeners of the last drawing away */

/* ---------- Elements and numbers as text ---------- */
function el(tag, attrs, text) {
  var e = document.createElement(tag);
  for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
}
function svg(tag, attrs, text) {
  var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (var k in attrs) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  return e;
}
function into(parent, children) { children.forEach(function (c) { parent.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }); return parent; }
function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
function commas(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ","); }
function num(v, dec) {
  if (!isFinite(v)) return v !== v ? "not a number" : v < 0 ? "−∞" : "∞";
  if (Math.abs(v) >= 1e15) return v.toExponential(2).replace("-", "−");
  var s = Math.abs(v).toFixed(dec), zero = Number(s) === 0, p = s.split(".");
  return (v < 0 && !zero ? "−" : "") + commas(p[0]) + (p[1] ? "." + p[1] : "");
}
function short(v) { var a = Math.abs(v); return a === 0 ? "0" : a >= 1000 ? num(v, 1) : a >= 100 ? num(v, 2) : a >= 1 ? num(v, 3) : a >= 0.001 ? num(v, 5) : isFinite(v) ? v.toExponential(1).replace(/-/g, "−") : num(v, 0); }
function floats(base64) {
  var s = atob(base64), b = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Float32Array(b.buffer);
}

/* ---------- What can be plotted ----------
   sig: the recorded signal; four: one per rotor; f: how a worked-out value is made; dec: decimals; min: the smallest span of the
   scale, so that noise does not fill a plot. Names and units of recorded signals come from the run's header; a signal that is
   not here is offered under its own name. */
var K0 = 273.15, RPM = 60 / (2 * Math.PI);
function up(d) { return -d; }
function celsius(k) { return k - K0; }
var CATALOGUE = [
  { group: "Worked out for reading" },
  { id: "height", title: "Height", unit: "m", dec: 1, min: 1, sig: ["position_down"], f: up, how: "position_down, turned to count up" },
  { id: "climb", title: "Climb speed", unit: "m/s", dec: 1, min: 1, sig: ["velocity_down"], f: up, how: "velocity_down, turned to count up" },
  { id: "rpm", title: "Rotor speed", unit: "rpm", dec: 0, min: 500, four: "rotor_speed", f: function (w) { return w * RPM; }, how: "from rad/s" },
  { id: "tilt", title: "Tilt from level", unit: "degrees", dec: 1, min: 2, sig: ["attitude_x", "attitude_y"], f: function (x, y) { return Math.acos(Math.max(-1, 1 - 2 * (x * x + y * y))) * 180 / Math.PI; }, how: "attitude_x and attitude_y" },
  { id: "wind_c", title: "Motor winding temperature", unit: "°C", dec: 1, min: 2, four: "motor_winding_temperature", f: celsius, how: "from K" },
  { id: "body_c", title: "Motor body temperature", unit: "°C", dec: 1, min: 2, four: "motor_body_temperature", f: celsius, how: "from K" },
  { id: "ctrl_c", title: "Speed controller temperature", unit: "°C", dec: 1, min: 2, sig: ["controller_temperature"], f: celsius, how: "controller_temperature, from K" },
  { id: "pack_c", title: "Battery temperature", unit: "°C", dec: 2, min: 1, sig: ["pack_temperature"], f: celsius, how: "pack_temperature, from K" },
  { group: "As recorded: movement" },
  one("position_north", "Position, north", 2, 1), one("position_east", "Position, east", 2, 1), one("position_down", "Position, down", 2, 1),
  one("velocity_north", "Speed, north", 2, 0.5), one("velocity_east", "Speed, east", 2, 0.5), one("velocity_down", "Speed, down", 2, 0.5),
  one("attitude_w", "Attitude, w", 4, 0.01), one("attitude_x", "Attitude, x", 4, 0.01), one("attitude_y", "Attitude, y", 4, 0.01), one("attitude_z", "Attitude, z", 4, 0.01),
  one("body_rate_roll", "Roll rate", 3, 0.1), one("body_rate_pitch", "Pitch rate", 3, 0.1), one("body_rate_yaw", "Yaw rate", 3, 0.1),
  { group: "As recorded: rotors and motors" },
  four("motor_command", "Motor command, 0 to 1", 3, 0.1), four("rotor_speed", "Rotor speed", 0, 50), four("rotor_thrust", "Rotor thrust", 2, 0.5), four("rotor_torque", "Rotor torque", 4, 0.01),
  four("motor_current", "Motor current", 1, 2), four("motor_winding_temperature", "Motor winding temperature", 1, 2), four("motor_body_temperature", "Motor body temperature", 1, 2),
  { group: "As recorded: battery and wiring" },
  one("pack_voltage", "Battery voltage", 2, 1), one("bus_voltage", "Wiring voltage", 2, 1), one("bus_current", "Battery current", 1, 2), one("pack_temperature", "Battery temperature", 2, 1),
  one("charge_used", "Charge used", 1, 1), one("controller_temperature", "Speed controller temperature", 1, 2),
  { group: "As recorded: energy account" },
  one("ledger_in", "Energy in from outside", 1, 1), one("ledger_heat", "Energy turned to heat", 1, 1), one("ledger_stored", "Energy stored", 1, 1), one("ledger_chemical", "Energy from the battery cells", 1, 1)
];
var USUAL = ["height", "climb", "motor_command", "rpm", "pack_voltage", "bus_current", "tilt", "wind_c"];
function one(name, title, dec, min) { return { id: name, title: title, dec: dec, min: min, sig: [name] }; }
function four(name, title, dec, min) { return { id: name, title: title, dec: dec, min: min, four: name }; }

/* "1 punch 0.6" in words */
function segment(line) {
  var w = line.split(" "), s = " for " + w[0] + " s";
  if (w[0] === "start") return "start at " + w[1] + " m";
  if (w[1] === "hover") return "hover " + w[0] + " s";
  if (w[1] === "punch") return "punch at " + w[2] + s;
  if (w[1] === "roll" || w[1] === "pitch") return w[1] + " " + w[2].replace("-", "−") + "°" + s;
  if (w[1] === "yaw" || w[1] === "tumble") return w[1] + " at " + w[2].replace("-", "−") + "°/s" + s;
  return line;
}
function scriptText(script) {
  if (!script.name) return "none";
  var s = script.segments.slice(0, 16).map(segment);
  if (script.segments.length > 16) s.push("and " + (script.segments.length - 16) + " more");
  return script.name + ": " + s.join(", ");
}

function draw(root, view) {
if (stop) stop();
var control = new AbortController(), listen = { signal: control.signal };
stop = function () { control.abort(); };

/* ---------- The data ---------- */
var A = view.runs[0], B = view.runs[1] || null, C = view.comparison;
var SIGNALS = A.header.signals, HZ = A.header.base_tick_hz, DRAWN = view.ticks, TICKS = DRAWN[DRAWN.length - 1];
var INDEX = {}; SIGNALS.forEach(function (s, i) { INDEX[s.name] = i; });
var DATA = { a: floats(A.data), b: B && B.points ? floats(B.data) : null };
var other = DATA.b ? B : null;  /* the second run, when it can be drawn over the first */
function value(run, signal, i) {  /* at drawn point i; NaN after the run's end */
  var r = run === "a" ? A : B;
  return i < r.points ? DATA[run][signal * r.points + i] : NaN;
}
var ARMS = 0; while (INDEX["motor_command_" + ARMS] !== undefined) ARMS++;
var LIST = [], BY_ID = {}, seen = {};
CATALOGUE.forEach(function (entry) {
  if (entry.group) { LIST.push(entry); return; }
  var names = entry.sig || [], c = {}; for (var k in entry) c[k] = entry[k];
  if (entry.four) for (var i = 0; i < ARMS; i++) names = names.concat(entry.four + "_" + i);
  if (!names.length || names.some(function (n) { return INDEX[n] === undefined; })) return;
  names.forEach(function (n) { if (!c.f) seen[n] = 1; });
  var from = c.four ? c.four + "_0.." + (ARMS - 1) : c.sig[0];
  if (!c.unit) c.unit = SIGNALS[INDEX[names[0]]].unit;
  c.recorded = c.f ? "" : from;
  c.how = c.f ? "worked out: " + (c.four ? from + ", " : "") + c.how : "as recorded: " + from;
  LIST.push(c); BY_ID[c.id] = c;
});
var rest = SIGNALS.filter(function (s) { return !seen[s.name]; });
if (rest.length) LIST.push({ group: "As recorded: other signals" });
rest.forEach(function (s) { var c = one(s.name, s.name, 3, 1e-6); c.unit = s.unit; c.recorded = s.name; c.how = "as recorded: " + s.name; LIST.push(c); BY_ID[c.id] = c; });
LIST = LIST.filter(function (c, i) { return !c.group || (LIST[i + 1] && !LIST[i + 1].group); });
var usual = USUAL.filter(function (id) { return BY_ID[id]; });
var ORDER = usual.concat(LIST.filter(function (c) { return c.id && usual.indexOf(c.id) < 0; }).map(function (c) { return c.id; }));

var state = { rotor: -1, plots: usual.slice(), kept: 0, shown: 0 }, cards = [];
function secs(tick) { return (tick / HZ).toFixed(3) + " s"; }
function key(color, dashed) { return el("span", { "class": "key c" + color + (dashed ? " dashed" : "") }); }
function marks() {
  var m = [], first = C && C.first;
  function has(run, e) { return run.events.some(function (o) { return o.tick === e.tick && o.event === e.event; }); }
  A.events.forEach(function (e) { m.push({ tick: e.tick, name: e.event + (other && !has(B, e) ? " (A)" : "") }); });
  if (other) B.events.forEach(function (e) { if (!has(A, e)) m.push({ tick: e.tick, name: e.event + " (B)" }); });
  if (first) m.push({ tick: first.tick, name: "first difference", label: "differs", differs: true });
  return m.sort(function (x, y) { return x.tick - y.tick; });
}
var MARKS = marks();
function nearest(tick) {
  var lo = 0, hi = DRAWN.length - 1;
  while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (DRAWN[mid] <= tick) lo = mid; else hi = mid; }
  return tick - DRAWN[lo] <= DRAWN[hi] - tick ? lo : hi;
}

/* ---------- The page's parts ---------- */
clear(root).classList.add("rv");
var name = A.header.script.name || "run", drone = A.header.platform.replace(/_/g, " ");
var ui = {
  facts: el("dl", { "class": "facts" }), compare: el("section", { "aria-live": "polite" }),
  choose: el("details", { "class": "choose" }), chooselabel: el("summary"), reset: el("button", { type: "button" }, "Back to the usual plots"), list: el("div", { "class": "list" }),
  events: el("div", { "class": "events row", role: "group", "aria-label": "Go to an event" }),
  rotors: el("div", { "class": "rotors row", role: "group", "aria-label": "Which rotor to show" }),
  plots: el("div", { "class": "plots" }),
  table: el("details", { "class": "table" }), tablelabel: el("summary"), thead: el("thead"), tbody: el("tbody"),
  clock: el("div", { "class": "clock" }), back: el("button", { type: "button", "aria-label": "One point earlier" }, "‹"),
  slide: el("input", { "class": "slide", type: "range", min: 0, max: DRAWN.length - 1, step: 1, "aria-label": "Time in the flight" }),
  fwd: el("button", { type: "button", "aria-label": "One point later" }, "›")
};
into(ui.choose, [ui.chooselabel, ui.reset, ui.list]);
into(ui.table, [ui.tablelabel, into(el("table", { "class": "all" }), [ui.thead, ui.tbody]),
  el("p", { "class": "small" }, "The values here are rounded to about seven digits. The comparison used every digit.")]);
var made = [A].concat(B ? [B] : []).map(function (r) { return Object.keys(r.header.versions).map(function (k) { return k + " " + r.header.versions[k]; }).join(", "); });
into(root, [
  into(el("main"), [
    into(el("div"), [el("h1", {}, name.charAt(0).toUpperCase() + name.slice(1) + (drone ? ", " + drone : "")),
      into(el("section", { "aria-label": "Which run this is" }), [ui.facts]), ui.compare]),
    into(el("div"), [ui.choose, into(el("div", { "class": "tools" }), [ui.events, ui.rotors]), ui.plots, ui.table,
      el("p", { "class": "small" }, "Plots draw " + Number(view.rate_hz.toFixed(3)) + " points a second, plus the tick of every event" + (C ? ", of the first difference" : "") +
        " and the last whole tick. " + (C ? "The comparison uses every tick. " : "") + "Made by: run inspector " + view.versions.runview + ", from a run file by " + made[0] +
        (made[1] && made[1] !== made[0] ? " and one by " + made[1] : "") + ".")])]),
  into(el("div", { "class": "bar" }), [into(el("div", { "class": "in" }), [ui.clock, ui.back, ui.slide, ui.fwd])])
]);

/* ---------- Which run, comparison, events ---------- */
function hashOf(run) { var h = ""; run.events.forEach(function (e) { if (e.hash) h = e.hash; }); return h; }
function facts() {
  function add(name, value, wide, mono) { into(ui.facts, [into(el("div", wide ? { "class": "wide" } : {}), [el("dt", {}, name), el("dd", mono ? { "class": "mono" } : {}, value)])]); }
  /* one value, or both when the runs differ in it */
  function both(name, of, wide) { var x = of(A), y = B ? of(B) : x; if (x === y) add(name, x, wide); else { add(name + ", run A", x, true); add(name + ", run B", y, true); } }
  both("Drone (platform)", function (r) { return r.header.platform || "not named"; }, true);
  both("Script", function (r) { return scriptText(r.header.script); }, true);
  both("Seed", function (r) { return r.seed; });
  both("Length", function (r) { return num(r.last_tick / r.header.base_tick_hz, 3) + " s"; });
  both("Base tick", function (r) { var hz = r.header.base_tick_hz; return commas(hz) + " Hz (" + 1000 / hz + " ms)"; });
  both("Last whole tick", function (r) { return commas(r.last_tick); });
  var x = hashOf(A), y = B ? hashOf(B) : "", none = "none: this run has no end";
  add(B ? "Final state hash, run A" : "Final state hash", x || none, true, true);
  if (B) add("Final state hash, run B", y ? y + (x ? x === y ? " (the same)" : " (not the same)" : "") : none, true, true);
}
function compare() {
  var c = ui.compare; c.hidden = !C; if (!C) return;
  into(c, [el("h2", {}, "Run A against run B")]);
  var icon = svg("svg", { width: 24, height: 24, viewBox: "0 0 24 24", "aria-hidden": "true" });
  if (C.same) into(icon, [svg("circle", { "class": "ok", cx: 12, cy: 12, r: 11 }), svg("path", { d: "M7 12.5l3.5 3.5L17 9", stroke: "#fff", "stroke-width": 2.5, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" })]);
  else into(icon, [svg("path", { d: "M4 9h16M4 15h16M16 4L8 20", stroke: "currentColor", "stroke-width": 2.5, fill: "none", "stroke-linecap": "round" })]);
  into(c, [into(el("p", { "class": "verdict" }), [icon, el("span", {}, C.same ? "No difference" : "They differ")])]);
  C.reasons.forEach(function (r) { into(c, [el("p", {}, r)]); });
  var all = "all " + SIGNALS.length + " signals match exactly";
  if (C.first) {
    var f = C.first, x = num(Number(f.a), 4), y = num(Number(f.b), 4), unit = SIGNALS[INDEX[f.signal]].unit;
    if (x === y) { x = f.a.replace("-", "−"); y = f.b.replace("-", "−"); }  /* alike when rounded: every digit */
    into(c, [into(el("p"), ["First signal that differs: ", el("code", {}, f.signal), ", at tick " + commas(f.tick) + " (" + secs(f.tick) + ")."]),
      into(el("p", { "class": "pair" }), [["a", "A", x], ["b", "B", y]].map(function (q) { return into(el("span", { "class": "val" }), [key(q[0], q[0] === "b"), el("span", { "class": "who" }, q[1]), q[2] + (unit === "1" ? "" : " " + unit)]); })),
      el("p", {}, f.tick > 1 ? "Before that, " + all + "." : "They differ from the first tick on.")]);
  } else if (C.ticks) into(c, [el("p", {}, (C.same ? "All " + all.slice(4) + " at every tick" : "At the ticks both runs have, " + all) + ", 1 to " + commas(C.ticks) + ".")]);
  if (!other) into(c, [el("p", {}, "The two cannot be compared tick by tick, so only run A is drawn.")]);
  var ha = A.header, hb = B.header, odd = [["drone", ha.platform, hb.platform], ["script", JSON.stringify(ha.script), JSON.stringify(hb.script)], ["seed", A.seed, B.seed]]
    .filter(function (q) { return q[1] !== q[2]; }).map(function (q) { return q[0]; });
  into(c, [el("p", { "class": "small" }, odd.length ? "Run B names another " + odd.join(" and another ") + "." : "Both name the same drone, script and seed. A run holds the drone's name, not the numbers in its documents.")]);
}
function events() {
  MARKS.forEach(function (m) {
    var b = into(el("button", { type: "button" }), [el("span", {}, secs(m.tick)), m.name]);
    b.onclick = function () { keep(nearest(m.tick)); }; ui.events.appendChild(b);
  });
}

/* ---------- Plots ---------- */
function seriesOf(c) {
  var list = [];
  (other ? ["a", "b"] : ["a"]).forEach(function (run) {
    var sets = [{ rotor: -1, sig: c.sig }];
    if (c.four) { sets = []; for (var r = 0; r < ARMS; r++) if (state.rotor < 0 || state.rotor === r) sets.push({ rotor: r, sig: [c.four + "_" + r] }); }
    sets.forEach(function (q) {
      var s = q.sig.map(function (n) { return INDEX[n]; });
      list.push({ run: run, color: other || q.rotor < 0 ? run : q.rotor % 4, dashed: run === "b" || (!other && q.rotor > 3),
        at: function (i) { var x = value(run, s[0], i); return c.f ? c.f(x, s.length > 1 ? value(run, s[1], i) : 0) : x; } });
    });
  });
  return list;
}
function ticksFor(lo, hi) {
  var raw = (hi - lo) / 3, mag = Math.pow(10, Math.floor(Math.log10(raw))), q = raw / mag, lead = q <= 1 ? 1 : q <= 2 ? 2 : q <= 2.5 ? 2.5 : q <= 5 ? 5 : 10, step = lead * mag;
  var from = Math.floor(lo / step + 1e-9), to = Math.ceil(hi / step - 1e-9), out = [];
  for (var k = from; k <= to; k++) out.push(k * step);
  return { ticks: out, dec: Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (lead === 2.5 ? 1 : 0))) };
}
function timeStep(seconds) {
  var steps = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600];
  for (var i = 0; i < steps.length; i++) if (seconds / steps[i] <= 6.5) return steps[i];
  return Math.ceil(seconds / 6 / 3600) * 3600;
}
function build() {
  var box = clear(ui.plots); cards = [];
  ORDER.forEach(function (id) {
    if (state.plots.indexOf(id) < 0) return;
    var c = BY_ID[id], list = seriesOf(c), root = el("div", { "class": "card" }), head = el("div", { "class": "head" }), cells = [];
    into(head, [into(el("h2", {}, c.title + (c.four && state.rotor >= 0 ? ", rotor " + state.rotor : "") + " "), c.unit !== "1" ? [el("span", {}, c.unit)] : [])]);
    into(root, [head, el("div", { "class": "src" }, c.how)]);
    if (c.four && state.rotor < 0) {
      var t = el("table", { "class": "four" + (ARMS > 4 ? " many" : "") }), tr = into(el("tr"), [el("th", { "class": "side" }, "rotor")]);
      for (var i = 0; i < ARMS; i++) into(tr, [into(el("th"), (other ? [] : [key(i % 4, i > 3)]).concat(String(i)))]);
      into(t, [tr]);
      (other ? ["a", "b"] : ["a"]).forEach(function (r, ri) {
        var row = into(el("tr"), [into(el("th", { "class": "side" }), other ? [key(r, r === "b"), r.toUpperCase()] : [])]);
        for (var j = 0; j < ARMS; j++) into(row, [cells[ri * ARMS + j] = el("td")]);
        into(t, [row]);
      });
      into(root, [t]);
    } else {
      into(head, [into(el("div", { "class": "now" }), list.map(function (s, k) {
        cells[k] = el("span");
        return into(el("span", { "class": "val" }), [key(s.color, s.dashed)].concat(other ? [el("span", { "class": "who" }, s.run.toUpperCase())] : [], [cells[k]]));
      }))]);
    }
    var pic = svg("svg", { role: "img", "aria-label": c.title + " over the flight" }); into(root, [pic]); into(box, [root]);
    var card = { c: c, list: list, cells: cells, pic: pic }; cards.push(card); plot(card); touch(card);
  });
  ui.rotors.hidden = !cards.some(function (k) { return k.c.four; });
  show();
}
function plot(card) {
  var pic = clear(card.pic), W = pic.clientWidth || 340, H = 172, L = 50, R = 10, T = 20, B = 22, c = card.c, lo = Infinity, hi = -Infinity;
  card.width = W;
  var vals = card.list.map(function (s) { return DRAWN.map(function (n, i) { var v = s.at(i); if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } return v; }); });
  if (lo > hi) { lo = 0; hi = 0; }  /* nothing to draw: no number in the whole run */
  var least = Math.max(c.min, 1e-6 * Math.max(Math.abs(lo), Math.abs(hi)));
  if (hi - lo < least) { var mid = (hi + lo) / 2, whole = lo >= 0; lo = mid - least / 2; hi = mid + least / 2; if (whole && lo < 0) { hi -= lo; lo = 0; } }
  var tk = ticksFor(lo, hi); lo = tk.ticks[0]; hi = tk.ticks[tk.ticks.length - 1];
  tk.ticks.forEach(function (v) { L = Math.max(L, 10 + 7 * num(v, tk.dec).length); });  /* room for a long number */
  var X = card.X = function (n) { return L + Math.min(n, TICKS) / TICKS * (W - L - R); }, Y = card.Y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
  card.tickAt = function (px) { return Math.max(0, Math.min(TICKS, (px - L) / (W - L - R) * TICKS)); };
  tk.ticks.forEach(function (v) { into(pic, [svg("line", { "class": "gridline", x1: L, x2: W - R, y1: Y(v), y2: Y(v) }), svg("text", { x: L - 6, y: Y(v) + 4, "text-anchor": "end" }, num(v, tk.dec))]); });
  var total = TICKS / HZ, step = timeStep(total), count = Math.floor(total / step + 1e-9), dec = step < 1 ? Math.ceil(-Math.log10(step) - 1e-9) : 0;
  for (var k = 0; k <= count; k++) {
    var edge = k === count && X(k * step * HZ) > W - R - 12;
    into(pic, [svg("text", { x: edge ? W : X(k * step * HZ), y: H - 5, "text-anchor": edge ? "end" : "middle" }, num(k * step, dec) + (k === count ? " s" : ""))]);
  }
  var taken = [];
  MARKS.forEach(function (m) { into(pic, [svg("line", { "class": "markline" + (m.differs ? " differs" : ""), x1: X(m.tick), x2: X(m.tick), y1: T - 4, y2: H - B })]); });
  MARKS.slice().sort(function (x, y) { return (y.differs ? 1 : 0) - (x.differs ? 1 : 0); }).forEach(function (m) {  /* where two names meet, the first difference keeps its own */
    var atEnd = m.tick >= TICKS, x = atEnd ? W : X(m.tick) - 4, t = svg("text", { "class": "mark", x: x, y: 11, "text-anchor": atEnd ? "end" : "start" }, m.label || m.name); into(pic, [t]);
    var w = t.getComputedTextLength(), x0 = atEnd ? x - w : x, x1 = x0 + w;
    if (taken.some(function (q) { return x0 < q[1] + 6 && x1 > q[0] - 6; }) || x1 > W) pic.removeChild(t); else taken.push([x0, x1]);
  });
  card.list.forEach(function (s, k) {
    var d = "", pen = false;
    vals[k].forEach(function (v, i) { if (isFinite(v)) d += (pen ? "L" : "M") + X(DRAWN[i]).toFixed(1) + " " + Y(v).toFixed(1); pen = isFinite(v); });
    into(pic, [svg("path", { "class": "curve c" + s.color + (s.dashed ? " dashed" : ""), d: d })]);
  });
  card.line = svg("line", { "class": "moment", y1: T - 4, y2: H - B });
  card.dots = card.list.map(function (s) { return svg("circle", { "class": "dot c" + s.color, r: 4.5 }); });
  into(pic, [card.line].concat(card.dots));
}

/* ---------- The moment being read: the same in every plot ---------- */
function show() {
  var i = state.shown, n = DRAWN[i], at = MARKS.filter(function (m) { return nearest(m.tick) === i; }).map(function (m) { return m.name; }).join(", ");
  cards.forEach(function (k) {
    var x = k.X(n); k.line.setAttribute("x1", x); k.line.setAttribute("x2", x);
    k.list.forEach(function (s, j) {
      var v = s.at(i), on = isFinite(v), ended = s.run === "b" ? i >= B.points : i >= A.points;
      k.dots[j].setAttribute("cx", x); k.dots[j].setAttribute("cy", on ? k.Y(v) : 0); k.dots[j].setAttribute("visibility", on ? "visible" : "hidden");
      k.cells[j].textContent = ended ? "ended" : num(v, k.c.dec);
    });
  });
  into(clear(ui.clock), [el("b", {}, secs(n)), el("span", { "class": "small" }, "tick " + commas(n))].concat(at ? [el("span", {}, at)] : []));
  ui.slide.value = i; ui.slide.setAttribute("aria-valuetext", secs(n) + (at ? ", " + at : ""));
  ui.tablelabel.textContent = "All " + SIGNALS.length + " signals at " + secs(n);
  if (ui.table.open) table(i);
}
function keep(i) { state.kept = state.shown = Math.max(0, Math.min(DRAWN.length - 1, i)); show(); }
function table(i) {
  var first = C && C.first && C.first.tick === DRAWN[i] ? C.first : null;
  into(clear(ui.thead), [into(el("tr"), (other ? ["signal", "A", "B"] : ["signal", "value"]).map(function (x) { return el("th", {}, x); }))]);
  clear(ui.tbody);
  SIGNALS.forEach(function (s, j) {
    var x = value("a", j, i), y = other ? value("b", j, i) : x;
    if (first && first.signal === s.name) { x = Number(first.a); y = Number(first.b); }
    var differs = x !== y && !(x !== x && y !== y), sx = i < A.points ? short(x) : "ended", sy = other && i >= B.points ? "ended" : short(y), mono = el("span", { "class": "mono" });
    s.name.split("_").forEach(function (w, k) { into(mono, (k ? ["_", el("wbr")] : []).concat(w)); });
    if (differs && sx === sy) sy = "by " + short(Math.abs(x - y));
    into(ui.tbody, [into(el("tr", differs ? { "class": "differs" } : {}), [into(el("th"), [mono, s.unit === "1" ? "" : " " + s.unit]), el("td", {}, sx)].concat(other ? [el("td", {}, (differs ? "≠ " : "") + sy)] : []))]);
  });
}
function touch(card) {
  var pic = card.pic, from = null, scrub = false;
  function at(e) { return nearest(card.tickAt(e.clientX - pic.getBoundingClientRect().left)); }
  pic.addEventListener("pointerdown", function (e) { if (e.button) return; from = [e.clientX, e.clientY]; scrub = e.pointerType === "mouse"; if (scrub) { pic.setPointerCapture(e.pointerId); keep(at(e)); } });
  pic.addEventListener("pointermove", function (e) {
    if (from && !scrub) { var dx = Math.abs(e.clientX - from[0]), dy = Math.abs(e.clientY - from[1]); if (dx > 8 && dx > dy) { scrub = true; pic.setPointerCapture(e.pointerId); } }
    if (scrub) keep(at(e)); else if (e.pointerType === "mouse") { state.shown = at(e); show(); }
  });
  function end() { from = null; scrub = false; }
  pic.addEventListener("pointerup", end); pic.addEventListener("pointercancel", end);
  pic.addEventListener("click", function (e) { keep(at(e)); });
  pic.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse" && !scrub) { state.shown = state.kept; show(); } });
}

/* ---------- Controls ---------- */
function label() { ui.chooselabel.textContent = "Choose plots (" + state.plots.length + " shown)"; }
function chooser() {
  var box = clear(ui.list);
  LIST.forEach(function (c) {
    if (c.group) { into(box, [el("h3", {}, c.group)]); return; }
    var i = el("input", { type: "checkbox" }), t = el("span", {}, c.title + (c.unit === "1" ? "" : ", " + c.unit)); i.checked = state.plots.indexOf(c.id) >= 0;
    if (c.recorded) into(t, [el("span", { "class": "mono" }, c.recorded)]);
    i.onchange = function () { var k = state.plots.indexOf(c.id); if (i.checked && k < 0) state.plots.push(c.id); if (!i.checked && k >= 0) state.plots.splice(k, 1); label(); build(); };
    into(box, [into(el("label"), [i, t])]);
  });
  label();
}
into(ui.rotors, [el("span", {}, "Rotor")]);
for (var r = -1; r < ARMS; r++) (function (r) {
  var b = el("button", { type: "button", "aria-pressed": String(r === state.rotor) }, r < 0 ? "All" : String(r));
  b.onclick = function () { state.rotor = r; ui.rotors.querySelectorAll("button").forEach(function (z) { z.setAttribute("aria-pressed", String(z === b)); }); build(); };
  into(ui.rotors, [b]);
})(r);
ui.reset.onclick = function () { state.plots = usual.slice(); chooser(); build(); };
ui.back.onclick = function () { keep(state.kept - 1); };
ui.fwd.onclick = function () { keep(state.kept + 1); };
ui.slide.oninput = function () { keep(Number(ui.slide.value)); };
ui.table.ontoggle = show;
document.addEventListener("keydown", function (e) {
  if (e.target.tagName === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
  var step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (step) { keep(state.kept + step * (e.shiftKey ? 10 : 1)); e.preventDefault(); }
}, listen);
addEventListener("resize", function () { cards.forEach(function (k) { if (k.pic.clientWidth !== k.width) plot(k); }); show(); }, listen);
state.kept = state.shown = nearest(C && C.first ? C.first.tick : TICKS / 2);
facts(); compare(); events(); chooser(); build();
}

window.ixRunView = { draw: draw };
var data = document.getElementById("ix-run-view-0");
if (data) draw(document.body, JSON.parse(data.textContent));
})();
