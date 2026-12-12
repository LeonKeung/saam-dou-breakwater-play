/**
 * Breakwater exergame camera → keys bridge.
 * MediaPipe multi-frame pose → W / A / D / Space / LMB. Keyboard still works.
 */
import { PoseSmoother, DerivedHistory, derive, alignLandmarks } from "./pose-math.js";
import { createMotion, stepMotion, tickRecoveries, labelForEvent } from "./motion.js";
import { createCamera, requestCamera, stopCamera, isMirrored } from "./camera.js";

const RUN_MIN = 0.04;
const RUN_MAX = 0.12;
const KICK_ANKLE = 0.18;
const RUN_STOP_MS = 400;
const LEAN_HOLD = 0.22;
const LEAN_LEAN = 10;

export function ensureInputBus() {
  if (!window.breakwaterExergame) {
    window.breakwaterExergame = { w: 0, a: 0, d: 0, s: 0, jump: 0, fire: 0, firePulse: 0 };
  }
  return window.breakwaterExergame;
}

export function createBridge(opts = {}) {
  ensureInputBus();
  return {
    cam: createCamera(),
    landmarker: null,
    smoother: new PoseSmoother(),
    hist: new DerivedHistory(),
    motion: createMotion(),
    calib: null,
    calibSamples: [],
    canvas: opts.canvas || null,
    keys: { w: false, a: false, d: false, s: false },
    mouseDown: false,
    run: { cycles: 0, lastSide: 0, lastRiseT: 0, active: false, stopSince: 0 },
    label: "",
    labelT: 0,
    status: "idle",
    error: "",
    lastT: 0,
  };
}

export async function loadPose(bridge) {
  const mod = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm");
  const vision = await mod.FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
  );
  bridge.landmarker = await mod.PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numPoses: 1,
  });
  bridge.status = "pose-ready";
}

export async function startCamera(bridge, videoEl) {
  const ok = await requestCamera(bridge.cam, videoEl, "user");
  if (!ok) {
    bridge.error = bridge.cam.error || "camera";
    bridge.status = "camera-error";
    return false;
  }
  bridge.status = "camera-on";
  return true;
}

export function stopBridge(bridge) {
  stopCamera(bridge.cam);
  releaseAll(bridge);
}

function target(bridge) {
  return bridge.canvas || document.getElementById("canvas");
}

function focusGame(bridge) {
  const el = target(bridge);
  if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
}

