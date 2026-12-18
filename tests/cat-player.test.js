"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createCatPlayer } = require("../cat-player.js");

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.attributes = {};
    this.children = [];
    this.listeners = new Map();
    this.style = {};
    this.parent = null;
    this.closedShadowRoot = null;
    this.currentTime = 0;
    this.loadCalls = 0;
    this.pauseCalls = 0;
    this.playCalls = 0;
    this.volume = 1;
  }

  setAttribute(name, value) {
    this.attributes[name] = value;
  }

  addEventListener(name, listener) {
    this.listeners.set(name, listener);
  }

  removeEventListener(name, listener) {
    if (this.listeners.get(name) === listener) {
      this.listeners.delete(name);
    }
  }

  dispatch(name, event = {}) {
    const listener = this.listeners.get(name);
    if (listener) {
      listener(event);
    }
  }

  appendChild(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }

  attachShadow() {
    this.closedShadowRoot = new FakeElement("shadow-root");
    return this.closedShadowRoot;
  }

  load() {
    this.loadCalls += 1;
  }

  pause() {
    this.pauseCalls += 1;
  }

  play() {
    this.playCalls += 1;
    return Promise.resolve();
  }

  remove() {
    if (!this.parent) {
      return;
    }

    this.parent.children = this.parent.children.filter((child) => child !== this);
    this.parent = null;
  }
}

class FakeDocument {
  constructor() {
    this.documentElement = new FakeElement("html");
    this.documentElement.clientWidth = 1280;
    this.documentElement.clientHeight = 720;
    this.defaultView = new FakeElement("window");
  }

  createElement(tagName) {
    return new FakeElement(tagName);
  }
}

function findByRole(root, role) {
  if (root.attributes["data-oiia-role"] === role) {
    return root;
  }

  for (const child of root.children) {
    const match = findByRole(child, role);
    if (match) {
      return match;
    }
  }

  return null;
}

function createTimerHarness() {
  let nextId = 1;
  const callbacks = new Map();
  const delays = [];

  return {
    schedule(callback, delay) {
      const id = nextId;
      nextId += 1;
      callbacks.set(id, callback);
      delays.push(delay);
      return id;
    },
    cancel(id) {
      callbacks.delete(id);
    },
    flush() {
      const pending = [...callbacks.values()];
      callbacks.clear();
      for (const callback of pending) {
        callback();
      }
    },
    get size() {
      return callbacks.size;
    },
    get latestDelay() {
      return delays.at(-1);
    },
  };
}

function setupPlayer(options = {}) {
  const document = new FakeDocument();
  const timers = createTimerHarness();
  const player = createCatPlayer({
    document,
    getResourceUrl: (path) => `extension://${path}`,
    schedule: timers.schedule,
    cancel: timers.cancel,
    logger: { warn() {} },
    ...options,
  });
  const host = document.documentElement.children[0];

  return {
    document,
    timers,
    player,
    host,
    normalVideo: findByRole(host.closedShadowRoot, "normal-video"),
    proVideo: findByRole(host.closedShadowRoot, "pro-video"),
    idleImage: findByRole(host.closedShadowRoot, "idle-image"),
    normalAudio: findByRole(host.closedShadowRoot, "normal-audio"),
    proAudio: findByRole(host.closedShadowRoot, "pro-audio"),
  };
}

test("creates one complete Cat overlay hierarchy and reuses it after Bye Cat", () => {
  const fixture = setupPlayer();

  assert.ok(fixture.host);
  assert.ok(fixture.normalVideo);
  assert.ok(fixture.proVideo);
  assert.ok(fixture.idleImage);
  assert.ok(fixture.normalAudio);
  assert.ok(fixture.proAudio);
  assert.equal(fixture.idleImage.src, "extension://images/shibal.gif");
  assert.equal(fixture.normalVideo.src, "extension://images/oiia.webm");
  assert.equal(fixture.proVideo.src, "extension://images/fastoiia.webm");
  assert.equal(
    Object.hasOwn(fixture.host.attributes, "aria-hidden"),
    false,
    "the interactive Sound and Move controls must remain available to assistive technology",
  );
  assert.equal(fixture.document.documentElement.children.length, 1);
  assert.equal(fixture.idleImage.style.display, "block");
  assert.equal(fixture.normalVideo.style.display, "none");
  assert.equal(fixture.proVideo.style.display, "none");

  fixture.player.applySettings({ isByeCatEnabled: true });
  assert.equal(fixture.host.style.display, "none");
  assert.equal(fixture.document.documentElement.children.length, 1);

  fixture.player.applySettings({ isByeCatEnabled: false });
  assert.equal(fixture.host.style.display, "block");
  assert.equal(fixture.document.documentElement.children[0], fixture.host);
  assert.equal(fixture.idleImage.style.display, "block");
});

