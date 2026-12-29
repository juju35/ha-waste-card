// The cards: rendering, highlight, sections, mini card zoom, calendars and the editor.
import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarEvents, entities, states, today } from "../scripts/mock-states.mjs";
import { load } from "./load.mjs";

const SENSORS = ["sensor.waste_collection", "sensor.bulky_waste"];

const makeHass = (st = states, extra = {}) => ({ entities, states: st, language: "en", ...extra });

const newCard = (config = {}, { Card = "WasteCard", hass = makeHass(), wc = load() } = {}) => {
  const card = new wc[Card]();
  card.setConfig({ entities: SENSORS, ...config });
  card.hass = hass;
  return { card, wc, html: () => card.shadowRoot.innerHTML };
};

// A click on an element of the card, as composedPath() would report it.
const click = (card, dataset, detail = 1) => {
  const el = { dataset };
  card._onClick({ composedPath: () => [el], stopPropagation() {}, detail });
};


// A tap elsewhere on the page: the press and the release (iOS sends no click for a tap on something not clickable).
const tapDoc = (wc, ev) => {
  wc.fireDocument("pointerdown", ev);
  wc.fireDocument("pointerup", ev);
};

test("the next collection, with its bins to put out tonight", () => {
  const { html } = newCard();
  const h = html();
  // The hero: the bins to put out, big, and the date; the countdown is only in the header pill.
  assert.match(h, /<div class="types big clickable"[^>]*><span class="type"[^>]*>.*?<span>Glass<\/span><\/span><span class="type"[^>]*>.*?<span>Recycling<\/span>/);
  assert.match(h, /Saturday, November 14/);
  // Only in the pill (title, aria-label and text), and in the line shown in its place when it keeps only its dot.
  assert.equal((h.match(/Put out tonight/g) || []).length, 4);
  assert.match(h, /class="alert-line pill-echo warn">.*Put out tonight/);
  assert.match(h, /\.illustrated \.alert-line\.pill-echo \{ display: none; \}/);
  assert.match(h, /class="scene tonight"/);
  // The illustrated header: the state's colour, the bins in front of the hedge, the state and the bins' names.
  assert.match(h, /<div class="banner warn">/);
  assert.match(h, /<svg class="hedge clickable"[^>]*data-entity="sensor\.waste_collection"/);
  // The state is the status pill right after the title; no subtitle repeating the bins of the hero.
  assert.match(h, /<div class="trow"><div class="name">[^<]*<\/div><span class="chip clickable" role="button" tabindex="0" data-entity="sensor\.waste_collection" title="Put out tonight"/);
  assert.doesNotMatch(h, /<div class="sub">Glass, Recycling<\/div>/);
  // The classic header's chip only counts the days: the evening highlight stays as a line there.
  assert.match(newCard({ illustration: false }).html(), /class="alert-line warn">.*Put out tonight/);
  // One tile per bin type, the date sensor included.
  assert.equal((h.match(/class="tile clickable/g) || []).length, 7);
  assert.match(h, /Bulky waste<\/div><div class="v">In 25 days/);
  // Six collection days by default.
  assert.equal((h.match(/class="row clickable/g) || []).length, 6);
});

test("tonight_from: the day before is highlighted only from that hour", () => {
  const wc = load("2026-11-13T09:00:00Z");
  const { card, html } = newCard({ tonight_from: 17 }, { wc });
  assert.doesNotMatch(html(), /Put out tonight/);
  assert.match(html(), /class="scene "/);
  wc.setNow("2026-11-13T17:00:00Z");
  card.hass = makeHass();
  assert.match(html(), /Put out tonight/);
});

test("a collection today", () => {
  const { html } = newCard({}, { hass: makeHass({ ...states, ...today }) });
  assert.match(html(), /class="chip clickable"[^>]*title="Today"/);
  assert.match(newCard({ illustration: false }, { hass: makeHass({ ...states, ...today }) }).html(), /Collection today/);
  assert.match(html(), /class="scene today"/);
  assert.match(html(), /<div class="banner active">/);
});

test("illustrated header: night theme, unique ids, classic header with illustration: false", () => {
  // A light theme keeps the day picture after sunset.
  const down = (darkMode) => makeHass({ ...states, "sun.sun": { state: "below_horizon", attributes: {} } }, { themes: { darkMode } });
  assert.match(newCard({}, { hass: down(false) }).html(), /<div class="banner warn">/);
  const night = down(true);
  const a = newCard({}, { hass: night });
  assert.match(a.html(), /<div class="banner warn night">/);
  const b = newCard({ illustration_theme: "day" }, { hass: night, wc: a.wc });
  assert.match(b.html(), /<div class="banner warn">/);
  const id = (h) => h.match(/id="(wc-mask-\d+)"/)[1];
  assert.notEqual(id(a.html()), id(b.html()));
  assert.match(newCard({}, { hass: makeHass(states, { themes: { darkMode: true } }) }).html(), /banner warn night/);
  // The dark theme gives the night picture even while the sun is up; a light theme keeps the day; forced wins.
  const up = (darkMode) => makeHass({ ...states, "sun.sun": { state: "above_horizon", attributes: {} } }, { themes: { darkMode } });
  assert.match(newCard({}, { hass: up(true) }).html(), /<div class="banner warn night">/);
  assert.match(newCard({}, { hass: up(false) }).html(), /<div class="banner warn">/);
  assert.match(newCard({ illustration_theme: "day" }, { hass: up(true) }).html(), /<div class="banner warn">/);
  assert.match(newCard({ illustration_theme: "night" }, { hass: up(false) }).html(), /<div class="banner warn night">/);
  const { html } = newCard({ illustration: false });
  assert.doesNotMatch(html(), /class="banner/);
  assert.match(html(), /<span class="chip clickable warn"[^>]*data-entity="sensor\.waste_collection"/);
  assert.match(html(), /Next collection · Sat, Nov 14/);
});

test("past collections are left out, the same collection from two sources is shown once", () => {
  const st = { ...states, "sensor.waste_collection": { ...states["sensor.waste_collection"], attributes: { "2026-11-10": "Paper", "2026-11-14": "Glass" } }, "sensor.glass": { state: "2026-11-14", attributes: { friendly_name: "glass" } } };
  const { html } = newCard({ entities: ["sensor.waste_collection", "sensor.glass"], show_bins: false }, { hass: makeHass(st) });
  assert.doesNotMatch(html(), /Paper/);
  assert.equal((html().match(/<span>Glass<\/span>/g) || []).length, 2); // hero + one list row
});

test("options: max_items, sections hidden, own title and types", () => {
  const { html } = newCard({ max_items: 2, show_bins: false, title: "Bins", types: [{ match: "Glass", name: "Bottle bank", color: "#00ff00" }] });
  assert.equal((html().match(/class="row clickable/g) || []).length, 2);
  assert.doesNotMatch(html(), /class="tile/);
  assert.match(html(), /<div class="name">Bins<\/div>/);
  assert.match(html(), /style="--tc:#00ff00"[^<]*<svg[^>]*><path[^>]*><\/path><\/svg><span>Bottle bank|style="--tc:#00ff00">/);
});

test("collapsible sections: chevron state, folded by default, unfolded back by a click elsewhere", () => {
  const { card, html, wc } = newCard({ collapsed: ["upcoming"] });
  card.connectedCallback();
  assert.match(html(), /data-section="upcoming" aria-expanded="false"/);
  assert.match(html(), /data-section="bins" aria-expanded="true"/);
  assert.doesNotMatch(html(), /class="row/);
  click(card, { action: "toggle_section", section: "upcoming" });
  assert.match(html(), /data-section="upcoming" aria-expanded="true"/);
  // A click in a more-info dialog leaves it, a click elsewhere folds it back.
  tapDoc(wc, { composedPath: () => [{ tagName: "HA-MORE-INFO-DIALOG" }] });
  assert.match(html(), /data-section="upcoming" aria-expanded="true"/);
  tapDoc(wc, { composedPath: () => [{ tagName: "DIV" }] });
  assert.match(html(), /data-section="upcoming" aria-expanded="false"/);
});

test("no rewrite under a press: the pending update is drawn on release, a click renders at once", async () => {
  const { card, html, wc } = newCard({ collapsed: ["upcoming"] });
  card.connectedCallback();
  click(card, { action: "toggle_section", section: "upcoming" });
  const open = html();
  card.shadowRoot.listeners.pointerdown({});
  tapDoc(wc, { composedPath: () => [{ tagName: "DIV" }] });
  assert.equal(html(), open, "no rewrite under the pointer");
  card._onPressEnd();
  await new Promise((r) => setTimeout(r, 10));
  assert.notEqual(html(), open, "drawn once released");
  // A click during a press renders at once.
  card.shadowRoot.listeners.pointerdown({});
  const before = html();
  click(card, { action: "toggle_section", section: "upcoming" });
  assert.notEqual(html(), before);
  assert.equal(card._pressing, false);
  card.disconnectedCallback();
});

test("folding: a press in the card released outside does not fold, a keyboard click does, leaving the page folds", () => {
  const { card, html, wc } = newCard({ collapsed: ["upcoming"] });
  card.connectedCallback();
  click(card, { action: "toggle_section", section: "upcoming" });
  // A slider pressed in the card and released outside of it: nothing folds.
  wc.fireDocument("pointerdown", { composedPath: () => [card] });
  wc.fireDocument("pointerup", { composedPath: () => [{ tagName: "DIV" }] });
  assert.match(html(), /data-section="upcoming" aria-expanded="true"/);
  // A mouse click (detail 1) is the pointer's job; a keyboard click (detail 0) folds.
  wc.fireDocument("click", { detail: 1, composedPath: () => [{ tagName: "DIV" }] });
  assert.match(html(), /data-section="upcoming" aria-expanded="true"/);
  wc.fireDocument("click", { detail: 0, composedPath: () => [{ tagName: "DIV" }] });
  assert.match(html(), /data-section="upcoming" aria-expanded="false"/);
  // Left with the section open and back: folded.
  click(card, { action: "toggle_section", section: "upcoming" });
  card.disconnectedCallback();
  card.connectedCallback();
  assert.match(html(), /data-section="upcoming" aria-expanded="false"/);
});

test("a click on a collection opens the more-info of its entity", () => {
  const { card } = newCard();
  click(card, { entity: "sensor.bulky_waste" });
  assert.equal(card.events.at(-1).type, "hass-more-info");
  assert.equal(card.events.at(-1).detail.entityId, "sensor.bulky_waste");
});

test("the mini card shows the next collection, its detail button switches to the full card and back", () => {
  const { card, html, wc } = newCard({}, { Card: "WasteMiniCard" });
  card.connectedCallback();
  assert.match(html(), /Put out tonight/);
  assert.doesNotMatch(html(), /class="tile/);
  assert.match(html(), /<button class="zoom" data-action="zoom" title="Show details"/);
  assert.deepEqual({ ...card.getGridOptions() }, { columns: 6, min_columns: 6, rows: "auto" });
  click(card, { action: "zoom" });
  assert.match(html(), /class="tile/);
  assert.match(html(), /title="Show less"/);
  tapDoc(wc, { composedPath: () => [{ tagName: "DIV" }] });
  assert.doesNotMatch(html(), /class="tile/);
  const { html: noZoom } = newCard({ zoom: false }, { Card: "WasteMiniCard" });
  assert.doesNotMatch(noZoom(), /class="zoom"/);
});

test("without entities: the Waste Collection Schedule ones, or a message", () => {
  const wc = load();
  const card = new wc.WasteCard();
  card.setConfig({});
  card.hass = makeHass();
  // Discovered sensor and calendar of Waste Collection Schedule, the template sensor left out.
  assert.deepEqual([...wc.autoEntities(makeHass())], ["calendar.waste_collection", "sensor.waste_collection"]);
  assert.match(card.shadowRoot.innerHTML, /Tomorrow/);
  const empty = new wc.WasteCard();
  empty.setConfig({});
  empty.hass = { states: {}, entities: {}, language: "en" };
  assert.match(empty.shadowRoot.innerHTML, /No waste collection entity found/);
  assert.deepEqual(JSON.parse(JSON.stringify(wc.WasteCard.getStubConfig(makeHass()))), { entities: ["calendar.waste_collection", "sensor.waste_collection"] });
});

test("stub configuration without Waste Collection Schedule: a waste-like calendar or date sensor, else a calendar", () => {
  const wc = load();
  const st = (entity_id, attributes = {}) => ({ entity_id, state: "2026-11-21", attributes });
  const stub = (list) => JSON.parse(JSON.stringify(wc.WasteCard.getStubConfig({ entities: {}, states: Object.fromEntries(list.map((s) => [s.entity_id, s])) })));
  assert.deepEqual(stub([st("calendar.holidays"), st("calendar.poubelles"), st("sensor.next_bin", { device_class: "date" })]), { entities: ["calendar.poubelles"] });
  assert.deepEqual(stub([st("calendar.holidays"), st("sensor.collecte", { device_class: "date", friendly_name: "Collecte des déchets" })]), { entities: ["sensor.collecte"] });
  assert.deepEqual(stub([st("sensor.temperature"), st("calendar.family")]), { entities: ["calendar.family"] });
  assert.deepEqual(stub([st("sensor.temperature")]), {});
  assert.deepEqual(stub([]), {});
  // The discovered list is shared: the stub configuration gets its own copy.
  const h = makeHass();
  const conf = wc.WasteCard.getStubConfig(h);
  conf.entities.push("sensor.x");
  assert.equal(wc.autoEntities(h).length, 2);
});

test("an unrelated state change does not rebuild the card", () => {
  const { card } = newCard();
  let renders = 0;
  const render = card._render.bind(card);
  card._render = () => {
    renders++;
    return render();
  };
  card.hass = makeHass({ ...states, "light.elsewhere": { state: "on", attributes: {} } });
  assert.equal(renders, 0);
  card.hass = makeHass({ ...states, ...today });
  assert.equal(renders, 1);
});

const settle = () => new Promise((r) => setTimeout(r, 0));

test("calendars: events fetched through the REST API, once", async () => {
  const calls = [];
  const callApi = async (method, path) => {
    calls.push([method, path]);
    return calendarEvents["calendar.waste_collection"];
  };
  const { card, html } = newCard({ entities: ["calendar.waste_collection"], days: 90 }, { hass: makeHass(states, { callApi }) });
  // Until the events arrive, the calendar's own next event.
  assert.match(html(), /In 3 days/);
  assert.doesNotMatch(html(), /Packaging/);
  await settle();
  assert.match(html(), /Packaging/);
  assert.match(html(), /Christmas trees/);
  assert.equal(calls.length, 1);
  assert.match(calls[0][1], /^calendars\/calendar\.waste_collection\?start=2026-11-12T00%3A00%3A00\.000Z&end=2027-02-11T00%3A00%3A00\.000Z$/);
  card.hass = makeHass({ ...states }, { callApi });
  await settle();
  assert.equal(calls.length, 1);
});

test("calendars: read again after an hour, even when nothing else changed", async () => {
  const wc = load();
  let calls = 0;
  const callApi = async () => {
    calls++;
    return calendarEvents["calendar.waste_collection"];
  };
  const { card } = newCard({ entities: ["calendar.waste_collection"] }, { hass: makeHass(states, { callApi }), wc });
  await settle();
  assert.equal(calls, 1);
  wc.setNow("2026-11-13T18:59:00Z");
  const tick = () => {
    card.hass = makeHass(states, { callApi }); // the minute tick hands the same hass again
  };
  tick();
  await settle();
  assert.equal(calls, 1);
  wc.setNow("2026-11-13T19:31:00Z");
  tick();
  await settle();
  assert.equal(calls, 2);
});

test("editor: automatic mode stays automatic when another option changes", () => {
  const wc = load();
  const handlers = [];
  const realCreate = wc.document.createElement;
  wc.document.createElement = (t) => {
    const el = realCreate(t);
    if (t === "ha-form") el.addEventListener = (_type, fn) => handlers.push(fn);
    return el;
  };
  const ed = new wc.WasteCardEditor();
  ed.setConfig({ type: "custom:waste-card" });
  ed.hass = makeHass();
  wc.document.createElement = realCreate;
  const form = ed.children[0];
  assert.deepEqual([...form.data.entities], ["calendar.waste_collection", "sensor.waste_collection"]);
  let out;
  ed.dispatchEvent = (ev) => (out = ev.detail.config);
  handlers[0]({ stopPropagation() {}, detail: { value: { ...form.data, show_bins: false } } });
  assert.deepEqual(JSON.parse(JSON.stringify(out)), { type: "custom:waste-card", show_bins: false });
  handlers[0]({ stopPropagation() {}, detail: { value: { ...form.data, entities: ["sensor.waste_collection"] } } });
  assert.deepEqual(JSON.parse(JSON.stringify(out.entities)), ["sensor.waste_collection"]);
});

test("calendars: calendar.get_events over the WebSocket when the REST API is not there", async () => {
  const ws = [];
  const callWS = async (msg) => {
    ws.push(msg);
    return { response: { "calendar.waste_collection": { events: [{ summary: "Glass", start: "2026-11-14" }] } } };
  };
  const { html } = newCard({ entities: ["calendar.waste_collection"] }, { hass: makeHass(states, { callWS }) });
  await settle();
  assert.equal(ws[0].service, "get_events");
  assert.equal(ws[0].return_response, true);
  assert.match(html(), /<span>Glass<\/span>/);
  assert.match(html(), /Put out tonight/);
});

test("the full card is translated, dates and countdown included", () => {
  const { html } = newCard({ language: "fr" });
  assert.match(html(), /Collecte des déchets/);
  assert.match(html(), /À sortir ce soir/);
  assert.match(newCard({ language: "fr", illustration: false }).html(), /title="Demain"/);
  assert.match(html(), /Samedi 14 novembre/);
});

test("editors: labels, schema, defaults left out of the YAML, entity settings kept", () => {
  const wc = load();
  // ha-form stand-in that keeps its value-changed listener.
  const handlers = [];
  const realCreate = wc.document.createElement;
  wc.document.createElement = (t) => {
    const el = realCreate(t);
    if (t === "ha-form") el.addEventListener = (_type, fn) => handlers.push(fn);
    return el;
  };
  const ed = new wc.WasteCardEditor();
  ed.setConfig({ entities: [{ entity: "sensor.waste_collection", name: "Bins" }, "sensor.bulky_waste"] });
  ed.hass = makeHass();
  const form = ed.children[0];
  assert.deepEqual([...form.data.entities], SENSORS);
  assert.equal(form.computeLabel({ name: "title" }), "Title (optional)");
  const names = JSON.stringify(form.schema);
  for (const n of ["entities", "type_names", "bin_shape", "tonight_from", "max_items", "days", "collapsed", "colors", "show_bins", "show_upcoming", "language"]) assert.match(names, new RegExp(`"${n}"`));
  let out;
  ed.dispatchEvent = (ev) => (out = ev.detail.config);
  handlers[0]({ stopPropagation() {}, detail: { value: { ...form.data, entities: SENSORS, show_bins: true, tonight_from: 0, title: "" } } });
  assert.deepEqual(JSON.parse(JSON.stringify(out)), { entities: [{ entity: "sensor.waste_collection", name: "Bins" }, "sensor.bulky_waste"] });
  // bin_shape kept; bin colors kept as hex, with a category left at its default dropped.
  handlers[0]({
    stopPropagation() {},
    detail: { value: { ...form.data, entities: SENSORS, bin_shape: "cart", colors: { recycling: [21, 101, 192], garbage: [97, 97, 97] } } },
  });
  assert.equal(out.bin_shape, "cart");
  assert.deepEqual(JSON.parse(JSON.stringify(out.colors)), { recycling: "#1565c0" });
  const mini = new wc.WasteMiniCardEditor();
  mini.setConfig({});
  mini.hass = makeHass();
  wc.document.createElement = realCreate;
  const miniNames = JSON.stringify(mini.children[0].schema);
  // The detailed view is the full card: every option it reads is in the mini card's editor.
  for (const n of ["zoom", "days", "max_items", "collapsed", "show_bins", "show_upcoming"]) assert.match(miniNames, new RegExp(`"${n}"`));
  assert.equal(mini.children[0].computeHelper({ name: "zoom" }), "Switches the mini card to the full card and back");
});

test("every clickable element can be reached and used from the keyboard", () => {
  const { html } = newCard();
  const tags = html().match(/<[a-z-]+\b[^>]*\bdata-(?:entity|action)="[^"]*"[^>]*>/g) || [];
  assert.ok(tags.length > 10);
  for (const tag of tags) {
    if (tag.startsWith("<button")) continue;
    assert.match(tag, /\brole="button"/, tag);
    assert.match(tag, /\btabindex="0"/, tag);
  }
});

test("animations honour prefers-reduced-motion", () => {
  const { html } = newCard();
  assert.match(html(), /@media \(prefers-reduced-motion: reduce\) \{ \.scene \* \{ animation: none !important; \} \}/);
  for (const k of ["wc-roll", "wc-spin", "wc-twinkle", "wc-lid", "wc-ring"]) assert.match(html(), new RegExp(`@keyframes ${k} `));
});

test("out_entity: the bins already out, for the card, a type, or marked by hand", () => {
  const on = (id, state = "on") => ({ [id]: { entity_id: id, state, attributes: {} } });
  const at = (config, extra, more = {}) => newCard(config, { hass: makeHass({ ...states, ...extra }, more) });
  // On: "Bins out" in green, a check on each bin, none rolling. Off, unavailable or missing: as before.
  const all = at({ out_entity: "binary_sensor.out" }, on("binary_sensor.out")).html();
  assert.match(all, /<div class="banner ok">/);
  assert.match(all, /title="Bins out"/);
  assert.doesNotMatch(all, /Put out tonight|class="roll"/);
  assert.equal((all.match(/class="bin b\d out"/g) || []).length, 4);
  const before = newCard().html();
  for (const extra of [on("binary_sensor.out", "off"), on("binary_sensor.out", "unavailable"), {}]) assert.equal(at({ out_entity: "binary_sensor.out" }, extra).html(), before);
  assert.match(at({ out_entity: "binary_sensor.out", illustration: false }, on("binary_sensor.out")).html(), /class="alert-line ok">.*Bins out/);
  // A type's own wins: the glass is out, the recycling still to put out and rolling.
  const types = [{ match: "Glass", out_entity: "binary_sensor.glass" }];
  const some = at({ out_entity: "binary_sensor.out", types }, { ...on("binary_sensor.out", "off"), ...on("binary_sensor.glass") }).html();
  assert.match(some, /Put out tonight/);
  assert.equal((some.match(/class="bin b\d out"/g) || []).length, 2);
  assert.equal((some.match(/class="roll"/g) || []).length, 2);
  // Before the evening highlight, a sensor left on says nothing.
  const early = newCard({ out_entity: "binary_sensor.out", tonight_from: 17 }, { wc: load("2026-11-13T09:00:00Z"), hass: makeHass({ ...states, ...on("binary_sensor.out") }) });
  assert.doesNotMatch(early.html(), /Bins out/);
  // An input_boolean: a tap on a bin marks it, and the card follows its state.
  const calls = [];
  const callService = (...a) => calls.push(a);
  const { card, html } = at({ out_entity: "input_boolean.out" }, on("input_boolean.out", "off"), { callService });
  assert.match(html(), /class="type toggle" role="button" tabindex="0" aria-pressed="false"[^>]*data-out="input_boolean\.out"/);
  click(card, { action: "toggle_out", out: "input_boolean.out" });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["input_boolean", "toggle", { entity_id: "input_boolean.out" }]]);
  card.hass = makeHass({ ...states, ...on("input_boolean.out") }, { callService });
  assert.match(html(), /aria-pressed="true"[\s\S]*Bins out|Bins out[\s\S]*aria-pressed="true"/);
});
