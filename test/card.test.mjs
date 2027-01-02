import assert from "node:assert/strict";
import { test } from "node:test";
import { NOW, devices, dryForecast, entities, forecast, raining, states, thirsty } from "../scripts/mock-states.mjs";
import { load } from "./load.mjs";

const gc = load();
// Objects from the sandbox have the sandbox's prototypes: compared as plain JSON.
const same = (a, b, msg) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), msg);

const makeHass = ({ overrides = {}, list = forecast, language = "en", extraStates = {} } = {}) => {
  const st = structuredClone(states);
  for (const [id, o] of Object.entries(overrides)) st[id] = { ...st[id], ...o };
  Object.assign(st, extraStates);
  const calls = [];
  return {
    calls,
    states: st,
    entities,
    devices,
    language,
    locale: { language },
    callService: (...a) => calls.push(a),
    connection: {
      subscribeMessage: async (cb, msg) => {
        calls.push(["subscribe", msg.type, msg]);
        cb({ type: "hourly", forecast: list });
        return () => {};
      },
    },
  };
};

const mount = async (config = {}, opts = {}, Card = gc.GardenCard) => {
  gc.RUNS.clear();
  const card = new Card();
  card._connected = true;
  card.setConfig(config);
  const hass = makeHass(opts);
  card.hass = hass;
  await new Promise((r) => setTimeout(r, 0));
  return { card, hass, html: () => card.shadowRoot.innerHTML };
};

const click = (card, dataset, path) => card._onClick({ composedPath: () => path ?? [{ dataset }], stopPropagation() {}, detail: 1 });

test("a plant's reading that changes is shown, the model kept (same registries)", async () => {
  const { card, hass, html } = await mount();
  assert.match(html(), /Tomatoes: Needs water/);
  const model = card._model;
  const st = { ...hass.states, "sensor.tomates_humidite": { ...hass.states["sensor.tomates_humidite"], state: "35" } };
  card.hass = { ...hass, states: st };
  assert.equal(card._model, model, "the model is not rebuilt for a state change");
  assert.doesNotMatch(html(), /Tomatoes: Needs water/);
  // A threshold number of a Plant Monitor plant is watched too.
  const ids = card._entityIds(card._model);
  assert.ok(ids.some((id) => id.startsWith("number.")), "the threshold numbers are dependencies");
});

test("zones, plants, soil sensors and the weather are discovered from the registries", () => {
  const m = gc.resolve(makeHass(), {});
  same(
    m.zones.map((z) => [z.entity, z.platform]),
    [
      ["valve.massifs", "hydrawise"],
      ["switch.haie", "rainbird"],
      ["valve.gazon", "gardena_smart_system"],
      ["valve.potager", "linktap"],
    ],
  );
  same(
    m.plants.map((p) => p.name),
    ["Basil", "Olive tree", "Tomatoes"],
  );
  same(
    m.soil.map((s) => s.entity),
    ["sensor.sol_gazon"],
  );
  assert.equal(m.weather, "weather.maison");
});

test("a zone's helpers are found on its device by their names, whatever the entity ids", () => {
  const m = gc.resolve(makeHass(), {});
  const patch = m.zones.find((z) => z.entity === "valve.potager");
  assert.equal(patch.remaining, "sensor.potager_restant");
  assert.equal(patch.total, "sensor.potager_total");
  assert.equal(patch.durationEntity, "number.potager_duree");
  const beds = m.zones.find((z) => z.entity === "valve.massifs");
  assert.equal(beds.next, "sensor.massifs_prochain_cycle");
  assert.equal(beds.watering, "binary_sensor.massifs_arrosage");
  assert.equal(beds.remaining, "sensor.massifs_restant");
});

test("configured zones keep their own options and name", () => {
  const m = gc.resolve(makeHass(), { zones: [{ entity: "switch.haie", name: "Hedge", duration: 25 }, "valve.gazon"] });
  same(
    m.zones.map((z) => [z.entity, z.name, z.duration]),
    [
      ["switch.haie", "Hedge", 25],
      ["valve.gazon", "Lawn", null],
    ],
  );
});

test("a zone shows its extra sensors, and section_titles renames the sections (#30)", async () => {
  const valve = { entity_id: "binary_sensor.hedge_valve", state: "on", attributes: { friendly_name: "Hedge valve", device_class: "opening" } };
  const flow = { entity_id: "sensor.hedge_flow", state: "4.2", attributes: { friendly_name: "Hedge flow", unit_of_measurement: "L/min", icon: "mdi:water-pump" } };
  const config = {
    zones: [{ entity: "switch.haie", sensors: ["binary_sensor.hedge_valve", { entity: "sensor.hedge_flow", name: "Flow" }, "sensor.missing", 3] }],
    section_titles: { zones: "Irrigation", soil: " " },
  };
  const { card, hass, html } = await mount(config, { extraStates: { [valve.entity_id]: valve, [flow.entity_id]: flow } });
  const out = html();
  assert.match(out, /class="zs on" data-entity="binary_sensor.hedge_valve"[^>]*><span>Hedge valve<\/span><span class="zs-state">on<\/span>/);
  assert.match(out, /data-entity="sensor.hedge_flow"[^>]*><ha-icon icon="mdi:water-pump"><\/ha-icon><span>Flow<\/span><span class="zs-state">4.2 L\/min<\/span>/);
  assert.doesNotMatch(out, /sensor\.missing/);
  assert.match(out, /data-section="zones"[^>]*>.*?<span>Irrigation<\/span>/s);
  assert.doesNotMatch(out, /<span> <\/span>/);
  // A sensor's change redraws the card.
  assert.ok(card._entityIds(card._resolve(false)).includes("sensor.hedge_flow"));
  // A tap opens its details.
  const fired = [];
  card.dispatchEvent = (ev) => fired.push(ev);
  click(card, { entity: "sensor.hedge_flow" });
  assert.equal(fired.at(-1)?.type, "hass-more-info");
  assert.equal(fired.at(-1)?.detail.entityId, "sensor.hedge_flow");
  assert.equal(hass.calls.filter((c) => c[0] !== "subscribe").length, 0);
});

