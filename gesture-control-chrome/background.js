/*
 * Background "manager". It:
 *  - starts/stops a session (toolbar button, Alt+Shift+G, fist, Q key,
 *    or moving the real mouse into a page corner),
 *  - runs the hidden camera page (offscreen.html),
 *  - passes each frame's result to the tab you're looking at (content.js),
 *  - opens Claude when you wave,
 *  - in "real" input mode, makes genuine clicks/scrolls via Chrome's
 *    debugger feature.
 */

import { loadSettings } from "./lib/settings.js";

const OFFSCREEN_PATH = "offscreen.html";
const BADGE = {
  "Tracking": ["ON", "#2e9e44"],
  "Talking to Claude": ["TALK", "#2f7ae5"],
  "Ending": ["END", "#d93025"],
};

const state = {
  running: false,
  settings: null,
  activeTabId: null,
  shownTabs: new Set(),     // tabs currently showing the overlay
  lastStatus: null,
  debuggerTabId: null,      // "real" mode: tab the debugger is attached to
  mouseDown: false,
  lastCursor: null,
  voiceClicked: false,
};

// ---------------------------------------------------------------- helpers

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getSettings() {
  if (!state.settings) {
    const { settings, warnings } = await loadSettings(chrome.runtime.getURL("settings.json"));
    state.settings = settings;
    await chrome.storage.local.set({ settingsWarnings: warnings });
  }
  return state.settings;
}

async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN_PATH)],
  });
  return contexts.length > 0;
}

function setBadge(status) {
  if (status === state.lastStatus) return;
  state.lastStatus = status;
  const [text, color] = BADGE[status] ?? ["", "#000"];
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
}

async function currentTabId() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab?.id ?? null;
}

const canInject = (tab) => /^(https?|file):/.test(tab?.url ?? "");

/** Make sure content.js is running in a tab (tabs opened before install don't have it). */
async function ensureContentScript(tabId) {
  if (tabId == null) return false;
  try {
    await chrome.tabs.sendMessage(tabId, { type: "ping" });
    return true;
  } catch {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!canInject(tab)) return false; // e.g. chrome:// pages - Chrome forbids extensions there
      await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
      return true;
    } catch {
      return false;
    }
  }
}

function sendToTab(tabId, msg) {
  if (tabId == null) return Promise.resolve(null);
  return chrome.tabs.sendMessage(tabId, msg).catch(() => null);
}

function sendToOffscreen(msg) {
  return chrome.runtime.sendMessage({ target: "offscreen", ...msg }).catch(() => {});
}

async function openSetup(reason) {
  const url = chrome.runtime.getURL(`setup.html${reason ? `?reason=${reason}` : ""}`);
  const [existing] = await chrome.tabs.query({ url: chrome.runtime.getURL("setup.html*") });
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true, url });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url });
  }
}

// ---------------------------------------------------------- start / stop

async function start() {
  if (state.running) return;
  const { cameraReady } = await chrome.storage.local.get("cameraReady");
  if (!cameraReady) {
    await openSetup("camera"); // first time: the camera must be allowed on the setup page
    return;
  }
  state.settings = null; // re-read settings.json each session
  await getSettings();
  state.running = true;
  state.activeTabId = await currentTabId();
  await activateTab(state.activeTabId);
  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["USER_MEDIA"],
      justification: "Reads the webcam to recognise hand gestures.",
    });
  }
  await chrome.storage.session.set({ running: true });
  setBadge("Tracking");
}

async function stop(reason = "") {
  const wasRunning = state.running;
  state.running = false;
  await chrome.storage.session.set({ running: false });
  if (await hasOffscreen()) {
    await sendToOffscreen({ type: "stop" });
    await chrome.offscreen.closeDocument().catch(() => {});
  }
  await releaseMouseIfHeld();
  await detachDebugger();
  for (const tabId of state.shownTabs) sendToTab(tabId, { type: "hide", reason });
  state.shownTabs.clear();
  state.voiceClicked = false;
  setBadge(null);
  if (wasRunning) console.log(`Gesture Control stopped. ${reason}`);
}

async function toggle() {
  const running = state.running || (await hasOffscreen());
  if (running) await stop("Turned off.");
  else await start();
}

/** Show the overlay in the tab you're now looking at (and hide it elsewhere). */
async function activateTab(tabId) {
  for (const id of state.shownTabs) {
    if (id !== tabId) sendToTab(id, { type: "hide" });
  }
  state.shownTabs.clear();
  state.activeTabId = tabId;
  await releaseMouseIfHeld();
  if (tabId == null) return;
  if (await ensureContentScript(tabId)) {
    const vp = await sendToTab(tabId, { type: "getViewport" });
    if (vp?.width) sendToOffscreen({ type: "viewport", width: vp.width, height: vp.height });
  }
}

