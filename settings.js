(function exposeSettings(root, factory) {
  const settings = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = settings;
  }

  root.OiiaSettings = settings;
})(typeof globalThis !== "undefined" ? globalThis : this, function createSettingsModule() {
  "use strict";

  const SKIN_OPTIONS = Object.freeze([
    Object.freeze({ id: "classic", label: "Classic" }),
    Object.freeze({ id: "neon", label: "Neon" }),
    Object.freeze({ id: "mono", label: "Monochrome" }),
  ]);
  const SKIN_IDS = new Set(SKIN_OPTIONS.map((option) => option.id));
  const BASE_SETTING_KEYS = Object.freeze([
    "isByeCatEnabled",
    "isSoundEnabled",
    "isProModeEnabled",
    "volume",
    "overlaySize",
    "overlayPosition",
    "skinId",
    "respectReducedMotion",
  ]);
  const SETTINGS_KEYS = Object.freeze([...BASE_SETTING_KEYS, "siteProfiles"]);
  const DEFAULT_POSITION = Object.freeze({ right: 20, bottom: 20 });
  const DEFAULT_SETTINGS = Object.freeze({
    isByeCatEnabled: false,
    isSoundEnabled: false,
    isProModeEnabled: false,
    volume: 1,
    overlaySize: 1,
    overlayPosition: DEFAULT_POSITION,
    skinId: "classic",
    respectReducedMotion: true,
    siteProfiles: Object.freeze({}),
  });

  function hasOwn(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }

  function clampNumber(value, minimum, maximum, fallback) {
    const parsed = typeof value === "number" ? value : Number.parseFloat(value);

    if (!Number.isFinite(parsed)) {
      return fallback;
    }

    return Math.min(maximum, Math.max(minimum, parsed));
  }

  function normalizePosition(value, fallback = DEFAULT_POSITION) {
    if (!value || typeof value !== "object") {
      return { ...fallback };
    }

    return {
      right: Math.round(clampNumber(value.right, 0, 10000, fallback.right)),
      bottom: Math.round(clampNumber(value.bottom, 0, 10000, fallback.bottom)),
    };
  }

  function sanitizeBasePatch(value) {
    const candidate = value && typeof value === "object" ? value : {};
    const patch = {};

    for (const key of [
      "isByeCatEnabled",
      "isSoundEnabled",
      "isProModeEnabled",
      "respectReducedMotion",
    ]) {
      if (hasOwn(candidate, key) && typeof candidate[key] === "boolean") {
        patch[key] = candidate[key];
      }
    }

    if (hasOwn(candidate, "volume")) {
      const volume = clampNumber(candidate.volume, 0, 1, Number.NaN);
      if (Number.isFinite(volume)) {
        patch.volume = volume;
      }
    }

    if (hasOwn(candidate, "overlaySize")) {
      const overlaySize = clampNumber(candidate.overlaySize, 0.4, 1.6, Number.NaN);
      if (Number.isFinite(overlaySize)) {
        patch.overlaySize = overlaySize;
      }
    }

    if (hasOwn(candidate, "overlayPosition") && candidate.overlayPosition) {
      patch.overlayPosition = normalizePosition(candidate.overlayPosition);
    }

    if (hasOwn(candidate, "skinId") && SKIN_IDS.has(candidate.skinId)) {
      patch.skinId = candidate.skinId;
    }

    return patch;
  }

  function normalizeHostname(value) {
    if (typeof value !== "string") {
      return null;
    }

    const hostname = value.trim().toLowerCase().replace(/^\.+|\.+$/g, "");

    if (
      hostname.length === 0 ||
      hostname.length > 253 ||
      hostname === "__proto__" ||
      hostname === "constructor" ||
      hostname === "prototype"
    ) {
      return null;
    }

    return hostname;
  }

  function normalizeSiteProfiles(value) {
    const profiles = {};

    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return profiles;
    }

    for (const [rawHostname, rawProfile] of Object.entries(value).slice(0, 100)) {
      const hostname = normalizeHostname(rawHostname);
      if (!hostname) {
        continue;
      }

      const profile = sanitizeBasePatch(rawProfile);
      if (Object.keys(profile).length > 0) {
        profiles[hostname] = profile;
      }
    }

    return profiles;
  }

  function normalizeSettings(value) {
    const candidate = value && typeof value === "object" ? value : {};
    const normalized = { ...DEFAULT_SETTINGS, ...sanitizeBasePatch(candidate) };

    normalized.overlayPosition = normalizePosition(
      candidate.overlayPosition,
      DEFAULT_SETTINGS.overlayPosition,
    );
    normalized.siteProfiles = normalizeSiteProfiles(candidate.siteProfiles);
    return normalized;
  }

  function sanitizePatch(value) {
    const candidate = value && typeof value === "object" ? value : {};
    const patch = sanitizeBasePatch(candidate);

    if (hasOwn(candidate, "siteProfiles") && candidate.siteProfiles) {
      patch.siteProfiles = normalizeSiteProfiles(candidate.siteProfiles);
    }

    return patch;
  }

  function resolveSettings(value, rawHostname) {
    const settings = normalizeSettings(value);
    const hostname = normalizeHostname(rawHostname);
    const profile = hostname ? settings.siteProfiles[hostname] : null;

    if (!profile) {
      return settings;
    }

    return {
      ...settings,
      ...profile,
      overlayPosition: profile.overlayPosition
        ? normalizePosition(profile.overlayPosition)
        : settings.overlayPosition,
    };
  }

  function updateSiteProfile(value, rawHostname, patchOrNull) {
    const settings = normalizeSettings(value);
    const hostname = normalizeHostname(rawHostname);

    if (!hostname) {
      return settings.siteProfiles;
    }

    const profiles = { ...settings.siteProfiles };

    if (patchOrNull === null) {
      delete profiles[hostname];
      return profiles;
    }

    const nextProfile = sanitizeBasePatch({ ...profiles[hostname], ...patchOrNull });

    if (Object.keys(nextProfile).length === 0) {
      delete profiles[hostname];
    } else {
      profiles[hostname] = nextProfile;
    }

    return profiles;
  }

  function createSettingsStore(storageArea, changeEvent, getLastError = () => undefined) {
    if (!storageArea || typeof storageArea.get !== "function" || typeof storageArea.set !== "function") {
      throw new TypeError("A Chrome-compatible storage area is required.");
    }

    return Object.freeze({
      load() {
        return new Promise((resolve, reject) => {
          try {
            storageArea.get(SETTINGS_KEYS, (items) => {
              const runtimeError = getLastError();

              if (runtimeError) {
                reject(new Error(runtimeError.message || "Could not load synchronized settings."));
                return;
              }

              resolve(normalizeSettings(items));
            });
          } catch (error) {
            reject(error);
          }
        });
      },

      save(value) {
        const patch = sanitizePatch(value);

        if (Object.keys(patch).length === 0) {
          return Promise.resolve();
        }

        return new Promise((resolve, reject) => {
          try {
            storageArea.set(patch, () => {
              const runtimeError = getLastError();

              if (runtimeError) {
                reject(new Error(runtimeError.message || "Could not save synchronized settings."));
                return;
              }

              resolve();
            });
          } catch (error) {
            reject(error);
          }
        });
      },

      subscribe(listener) {
        if (!changeEvent || typeof changeEvent.addListener !== "function") {
          return function unsubscribeNoop() {};
        }

        const onChanged = (changes, areaName) => {
          if (areaName !== "sync") {
            return;
          }

          const patch = {};

          for (const key of SETTINGS_KEYS) {
            if (!hasOwn(changes, key)) {
              continue;
            }

            if (changes[key].newValue === undefined) {
              patch[key] = DEFAULT_SETTINGS[key];
              continue;
            }

            Object.assign(patch, sanitizePatch({ [key]: changes[key].newValue }));
          }

          if (Object.keys(patch).length > 0) {
            listener(patch);
          }
        };

        changeEvent.addListener(onChanged);

        return function unsubscribe() {
          if (typeof changeEvent.removeListener === "function") {
            changeEvent.removeListener(onChanged);
          }
        };
      },
    });
  }

  return Object.freeze({
    BASE_SETTING_KEYS,
    DEFAULT_SETTINGS,
    SETTINGS_KEYS,
    SKIN_OPTIONS,
    createSettingsStore,
    normalizeHostname,
    normalizeSettings,
    resolveSettings,
    sanitizePatch,
    updateSiteProfile,
  });
});
