// Setup page: allows the camera (Chrome only asks on a visible page), shows
// problems with settings.json, and can start a session.
import { loadSettings } from "./lib/settings.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const ERRORS = {
  "camera-permission": "Chrome isn't allowed to use the camera. Click <b>Allow camera</b> below and choose <b>Allow</b>. "
    + "If no question appears, click the camera icon at the right of the address bar and choose \"Always allow\".",
  "no-camera": "No camera was found. Check that your Chromebook's camera isn't covered or turned off, and that no other app is using it.",
  "camera-error": "The camera stopped working. Close other apps or tabs using the camera (Meet, Zoom...) and try again.",
  "tracker-error": "Hand tracking couldn't start on this computer. Try reloading the extension at chrome://extensions.",
};

async function showProblems() {
  const { lastError } = await chrome.storage.local.get("lastError");
  const reason = params.get("reason");
  if (reason && ERRORS[reason]) {
    $("error").innerHTML = ERRORS[reason] + (lastError?.message ? `<br><small>(${lastError.message})</small>` : "");
    $("error").hidden = false;
  }
  const { warnings } = await loadSettings(chrome.runtime.getURL("settings.json"));
  if (warnings.length) {
    $("warnings").innerHTML = "<b>Notes about settings.json:</b><ul>"
      + warnings.map((w) => `<li>${w.replace(/</g, "&lt;")}</li>`).join("") + "</ul>";
    $("warnings").hidden = false;
  }
}

async function refreshCameraState() {
  const { cameraReady } = await chrome.storage.local.get("cameraReady");
  $("cam-ok").hidden = !cameraReady;
  $("start").disabled = !cameraReady;
  $("allow-camera").textContent = cameraReady ? "Test camera again" : "Allow camera";
}

$("allow-camera").addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    const video = $("camera-test");
    video.srcObject = stream;
    video.hidden = false;
    setTimeout(() => { stream.getTracks().forEach((t) => t.stop()); video.hidden = true; }, 4000);
    await chrome.storage.local.set({ cameraReady: true, lastError: null });
    $("error").hidden = true;
  } catch (e) {
    await chrome.storage.local.set({ cameraReady: false });
    const key = e.name === "NotFoundError" ? "no-camera" : "camera-permission";
    $("error").innerHTML = ERRORS[key];
    $("error").hidden = false;
  }
  refreshCameraState();
});

$("start").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "start" });
  $("start-note").textContent = "Started! Look for the preview in the bottom corner. "
    + "Switch to any other tab and it follows you.";
});

showProblems();
refreshCameraState();
