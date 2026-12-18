"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const contentScript = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

test("applies a Settings change to an already-open tab", async () => {
  let settingsListener;
  const appliedSettings = [];
  const eventListeners = new Map();
  const documentListeners = new Map();
  const player = {
    applySettings(settings) {
      appliedSettings.push(settings);
    },
    destroy() {},
    handleScroll() {},
    setSuspended() {},
    unlockSound() {},
  };
  const store = {
    load: () => Promise.resolve({
      isByeCatEnabled: false,
      isSoundEnabled: false,
      isProModeEnabled: false,
      volume: 1,
      siteProfiles: {},
    }),
    save: () => Promise.resolve(),
    subscribe(listener) {
      settingsListener = listener;
      return function unsubscribe() {};
    },
  };
  const windowRef = {
    addEventListener(name, listener) {
      eventListeners.set(name, listener);
    },
    removeEventListener() {},
    matchMedia() {
      return {
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      };
    },
  };
  const settingsModule = {
    DEFAULT_SETTINGS: {
      isByeCatEnabled: false,
      isSoundEnabled: false,
      isProModeEnabled: false,
      volume: 1,
      siteProfiles: {},
    },
    createSettingsStore: () => store,
    normalizeHostname: (hostname) => hostname,
    normalizeSettings: (settings) => ({ ...settings }),
    resolveSettings: (settings) => settings,
    updateSiteProfile: (settings) => settings.siteProfiles,
  };

  const documentRef = {
    hidden: false,
    addEventListener(name, listener) {
      documentListeners.set(name, listener);
    },
    removeEventListener() {},
  };

  const context = {
    console,
    document: documentRef,
    location: { hostname: "example.com" },
    window: windowRef,
    chrome: {
      runtime: { getURL: (value) => value },
      storage: { sync: {}, onChanged: {} },
    },
    OiiaSettings: settingsModule,
    OiiaCatPlayer: { createCatPlayer: () => player },
  };
  context.globalThis = context;

  vm.runInNewContext(contentScript, context);
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(appliedSettings.length, 1);
  assert.ok(eventListeners.has("scroll"));

  settingsListener({ isProModeEnabled: true, volume: 0.2 });
  assert.deepEqual(appliedSettings[1], {
    isByeCatEnabled: false,
    isSoundEnabled: false,
    isProModeEnabled: true,
    volume: 0.2,
    siteProfiles: {},
  });
});