// ------------------------------------------------- "real" input (debugger)

async function attachDebugger(tabId) {
  if (state.debuggerTabId === tabId) return true;
  await detachDebugger();
  try {
    await chrome.debugger.attach({ tabId }, "1.3");
    state.debuggerTabId = tabId;
    return true;
  } catch {
    return false; // e.g. chrome:// pages, or another debugger is attached
  }
}

async function detachDebugger() {
  if (state.debuggerTabId == null) return;
  const tabId = state.debuggerTabId;
  state.debuggerTabId = null;
  await chrome.debugger.detach({ tabId }).catch(() => {});
}

async function realMouse(tabId, params) {
  if (!(await attachDebugger(tabId))) return false;
  try {
    await chrome.debugger.sendCommand({ tabId }, "Input.dispatchMouseEvent", params);
    return true;
  } catch {
    return false;
  }
}

/** Perform one command with genuine input events. Returns false if not possible. */
async function realCommand(tabId, cmd) {
  const left = { button: "left", clickCount: 1 };
  switch (cmd.type) {
    case "move":
      state.lastCursor = [cmd.x, cmd.y];
      return realMouse(tabId, {
        type: "mouseMoved", x: cmd.x, y: cmd.y,
        button: state.mouseDown ? "left" : "none", buttons: state.mouseDown ? 1 : 0,
      });
    case "click":
      await realMouse(tabId, { type: "mousePressed", x: cmd.x, y: cmd.y, buttons: 1, ...left });
      return realMouse(tabId, { type: "mouseReleased", x: cmd.x, y: cmd.y, buttons: 0, ...left });
    case "press":
      state.mouseDown = true;
      return realMouse(tabId, { type: "mousePressed", x: cmd.x, y: cmd.y, buttons: 1, ...left });
    case "release":
      state.mouseDown = false;
      return realMouse(tabId, { type: "mouseReleased", x: cmd.x, y: cmd.y, buttons: 0, ...left });
    case "scroll": {
      const [x, y] = state.lastCursor ?? [10, 10];
      return realMouse(tabId, { type: "mouseWheel", x, y, deltaX: cmd.dx, deltaY: cmd.dy });
    }
    default:
      return false;
  }
}

async function releaseMouseIfHeld() {
  if (!state.mouseDown) return;
  state.mouseDown = false;
  if (state.debuggerTabId != null && state.lastCursor) {
    const [x, y] = state.lastCursor;
    await realMouse(state.debuggerTabId, { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
  }
}

chrome.debugger.onDetach.addListener((source, reason) => {
  if (source.tabId === state.debuggerTabId) state.debuggerTabId = null;
  if (reason === "canceled_by_user" && state.running) {
    // The user clicked "Cancel" on Chrome's debugging bar: fall back to
    // simulated clicks for the rest of this session.
    state.settings.input_mode = "simulated";
    sendToTab(state.activeTabId, { type: "notice", text: "Real clicks were cancelled - using simulated clicks." });
  }
});

// ---------------------------------------------------- talking to Claude

async function waitForTabLoaded(tabId, timeoutMs = 15000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeoutMs) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return false;
    if (tab.status === "complete") return true;
    await sleep(250);
  }
  return false;
}

async function startTalking() {
  const settings = await getSettings();
  const cfg = settings.talk_to_claude;
  if (cfg.action !== "claude_tab") return;

  let tab;
  const origin = new URL(cfg.url).origin;
  const [existing] = await chrome.tabs.query({ url: `${origin}/*` });
  if (existing) {
    tab = await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    tab = await chrome.tabs.create({ url: cfg.url, active: true });
  }
  await activateTab(tab.id); // overlay follows you to the Claude tab
  if (!cfg.auto_start_voice) return;

  await waitForTabLoaded(tab.id);
  if (!(await ensureContentScript(tab.id))) return;
  const result = await sendToTab(tab.id, {
    type: "findVoiceButton", words: cfg.voice_button_words, press: settings.input_mode !== "real",
  });
  if (result?.found) {
    if (settings.input_mode === "real") await realCommand(tab.id, { type: "click", x: result.x, y: result.y });
    state.voiceClicked = true;
    sendToTab(tab.id, { type: "notice", text: "Voice started - talk to Claude!" });
  } else {
    sendToTab(tab.id, {
      type: "notice",
      text: "Couldn't find Claude's microphone button. Wave to get the cursor back and pinch it yourself.",
      seconds: 6,
    });
  }
}

