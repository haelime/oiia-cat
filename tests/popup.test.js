"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const realSettings = require("../settings.js");

const popupScript = fs.readFileSync(path.join(__dirname, "..", "popup.js"), "utf8");

class FakeControl {
  constructor() {
    this.attributes = {};
    this.checked = false;
    this.children = [];
    this.disabled = true;
    this.hidden = false;
    this.listeners = new Map();
    this.textContent = "";
    this.value = "";
  }

  addEventListener(name, listener) {
    this.listeners.set(name, listener);
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  dispatch(name) {
    this.listeners.get(name)?.();
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

test("renders global settings, creates a site profile, and persists scoped changes", async () => {
  const ids = [
    "byeCat",
    "enableSound",
    "proMode",
    "respectReducedMotion",
    "skinSelect",
    "sizeSlider",
    "volumeSlider",
    "sizeValue",
    "volumeValue",
    "siteSection",
    "siteHostname",
    "useSiteProfile",
    "scopeLabel",
    "settingsFieldset",
    "resetPosition",
    "status",
  ];
  const controls = Object.fromEntries(ids.map((id) => [id, new FakeControl()]));
  const documentListeners = new Map();
  const savedPatches = [];
  const initialSettings = realSettings.normalizeSettings({
    isByeCatEnabled: true,
    isProModeEnabled: true,
    volume: 0.6,
  });
  const store = {
    load: () => Promise.resolve(initialSettings),
    save(patch) {
      savedPatches.push(patch);
      return Promise.resolve();
    },
    subscribe() {
      return function unsubscribe() {};
    },
  };
  const context = {
    URL,
    console,
    chrome: {
      runtime: { lastError: null },
      storage: { sync: {}, onChanged: {} },
      tabs: {
        query(_query, callback) {
          callback([{ url: "https://Example.COM/article" }]);
        },
      },
    },
    document: {
      addEventListener(name, listener) {
        documentListeners.set(name, listener);
      },
      createElement() {
        return new FakeControl();
      },
      getElementById(id) {
        return controls[id];
      },
    },
    window: { addEventListener() {} },
    OiiaSettings: { ...realSettings, createSettingsStore: () => store },
  };
  context.globalThis = context;

  vm.runInNewContext(popupScript, context);
  documentListeners.get("DOMContentLoaded")();
  await flushPromises();

  assert.equal(controls.siteSection.hidden, false);
  assert.equal(controls.siteHostname.textContent, "example.com");
  assert.equal(controls.scopeLabel.textContent, "Global settings");
  assert.equal(controls.byeCat.checked, true);
  assert.equal(controls.proMode.checked, true);
  assert.equal(controls.volumeSlider.value, "0.6");
  assert.equal(controls.volumeSlider.attributes["aria-valuetext"], "60%");
  assert.deepEqual(
    controls.skinSelect.children.map((option) => option.value),
    ["classic", "neon", "mono"],
  );

  controls.useSiteProfile.checked = true;
  controls.useSiteProfile.dispatch("change");
  assert.ok(savedPatches[0].siteProfiles["example.com"]);
  assert.equal(controls.scopeLabel.textContent, "Settings for example.com");

  controls.enableSound.checked = true;
  controls.enableSound.dispatch("change");
  assert.deepEqual(Object.keys(savedPatches[1]), ["siteProfiles"]);
  assert.equal(savedPatches[1].siteProfiles["example.com"].isSoundEnabled, true);

  controls.sizeSlider.value = "1.25";
  controls.sizeSlider.dispatch("input");
  assert.equal(controls.sizeValue.textContent, "125%");
  assert.equal(savedPatches.length, 2);

  controls.sizeSlider.dispatch("change");
  assert.equal(savedPatches[2].siteProfiles["example.com"].overlaySize, 1.25);

  controls.resetPosition.dispatch("click");
  assert.deepEqual(savedPatches[3].siteProfiles["example.com"].overlayPosition, {
    right: 20,
    bottom: 20,
  });
});
