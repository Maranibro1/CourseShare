/*
 * Hidden camera page. Runs while Gesture Control is on:
 *   camera -> MediaPipe hand tracking -> controller (the "brain")
 * and sends the result of every frame to background.js, which passes it on
 * to the web page you're looking at (cursor, clicks, scrolling, preview).
 */

import { HandLandmarker } from "./vendor/mediapipe/vision_bundle.mjs";
import { GestureController } from "./lib/controller.js";
import { Hand } from "./lib/gestures.js";
import { loadSettings } from "./lib/settings.js";

const url = (path) => chrome.runtime.getURL(path);
const send = (msg) => chrome.runtime.sendMessage(msg).catch(() => {});

let settings;
let landmarker;
let controller;
let stream;
let running = true;
let viewport = { width: 1280, height: 720 };

const work = document.getElementById("work");
const thumb = document.getElementById("thumb");
const workCtx = work.getContext("2d", { willReadFrequently: false });
const thumbCtx = thumb.getContext("2d");

// Collects what the controller wants done this frame.
const pending = [];
const output = {
  moveTo: (x, y) => pending.push({ type: "move", x, y }),
  click: (x, y) => pending.push({ type: "click", x, y }),
  press: (x, y) => pending.push({ type: "press", x, y }),
  release: (x, y) => pending.push({ type: "release", x, y }),
  hold: (x, y) => pending.push({ type: "hold", x, y }),
  scroll: (dx, dy) => pending.push({ type: "scroll", dx, dy }),
};

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.target !== "offscreen") return;
  if (msg.type === "viewport" && msg.width > 0 && msg.height > 0) {
    viewport = { width: msg.width, height: msg.height };
    controller?.setViewport(viewport);
  } else if (msg.type === "stop") {
    shutdown();
  } else if (msg.type === "copy") {
    copyToClipboard(String(msg.text ?? ""));
  }
});

/** Put text on the Chromebook's clipboard (so Ctrl+V works everywhere too). */
function copyToClipboard(text) {
  const box = document.getElementById("clip");
  box.value = text;
  box.select();
  try {
    document.execCommand("copy");
  } catch (e) {
    console.warn("Could not copy to the clipboard:", e);
  }
}

function shutdown() {
  running = false;
  controller?.shutdown();
  stream?.getTracks().forEach((t) => t.stop());
}

async function createLandmarker() {
  const fileset = {
    wasmLoaderPath: url("vendor/mediapipe/vision_wasm_internal.js"),
    wasmBinaryPath: url("vendor/mediapipe/vision_wasm_internal.wasm"),
  };
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: url("models/hand_landmarker.task"), delegate },
    runningMode: "VIDEO",
    numHands: 2, // so the chosen hand can be picked even if both are visible
    minHandDetectionConfidence: settings.detection_confidence,
    minHandPresenceConfidence: settings.detection_confidence,
    minTrackingConfidence: settings.tracking_confidence,
  });
  // (MediaPipe files are bundled inside the extension; nothing is downloaded.)
  const wanted = settings.processor === "cpu" ? "CPU" : "GPU";
  try {
    const lm = await HandLandmarker.createFromOptions(fileset, options(wanted));
    lm.delegate = wanted;
    return lm;
  } catch (e) {
    console.warn("GPU hand tracking unavailable, using CPU:", e);
    const lm = await HandLandmarker.createFromOptions(fileset, options("CPU"));
    lm.delegate = "CPU";
    return lm;
  }
}

/*
 * "processor": "auto" - computers differ: on some the graphics chip (GPU) is
 * much faster, on others the main processor (CPU) is. So we time the GPU for
 * a moment, and if it's slow we try the CPU too and keep whichever is faster.
 */
const tuning = { phase: "gpu", samples: [], gpuMs: null, other: null };

function autoTune(ms) {
  if (settings.processor !== "auto" || tuning.phase === "done" || tuning.phase === "switching") return;
  tuning.samples.push(ms);
  // Very slow (under ~8 FPS)? Decide after just a few frames instead of 15.
  const verySlow = tuning.samples.length >= 6
    && tuning.samples.slice(2).reduce((a, b) => a + b, 0) / (tuning.samples.length - 2) > 120;
  if (tuning.samples.length < 15 && !verySlow) return;
  const avg = tuning.samples.slice(3).reduce((a, b) => a + b, 0) / (tuning.samples.length - 3);
  tuning.samples = [];
  if (tuning.phase === "gpu") {
    if (landmarker.delegate !== "GPU" || avg < 45) { tuning.phase = "done"; return; } // 22+ FPS: fast enough
    tuning.gpuMs = avg;
    tuning.phase = "switching";
    const gpu = landmarker;
    const savedProcessor = settings.processor;
    settings.processor = "cpu";
    createLandmarker().then((cpu) => {
      settings.processor = savedProcessor;
      tuning.other = gpu;
      landmarker = cpu;
      tuning.phase = "cpu";
      tuning.samples = [];
    }).catch(() => { settings.processor = savedProcessor; tuning.phase = "done"; });
  } else if (tuning.phase === "cpu") {
    if (avg > tuning.gpuMs) { // GPU was faster after all
      landmarker.close();
      landmarker = tuning.other;
    } else {
      tuning.other.close();
    }
    console.log(`Hand tracking uses the ${landmarker.delegate} (GPU ${tuning.gpuMs.toFixed(0)} ms, CPU ${avg.toFixed(0)} ms per frame).`);
    tuning.other = null;
    tuning.phase = "done";
  }
}

