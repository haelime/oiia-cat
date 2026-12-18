(function startPopup() {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    const settingsModule = globalThis.OiiaSettings;

    if (!settingsModule) {
      console.error("Oiia Cat settings module is unavailable.");
      return;
    }

    const controls = {
      isByeCatEnabled: document.getElementById("byeCat"),
      isSoundEnabled: document.getElementById("enableSound"),
      isProModeEnabled: document.getElementById("proMode"),
      respectReducedMotion: document.getElementById("respectReducedMotion"),
      skinId: document.getElementById("skinSelect"),
      overlaySize: document.getElementById("sizeSlider"),
      volume: document.getElementById("volumeSlider"),
    };
    const sizeValue = document.getElementById("sizeValue");
    const volumeValue = document.getElementById("volumeValue");
    const siteSection = document.getElementById("siteSection");
    const siteHostname = document.getElementById("siteHostname");
    const useSiteProfile = document.getElementById("useSiteProfile");
    const scopeLabel = document.getElementById("scopeLabel");
    const settingsFieldset = document.getElementById("settingsFieldset");
    const resetPosition = document.getElementById("resetPosition");
    const status = document.getElementById("status");
    const store = settingsModule.createSettingsStore(
      chrome.storage.sync,
      chrome.storage.onChanged,
      () => chrome.runtime.lastError,
    );
    let currentSettings = settingsModule.DEFAULT_SETTINGS;
    let hostname = null;

    for (const skin of settingsModule.SKIN_OPTIONS) {
      const option = document.createElement("option");
      option.value = skin.id;
      option.textContent = skin.label;
      controls.skinId.appendChild(option);
    }

    function getActiveHostname() {
      if (!chrome.tabs || typeof chrome.tabs.query !== "function") {
        return Promise.resolve(null);
      }

      return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (chrome.runtime.lastError || !tabs[0]?.url) {
            resolve(null);
            return;
          }

          try {
            const url = new URL(tabs[0].url);
            resolve(
              url.protocol === "http:" || url.protocol === "https:"
                ? settingsModule.normalizeHostname(url.hostname)
                : null,
            );
          } catch {
            resolve(null);
          }
        });
      });
    }

    function hasSiteProfile() {
      return Boolean(hostname && currentSettings.siteProfiles[hostname]);
    }

    function getVisibleSettings() {
      return hasSiteProfile()
        ? settingsModule.resolveSettings(currentSettings, hostname)
        : currentSettings;
    }

    function updateRangeLabels(settings) {
      sizeValue.textContent = `${Math.round(settings.overlaySize * 100)}%`;
      volumeValue.textContent = `${Math.round(settings.volume * 100)}%`;
      controls.overlaySize.setAttribute("aria-valuetext", sizeValue.textContent);
      controls.volume.setAttribute("aria-valuetext", volumeValue.textContent);
    }

    function render() {
      const settings = getVisibleSettings();

      controls.isByeCatEnabled.checked = settings.isByeCatEnabled;
      controls.isSoundEnabled.checked = settings.isSoundEnabled;
      controls.isProModeEnabled.checked = settings.isProModeEnabled;
      controls.respectReducedMotion.checked = settings.respectReducedMotion;
      controls.skinId.value = settings.skinId;
      controls.overlaySize.value = String(settings.overlaySize);
      controls.volume.value = String(settings.volume);
      updateRangeLabels(settings);

      siteSection.hidden = !hostname;
      siteHostname.textContent = hostname || "";
      useSiteProfile.checked = hasSiteProfile();
      scopeLabel.textContent = hasSiteProfile() ? `Settings for ${hostname}` : "Global settings";
      settingsFieldset.disabled = false;
    }

    function reportSaveError(error) {
      status.textContent = "Could not save this setting.";
      console.error("Oiia Cat could not save settings:", error);
    }

    function persist(patch) {
      status.textContent = "";
      return store.save(patch).catch(reportSaveError);
    }

    function saveSetting(key, value) {
      let patch;

      if (hasSiteProfile()) {
        const siteProfiles = settingsModule.updateSiteProfile(currentSettings, hostname, {
          [key]: value,
        });
        patch = { siteProfiles };
      } else {
        patch = { [key]: value };
      }

      currentSettings = settingsModule.normalizeSettings({ ...currentSettings, ...patch });
      render();
      persist(patch);
    }

    Promise.all([store.load(), getActiveHostname()])
      .then(([storedSettings, activeHostname]) => {
        currentSettings = storedSettings;
        hostname = activeHostname;
        render();
      })
      .catch((error) => {
        settingsFieldset.disabled = false;
        status.textContent = "Could not load settings.";
        console.error("Oiia Cat could not load settings:", error);
      });

    const unsubscribe = store.subscribe((patch) => {
      currentSettings = settingsModule.normalizeSettings({ ...currentSettings, ...patch });
      render();
    });
    window.addEventListener("unload", unsubscribe, { once: true });

    useSiteProfile.addEventListener("change", () => {
      if (!hostname) {
        return;
      }

      const siteProfiles = useSiteProfile.checked
        ? settingsModule.updateSiteProfile(currentSettings, hostname, getVisibleSettings())
        : settingsModule.updateSiteProfile(currentSettings, hostname, null);
      currentSettings = settingsModule.normalizeSettings({ ...currentSettings, siteProfiles });
      render();
      persist({ siteProfiles });
    });

    for (const key of [
      "isByeCatEnabled",
      "isSoundEnabled",
      "isProModeEnabled",
      "respectReducedMotion",
    ]) {
      controls[key].addEventListener("change", () => saveSetting(key, controls[key].checked));
    }

    controls.skinId.addEventListener("change", () => saveSetting("skinId", controls.skinId.value));

    controls.overlaySize.addEventListener("input", () => {
      const value = Number.parseFloat(controls.overlaySize.value);
      sizeValue.textContent = `${Math.round(value * 100)}%`;
      controls.overlaySize.setAttribute("aria-valuetext", sizeValue.textContent);
    });
    controls.overlaySize.addEventListener("change", () => {
      saveSetting("overlaySize", Number.parseFloat(controls.overlaySize.value));
    });

    controls.volume.addEventListener("input", () => {
      const value = Number.parseFloat(controls.volume.value);
      volumeValue.textContent = `${Math.round(value * 100)}%`;
      controls.volume.setAttribute("aria-valuetext", volumeValue.textContent);
    });
    controls.volume.addEventListener("change", () => {
      saveSetting("volume", Number.parseFloat(controls.volume.value));
    });

    resetPosition.addEventListener("click", () => {
      saveSetting("overlayPosition", { right: 20, bottom: 20 });
    });
  });
})();
