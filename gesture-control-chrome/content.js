/*
 * Runs inside every web page. While Gesture Control is on it:
 *  - draws the cursor dot (with a ring that fills while you hold a gesture)
 *    and the small preview box (camera, hand outline, status, gesture, FPS,
 *    "turning off" countdown),
 *  - performs clicks, drags and scrolling at the cursor ("simulated" mode),
 *  - finds what's under the cursor for copy / paste,
 *  - stops everything if you press Q, or move your real mouse into a corner
 *    of the page (emergency stop).
 * The overlay ignores the real mouse, so it never blocks the page.
 */
(() => {
  if (window.__gestureControlLoaded) return; // already running in this page
  window.__gestureControlLoaded = true;
  if (window.top !== window) return;          // only the main page, not iframes

  const CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
  ];
  const STATUS_COLOURS = { "Tracking": "#3cc85a", "Talking to Claude": "#2f9bff", "Ending": "#ff4d4d" };

  let ui = null;           // overlay elements (created on first frame)
  let visible = false;
  let mode = "simulated";
  let cursor = null;       // [x, y] in page pixels
  let pressedTarget = null;
  let hoverTarget = null;
  let noticeTimer = null;
  let cameraBusy = false;
  const PROGRESS_LABELS = { copy: "Hold to copy / paste", talk: "Talk to Claude", music: "Music" };

  // ------------------------------------------------------------ overlay

  function buildUI() {
    // A custom tag name so the website's own styles don't affect it.
    const host = document.createElement("gesture-control-overlay");
    host.setAttribute("data-gesture-control", "");
    host.style.cssText = "all:initial !important;position:fixed !important;inset:0 !important;"
      + "width:100vw !important;height:100vh !important;max-width:none !important;max-height:none !important;"
      + "margin:0 !important;padding:0 !important;border:0 !important;background:transparent !important;"
      + "overflow:visible !important;pointer-events:none !important;z-index:2147483647 !important;"
      + "display:block !important;";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, sans-serif; }
        .cursor { position: fixed; left: 0; top: 0; border-radius: 50%;
          border: 3px solid #fff; background: rgba(255,120,40,.85);
          box-shadow: 0 0 0 2px rgba(0,0,0,.45), 0 2px 8px rgba(0,0,0,.4);
          transform: translate(-50%,-50%); display: none; transition: background .1s; }
        .cursor.pinch { background: rgba(255,214,0,.95); transform: translate(-50%,-50%) scale(.75); }
        .cursor.paused { background: rgba(47,155,255,.7); }
        .ring { position: fixed; left: 0; top: 0; transform: translate(-50%,-50%) rotate(-90deg);
          display: none; overflow: visible; }
        .ring circle { fill: none; stroke-width: 5; }
        .ring .track { stroke: rgba(0,0,0,.35); }
        .ring .fill { stroke: #ffd400; stroke-linecap: round; }
        .ringlabel { position: fixed; left: 0; top: 0; transform: translateX(-50%); display: none;
          background: rgba(0,0,0,.75); color: #fff; font-size: 12px; padding: 2px 7px;
          border-radius: 9px; white-space: nowrap; }
        .panel { position: fixed; background: #1e1e1e; color: #fff; border-radius: 10px;
          overflow: hidden; box-shadow: 0 4px 18px rgba(0,0,0,.45); font-size: 12px; }
        .bar { padding: 5px 8px; line-height: 1.35; }
        .row { display: flex; justify-content: space-between; gap: 8px; }
        .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 5px; }
        .status { font-weight: 600; }
        .muted { color: #bbb; }
        .stage { position: relative; background: #333; }
        .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
        .countdown { position: absolute; inset: 0; display: none; flex-direction: column;
          align-items: center; justify-content: center; background: rgba(0,0,0,.45); }
        .countdown b { font-size: 26px; color: #ff6b6b; }
        .notice { padding: 6px 8px; background: #fff4c2; color: #222; display: none; }
        .hint { padding: 3px 8px 5px; color: #999; font-size: 10.5px; }
      </style>
      <svg class="ring" width="60" height="60" viewBox="0 0 60 60">
        <circle class="track" cx="30" cy="30" r="24"></circle>
        <circle class="fill" cx="30" cy="30" r="24" stroke-dasharray="0 151"></circle></svg>
      <div class="ringlabel"></div>
      <div class="cursor"></div>
      <div class="panel">
        <div class="bar">
          <div class="row"><span><span class="dot"></span><span class="status">Starting...</span></span>
            <span class="muted fps"></span></div>
          <div class="muted gesture">Gesture: -</div>
        </div>
        <div class="stage"><canvas class="cam"></canvas><canvas class="skeleton"></canvas>
          <div class="countdown"><b>Turning off in 1.5s</b><span>open a hand to cancel</span></div></div>
        <div class="notice"></div>
        <div class="hint">✊✊ both fists or Q = turn off &nbsp;·&nbsp; ✊ talk &nbsp;·&nbsp; 🤘 music</div>
      </div>`;
    document.documentElement.appendChild(host);
    // Put the overlay in the browser's "top layer", above the website's own
    // pop-ups and menus (older Chrome: the high z-index above does the job).
    try {
      host.popover = "manual";
      host.showPopover();
    } catch { /* not supported */ }
    const $ = (sel) => root.querySelector(sel);
    return {
      host, cursor: $(".cursor"), panel: $(".panel"), status: $(".status"), dot: $(".dot"),
      fps: $(".fps"), gesture: $(".gesture"), stage: $(".stage"), cam: $(".cam"),
      canvas: $(".skeleton"), countdown: $(".countdown"), countdownText: $(".countdown b"),
      notice: $(".notice"), ring: $(".ring"), ringFill: $(".ring .fill"), ringLabel: $(".ringlabel"),
    };
  }

  function ensureUI() {
    if (!ui || !ui.host.isConnected) ui = buildUI();
    visible = true;
    return ui;
  }

  function hideUI() {
    visible = false;
    releaseIfPressed();
    if (ui) ui.host.remove();
    ui = null;
    cursor = null;
  }

  function placePanel(preview) {
    const p = ui.panel.style;
    const w = preview.width;
    p.width = `${w}px`;
    p.left = p.right = p.top = p.bottom = "";
    const [v, h] = preview.corner.split("-");
    p[v] = "12px";
    p[h] = "12px";
    ui.stage.style.height = `${Math.round(w * 0.75)}px`;
  }

  function drawPreview(view, preview) {
    const c = ui.canvas;
    const w = preview.width, h = Math.round(w * 0.75);
    if (c.width !== w) { c.width = w; c.height = h; }
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    ui.cam.style.display = preview.showCamera ? "" : "none";
    if (view.image && preview.showCamera) drawCamera(view.image, w, h);

    const [x0, y0, x1, y1] = view.zone; // active zone (only drawn if smaller than the view)
    if (x1 - x0 < 0.99 || y1 - y0 < 0.99) {
      ctx.strokeStyle = "#ffd700";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h);
    }

    if (view.landmarks) { // hand skeleton
      const pts = view.landmarks.map(([x, y]) => [x * w, y * h]);
      ctx.strokeStyle = "rgba(255,255,255,.9)";
      ctx.lineWidth = 2;
      for (const [a, b] of CONNECTIONS) {
        ctx.beginPath(); ctx.moveTo(...pts[a]); ctx.lineTo(...pts[b]); ctx.stroke();
      }
      pts.forEach(([x, y], i) => {
        ctx.fillStyle = i === 8 ? "#ff6a3d" : "#2ecc40";
        ctx.beginPath(); ctx.arc(x, y, i === 8 ? 3.5 : 2.5, 0, Math.PI * 2); ctx.fill();
      });
    }
  }

  /*
   * Draw the camera picture. (It's decoded by hand rather than shown with an
   * <img>, because some websites' security rules block such pictures.)
   */
  async function drawCamera(dataUrl, w, h) {
    if (cameraBusy) return;
    cameraBusy = true;
    try {
      const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
      if (ui) {
        const cam = ui.cam;
        if (cam.width !== w) { cam.width = w; cam.height = h; }
        cam.getContext("2d").drawImage(bitmap, 0, 0, w, h);
      }
      bitmap.close();
    } catch { /* skip this picture */ } finally {
      cameraBusy = false;
    }
  }

  function render(view, preview) {
    ensureUI();
    placePanel(preview);
    const colour = STATUS_COLOURS[view.status] ?? "#fff";
    ui.status.textContent = view.status;
    ui.status.style.color = colour;
    ui.dot.style.background = colour;
    ui.fps.textContent = `FPS ${view.fps.toFixed(1)}`;
    const who = view.handedness
      ? ` [${view.hands > 1 ? `${view.hands} hands` : `${view.handedness} hand`}]` : " (no hand seen)";
    ui.gesture.textContent = `Gesture: ${view.gesture}${who}`;
    drawPreview(view, preview);

    if (view.countdown != null) {
      ui.countdown.style.display = "flex";
      ui.countdownText.textContent = `Turning off in ${Math.max(view.countdown, 0).toFixed(1)}s`;
    } else {
      ui.countdown.style.display = "none";
    }
    if (view.message) showNotice(view.message, 0.8);

    // Cursor dot
    if (view.cursor) cursor = view.cursor;
    const dot = ui.cursor;
    if (cursor) {
      const size = preview.cursorSize;
      dot.style.width = dot.style.height = `${size}px`;
      dot.style.left = `${cursor[0]}px`;
      dot.style.top = `${cursor[1]}px`;
      dot.style.display = "block";
      dot.classList.toggle("pinch", view.gesture === "Pinch (click)");
      dot.classList.toggle("paused", view.status === "Talking to Claude");
    }
    drawProgress(view.progress, preview.cursorSize);
  }

  /** The ring around the cursor that fills up while you hold a gesture. */
  function drawProgress(progress, cursorSize) {
    const show = progress && cursor && progress.value > 0;
    ui.ring.style.display = ui.ringLabel.style.display = show ? "block" : "none";
    if (!show) return;
    const size = cursorSize + 26;
    ui.ring.setAttribute("width", size);
    ui.ring.setAttribute("height", size);
    ui.ring.style.left = ui.ringLabel.style.left = `${cursor[0]}px`;
    ui.ring.style.top = `${cursor[1]}px`;
    ui.ringLabel.style.top = `${cursor[1] + size / 2 + 4}px`;
    const length = 2 * Math.PI * 24;
    ui.ringFill.setAttribute("stroke-dasharray", `${Math.min(progress.value, 1) * length} ${length}`);
    ui.ringLabel.textContent = PROGRESS_LABELS[progress.kind] ?? "";
  }

  function showNotice(text, seconds = 3) {
    if (!ui) return;
    ui.notice.textContent = text;
    ui.notice.style.display = "block";
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { if (ui) ui.notice.style.display = "none"; }, seconds * 1000);
  }

  // ------------------------------------------------- simulated actions

  /** The element under a point, looking inside shadow DOM and same-site frames. */
  function elementAt(x, y) {
    let doc = document, ox = 0, oy = 0;
    let el = doc.elementFromPoint(x, y);
    for (let depth = 0; el && depth < 10; depth++) {
      if (el.shadowRoot) {
        const inner = el.shadowRoot.elementFromPoint(x - ox, y - oy);
        if (inner && inner !== el) { el = inner; continue; }
      }
      if (el.tagName === "IFRAME" || el.tagName === "FRAME") {
        let innerDoc = null;
        try { innerDoc = el.contentDocument; } catch { innerDoc = null; } // other sites: not allowed
        if (innerDoc) {
          const r = el.getBoundingClientRect();
          ox += r.left + el.clientLeft; oy += r.top + el.clientTop;
          doc = innerDoc;
          const inner = doc.elementFromPoint(x - ox, y - oy);
          if (inner) { el = inner; continue; }
        }
      }
      break;
    }
    return el ? { el, x: x - ox, y: y - oy } : null;
  }

  function fire(target, type, x, y, buttons, extra = {}) {
    const view = target.ownerDocument.defaultView;
    const init = {
      bubbles: true, cancelable: true, composed: true, view,
      clientX: x, clientY: y, screenX: x + view.screenX, screenY: y + view.screenY,
      button: 0, buttons, detail: type.includes("click") ? 1 : 0, ...extra,
    };
    let event;
    if (type.startsWith("pointer")) {
      event = new view.PointerEvent(type, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true });
    } else if (type === "wheel") {
      event = new view.WheelEvent(type, init);
    } else {
      event = new view.MouseEvent(type, init);
    }
    return target.dispatchEvent(event);
  }

  const FOCUSABLE = "input, textarea, select, button, a[href], [tabindex], [contenteditable=''], [contenteditable='true']";

  function simulatedClick(x, y) {
    const hit = elementAt(x, y);
    if (!hit) return;
    const { el } = hit;
    fire(el, "pointerdown", hit.x, hit.y, 1);
    fire(el, "mousedown", hit.x, hit.y, 1);
    const focusTarget = el.closest?.(FOCUSABLE);
    if (focusTarget && typeof focusTarget.focus === "function") focusTarget.focus({ preventScroll: true });
    fire(el, "pointerup", hit.x, hit.y, 0);
    fire(el, "mouseup", hit.x, hit.y, 0);
    fire(el, "click", hit.x, hit.y, 0); // links, buttons, checkboxes respond to this
  }

  function simulatedPress(x, y) {
    const hit = elementAt(x, y);
    if (!hit) return;
    pressedTarget = hit.el;
    fire(hit.el, "pointerdown", hit.x, hit.y, 1);
    fire(hit.el, "mousedown", hit.x, hit.y, 1);
  }

  function simulatedRelease(x, y) {
    const hit = elementAt(x, y);
    const target = hit?.el ?? pressedTarget;
    if (target) {
      fire(target, "pointerup", hit?.x ?? x, hit?.y ?? y, 0);
      fire(target, "mouseup", hit?.x ?? x, hit?.y ?? y, 0);
    }
    pressedTarget = null;
  }

  function releaseIfPressed() {
    if (pressedTarget && cursor) simulatedRelease(cursor[0], cursor[1]);
    pressedTarget = null;
  }

  function simulatedMove(x, y) {
    const hit = elementAt(x, y);
    if (!hit) return;
    const buttons = pressedTarget ? 1 : 0;
    if (hit.el !== hoverTarget) {
      if (hoverTarget?.isConnected) {
        fire(hoverTarget, "pointerout", hit.x, hit.y, buttons);
        fire(hoverTarget, "mouseout", hit.x, hit.y, buttons);
      }
      fire(hit.el, "pointerover", hit.x, hit.y, buttons);
      fire(hit.el, "mouseover", hit.x, hit.y, buttons);
      hoverTarget = hit.el;
    }
    fire(hit.el, "pointermove", hit.x, hit.y, buttons);
    fire(hit.el, "mousemove", hit.x, hit.y, buttons);
  }

  function canScroll(el, dx, dy) {
    const style = getComputedStyle(el);
    const yOk = /(auto|scroll|overlay)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1
      && (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : dy < 0 && el.scrollTop > 0);
    const xOk = /(auto|scroll|overlay)/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1
      && (dx > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : dx < 0 && el.scrollLeft > 0);
    return yOk || xOk;
  }

  function simulatedScroll(dx, dy) {
    const [x, y] = cursor ?? [innerWidth / 2, innerHeight / 2];
    const hit = elementAt(x, y);
    // Let the page handle it first (maps, sliders, custom scrollers).
    if (hit && !fire(hit.el, "wheel", hit.x, hit.y, 0, { deltaX: dx, deltaY: dy, deltaMode: 0 })) return;
    for (let el = hit?.el; el && el !== document.documentElement; ) {
      if (el.nodeType === 1 && canScroll(el, dx, dy)) {
        el.scrollBy({ left: dx, top: dy, behavior: "instant" });
        return;
      }
      el = el.parentElement ?? (el.getRootNode?.() instanceof ShadowRoot ? el.getRootNode().host : null);
    }
    const doc = hit?.el?.ownerDocument ?? document;
    (doc.defaultView ?? window).scrollBy({ left: dx, top: dy, behavior: "instant" });
  }

  function runCommand(cmd) {
    switch (cmd.type) {
      case "move": cursor = [cmd.x, cmd.y]; if (mode !== "real") simulatedMove(cmd.x, cmd.y); break;
      case "click": simulatedClick(cmd.x, cmd.y); break;
      case "press": simulatedPress(cmd.x, cmd.y); break;
      case "release": simulatedRelease(cmd.x, cmd.y); break;
      case "scroll": simulatedScroll(cmd.dx, cmd.dy); break;
      default: break;
    }
  }

  // ------------------------------------------------------ copy / paste

  const TEXT_INPUT = /^(text|search|url|tel|email|password|number|)$/i;

  /** The text box at an element, if any (input, textarea or editable area). */
  function editableAt(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (e.tagName === "TEXTAREA" && !e.readOnly && !e.disabled) return e;
      if (e.tagName === "INPUT" && TEXT_INPUT.test(e.type) && !e.readOnly && !e.disabled) return e;
      if (e.isContentEditable) return e;
    }
    return null;
  }

  function selectedText() {
    const active = deepActiveElement();
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) {
      try {
        const { selectionStart: a, selectionEnd: b } = active;
        if (a != null && b != null && b > a) return active.value.slice(a, b);
      } catch { /* some inputs have no selection */ }
    }
    return String(window.getSelection?.() ?? "");
  }

  function deepActiveElement() {
    let a = document.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    return a;
  }

  /** What would be copied / pasted at a point. */
  function inspectAt(x, y) {
    const selection = selectedText().trim() ? selectedText() : "";
    const hit = elementAt(x, y);
    const el = hit?.el;
    const editable = el ? editableAt(el) : null;
    let text = "", kind = "";
    if (editable) {
      text = editable.value ?? editable.innerText ?? "";
      kind = "field";
    } else if (el) {
      const link = el.closest?.("a[href]");
      const img = el.closest?.("img");
      if (img?.src) { text = img.currentSrc || img.src; kind = "image"; }
      else if (link) { text = link.href; kind = "link"; }
      else {
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          const t = (e.innerText ?? "").trim();
          if (t) { text = t.slice(0, 5000); kind = "text"; break; }
        }
      }
    }
    return { selection, editable: !!editable, text, kind };
  }

  /** Paste text into the text box at a point ("simulated" mode). */
  function pasteText(x, y, text) {
    const hit = elementAt(x, y);
    const box = hit ? editableAt(hit.el) : null;
    if (!box) return { ok: false };
    if (deepActiveElement() !== box) {
      simulatedClick(x, y);
      box.focus({ preventScroll: true });
    }
    const doc = box.ownerDocument;
    let ok = false;
    try { ok = doc.execCommand("insertText", false, text); } catch { ok = false; }
    if (!ok && "value" in box) {
      const start = box.selectionStart ?? box.value.length;
      const end = box.selectionEnd ?? start;
      box.setRangeText(text, start, end, "end");
      box.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      ok = true;
    }
    return { ok };
  }

  // ------------------------------------------- Claude's voice button

  function describe(el) {
    return [el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("data-testid"),
      el.textContent].filter(Boolean).join(" ").toLowerCase();
  }

  function findVoiceButton(words) {
    const lowered = words.map((w) => w.toLowerCase());
    const buttons = [...document.querySelectorAll("button, [role='button']")];
    return buttons.find((b) => {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || b.disabled) return false;
      const text = describe(b);
      return lowered.some((w) => text.includes(w));
    });
  }

  async function handleFindVoiceButton(msg) {
    const deadline = Date.now() + (msg.quick ? 500 : 8000); // the page may still be loading
    while (Date.now() < deadline) {
      const button = findVoiceButton(msg.words);
      if (button) {
        const r = button.getBoundingClientRect();
        const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
        if (msg.press) simulatedClick(x, y);
        return { found: true, x, y, label: describe(button).slice(0, 60) };
      }
      await new Promise((res) => setTimeout(res, 400));
    }
    return { found: false };
  }

  // --------------------------------------------------- safety / input

  const isEditable = (el) => !!el && (el.isContentEditable
    || /^(input|textarea|select)$/i.test(el.tagName));

  // Q quits (unless you're typing in a text box).
  window.addEventListener("keydown", (e) => {
    if (!visible || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === "q" || e.key === "Q") && !isEditable(document.activeElement)) {
      e.preventDefault();
      chrome.runtime.sendMessage({ type: "stopRequest", reason: "You pressed Q." }).catch(() => {});
    }
  }, true);

  // Emergency stop: real mouse/touchpad pushed into a corner of the page.
  window.addEventListener("mousemove", (e) => {
    if (!visible || !e.isTrusted) return;
    if (mode === "real" && cursor && Math.abs(e.clientX - cursor[0]) <= 1 && Math.abs(e.clientY - cursor[1]) <= 1) {
      return; // our own "real" cursor movement, not you
    }
    const m = 2;
    const nearX = e.clientX <= m || e.clientX >= innerWidth - 1 - m;
    const nearY = e.clientY <= m || e.clientY >= innerHeight - 1 - m;
    if (nearX && nearY) {
      chrome.runtime.sendMessage({ type: "stopRequest", reason: "Emergency stop: mouse moved into a corner." }).catch(() => {});
    }
  }, true);

  function reportViewport() {
    if (!visible) return;
    chrome.runtime.sendMessage({ type: "viewport", width: innerWidth, height: innerHeight }).catch(() => {});
  }
  window.addEventListener("resize", reportViewport);

  // ---------------------------------------------------------- messages

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg.type) {
      case "ping":
        sendResponse({ ok: true });
        break;
      case "getViewport":
        sendResponse({ width: innerWidth, height: innerHeight });
        break;
      case "frame":
        mode = msg.mode;
        render(msg.view, msg.preview);
        for (const cmd of msg.commands) runCommand(cmd);
        sendResponse(true);
        break;
      case "notice":
        if (ui) showNotice(msg.text, msg.seconds ?? 3);
        break;
      case "hide":
        if (msg.reason && ui) {
          showNotice(`Gesture Control off. ${msg.reason}`, 2);
          visible = false;
          releaseIfPressed();
          const old = ui;
          ui = null;
          old.cursor.style.display = "none";
          setTimeout(() => old.host.remove(), 2000);
        } else {
          hideUI();
        }
        break;
      case "inspectAt":
        sendResponse(inspectAt(msg.x, msg.y));
        break;
      case "pasteText":
        sendResponse(pasteText(msg.x, msg.y, msg.text));
        break;
      case "findVoiceButton":
        handleFindVoiceButton(msg).then(sendResponse);
        return true; // answer later
      default:
        break;
    }
    return false;
  });
})();