test("rain outlook: the part of each forecast entry inside the window, and the highest probability", () => {
  const o = gc.rainOutlook(forecast, "hourly", NOW, 24);
  // The current hour counts for its remaining half (0 mm), the 24th entry is cut at the window's end.
  assert.ok(Math.abs(o.amount - 6.4) < 1e-9, String(o.amount));
  assert.equal(o.prob, 80);
  assert.equal(gc.rainOutlook(forecast, "hourly", NOW, 3).amount.toFixed(2), "0.10");
  assert.equal(gc.rainOutlook([], "hourly", NOW, 24), null);
  const daily = [{ datetime: new Date(NOW - 7.5 * 3.6e6).toISOString(), precipitation: 10, precipitation_probability: 90 }];
  assert.equal(gc.rainOutlook(daily, "daily", NOW, 12).amount.toFixed(2), "5.00");
});

test("only real zones are discovered: B-hyve valves (4.x), not its programs; not Rachio's standby; not OpenSprinkler's master", () => {
  const ent = (entity_id, platform, translation_key, attributes = {}) => ({ entity_id, platform, translation_key, device_id: null, attributes });
  const list = [
    ent("valve.back_zone", "bhyve", "zone"),
    ent("switch.back_program", "bhyve", "program"),
    ent("switch.back_rain_delay", "bhyve", "rain_delay"),
    ent("switch.back_smart_watering", "bhyve", "smart_watering"),
    ent("switch.front_lawn", "rachio", null),
    ent("switch.rachio_veille", "rachio", "standby"),
    ent("switch.rachio_morning_schedule", "rachio", null),
    ent("switch.pump_station_enabled", "opensprinkler", null, { is_master: true }),
    ent("switch.beds_station_enabled", "opensprinkler", null, { is_master: false }),
    ent("switch.program_1_program_enabled", "opensprinkler", null),
  ];
  const hass = {
    entities: Object.fromEntries(list.map((e) => [e.entity_id, e])),
    devices: {},
    states: Object.fromEntries(list.map((e) => [e.entity_id, { entity_id: e.entity_id, state: "off", attributes: e.attributes }])),
  };
  same(
    gc.resolve(hass, {}).zones.map((z) => z.entity).sort(),
    ["switch.beds_station_enabled", "switch.front_lawn", "valve.back_zone"],
  );
});

test("the card suggests skipping the watering when rain is expected, and says the forecast when it is dry", async () => {
  const { html } = await mount({}, { overrides: raining });
  assert.match(html(), /No watering needed/);
  assert.match(html(), /6\.4 mm of rain expected in the next 24 h · 80 % chance of rain/);
  const dry = await mount({}, { overrides: thirsty, list: dryForecast });
  assert.doesNotMatch(dry.html(), /No watering needed/);
  assert.match(dry.html(), /No rain expected in the next 24 h/);
  const high = await mount({ rain_threshold: 10, rain_probability: 90 }, { overrides: raining });
  assert.doesNotMatch(high.html(), /No watering needed/, "10 mm / 90 % thresholds are not reached");
  const rainy = await mount({}, { overrides: { ...thirsty, "weather.maison": { state: "pouring" } }, list: dryForecast });
  assert.match(rainy.html(), /No watering needed/);
  assert.match(rainy.html(), /It is raining now/);
});

test("the forecast comes from the weather entity's hourly subscription", async () => {
  const { hass } = await mount();
  const sub = hass.calls.find((c) => c[0] === "subscribe");
  same(sub[2], { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: "weather.maison" });
});

test("a watering zone counts down from its remaining time sensor, with a ring and the big countdown", async () => {
  const { html } = await mount();
  // 492 s left, reported at NOW.
  assert.match(html(), /data-end="\d+">8:12 left</);
  assert.match(html(), /data-fmt="bare">8:12</);
  assert.match(html(), /class="ring"/);
  assert.match(html(), /<span class="chip active[^"]*"[^>]*>.*Watering/s);
  const end = NOW + 492e3;
  assert.ok(html().includes(`data-end="${end}"`));
  // 492 of 900 s left: the ring shows what is left.
  assert.ok(html().includes(`data-total="900000"`));
});

