(function exposeCatPlayer(root, factory) {
  const catPlayer = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = catPlayer;
  }

  root.OiiaCatPlayer = catPlayer;
})(typeof globalThis !== "undefined" ? globalThis : this, function createCatPlayerModule() {
  "use strict";

  const RESOURCE_PATHS = Object.freeze({
    idleImage: "images/shibal.gif",
    normalVideo: "images/oiia.webm",
    proVideo: "images/fastoiia.webm",
    normalAudio: "sounds/oiia.mp3",
    proAudio: "sounds/fastoiia.mp3",
  });
  const SKIN_FILTERS = Object.freeze({
    classic: "none",
    neon: "saturate(1.8) contrast(1.12) hue-rotate(18deg) drop-shadow(0 0 12px #ff5e5b)",
    mono: "grayscale(1) contrast(1.2)",
  });
  const DEFAULT_PLAYBACK_SETTINGS = Object.freeze({
    isByeCatEnabled: false,
    isSoundEnabled: false,
    isProModeEnabled: false,
    volume: 1,
    overlaySize: 1,
    overlayPosition: Object.freeze({ right: 20, bottom: 20 }),
    skinId: "classic",
  });

  function createElement(documentRef, tagName, role) {
    const element = documentRef.createElement(tagName);
    element.setAttribute("data-oiia-role", role);
    return element;
  }

  function createCatPlayer(options) {
    const {
      document: documentRef,
      getResourceUrl,
      schedule = setTimeout,
      cancel = clearTimeout,
      scrollDelay = 70,
      logger = console,
      interactionTarget = documentRef && documentRef.defaultView,
      onPositionChange = () => {},
    } = options || {};

    if (!documentRef || !documentRef.documentElement || typeof documentRef.createElement !== "function") {
      throw new TypeError("A document with a documentElement is required.");
    }

    if (typeof getResourceUrl !== "function") {
      throw new TypeError("getResourceUrl must be a function.");
    }

    const urls = Object.fromEntries(
      Object.entries(RESOURCE_PATHS).map(([key, path]) => [key, getResourceUrl(path)]),
    );

    const host = createElement(documentRef, "div", "host");
    host.style.all = "initial";
    host.style.position = "fixed";
    host.style.zIndex = "2147483647";
    host.style.pointerEvents = "none";

    const shadowRoot = host.attachShadow({ mode: "closed" });
    const style = documentRef.createElement("style");
    style.textContent = [
      ":host { contain: layout style; }",
      "[data-oiia-role='stage'] { position: relative; pointer-events: auto; }",
      "video, img { display: block; height: auto; pointer-events: none; background: transparent; transition: width 120ms ease; }",
      "audio { display: none; }",
      "[data-oiia-role='toolbar'] { position: absolute; top: -34px; right: 0; display: flex; gap: 6px; pointer-events: none; font: 12px/1 system-ui, sans-serif; }",
      "button { border: 0; border-radius: 999px; padding: 7px 10px; pointer-events: auto; color: #fff; background: rgba(30, 30, 30, .88); box-shadow: 0 2px 8px rgba(0, 0, 0, .28); cursor: pointer; font: inherit; white-space: nowrap; }",
      "[data-oiia-role='drag-handle'] { opacity: 0; transform: translateY(4px); pointer-events: none; cursor: grab; touch-action: none; transition: opacity 120ms ease, transform 120ms ease; }",
      "[data-oiia-role='stage']:hover [data-oiia-role='drag-handle'], [data-oiia-role='drag-handle']:focus-visible { opacity: 1; transform: translateY(0); pointer-events: auto; }",
      "[data-oiia-role='drag-handle']:active { cursor: grabbing; }",
    ].join("\n");

    const stage = createElement(documentRef, "div", "stage");
    const normalVideo = createElement(documentRef, "video", "normal-video");
    normalVideo.src = urls.normalVideo;
    normalVideo.muted = true;
    normalVideo.loop = true;
    normalVideo.preload = "auto";
    normalVideo.playsInline = true;
    normalVideo.playbackRate = 1;

    const proVideo = createElement(documentRef, "video", "pro-video");
    proVideo.src = urls.proVideo;
    proVideo.muted = true;
    proVideo.loop = true;
    proVideo.preload = "auto";
    proVideo.playsInline = true;
    proVideo.playbackRate = 2;

    const idleImage = createElement(documentRef, "img", "idle-image");
    idleImage.src = urls.idleImage;
    idleImage.alt = "";

    const normalAudio = createElement(documentRef, "audio", "normal-audio");
    normalAudio.src = urls.normalAudio;
    normalAudio.loop = true;
    normalAudio.preload = "auto";

    const proAudio = createElement(documentRef, "audio", "pro-audio");
    proAudio.src = urls.proAudio;
    proAudio.loop = true;
    proAudio.preload = "auto";

    const toolbar = createElement(documentRef, "div", "toolbar");
    const soundUnlock = createElement(documentRef, "button", "sound-unlock");
    soundUnlock.type = "button";
    soundUnlock.textContent = "🔊 Enable sound";
    soundUnlock.title = "Allow Oiia Cat sound on this page";

    const dragHandle = createElement(documentRef, "button", "drag-handle");
    dragHandle.type = "button";
    dragHandle.textContent = "↕ Move";
    dragHandle.title = "Drag Oiia Cat";

    stage.appendChild(normalVideo);
    stage.appendChild(proVideo);
    stage.appendChild(idleImage);
    toolbar.appendChild(soundUnlock);
    toolbar.appendChild(dragHandle);
    stage.appendChild(toolbar);
    shadowRoot.appendChild(style);
    shadowRoot.appendChild(stage);
    shadowRoot.appendChild(normalAudio);
    shadowRoot.appendChild(proAudio);
    documentRef.documentElement.appendChild(host);

    let settings = {
      ...DEFAULT_PLAYBACK_SETTINGS,
      overlayPosition: { ...DEFAULT_PLAYBACK_SETTINGS.overlayPosition },
    };
    let phase = "idle";
    let scrollTimeoutId = null;
    let destroyed = false;
    let suspended = false;
    let soundUnlockedForPage = false;
    let dragState = null;

    function stopMedia(media) {
      media.pause();
      media.currentTime = 0;
    }

    function stopAudio() {
      stopMedia(normalAudio);
      stopMedia(proAudio);
    }

    function stopVideos() {
      stopMedia(normalVideo);
      stopMedia(proVideo);
    }

    function selectVideo() {
      return settings.isProModeEnabled ? proVideo : normalVideo;
    }

    function selectAudio() {
      return settings.isProModeEnabled ? proAudio : normalAudio;
    }

    function updateSoundControl() {
      const shouldPrompt =
        settings.isSoundEnabled &&
        !settings.isByeCatEnabled &&
        !soundUnlockedForPage &&
        !suspended;
      soundUnlock.style.display = shouldPrompt ? "block" : "none";
    }

    function safePlay(media, label, onBlocked) {
      let playResult;

      try {
        playResult = media.play();
      } catch (error) {
        if (typeof onBlocked === "function") {
          onBlocked(error);
        }
        logger.warn(`${label} play failed:`, error);
        return;
      }

      if (playResult && typeof playResult.catch === "function") {
        playResult.catch((error) => {
          if (typeof onBlocked === "function") {
            onBlocked(error);
          }
          logger.warn(`${label} play failed:`, error);
        });
      }
    }

    function clearScrollTimeout() {
      if (scrollTimeoutId !== null) {
        cancel(scrollTimeoutId);
        scrollTimeoutId = null;
      }
    }

    function applyPosition() {
      host.style.right = `${settings.overlayPosition.right}px`;
      host.style.bottom = `${settings.overlayPosition.bottom}px`;
    }

    function applyAppearance() {
      const width = `${Math.round(500 * settings.overlaySize)}px`;
      const filter = SKIN_FILTERS[settings.skinId] || SKIN_FILTERS.classic;
      normalVideo.style.width = `min(${width}, 72vw)`;
      proVideo.style.width = `min(${width}, 72vw)`;
      idleImage.style.width = `min(${width}, 72vw)`;
      normalVideo.style.filter = filter;
      proVideo.style.filter = filter;
      idleImage.style.filter = filter;
      applyPosition();
    }

    function render(options) {
      const restartVideo = Boolean(options && options.restartVideo);
      const restartAudio = Boolean(options && options.restartAudio);
      const isHidden = settings.isByeCatEnabled;

      host.hidden = isHidden;
      host.style.display = isHidden ? "none" : "block";
      updateSoundControl();

      if (isHidden) {
        normalVideo.style.display = "none";
        proVideo.style.display = "none";
        idleImage.style.display = "none";
        stopVideos();
        stopAudio();
        return;
      }

      if (phase === "scrolling" && !suspended) {
        const activeVideo = selectVideo();
        const inactiveVideo = activeVideo === normalVideo ? proVideo : normalVideo;
        activeVideo.style.display = "block";
        inactiveVideo.style.display = "none";
        idleImage.style.display = "none";
        stopMedia(inactiveVideo);

        if (restartVideo) {
          activeVideo.currentTime = 0;
        }

        safePlay(activeVideo, "Spin video");

        if (settings.isSoundEnabled && soundUnlockedForPage) {
          const activeAudio = selectAudio();
          const inactiveAudio = activeAudio === normalAudio ? proAudio : normalAudio;
          stopMedia(inactiveAudio);

          if (restartAudio) {
            activeAudio.currentTime = 0;
          }

          safePlay(activeAudio, "Spin audio", () => {
            soundUnlockedForPage = false;
            stopAudio();
            updateSoundControl();
          });
        } else {
          stopAudio();
        }

        return;
      }

      normalVideo.style.display = "none";
      proVideo.style.display = "none";
      idleImage.style.display = "block";
      stopVideos();
      stopAudio();
    }

    function applySettings(nextSettings) {
      if (destroyed) {
        return;
      }

      const previousSettings = settings;
      settings = {
        ...settings,
        ...nextSettings,
        overlayPosition: nextSettings.overlayPosition
          ? { ...nextSettings.overlayPosition }
          : settings.overlayPosition,
      };

      normalAudio.volume = settings.volume;
      proAudio.volume = settings.volume;
      applyAppearance();

      const modeChanged = previousSettings.isProModeEnabled !== settings.isProModeEnabled;
      const soundChanged = previousSettings.isSoundEnabled !== settings.isSoundEnabled;
      const visibilityChanged = previousSettings.isByeCatEnabled !== settings.isByeCatEnabled;
      const soundStarted = !previousSettings.isSoundEnabled && settings.isSoundEnabled;

      if (settings.isByeCatEnabled) {
        phase = "idle";
        clearScrollTimeout();
      }

      if (modeChanged) {
        stopVideos();
        stopAudio();
      }

      if (modeChanged || soundChanged || visibilityChanged) {
        render({
          restartVideo: modeChanged,
          restartAudio: modeChanged || soundStarted,
        });
      } else {
        updateSoundControl();
      }
    }

    function unlockSound() {
      if (destroyed || soundUnlockedForPage) {
        return;
      }

      soundUnlockedForPage = true;
      updateSoundControl();

      if (phase === "scrolling" && settings.isSoundEnabled && !suspended) {
        render({ restartAudio: true });
      }
    }

    function handleScroll() {
      if (destroyed || settings.isByeCatEnabled || suspended) {
        return;
      }

      const wasScrolling = phase === "scrolling";
      phase = "scrolling";

      if (!wasScrolling) {
        render({ restartVideo: true, restartAudio: true });
      }

      clearScrollTimeout();
      scrollTimeoutId = schedule(() => {
        scrollTimeoutId = null;
        phase = "idle";
        render();
      }, scrollDelay);
    }

    function setSuspended(nextSuspended) {
      const normalized = Boolean(nextSuspended);
      if (destroyed || suspended === normalized) {
        return;
      }

      suspended = normalized;
      phase = "idle";
      clearScrollTimeout();
      render();
    }

    function clampPosition(position) {
      const viewportWidth = documentRef.documentElement.clientWidth || 1920;
      const viewportHeight = documentRef.documentElement.clientHeight || 1080;

      return {
        right: Math.round(Math.min(Math.max(0, position.right), Math.max(0, viewportWidth - 48))),
        bottom: Math.round(
          Math.min(Math.max(0, position.bottom), Math.max(0, viewportHeight - 48)),
        ),
      };
    }

    function stopDragging() {
      if (!dragState || !interactionTarget) {
        return;
      }

      interactionTarget.removeEventListener("pointermove", onPointerMove);
      interactionTarget.removeEventListener("pointerup", onPointerUp);
      interactionTarget.removeEventListener("pointercancel", onPointerUp);
      dragState = null;
    }

    function onPointerMove(event) {
      if (!dragState || event.pointerId !== dragState.pointerId) {
        return;
      }

      settings.overlayPosition = clampPosition({
        right: dragState.right - (event.clientX - dragState.clientX),
        bottom: dragState.bottom - (event.clientY - dragState.clientY),
      });
      applyPosition();
    }

    function onPointerUp(event) {
      if (!dragState || event.pointerId !== dragState.pointerId) {
        return;
      }

      const finalPosition = { ...settings.overlayPosition };
      stopDragging();
      onPositionChange(finalPosition);
    }

    function onPointerDown(event) {
      if (destroyed || !interactionTarget || (event.button !== undefined && event.button !== 0)) {
        return;
      }

      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }

      dragState = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        right: settings.overlayPosition.right,
        bottom: settings.overlayPosition.bottom,
      };
      interactionTarget.addEventListener("pointermove", onPointerMove);
      interactionTarget.addEventListener("pointerup", onPointerUp);
      interactionTarget.addEventListener("pointercancel", onPointerUp);
    }

    function destroy() {
      if (destroyed) {
        return;
      }

      destroyed = true;
      clearScrollTimeout();
      stopDragging();
      stopVideos();
      stopAudio();
      host.remove();
    }

    soundUnlock.addEventListener("click", (event) => {
      if (typeof event.stopPropagation === "function") {
        event.stopPropagation();
      }
      unlockSound();
    });
    dragHandle.addEventListener("pointerdown", onPointerDown);

    applyAppearance();
    render();

    return Object.freeze({
      applySettings,
      destroy,
      handleScroll,
      setSuspended,
      unlockSound,
    });
  }

  return Object.freeze({ createCatPlayer, RESOURCE_PATHS, SKIN_FILTERS });
});