function dispatchKey(bridge, code, key, down) {
  const el = target(bridge);
  if (!el) return;
  focusGame(bridge);
  const type = down ? "keydown" : "keyup";
  el.dispatchEvent(
    new KeyboardEvent(type, {
      key,
      code,
      keyCode: code === "KeyW" ? 87 : code === "KeyA" ? 65 : code === "KeyD" ? 68 : code === "KeyS" ? 83 : code === "Space" ? 32 : 0,
      which: code === "KeyW" ? 87 : code === "KeyA" ? 65 : code === "KeyD" ? 68 : code === "KeyS" ? 83 : code === "Space" ? 32 : 0,
      bubbles: true,
      cancelable: true,
    }),
  );
  // Also on window — Godot web often listens on window
  window.dispatchEvent(
    new KeyboardEvent(type, {
      key,
      code,
      keyCode: code === "KeyW" ? 87 : code === "KeyA" ? 65 : code === "KeyD" ? 68 : code === "KeyS" ? 83 : code === "Space" ? 32 : 0,
      which: code === "KeyW" ? 87 : code === "KeyA" ? 65 : code === "KeyD" ? 68 : code === "KeyS" ? 83 : code === "Space" ? 32 : 0,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function setHold(bridge, name, code, key, on) {
  if (bridge.keys[name] === on) return;
  bridge.keys[name] = on;
  const bus = ensureInputBus();
  if (name in bus) bus[name] = on ? 1 : 0;
  dispatchKey(bridge, code, key, on);
}

function pulseKey(bridge, code, key, ms = 60) {
  const bus = ensureInputBus();
  if (code === "Space") {
    bus.jump = 1;
  }
  dispatchKey(bridge, code, key, true);
  setTimeout(() => dispatchKey(bridge, code, key, false), ms);
}

function pulseClick(bridge, ms = 90) {
  const bus = ensureInputBus();
  bus.firePulse = 1;
  bus.fire = 1;
  const el = target(bridge);
  if (el) {
    focusGame(bridge);
    const down = new MouseEvent("mousedown", { button: 0, buttons: 1, bubbles: true, cancelable: true, clientX: el.clientWidth / 2, clientY: el.clientHeight / 2 });
    const up = new MouseEvent("mouseup", { button: 0, buttons: 0, bubbles: true, cancelable: true, clientX: el.clientWidth / 2, clientY: el.clientHeight / 2 });
    el.dispatchEvent(down);
    window.dispatchEvent(down);
    setTimeout(() => {
      el.dispatchEvent(up);
      window.dispatchEvent(up);
      bus.fire = 0;
    }, ms);
  } else {
    setTimeout(() => { bus.fire = 0; }, ms);
  }
}

function releaseAll(bridge) {
  setHold(bridge, "w", "KeyW", "w", false);
  setHold(bridge, "a", "KeyA", "a", false);
  setHold(bridge, "d", "KeyD", "d", false);
  setHold(bridge, "s", "KeyS", "s", false);
}

function collectPeaks(hist, t) {
  const punch = {
    L: hist.peakVelSince(t - 250, (a, b, dt) => {
      const H = b.d.H || 1;
      const p0 = a.d.j.lw, p1 = b.d.j.lw;
      if (!p0 || !p1) return 0;
      return Math.hypot(p1.x - p0.x, p1.y - p0.y) / dt / H;
    }),
    R: hist.peakVelSince(t - 250, (a, b, dt) => {
      const H = b.d.H || 1;
      const p0 = a.d.j.rw, p1 = b.d.j.rw;
      if (!p0 || !p1) return 0;
      return Math.hypot(p1.x - p0.x, p1.y - p0.y) / dt / H;
    }),
  };
  const kick = {
    L: hist.peakVelSince(t - 300, (a, b, dt) => {
      const H = b.d.H || 1;
      const p0 = a.d.j.la, p1 = b.d.j.la;
      if (!p0 || !p1) return 0;
      return Math.hypot(p1.x - p0.x, p1.y - p0.y) / dt / H;
    }),
    R: hist.peakVelSince(t - 300, (a, b, dt) => {
      const H = b.d.H || 1;
      const p0 = a.d.j.ra, p1 = b.d.j.ra;
      if (!p0 || !p1) return 0;
      return Math.hypot(p1.x - p0.x, p1.y - p0.y) / dt / H;
    }),
  };
  return { punch, kick, squatDown: 0 };
}

function updateRun(bridge, d, t) {
  const r = bridge.run;
  const aL = d.ankleLRise || 0;
  const aR = d.ankleRRise || 0;
  // Kick wins over run
  if (aL >= KICK_ANKLE || aR >= KICK_ANKLE) {
    r.active = false;
    r.cycles = 0;
    setHold(bridge, "w", "KeyW", "w", false);
    return;
  }
  let side = 0;
  if (aL >= RUN_MIN && aL <= RUN_MAX && aL > aR) side = -1;
  else if (aR >= RUN_MIN && aR <= RUN_MAX && aR > aL) side = 1;
  if (side && side !== r.lastSide && t - r.lastRiseT > 120) {
    if (r.lastSide) r.cycles += 1;
    r.lastSide = side;
    r.lastRiseT = t;
  }
  if (r.cycles >= 2) {
    r.active = true;
    r.stopSince = 0;
    setHold(bridge, "w", "KeyW", "w", true);
    if (!bridge.label || t - bridge.labelT > 200) {
      bridge.label = "跑";
      bridge.labelT = t;
    }
  }
  const quiet = aL < RUN_MIN && aR < RUN_MIN;
  if (r.active && quiet) {
    if (!r.stopSince) r.stopSince = t;
    if (t - r.stopSince >= RUN_STOP_MS) {
      r.active = false;
      r.cycles = 0;
      r.lastSide = 0;
      r.stopSince = 0;
      setHold(bridge, "w", "KeyW", "w", false);
    }
  } else if (!quiet) {
    r.stopSince = 0;
  }
}

function updateLean(bridge, d) {
  const lat = d.lateral || 0;
  const lean = d.leanDeg || 0;
  const left = lat <= -LEAN_HOLD || lean <= -LEAN_LEAN;
  const right = lat >= LEAN_HOLD || lean >= LEAN_LEAN;
  setHold(bridge, "a", "KeyA", "a", left && !right);
  setHold(bridge, "d", "KeyD", "d", right && !left);
}

function ensureCalib(bridge, d) {
  if (bridge.calib) return;
  if (!d || !d.H || !d.S) return;
  bridge.calibSamples.push({ H: d.H, S: d.S, midX: d.com?.x ?? 0.5 });
  if (bridge.calibSamples.length < 12) return;
  const n = bridge.calibSamples.length;
  const avg = bridge.calibSamples.reduce(
    (a, s) => ({ H: a.H + s.H, S: a.S + s.S, midX: a.midX + s.midX }),
    { H: 0, S: 0, midX: 0 },
  );
  bridge.calib = { H: avg.H / n, S: avg.S / n, midX: avg.midX / n };
  bridge.status = "calibrated";
}

export function stepBridge(bridge, videoEl, t) {
  if (!bridge.landmarker || !videoEl || videoEl.readyState < 2) return;
  const res = bridge.landmarker.detectForVideo(videoEl, t);
  const lm = res?.landmarks?.[0];
  if (!lm) {
    bridge.lastT = t;
    return;
  }
  const aligned = alignLandmarks(lm, {
    previewMirror: isMirrored(bridge.cam),
    leftRightSwap: false,
  });
  const smoothed = bridge.smoother.push(aligned, t);
  let d = derive(smoothed.lm, bridge.calib);
  ensureCalib(bridge, d);
  if (bridge.calib) d = derive(smoothed.lm, bridge.calib);
  bridge.hist.push(d, t);
  const vel = bridge.hist.velocity(t);
  const peaks = collectPeaks(bridge.hist, t);
  const events = stepMotion(bridge.motion, d, vel, t, peaks, { axisDodge: false });
  tickRecoveries(bridge.motion, d, t);

  updateRun(bridge, d, t);
  updateLean(bridge, d);

  for (const e of events) {
    if (e.type === "jump") {
      pulseKey(bridge, "Space", " ", 70);
      bridge.label = "跳";
      bridge.labelT = t;
    } else if (e.type === "punch") {
      pulseClick(bridge, 100);
      bridge.label = "手打";
      bridge.labelT = t;
    } else if (e.type === "kick" || e.type === "knee" || e.type === "foot") {
      // Kick must not count as run
      bridge.run.active = false;
      bridge.run.cycles = 0;
      setHold(bridge, "w", "KeyW", "w", false);
      pulseClick(bridge, 100);
      bridge.label = e.type === "knee" ? "腳踢" : "腳踢";
      bridge.labelT = t;
    } else if (e.type === "sidestep" || e.type === "dodge") {
      // lean holds handle continuous A/D; pulse if needed
    }
    const lab = labelForEvent(e);
    if (lab && e.type !== "punch" && e.type !== "kick" && e.type !== "jump") {
      // keep punch/kick/jump Chinese labels above
    }
  }
  if (bridge.keys.a && t - bridge.labelT > 180) {
    bridge.label = "左移";
    bridge.labelT = t;
  } else if (bridge.keys.d && t - bridge.labelT > 180) {
    bridge.label = "右移";
    bridge.labelT = t;
  }
  bridge.lastT = t;
}