test("Start opens the duration popup at the top of the card; presets and steps change it; Start calls the integration", async () => {
  const { card, hass, html } = await mount();
  click(card, { action: "start", entity: "switch.haie" });
  assert.match(html(), /class="backdrop"/);
  assert.match(html(), /Water Hedge drip line/);
  assert.match(html(), /10<small>min<\/small>/);
  click(card, { action: "dur_preset", min: "20" });
  click(card, { action: "dur_plus" });
  assert.match(html(), /21<small>min<\/small>/);
  click(card, { action: "dialog_ok" });
  await new Promise((r) => setTimeout(r, 0));
  same(hass.calls.filter((c) => c[0] !== "subscribe"), [["rainbird", "start_irrigation", { entity_id: "switch.haie", duration: 21 }]]);
  assert.doesNotMatch(html(), /class="backdrop"/);
});

test("each integration is started its own way", async () => {
  const { card } = await mount({ default_duration: 12 });
  const zone = (id) => card._model.zones.find((z) => z.entity === id);
  same(card._startCalls(zone("valve.gazon"), 12), [["gardena_smart_system", "valve_open", { entity_id: "valve.gazon", duration: 720 }]]);
  same(card._startCalls(zone("valve.massifs"), 12), [["hydrawise", "start_watering", { entity_id: "binary_sensor.massifs_arrosage", duration: 12 }]]);
  // LinkTap: start_watering on the valve, in seconds.
  same(card._startCalls(zone("valve.potager"), 12), [["linktap", "start_watering", { entity_id: "valve.potager", seconds: 720 }]]);
  // Gardena smart system: a multiple of 60 s, at most 4 h; Rachio: 3 h at most.
  same(card._startCalls(zone("valve.gazon"), 7.6), [["gardena_smart_system", "valve_open", { entity_id: "valve.gazon", duration: 480 }]]);
  same(card._startCalls(zone("valve.gazon"), 600), [["gardena_smart_system", "valve_open", { entity_id: "valve.gazon", duration: 14400 }]]);
  assert.equal(card._maxMinutes(zone("valve.gazon")), 240);
  assert.equal(card._maxMinutes({ entity: "switch.x", platform: "rachio" }), 180);
  // Gardena Bluetooth: its "Open for" number, else its manual watering time number then the valve.
  same(card._startCalls({ entity: "valve.tap", platform: "gardena_bluetooth", openFor: "number.tap_open_for" }, 9), [["number", "set_value", { entity_id: "number.tap_open_for", value: 9 }]]);
  same(card._startCalls({ entity: "valve.tap", platform: "gardena_bluetooth" }, 9), [["valve", "open_valve", { entity_id: "valve.tap" }]]);
  const os = { entity: "switch.front_station_enabled", platform: "opensprinkler" };
  same(card._startCalls(os, 2), [["opensprinkler", "run_station", { entity_id: "switch.front_station_enabled", run_seconds: 120 }]]);
  same(card._stopCalls(os), [["opensprinkler", "stop", { entity_id: "switch.front_station_enabled" }]]);
  same(card._startCalls({ entity: "switch.x", platform: "rachio" }, 5), [["rachio", "start_watering", { entity_id: "switch.x", duration: 5 }]]);
  same(card._startCalls({ entity: "valve.x", platform: "bhyve" }, 5), [["bhyve", "start_watering", { entity_id: "valve.x", minutes: 5 }]]);
  same(card._startCalls({ entity: "valve.x", script: "script.water" }, 5), [["script", "turn_on", { entity_id: "script.water", variables: { zone: "valve.x", minutes: 5 } }]]);
  same(card._startCalls({ entity: "valve.x" }, 5), [["valve", "open_valve", { entity_id: "valve.x" }]]);
  assert.equal(card._defaultMinutes(zone("valve.gazon")), 12);
  // LinkTap: its watering duration number (15 min) comes before the card's default.
  assert.equal(card._defaultMinutes(zone("valve.potager")), 15);
});

test("a SONOFF SWV on Zigbee2MQTT gets the duration popup and a timed run of its own", async () => {
  const swv = { id: "swv", name: "Garden tap", name_by_user: "Tap", manufacturer: "SONOFF", model: "Zigbee smart water valve", model_id: "SWV", identifiers: [["mqtt", "zigbee2mqtt_0x1"]] };
  const entry = { entity_id: "switch.garden_tap", device_id: "swv", platform: "mqtt" };
  const hass = makeHass({ extraStates: { "switch.garden_tap": { entity_id: "switch.garden_tap", state: "off", attributes: { friendly_name: "Garden tap" } } } });
  hass.devices = { ...hass.devices, swv };
  hass.entities = { ...hass.entities, "switch.garden_tap": entry };
  const [z] = gc.resolve(hass, { zones: ["switch.garden_tap"] }).zones;
  assert.equal(z.z2mTopic, "zigbee2mqtt/Garden tap");
  const card = new gc.GardenCard();
  card.setConfig({});
  card._hass = hass;
  assert.ok(card._supportsDuration(z));
  assert.equal(card._maxMinutes(z), 1440);
  const payload = { cyclic_timed_irrigation: { current_count: 0, total_number: 1, irrigation_duration: 1200, irrigation_interval: 0 } };
  same(card._startCalls(z, 20), [["mqtt", "publish", { topic: "zigbee2mqtt/Garden tap/set", payload: JSON.stringify(payload) }]]);
  // Stop turns the switch off; a custom base topic, and a script still comes first.
  same(card._stopCalls(z), [["switch", "turn_off", { entity_id: "switch.garden_tap" }]]);
  const [own] = gc.resolve(hass, { zones: [{ entity: "switch.garden_tap", z2m_topic: "z2m/Tap/set" }] }).zones;
  assert.equal(own.z2mTopic, "z2m/Tap");
  same(card._startCalls({ ...z, script: "script.w" }, 5)[0][0], "script");
  // An other MQTT switch is opened as before, without popup.
  hass.devices.swv = { ...swv, manufacturer: "IKEA", model_id: "E1" };
  const [plain] = gc.resolve(hass, { zones: ["switch.garden_tap"] }).zones;
  assert.equal(plain.z2mTopic, undefined);
  assert.ok(!card._supportsDuration(plain));
});