/**
 * Pick the hand we should follow from MediaPipe's result.
 * Returns { hand, all }: `all` is every hand in view (for "both fists = off").
 */
function pickHand(result, w, h) {
  const handednesses = result.handedness ?? result.handednesses ?? [];
  let best = null;
  let bestScore = -1;
  const all = [];
  result.landmarks.forEach((landmarks, i) => {
    const cat = handednesses[i]?.[0];
    let label = cat?.categoryName ?? "Right";
    // MediaPipe's labels assume a mirrored (selfie) image.
    if (!settings.mirror_camera) label = label === "Right" ? "Left" : "Right";
    const hand = Hand.fromNormalized(landmarks, w, h, label);
    all.push(hand);
    if (settings.hand !== "any" && label.toLowerCase() !== settings.hand) return;
    const score = cat?.score ?? 0;
    if (score > bestScore) {
      best = hand;
      bestScore = score;
    }
  });
  return { hand: best, all };
}

let fps = 0;
let lastTime = performance.now();
let frameCount = 0;

function processFrame(source) {
  // While switching GPU -> CPU, skip frames so the switch finishes quickly.
  if (tuning.phase === "switching") return;
  const w = work.width, h = work.height;
  workCtx.save();
  if (settings.mirror_camera) { // flip like a mirror
    workCtx.translate(w, 0);
    workCtx.scale(-1, 1);
  }
  workCtx.drawImage(source, 0, 0, w, h);
  workCtx.restore();

  const now = performance.now();
  const dt = (now - lastTime) / 1000;
  lastTime = now;
  if (dt > 0) fps = fps ? 0.9 * fps + 0.1 / dt : 1 / dt;

  const result = landmarker.detectForVideo(work, now);
  const { hand, all } = pickHand(result, w, h);
  pending.length = 0;
  const info = controller.process(now / 1000, hand, all);

  // Small JPEG of the camera for the preview box (every other frame).
  let image = null;
  frameCount += 1;
  if (settings.preview_show_camera && frameCount % 2 === 0) {
    thumbCtx.drawImage(work, 0, 0, thumb.width, thumb.height);
    image = thumb.toDataURL("image/jpeg", 0.6);
  }

  send({
    type: "frame",
    commands: pending.slice(),
    events: info.events,
    view: {
      status: info.status,
      gesture: info.gesture,
      countdown: info.countdown,
      progress: info.progress,
      hands: all.length,
      message: info.message,
      cursor: info.cursor,
      fps: Math.round(fps * 10) / 10,
      handedness: hand ? hand.handedness : null,
      landmarks: hand ? hand.norm.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]) : null,
      zone: controller.cursor.zone,
      image,
    },
  });
  if (controller.quitRequested) running = false;
  if (dt > 0) autoTune(dt * 1000); // time since the previous frame (what FPS measures)
}

/** Preferred: read camera frames directly (works even though this page is hidden). */
async function runWithTrackProcessor(track) {
  // eslint-disable-next-line no-undef
  const processor = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 });
  const reader = processor.readable.getReader();
  while (running) {
    const { value: frame, done } = await reader.read();
    if (done) break;
    try {
      processFrame(frame);
    } finally {
      frame.close();
    }
  }
  reader.cancel().catch(() => {});
}

/** Fallback for older Chrome: a <video> element polled with timers. */
async function runWithVideoElement() {
  const video = document.getElementById("video");
  video.srcObject = stream;
  await video.play();
  let lastVideoTime = -1;
  while (running) {
    if (video.currentTime !== lastVideoTime && video.readyState >= 2) {
      lastVideoTime = video.currentTime;
      processFrame(video);
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}

async function main() {
  const loaded = await loadSettings(url("settings.json"));
  settings = loaded.settings;
  send({ type: "status", text: "Starting camera...", warnings: loaded.warnings });

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: settings.camera_width }, height: { ideal: settings.camera_height }, facingMode: "user" },
      audio: false,
    });
  } catch (e) {
    const code = e.name === "NotAllowedError" ? "camera-permission"
      : e.name === "NotFoundError" ? "no-camera" : "camera-error";
    send({ type: "error", code, message: `${e.name}: ${e.message}` });
    return;
  }
  const track = stream.getVideoTracks()[0];
  const cam = track.getSettings();
  work.width = cam.width || settings.camera_width;
  work.height = cam.height || settings.camera_height;
  thumb.width = 240;
  thumb.height = Math.round(240 * work.height / work.width);

  send({ type: "status", text: "Loading hand tracking..." });
  try {
    landmarker = await createLandmarker();
  } catch (e) {
    send({ type: "error", code: "tracker-error", message: String(e?.message || e) });
    shutdown();
    return;
  }
  controller = new GestureController(settings, viewport, output);
  send({ type: "status", text: "ready" });

  try {
    if (typeof MediaStreamTrackProcessor === "function") await runWithTrackProcessor(track);
    else await runWithVideoElement();
  } catch (e) {
    if (running) send({ type: "error", code: "camera-error", message: String(e?.message || e) });
  }
  shutdown();
}

main();
