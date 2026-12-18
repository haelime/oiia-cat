"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const popupHtml = fs.readFileSync(path.join(root, "popup.html"), "utf8");

test("loads the shared Modules before the content entry point", () => {
  assert.deepEqual(manifest.content_scripts[0].js, ["settings.js", "cat-player.js", "content.js"]);
  assert.equal(Object.hasOwn(manifest, "background"), false);
});

test("uses only the permissions needed for synchronized and site-specific settings", () => {
  assert.deepEqual(manifest.permissions.sort(), ["activeTab", "storage"]);
});

test("places the safe Ko-fi support badge at the bottom of the popup", () => {
  assert.match(
    popupHtml,
    /<footer>[\s\S]*href="https:\/\/ko-fi\.com\/haelime"[\s\S]*rel="noopener noreferrer"[\s\S]*<\/footer>\s*<script/,
  );
  assert.doesNotMatch(popupHtml, /<script[^>]+(?:ko-fi|src="https?:\/\/)/i);
});

test("declares every runtime media resource explicitly", () => {
  const declaredResources = manifest.web_accessible_resources.flatMap((entry) => entry.resources);
  const expectedResources = [
    "images/shibal.gif",
    "images/oiia.webm",
    "images/fastoiia.webm",
    "sounds/oiia.mp3",
    "sounds/fastoiia.mp3",
  ];

  assert.deepEqual(declaredResources.sort(), expectedResources.sort());
  for (const resource of expectedResources) {
    assert.equal(fs.existsSync(path.join(root, resource)), true, `${resource} must exist`);
  }
});

test("preserves the transparent, digitally weathered meme media without foreground holes", () => {
  const knownBrokenHashes = {
    "images/oiia.webm": "0a35fb54ebe3b57f05785ae5acbb34391d8073c80c5baa7f7e203d334e20fbc3",
    "images/fastoiia.webm": "95b55e796253bf285586aebe55ec44cd8e397b0bbdcecb9d4d4a8d165e8154b7",
  };
  const knownOverprocessedHashes = {
    "images/oiia.webm": "e0a890cfafe8efe18426acad2a93dd48a8a0339a486bded423b02490daf7d07a",
    "images/fastoiia.webm": "49e7a4035e6080292489fb12407c4b1ef01a20eca7701e3270571696d5a47eb2",
  };
  const knownAlphaOnlyHashes = {
    "images/oiia.webm": "adab27ad1319287c3afcc276803b18b7a06f9578c75418729928259d75bfafbd",
    "images/fastoiia.webm": "0b0503e1ed500a12bb75ff4f0bcf82b15a2ba62cf111098d605f18ae715bdd50",
  };
  const expectedHashes = {
    "images/oiia.webm": "0b954c20986226946bc5579c98359340cf66c65eada669fc5432c82c574087b4",
    "images/fastoiia.webm": "c73d6de7ee4bfd4563fb5d359f8ff62f3484863c97beccc06b3bd7053082b2e9",
  };
  const alphaModeElement = Buffer.from([0x53, 0xc0, 0x81, 0x01]);

  for (const resource of ["images/oiia.webm", "images/fastoiia.webm"]) {
    const media = fs.readFileSync(path.join(root, resource));
    const actualHash = crypto.createHash("sha256").update(media).digest("hex");
    assert.notEqual(
      actualHash,
      knownBrokenHashes[resource],
      `${resource} must not use the alpha mask that erases parts of the Cat`,
    );
    assert.notEqual(
      actualHash,
      knownOverprocessedHashes[resource],
      `${resource} must retain the original exterior mask and fill only internal holes`,
    );
    assert.notEqual(
      actualHash,
      knownAlphaOnlyHashes[resource],
      `${resource} must fill damaged RGB with neighboring Cat colors`,
    );
    assert.equal(actualHash, expectedHashes[resource], `${resource} must retain the gap-only repair`);
    assert.notEqual(
      media.indexOf(alphaModeElement),
      -1,
      `${resource} must declare a transparent alpha plane`,
    );
  }

  const idleGif = fs.readFileSync(path.join(root, "images/shibal.gif"));
  const graphicControl = idleGif.indexOf(Buffer.from([0x21, 0xf9, 0x04]));
  assert.notEqual(graphicControl, -1, "the idle GIF must contain a graphics control extension");
  assert.equal(idleGif[graphicControl + 3] & 1, 1, "the idle GIF must enable transparency");
});