test("Stop closes a valve, and an unavailable zone gets disabled buttons and no call", async () => {
  const { card, hass, html } = await mount({}, { overrides: { "valve.gazon": { state: "unavailable" } } });
  click(card, { action: "stop", entity: "valve.potager" });
  await new Promise((r) => setTimeout(r, 0));
  same(hass.calls.filter((c) => c[0] !== "subscribe"), [["valve", "close_valve", { entity_id: "valve.potager" }]]);
  assert.match(html(), /data-action="start" data-entity="valve\.gazon"[^>]*disabled/);
  click(card, { action: "start", entity: "valve.gazon" });
  assert.doesNotMatch(html(), /class="backdrop"/);
});

test("plants: thresholds from the configuration, the Plant Monitor numbers or the defaults; the plant integration's verdict", () => {
  const hass = makeHass({ extraStates: { "plant.basilic": { ...states["plant.basilic"], state: "problem", attributes: { ...states["plant.basilic"].attributes, problem: "conductivity low, brightness high" } } } });
  const m = gc.resolve(hass, {});
  const olive = m.plants.find((p) => p.name === "Olive tree");
  same([...olive.thresholds.moisture], [15, 50]);
  assert.equal(olive.values.moisture, 28);
  const basil = m.plants.find((p) => p.name === "Basil");
  same({ ...basil.problems }, { conductivity: "low", illuminance: "high" });
  assert.equal(basil.values.illuminance, 8200);
  const tomatoes = gc.resolve(hass, { plants: [{ device: "Tomatoes", min_moisture: 10 }] }).plants[0];
  same([...tomatoes.thresholds.moisture], [10, 60]);
  assert.equal(gc.levelOf(14, [20, 60]), "low");
  assert.equal(gc.levelClass("moisture", "low"), "crit");
  assert.equal(gc.levelClass("temperature", "high"), "warn");
});

