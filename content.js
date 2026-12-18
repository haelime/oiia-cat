(function startContentScript() {
  "use strict";

  const settingsModule = globalThis.OiiaSettings;
  const catPlayerModule = globalThis.OiiaCatPlayer;

  if (!settingsModule || !catPlayerModule) {
    console.error("Oiia Cat failed to load its required modules.");
    return;
  }

  const store = settingsModule.createSettingsStore(
    chrome.storage.sync,
    chrome.storage.onChanged,
    () => chrome.runtime.lastError,
  );
  const hostname = settingsModule.normalizeHostname(globalThis.location && location.hostname);
  const reducedMotionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let currentSettings = settingsModule.DEFAULT_SETTINGS;
  let pendingSettings = {};
  let player = null;
  let disposed = false;

  function getEffectiveSettings() {
    return settingsModule.resolveSettings(currentSettings, hostname);
  }

  function syncPlayer() {
    if (!player) {
      return;
    }

    const effectiveSettings = getEffectiveSettings();
    player.applySettings(effectiveSettings);
    player.setSuspended(
      document.hidden ||
        (effectiveSettings.respectReducedMotion && Boolean(reducedMotionQuery?.matches)),
    );
  }

  function savePosition(position) {
    const hasSiteProfile = hostname && currentSettings.siteProfiles[hostname];
    const patch = hasSiteProfile
      ? {
          siteProfiles: settingsModule.updateSiteProfile(currentSettings, hostname, {
            overlayPosition: position,
          }),
        }
      : { overlayPosition: position };

    store.save(patch).catch((error) => {
      console.error("Oiia Cat could not save its position:", error);
    });
  }

  const unsubscribe = store.subscribe((patch) => {
    pendingSettings = { ...pendingSettings, ...patch };
    currentSettings = settingsModule.normalizeSettings({ ...currentSettings, ...patch });
    syncPlayer();
  });

  function onScroll() {
    player?.handleScroll();
  }

  function onPageGesture() {
    player?.unlockSound();
  }

  function onEnvironmentChange() {
    syncPlayer();
  }

  function dispose() {
    if (disposed) {
      return;
    }

    disposed = true;
    unsubscribe();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("pointerdown", onPageGesture, true);
    window.removeEventListener("pagehide", dispose);
    document.removeEventListener("visibilitychange", onEnvironmentChange);
    reducedMotionQuery?.removeEventListener?.("change", onEnvironmentChange);

    if (player) {
      player.destroy();
      player = null;
    }
  }

  store
    .load()
    .then((storedSettings) => {
      if (disposed) {
        return;
      }

      currentSettings = settingsModule.normalizeSettings({ ...storedSettings, ...pendingSettings });
      pendingSettings = {};
      player = catPlayerModule.createCatPlayer({
        document,
        getResourceUrl: (path) => chrome.runtime.getURL(path),
        onPositionChange: savePosition,
      });
      syncPlayer();

      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("pointerdown", onPageGesture, { capture: true, passive: true });
      window.addEventListener("pagehide", dispose, { once: true });
      document.addEventListener("visibilitychange", onEnvironmentChange);
      reducedMotionQuery?.addEventListener?.("change", onEnvironmentChange);
    })
    .catch((error) => {
      unsubscribe();
      console.error("Oiia Cat could not load settings:", error);
    });
})();
