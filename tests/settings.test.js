"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  DEFAULT_SETTINGS,
  SETTINGS_KEYS,
  createSettingsStore,
  normalizeSettings,
  resolveSettings,
  sanitizePatch,
  updateSiteProfile,
} = require("../settings.js");

function createChangeEvent() {
  const listeners = new Set();

  return {
    addListener(listener) {
      listeners.add(listener);
    },
    removeListener(listener) {
      listeners.delete(listener);
    },
    emit(changes, areaName = "sync") {
      for (const listener of listeners) {
        listener(changes, areaName);
      }
    },
    get size() {
      return listeners.size;
    },
  };
}

function createStorageArea(initialValues = {}) {
  const values = { ...initialValues };

  return {
    values,
    get(keys, callback) {
      assert.deepEqual(keys, SETTINGS_KEYS);
      callback({ ...values });
    },
    set(patch, callback) {
      Object.assign(values, patch);
      callback();
    },
  };
}

test("normalizes missing and corrupt settings at the Settings interface", () => {
  assert.deepEqual(normalizeSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(
    normalizeSettings({
      isByeCatEnabled: true,
      isSoundEnabled: "yes",
      isProModeEnabled: false,
      volume: "2.5",
    }),
    {
      ...DEFAULT_SETTINGS,
      isByeCatEnabled: true,
      volume: 1,
      overlayPosition: { right: 20, bottom: 20 },
      siteProfiles: {},
    },
  );

  assert.deepEqual(sanitizePatch({ volume: -1, unknown: true }), { volume: 0 });
  assert.deepEqual(sanitizePatch({ volume: "not-a-number" }), {});
});

test("loads defaults and saves only supported Settings values", async () => {
  const storageArea = createStorageArea({ isSoundEnabled: true, volume: "0.4" });
  const store = createSettingsStore(storageArea, createChangeEvent());

  assert.deepEqual(await store.load(), {
    ...DEFAULT_SETTINGS,
    isSoundEnabled: true,
    volume: 0.4,
    overlayPosition: { right: 20, bottom: 20 },
    siteProfiles: {},
  });

  await store.save({ isProModeEnabled: true, volume: 4, unknown: "ignored" });
  assert.equal(storageArea.values.isProModeEnabled, true);
  assert.equal(storageArea.values.volume, 1);
  assert.equal(Object.hasOwn(storageArea.values, "unknown"), false);
});

test("resolves and updates an isolated Settings profile for one site", () => {
  const siteProfiles = updateSiteProfile(DEFAULT_SETTINGS, "Example.COM", {
    isSoundEnabled: true,
    overlaySize: 1.4,
    skinId: "neon",
  });
  const settings = normalizeSettings({
    volume: 0.5,
    siteProfiles,
  });

  assert.deepEqual(resolveSettings(settings, "example.com"), {
    ...settings,
    isSoundEnabled: true,
    overlaySize: 1.4,
    skinId: "neon",
  });
  assert.equal(resolveSettings(settings, "other.example").isSoundEnabled, false);

  assert.deepEqual(updateSiteProfile(settings, "example.com", null), {});
  assert.deepEqual(
    sanitizePatch({
      overlaySize: 99,
      overlayPosition: { right: -20, bottom: 32.4 },
      skinId: "unknown",
    }),
    {
      overlaySize: 1.6,
      overlayPosition: { right: 0, bottom: 32 },
    },
  );
});

test("publishes sync changes and restores defaults when a key is removed", () => {
  const changeEvent = createChangeEvent();
  const store = createSettingsStore(createStorageArea(), changeEvent);
  const patches = [];
  const unsubscribe = store.subscribe((patch) => patches.push(patch));

  changeEvent.emit({ volume: { newValue: 0.25 } }, "local");
  changeEvent.emit({
    isByeCatEnabled: { newValue: true },
    volume: { newValue: undefined },
    unsupported: { newValue: true },
  });

  assert.deepEqual(patches, [{ isByeCatEnabled: true, volume: DEFAULT_SETTINGS.volume }]);
  assert.equal(changeEvent.size, 1);

  unsubscribe();
  assert.equal(changeEvent.size, 0);
});

test("rejects when Chrome reports a synchronized storage error", async () => {
  const runtimeError = { message: "Storage quota exceeded." };
  const store = createSettingsStore(
    createStorageArea(),
    createChangeEvent(),
    () => runtimeError,
  );

  await assert.rejects(store.load(), /Storage quota exceeded/);
  await assert.rejects(store.save({ volume: 0.5 }), /Storage quota exceeded/);
});