test("a thirsty plant: red gauge and chip, pulsing drop, and the thirsty garden picture", async () => {
  const { html } = await mount({}, { overrides: thirsty, list: dryForecast });
  assert.match(html(), /Tomatoes: Needs water/);
  assert.match(html(), /class="thirst"/);
  assert.match(html(), /<div class="gauge crit/);
  assert.match(html(), /class="scene gc-scene thirsty"/);
});

test("the picture follows what goes on: watering, rain, thirsty", async () => {
  assert.match((await mount()).html(), /class="scene gc-scene watering"[\s\S]*class="gc-spray"/);
  assert.match((await mount({}, { overrides: raining })).html(), /class="scene gc-scene rain"[\s\S]*class="gc-drop/);
  // The classic header keeps its picture in the card's body.
  assert.ok((await mount({ illustration: false })).html().includes(gc.gardenSvg("watering")));
  for (const a of ["watering", "rain", "thirsty"]) assert.match(decodeURIComponent(gc.gardenSvg(a)), /@keyframes/, a);
  assert.doesNotMatch(decodeURIComponent(gc.gardenSvg(null)), /@keyframes/);
});

test("sections fold on their title, and a click elsewhere folds them back to their defaults", async () => {
  const { card, html } = await mount({ collapsed: ["soil"] });
  assert.match(html(), /data-section="soil" aria-expanded="false"/);
  assert.match(html(), /data-section="plants" aria-expanded="true"/);
  click(card, { action: "toggle_section", section: "plants" });
  assert.match(html(), /data-section="plants" aria-expanded="false"/);
  assert.doesNotMatch(html(), /class="plants"/);
  card.connectedCallback();
  card._outside.tap({ composedPath: () => [] });
  assert.match(html(), /data-section="plants" aria-expanded="true"/);
});

test("no rewrite under a press: an update is held until the click, which draws it at once, or the release", async () => {
  const { card, html } = await mount({ collapsed: ["soil"] });
  const closed = /data-section="plants" aria-expanded="false"/;
  // Pressed: an update (here the section's state changed from elsewhere) does not rewrite the card under the pointer.
  card._onPress();
  card._toggled = new Map([["plants", true]]);
  card._update();
  assert.doesNotMatch(html(), closed, "held under the press");
  // Released without a click: drawn right after.
  card._onPressEnd();
  await new Promise((r) => setTimeout(r, 0));
  assert.match(html(), closed);
  // The click itself draws at once.
  card._onPress();
  card._onPressClick({ detail: 1 });
  click(card, { action: "toggle_section", section: "plants" });
  assert.doesNotMatch(html(), closed);
  card._onPressEnd();
  await new Promise((r) => setTimeout(r, 0));
});

test("folding: a tap elsewhere (pointer), not a drag that ends outside; leaving the page folds back too", async () => {
  const { card, html } = await mount({ collapsed: ["soil"] });
  card.connectedCallback();
  const closed = /data-section="plants" aria-expanded="false"/;
  click(card, { action: "toggle_section", section: "plants" });
  // A slider pressed in the card and released outside of it: nothing goes back.
  card._outside.tap({ composedPath: () => [card] });
  assert.match(html(), closed);
  // Left with the section changed and back: its default again.
  card.disconnectedCallback();
  card.connectedCallback();
  assert.doesNotMatch(html(), closed);
  card.disconnectedCallback();
  const mini = await mount({}, {}, gc.GardenMiniCard);
  mini.card.connectedCallback();
  click(mini.card, { action: "zoom" });
  assert.match(mini.html(), /class="zones"/);
  mini.card.disconnectedCallback();
  mini.card.connectedCallback();
  assert.doesNotMatch(mini.html(), /class="zones"/, "back compact");
  mini.card.disconnectedCallback();
});

test("mini card: compact lines and Stop; the detail button switches to the full card", async () => {
  const { card, html } = await mount({}, {}, gc.GardenMiniCard);
  assert.match(html(), /class="zoom"/);
  assert.match(html(), /Vegetable patch/);
  assert.match(html(), /data-action="stop"/);
  assert.doesNotMatch(html(), /class="zones"/);
  click(card, { action: "zoom" });
  assert.match(html(), /class="zones"/);
  same(card.getGridOptions(), { columns: 12, min_columns: 6, rows: "auto" });
  const noZoom = await mount({ zoom: false }, {}, gc.GardenMiniCard);
  assert.doesNotMatch(noZoom.html(), /class="zoom"/);
});

test("header: tinted round icon, status chip on the right, title options", async () => {
  const { card, html } = await mount({ title: "Backyard", show_subtitle: false });
  assert.match(html(), /<div class="type-icon active">/);
  assert.match(html(), /<div class="name">Backyard<\/div>/);
  assert.equal(card.attrs["hide-subtitle"], true);
  assert.match(html(), /Next watering tomorrow/);
});

test("times: countdowns, today / tomorrow, units", () => {
  assert.equal(gc.fmtCountdown(492e3), "8:12");
  assert.equal(gc.fmtCountdown(3725e3), "1:02:05");
  assert.equal(gc.fmtCountdown(-5), "0:00");
  assert.equal(gc.unitMs("s"), 1e3);
  assert.equal(gc.unitMs("h"), 3.6e6);
  assert.equal(gc.unitMs(undefined), 6e4);
  const tomorrow = Date.parse("2026-06-16T06:00:00Z");
  assert.match(gc.fmtWhen({ language: "en" }, {}, tomorrow), /^tomorrow /);
  assert.match(gc.fmtWhen({ language: "fr" }, {}, NOW + 3.6e6), /^aujourd'hui /);
  assert.equal(gc.timeOf({ entity_id: "calendar.x", state: "off", attributes: { start_time: "2026-06-16 06:00:00" } }), Date.parse("2026-06-16T06:00:00"));
});

test("nothing to show: a clear message instead of an empty card", async () => {
  const card = new gc.GardenCard();
  card.setConfig({ weather: "none", zones: [], plants: [], moisture_sensors: [], plants_auto: false });
  card.hass = { states: {}, entities: {}, devices: {}, language: "en", callService() {} };
  assert.match(card.shadowRoot.innerHTML, /Nothing to show/);
  const old = new gc.GardenCard();
  old.setConfig({});
  old.hass = { states: {}, language: "en" };
  assert.match(old.shadowRoot.innerHTML, /2024\.8/);
});

test("every language has every text, with the same placeholders as English", () => {
  const en = gc.STRINGS.en;
  const langs = Object.keys(gc.STRINGS);
  same(langs.sort(), ["bg", "cs", "da", "de", "el", "en", "es", "fr", "hu", "it", "lv", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sr", "sr-Latn", "sv", "uk"].sort());
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const l of langs) {
    same(Object.keys(gc.STRINGS[l]), Object.keys(en), l);
    for (const k of Object.keys(en)) same(ph(gc.STRINGS[l][k]), ph(en[k]), `${l}.${k}`);
  }
  assert.equal(gc.lang({ language: "sr-Latn" }, {}), "sr-Latn");
  assert.equal(gc.lang({ language: "de-CH" }, {}), "de");
  assert.equal(gc.intlLocale({ language: "pt" }, {}), "pt-PT");
});

test("visual editor: zone and plant lists edited as entities and devices, YAML options kept, defaults left out", () => {
  const config = { zones: [{ entity: "switch.haie", duration: 25 }, "valve.gazon"], plants: ["plant.basilic", { device: "flora", min_moisture: 10 }] };
  const form = gc.toForm(config);
  same([...form.zone_entities], ["switch.haie", "valve.gazon"]);
  same([...form.plant_entities], ["plant.basilic"]);
  same([...form.plant_devices], ["flora"]);
  const back = gc.fromForm({ ...form, zone_entities: ["switch.haie"] }, config);
  same(JSON.parse(JSON.stringify(back.zones)), [{ entity: "switch.haie", duration: 25 }]);
  same(JSON.parse(JSON.stringify(back.plants)), ["plant.basilic", { device: "flora", min_moisture: 10 }]);
  // A plant made of sensors (YAML only: no entity, no device) survives an edit in the form.
  const fern = { name: "Fern", moisture: "sensor.sol_gazon" };
  const withFern = { ...config, plants: [...config.plants, fern] };
  same(JSON.parse(JSON.stringify(gc.fromForm(gc.toForm(withFern), withFern).plants)), ["plant.basilic", { device: "flora", min_moisture: 10 }, fern]);
  assert.equal(typeof gc.GardenCard.getConfigElement, "function");
  same(gc.GardenCard.getStubConfig(), {});
  assert.ok(gc.window.customCards.some((c) => c.type === "garden-mini-card"));
});

test("the mini card editor offers the options of its detail view", () => {
  const names = (schema) => schema.flatMap((s) => (s.schema ? names(s.schema) : [s.name]));
  const editor = (Editor) => {
    const ed = new Editor();
    ed.setConfig({});
    ed.hass = makeHass();
    return ed;
  };
  const mini = editor(gc.GardenMiniCardEditor);
  const miniNames = names(mini._form.schema);
  for (const name of names(editor(gc.GardenCardEditor)._form.schema)) assert.ok(miniNames.includes(name), `mini editor misses ${name}`);
  for (const name of ["moisture_sensors", "show_subtitle", "show_zones", "show_plants", "show_soil", "collapsed", "zoom"]) assert.ok(miniNames.includes(name), name);
  assert.equal(mini._form.data.show_soil, true);
});

test("every clickable element can be reached and used from the keyboard", async () => {
  for (const Card of [gc.GardenCard, gc.GardenMiniCard]) {
    const { html } = await mount({}, {}, Card);
    const tags = html().match(/<[a-z-]+\b[^>]*\bdata-(?:entity|action)="[^"]*"[^>]*>/g) || [];
    assert.ok(tags.length > 3);
    for (const tag of tags) {
      if (tag.startsWith("<button")) continue;
      assert.match(tag, /\brole="button"/, tag);
      assert.match(tag, /\btabindex="0"/, tag);
    }
  }
});

test("night picture: the dark theme alone, whatever the sun; illustration_theme forces it", async () => {
  const night = async (sun, darkMode, config = {}) => {
    const { card, hass } = await mount(config, sun ? { extraStates: { "sun.sun": { entity_id: "sun.sun", state: sun, attributes: {} } } } : {});
    card.hass = { ...hass, themes: { darkMode } };
    await new Promise((r) => setTimeout(r, 0));
    return /class="banner night"/.test(card.shadowRoot.innerHTML);
  };
  assert.equal(await night("below_horizon", false), false, "light theme after sunset: day");
  assert.equal(await night("below_horizon", true), true);
  assert.equal(await night("above_horizon", true), true);
  assert.equal(await night("above_horizon", false), false);
  assert.equal(await night("unavailable", true), true);
  assert.equal(await night(null, false), false);
  assert.equal(await night("above_horizon", true, { illustration_theme: "day" }), false);
  assert.equal(await night("above_horizon", false, { illustration_theme: "night" }), true);
});

test("a valve's flow shows while it waters, its water meter always, found on its device (#32)", async () => {
  const m = gc.resolve(makeHass(), {});
  const patch = m.zones.find((z) => z.entity === "valve.potager");
  assert.equal(patch.flow, "sensor.potager_debit");
  assert.equal(patch.waterTotal, "sensor.potager_volume");
  // A Rain Bird controller holds every zone: its device's sensors are no zone's own.
  assert.equal(m.zones.find((z) => z.entity === "switch.haie").flow, undefined);
  const { html } = await mount({ zones: ["valve.potager"], weather: "none" });
  assert.match(html(), /class="reading" title="Flow: 6.5 L\/min"><svg[^>]*>.*?<\/svg><span class="num">6.5 L\/min<\/span>/);
  assert.match(html(), /class="reading" title="Water used: 1284 L"/);
  // Closed: no flow, the meter stays.
  const idle = await mount({ zones: ["valve.potager"], weather: "none" }, { overrides: { "valve.potager": { state: "closed" }, "binary_sensor.potager_arrosage": { state: "off" }, "sensor.potager_restant": { state: "0" } } });
  assert.doesNotMatch(idle.html(), /title="Flow:/);
  assert.match(idle.html(), /title="Water used:/);
  // Set by hand, or left out with false.
  const cfg = gc.resolve(makeHass(), { zones: [{ entity: "valve.potager", flow: "sensor.other_flow", water_total: false }] }).zones[0];
  assert.equal(cfg.flow, "sensor.other_flow");
  assert.equal(cfg.waterTotal, null);
});

test("a sensor named as a consumption is the water meter whatever its unit, never the flow (#34)", () => {
  // ZHA's SONOFF SWV: "Volumenstrom" (flow) and "Wasserverbrauch" (water use, reported in L/min).
  const hassWith = (meter, flow = { device_class: "volume_flow_rate", unit_of_measurement: "L/min" }) => {
    const add = (id, name, attributes) => [id, { entity_id: id, state: "530", attributes: { friendly_name: name, ...attributes } }];
    const h = makeHass({ extraStates: Object.fromEntries([add("sensor.patch_use", meter.name, meter.attrs), add("sensor.patch_rate", "Rasen Volumenstrom", flow)]) });
    h.entities = { ...h.entities };
    delete h.entities["sensor.potager_volume"];
    delete h.entities["sensor.potager_debit"];
    // The consumption first: it must not be taken for the flow.
    h.entities = { "sensor.patch_use": { entity_id: "sensor.patch_use", device_id: "patch", platform: "zha" }, "sensor.patch_rate": { entity_id: "sensor.patch_rate", device_id: "patch", platform: "zha" }, ...h.entities };
    return gc.resolve(h, { zones: ["valve.potager"] }).zones[0];
  };
  const zha = hassWith({ name: "Rasen Wasserverbrauch", attrs: { device_class: "volume_flow_rate", state_class: "measurement", unit_of_measurement: "L/min" } });
  assert.equal(zha.waterTotal, "sensor.patch_use");
  assert.equal(zha.flow, "sensor.patch_rate");
  assert.equal(hassWith({ name: "Garden water consumption", attrs: { unit_of_measurement: "L" } }).waterTotal, "sensor.patch_use");
  assert.equal(hassWith({ name: "Consommation d'eau", attrs: { device_class: "water", unit_of_measurement: "L" } }).waterTotal, "sensor.patch_use");
  // A volume measured now (a tank), or a consumption that is no volume (energy), is no meter.
  assert.equal(hassWith({ name: "Tank", attrs: { device_class: "volume", state_class: "measurement", unit_of_measurement: "L" } }).waterTotal, undefined);
  assert.equal(hassWith({ name: "Pump energy consumption", attrs: { device_class: "energy", unit_of_measurement: "kWh" } }).waterTotal, undefined);
});

test("the mini card shows the flow of the zone watering now (#32)", async () => {
  const { html } = await mount({ zones: ["valve.potager"], weather: "none" }, {}, gc.GardenMiniCard);
  assert.match(html(), /title="Flow: 6.5 L\/min"/);
});

test("a flow sensor is found by its device class whatever its name, a named one by its unit (#32)", () => {
  const hassWith = (attrs, name) => {
    const h = makeHass({ extraStates: { "sensor.patch_x": { entity_id: "sensor.patch_x", state: "5", attributes: { friendly_name: name, ...attrs } } } });
    h.entities = { ...h.entities, "sensor.patch_x": { entity_id: "sensor.patch_x", device_id: "patch", platform: "linktap" } };
    delete h.entities["sensor.potager_debit"];
    return h;
  };
  const flowOf = (h) => gc.resolve(h, { zones: ["valve.potager"] }).zones[0].flow;
  assert.equal(flowOf(hassWith({ device_class: "volume_flow_rate", unit_of_measurement: "L/min" }, "Débit")), "sensor.patch_x");
  assert.equal(flowOf(hassWith({ unit_of_measurement: "m³/h" }, "Garden flow")), "sensor.patch_x");
  assert.equal(flowOf(hassWith({ unit_of_measurement: "m³/h" }, "Débit")), undefined);
});

test("a zone's line wraps, each value whole: icon and value in one item, no separator to start a row (#36)", async () => {
  const { html } = await mount({ zones: [{ entity: "valve.potager", moisture: "sensor.sol_gazon" }], weather: "none" });
  assert.match(html(), /<div class="line wrap active">/);
  assert.match(html(), /class="reading" title="Moisture: 31 %"><svg[^>]*>.*?<\/svg><span class="num">31 %<\/span><\/span>/);
  assert.doesNotMatch(html(), /class="line wrap[^"]*">[\s\S]*?·/);
});

test("the mini card's running zone: its name capped so that its countdown stays beside it (#36)", async () => {
  const { html } = await mount({}, {}, gc.GardenMiniCard);
  assert.match(html(), /class="line wrap active clickable"[^>]*><svg[^>]*>.*?<\/svg><span class="zn">Vegetable patch<\/span>/);
});

test("visual editor: schema and labels set again once the language's translations are in", () => {
  // Until its file has loaded, a language reads the English texts (scripts/i18n-split.mjs).
  const fr = { ...gc.STRINGS.fr };
  for (const k of Object.keys(fr)) gc.STRINGS.fr[k] = gc.STRINGS.en[k];
  try {
    const ed = new gc.GardenCardEditor();
    const config = { type: "custom:garden-card", language: "fr" };
    ed.setConfig(config);
    ed.hass = makeHass();
    const form = ed._form;
    const [schema, label] = [form.schema, form.computeLabel];
    assert.equal(label({ name: "title" }), gc.STRINGS.en.title);
    Object.assign(gc.STRINGS.fr, fr);
    // The redraw the translations loader asks for once the file is in.
    ed.setConfig(config);
    assert.notEqual(form.schema, schema);
    assert.notEqual(form.computeLabel, label);
    assert.ok(JSON.stringify(form.schema).includes(JSON.stringify(fr.lang_auto)));
    assert.equal(form.computeLabel({ name: "title" }), fr.title);
  } finally {
    Object.assign(gc.STRINGS.fr, fr);
  }
});

test("charter: no filled button, outlined primary and active ones, tiles with a 10 px radius", async () => {
  const { html } = await mount();
  const css = html().match(/<style>([\s\S]*?)<\/style>/g).join("\n");
  const rule = (sel) => css.match(new RegExp(`(?:^|[}\\s])${sel.replace(/[.()]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";
  assert.match(rule(".btn"), /background: transparent/);
  assert.match(rule(".btn"), /border: 1px solid/);
  assert.match(rule(".btn"), /border-radius: 18px/);
  for (const sel of [".btn.primary", ".btn.active"]) {
    assert.doesNotMatch(rule(sel), /background/, sel);
    assert.match(rule(sel), /60%, transparent/, sel);
  }
  assert.match(rule(".plant"), /border-radius: 10px/);
});

test("#219 winter pause prevents new runs including a pending duration dialog", async () => {
  const config = { zones: [{ entity: "switch.haie", irrigation: { winter_pause: "input_boolean.winter", decision: "sensor.reason" } }] };
  const { card, hass, html } = await mount(config, { extraStates: { "input_boolean.winter": {state:"on",attributes:{}}, "sensor.reason": {state:"dry",attributes:{}} } });
  assert.match(html(), /data-action="winter"/);
  assert.doesNotMatch(html(), /data-action="start" data-entity="switch.haie"/);
  hass.calls.length = 0;
  card._startZone(card._model.zones[0], 10);
  assert.equal(hass.calls.length, 0);
  assert.equal(card._waterInfo(card._model.zones[0]).includes("dry"), false);
  hass.states["input_boolean.winter"].state = "off";
  assert.match(card._waterInfo(card._model.zones[0]), /dry/);
});

test("moisture_sensors: a value that cannot be relied on is to confirm, neither dry nor wet (#53)", async () => {
  const now = NOW;
  const st = (state, attributes = {}, hours = 0, more = {}) => ({ entity_id: "sensor.bed", state, attributes: { friendly_name: "Bed", unit_of_measurement: "%", ...attributes }, last_updated: new Date(now - hours * 3.6e6).toISOString(), ...more });
  const shown = async (state, item = "sensor.bed", others = []) => {
    const { html } = await mount({ zones: [], plants: [], plants_auto: false, weather: "none", moisture_sensors: [item, ...others] }, { extraStates: { "sensor.bed": state }, overrides: { "valve.potager": { state: "closed" } } });
    return html().replace(/<style>[\s\S]*?<\/style>/g, "").replace(/[\u00a0\u202f]/g, " ");
  };
  const old = { entity: "sensor.bed", max_age: "06:00:00" };
  for (const [state, item, why] of [
    [st("18", { restored: true }), "sensor.bed", "Value restored after a restart"],
    [st("18", { assumed_state: true }), "sensor.bed", "Assumed value"],
    [st("18", { unit_of_measurement: "<b>" }), "sensor.bed", "Value in &lt;b&gt;, not in %"],
    [st("18", {}, 9), old, /Last reading 9 hrs? ago/],
    [st("18", {}, 72), { ...old, max_age: 3600 }, /Last reading 3 days ago/],
  ]) {
    const out = await shown(state, item);
    assert.ok(why.test ? why.test(out) : out.includes(why), `${why}: ${out.match(/class="why">.*?<\/div>/)?.[0]}`);
    assert.match(out, /class="gauge doubt/, String(why));
    assert.match(out, /1 · 1 to confirm/, String(why));
    assert.doesNotMatch(out, /data-thirst|gauge crit|big crit|<b>/, String(why));
  }
  // A recent zero, no age asked for, the same value received again: real values.
  for (const [state, item] of [
    [st("0"), old],
    [st("18", {}, 9), "sensor.bed"],
    [st("18", {}, 9), { entity: "sensor.bed", max_age: 0 }],
    [st("18", {}, 9, { last_reported: new Date(now - 6e4).toISOString() }), old],
    [st("18", { unit_of_measurement: undefined }), "sensor.bed"],
  ]) {
    const out = await shown(state, item);
    assert.match(out, /gauge crit/);
    assert.doesNotMatch(out, /doubt/);
  }
  // The summary takes a sensor that can be used first.
  assert.match(await shown(st("18", { restored: true }), "sensor.bed", ["sensor.sol_gazon"]), /class="big ok[^>]*Lawn soil/);
});

test("moisture_sensors: levels give a line per sensor with its word, to confirm first (#58)", async () => {
  const shown = async (state, levels, attributes = {}) => {
    const { html } = await mount(
      { zones: [], plants: [], plants_auto: false, weather: "none", moisture_sensors: [{ entity: "sensor.bed", name: "<i>Bed", levels }] },
      { extraStates: { "sensor.bed": { entity_id: "sensor.bed", state, attributes: { unit_of_measurement: "%", ...attributes }, last_updated: new Date(NOW).toISOString() } }, overrides: { "valve.potager": { state: "closed" } } },
    );
    return html().replace(/<style>[\s\S]*?<\/style>/g, "");
  };
  const word = (out) => /class="soil-row (\w+)[\s\S]*?chip-text">([^<]*)</.exec(out)?.slice(1).join(" ");
  for (const [v, expected] of [["0", "crit Dry"], ["21.9", "crit Dry"], ["22", "warn Medium"], ["27.9", "warn Medium"], ["28", "ok Moist"], ["95", "ok Moist"], ["unavailable", "idle Unavailable"]]) assert.equal(word(await shown(v, [22, 28])), expected, v);
  const doubt = await shown("18", [22, 28], { restored: true });
  assert.equal(word(doubt), "doubt To confirm");
  assert.match(doubt, /title="Value restored after a restart"/);
  assert.match(await shown("29", [22, 28]), /class="big ok/);
  assert.doesNotMatch(await shown("29", [22, 28]), /<i>/);
  for (const levels of [[28, 22], [22], ["a", 3], [null, 28], "22", undefined]) assert.match(await shown("18", levels), /class="gauge crit/, String(levels));
});