async function stopTalking() {
  const settings = await getSettings();
  const cfg = settings.talk_to_claude;
  if (!state.voiceClicked || !cfg.stop_voice_on_resume) {
    state.voiceClicked = false;
    return;
  }
  state.voiceClicked = false;
  const result = await sendToTab(state.activeTabId, {
    type: "findVoiceButton", words: cfg.voice_button_words, press: settings.input_mode !== "real", quick: true,
  });
  if (result?.found && settings.input_mode === "real") {
    await realCommand(state.activeTabId, { type: "click", x: result.x, y: result.y });
  }
}

// ------------------------------------------------------------- messages

async function handleFrame(msg) {
  if (!state.running) return;
  const settings = await getSettings();
  const tabId = state.activeTabId;
  setBadge(msg.view.status);

  let commands = msg.commands;
  if (settings.input_mode === "real" && commands.length) {
    const leftover = [];
    for (const cmd of commands) {
      if (!(await realCommand(tabId, cmd))) leftover.push(cmd); // can't (e.g. chrome:// page)
    }
    // The page still needs cursor moves to draw the dot; clicks were done for real.
    commands = leftover.concat(commands.filter((c) => c.type === "move"));
  }
  if (tabId != null) {
    const ok = await sendToTab(tabId, {
      type: "frame", view: msg.view, commands,
      mode: settings.input_mode,
      preview: {
        corner: settings.preview_corner, width: settings.preview_width,
        showCamera: settings.preview_show_camera, cursorSize: settings.cursor_size,
      },
    });
    if (ok) state.shownTabs.add(tabId);
  }

  for (const event of msg.events) {
    if (event === "quit") await stop("Fist held - session ended.");
    else if (event === "talk") startTalking();
    else if (event === "resume") stopTalking();
  }
}

// Frames are handled one at a time, in order (so clicks never overtake moves).
// If the computer falls behind, frames that carry no actions are skipped.
let frameQueue = Promise.resolve();
let queued = 0;
function queueFrame(msg) {
  const important = msg.commands.length > 0 || msg.events.length > 0;
  if (queued > 2 && !important) return;
  queued += 1;
  frameQueue = frameQueue
    .then(() => handleFrame(msg))
    .catch((e) => console.warn("frame error", e))
    .finally(() => { queued -= 1; });
}

async function handleError(msg) {
  await stop("Problem: " + msg.code);
  await chrome.storage.local.set({ lastError: { code: msg.code, message: msg.message, time: Date.now() } });
  if (msg.code === "camera-permission") await chrome.storage.local.set({ cameraReady: false });
  await openSetup(msg.code);
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target === "offscreen") return; // meant for the camera page
  switch (msg.type) {
    case "frame":
      queueFrame(msg);
      break;
    case "status":
      if (msg.text !== "ready") sendToTab(state.activeTabId, { type: "notice", text: msg.text, seconds: 30 });
      else sendToTab(state.activeTabId, { type: "notice", text: "Ready - show your hand!", seconds: 2 });
      break;
    case "error":
      handleError(msg);
      break;
    case "viewport":
      if (sender.tab?.id === state.activeTabId) sendToOffscreen({ type: "viewport", width: msg.width, height: msg.height });
      break;
    case "stopRequest":
      if (state.running) stop(msg.reason);
      break;
    case "start":
      start().then(() => sendResponse({ ok: true }));
      return true;
    case "stop":
      stop("Turned off.").then(() => sendResponse({ ok: true }));
      return true;
    case "isRunning":
      sendResponse({ running: state.running });
      break;
    default:
      break;
  }
  return false;
});

// ------------------------------------------------------- browser events

chrome.action.onClicked.addListener(() => toggle());
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-gesture-control") toggle();
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  if (state.running) activateTab(tabId);
});
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (!state.running || windowId === chrome.windows.WINDOW_ID_NONE) return;
  const [tab] = await chrome.tabs.query({ active: true, windowId });
  if (tab && tab.id !== state.activeTabId) activateTab(tab.id);
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  // Page navigated/reloaded: the new page needs the overlay again.
  if (state.running && tabId === state.activeTabId && change.status === "complete") activateTab(tabId);
});

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install") openSetup("welcome");
});

// If Chrome restarted this background script mid-session, pick up where we were.
(async () => {
  if (await hasOffscreen()) {
    state.running = true;
    state.activeTabId = await currentTabId();
    activateTab(state.activeTabId);
  }
})();

// Handles used by the automated tests (tests/e2e.mjs). Not needed in normal use.
globalThis.__gestureControl = { start, stop, state, queueFrame, startTalking };