test("plays Spin playback and Sound only while scrolling", () => {
  const fixture = setupPlayer();

  fixture.player.applySettings({ isSoundEnabled: true, volume: 0.35 });
  assert.equal(fixture.normalAudio.playCalls, 0);
  assert.equal(fixture.normalAudio.volume, 0.35);

  fixture.player.unlockSound();
  fixture.player.handleScroll();
  assert.equal(fixture.normalVideo.style.display, "block");
  assert.equal(fixture.proVideo.style.display, "none");
  assert.equal(fixture.idleImage.style.display, "none");
  assert.equal(fixture.normalVideo.playCalls, 1);
  assert.equal(fixture.normalAudio.playCalls, 1);
  assert.equal(fixture.proAudio.playCalls, 0);
  assert.equal(fixture.timers.size, 1);
  assert.ok(fixture.timers.latestDelay <= 80, "scrolling must settle within 80 ms");

  fixture.player.handleScroll();
  assert.equal(fixture.normalVideo.playCalls, 1);
  assert.equal(fixture.normalAudio.playCalls, 1);
  assert.equal(fixture.timers.size, 1);

  fixture.timers.flush();
  assert.equal(fixture.normalVideo.style.display, "none");
  assert.equal(fixture.idleImage.style.display, "block");
  assert.equal(fixture.normalVideo.currentTime, 0);
  assert.equal(fixture.normalAudio.currentTime, 0);
});

test("offers a page gesture to unlock Sound when autoplay is restricted", () => {
  const fixture = setupPlayer();
  const soundUnlock = findByRole(fixture.host.closedShadowRoot, "sound-unlock");

  assert.ok(soundUnlock, "the Cat overlay must expose a Sound unlock control");

  fixture.player.applySettings({ isSoundEnabled: true });
  fixture.player.handleScroll();
  assert.equal(fixture.normalAudio.playCalls, 0);
  assert.equal(soundUnlock.style.display, "block");

  soundUnlock.dispatch("click", { stopPropagation() {} });
  assert.equal(fixture.normalAudio.playCalls, 1);
  assert.equal(soundUnlock.style.display, "none");
});

test("reveals the authored Move control only while the Cat stage is hovered or focused", () => {
  const fixture = setupPlayer();
  const style = fixture.host.closedShadowRoot.children[0].textContent;

  assert.match(
    style,
    /drag-handle'\] \{ opacity: 0;[^}]*pointer-events: none;/,
  );
  assert.match(
    style,
    /stage'\]:hover \[data-oiia-role='drag-handle'\][^{]*\{ opacity: 1;/,
  );
});

test("preloads authored meme videos without synthesizing the spin in CSS", () => {
  const fixture = setupPlayer();
  const style = fixture.host.closedShadowRoot.children[0].textContent;

  for (const video of [fixture.normalVideo, fixture.proVideo]) {
    assert.equal(video.preload, "auto");
    assert.equal(video.loop, true);
    assert.equal(video.muted, true);
    assert.equal(video.playsInline, true);
  }

  assert.equal(fixture.normalVideo.playbackRate, 1);
  assert.equal(fixture.proVideo.playbackRate, 2);

  assert.doesNotMatch(style, /@keyframes|rotate[XYZ]?\(/);
});

test("switches Pro Mode media without playing Sound from an idle state", () => {
  const fixture = setupPlayer();

  fixture.player.applySettings({ isSoundEnabled: true, isProModeEnabled: true });
  assert.equal(fixture.normalVideo.style.display, "none");
  assert.equal(fixture.proVideo.style.display, "none");
  assert.equal(fixture.proVideo.playCalls, 0);
  assert.equal(fixture.proAudio.playCalls, 0);

  fixture.player.unlockSound();
  fixture.player.handleScroll();
  assert.equal(fixture.proVideo.style.display, "block");
  assert.equal(fixture.normalVideo.style.display, "none");
  assert.equal(fixture.proVideo.playCalls, 1);
  assert.equal(fixture.proAudio.playCalls, 1);
  assert.equal(fixture.normalAudio.playCalls, 0);

  fixture.player.applySettings({ isProModeEnabled: false });
  assert.equal(fixture.normalVideo.style.display, "block");
  assert.equal(fixture.proVideo.style.display, "none");
  assert.equal(fixture.normalVideo.playCalls, 1);
  assert.equal(fixture.normalAudio.playCalls, 1);
  assert.equal(fixture.proAudio.currentTime, 0);
});

test("destroy removes the authored Cat overlay hierarchy and pending timer", () => {
  const fixture = setupPlayer();

  fixture.player.handleScroll();
  fixture.player.destroy();

  assert.equal(fixture.document.documentElement.children.length, 0);
  assert.equal(fixture.timers.size, 0);
});

test("pauses Spin playback while the page or reduced-motion environment is suspended", () => {
  const fixture = setupPlayer();

  fixture.player.handleScroll();
  assert.equal(fixture.normalVideo.style.display, "block");

  fixture.player.setSuspended(true);
  assert.equal(fixture.normalVideo.style.display, "none");
  assert.equal(fixture.idleImage.style.display, "block");
  assert.equal(fixture.timers.size, 0);

  fixture.player.handleScroll();
  assert.equal(fixture.normalVideo.playCalls, 1);
});

test("drags the Cat overlay and publishes its final position", () => {
  const positions = [];
  const fixture = setupPlayer({ onPositionChange: (position) => positions.push(position) });
  const dragHandle = findByRole(fixture.host.closedShadowRoot, "drag-handle");

  dragHandle.dispatch("pointerdown", {
    button: 0,
    pointerId: 7,
    clientX: 100,
    clientY: 100,
    preventDefault() {},
  });
  fixture.document.defaultView.dispatch("pointermove", {
    pointerId: 7,
    clientX: 130,
    clientY: 70,
  });
  fixture.document.defaultView.dispatch("pointerup", {
    pointerId: 7,
    clientX: 130,
    clientY: 70,
  });

  assert.deepEqual(positions, [{ right: 0, bottom: 50 }]);
  assert.equal(fixture.host.style.right, "0px");
  assert.equal(fixture.host.style.bottom, "50px");
});
