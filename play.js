import { createBridge, loadPose, startCamera, stopBridge, stepBridge, ensureInputBus } from "./js/bridge.js";
ensureInputBus();

const $ = (id) => document.getElementById(id);
const state = {
  dur: 20,
  bridge: null,
  engineReady: false,
  starting: false,
  running: false,
  raf: 0,
};

document.body.classList.toggle("touch", matchMedia("(pointer: coarse)").matches && navigator.maxTouchPoints > 0);

$("dur-row").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-dur]");
  if (!btn) return;
  state.dur = Number(btn.dataset.dur);
  for (const b of $("dur-row").querySelectorAll(".tile")) b.classList.toggle("sel", b === btn);
});

function setErr(msg) {
  const el = $("err");
  if (!msg) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = msg;
}

function setCamStatus(text) {
  $("cam-status").textContent = text;
  const pill = $("cam-pill");
  if (pill) pill.textContent = "鏡頭：" + text;
}

async function ensureBridge() {
  if (state.bridge) return state.bridge;
  state.bridge = createBridge({ canvas: $("canvas") });
  setCamStatus("載入姿勢模型…");
  try {
    await loadPose(state.bridge);
    setCamStatus("姿勢模型就緒");
  } catch (err) {
    console.warn(err);
    setCamStatus("姿勢模型失敗（仍可用鍵盤）");
    setErr("姿勢模型載入失敗，可用鍵盤玩：" + (err?.message || err));
  }
  return state.bridge;
}

$("btn-cam").addEventListener("click", async () => {
  setErr("");
  const bridge = await ensureBridge();
  setCamStatus("請求相機權限…");
  const ok = await startCamera(bridge, $("cam"));
  if (!ok) {
    setCamStatus("相機未開：" + (bridge.error || "unknown"));
    setErr("開唔到相機。仍可按「開始遊戲」用鍵盤玩。");
    $("btn-play").disabled = false;
    return;
  }
  // mirror mini later
  $("cam-mini").srcObject = bridge.cam.stream;
  setCamStatus("相機已開");
  $("btn-play").disabled = false;
  startPoseLoop();
});

function startPoseLoop() {
  cancelAnimationFrame(state.raf);
  const loop = () => {
    state.raf = requestAnimationFrame(loop);
    const video = state.running ? $("cam-mini") : $("cam");
    if (!state.bridge?.landmarker || !video?.srcObject) return;
    stepBridge(state.bridge, video, performance.now());
    const lab = state.bridge.label;
    if ($("move-label") && lab && performance.now() - state.bridge.labelT < 600) {
      $("move-label").textContent = lab;
    } else if ($("move-label") && performance.now() - (state.bridge.labelT || 0) > 700) {
      $("move-label").textContent = state.bridge.keys?.w ? "跑" : "—";
    }
  };
  state.raf = requestAnimationFrame(loop);
}

function loadEngine() {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "game.js";
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

function updateProgress(current, total) {
  const ratio = Math.max(0, Math.min(1, current / (total || 1)));
  const n = Math.max($("meter").value, Math.floor(ratio * 100));
  $("meter").value = n;
  $("percent").value = n + "%";
  if (n >= 99) $("status").textContent = "準備甲板…";
}

window.addEventListener("game-ready", () => {
  state.running = true;
  state.starting = false;
  document.body.classList.add("in-game");
  $("loading").hidden = true;
  $("canvas").focus({ preventScroll: true });
  setCamStatus(state.bridge?.cam?.ready ? "遊戲中 · 體感開" : "遊戲中 · 鍵盤");
  // Auto-press Enter after short delay to Deploy if still on menu
  setTimeout(() => {
    const canvas = $("canvas");
    // Select survival is already forced in GDScript; send Enter to Deploy
    for (const code of [
      { code: "Digit4", key: "4", keyCode: 52 }, // Survival if menu still shows
      { code: "Enter", key: "Enter", keyCode: 13 },
    ]) {
      const ev = new KeyboardEvent("keydown", { ...code, bubbles: true, cancelable: true });
      canvas.dispatchEvent(ev);
      window.dispatchEvent(ev);
    }
  }, 1200);
});

$("btn-play").addEventListener("click", async () => {
  if (state.starting || state.running) return;
  state.starting = true;
  setErr("");
  document.body.classList.add("in-game");
  $("game-wrap").hidden = false;
  $("loading").hidden = false;
  $("status").textContent = "載入遊戲…";
  try {
    await ensureBridge();
    if (state.bridge?.cam?.ready && !$("cam-mini").srcObject) {
      $("cam-mini").srcObject = state.bridge.cam.stream;
    }
    startPoseLoop();
    const [response] = await Promise.all([fetch("sizes.json"), loadEngine()]);
    if (!response.ok) throw new Error("Missing sizes.json");
    const sizes = await response.json();
    const missing = Engine.getMissingFeatures({ threads: false });
    if (missing.length) throw new Error("需要 WebGL 2 同硬件加速");
    const config = {
      executable: "game",
      canvas: $("canvas"),
      canvasResizePolicy: 2,
      focusCanvas: true,
      fileSizes: sizes,
      persistentPaths: ["/userfs"],
      args: ["--", "--exergame", "--dur=" + state.dur],
      onProgress: updateProgress,
      onExit: () => {
        if (state.running) location.reload();
      },
    };
    const engine = new Engine(config);
    await engine.startGame();
    setTimeout(() => {
      if (!state.running) {
        setErr("遊戲啟動超時。試下刷新，或者用鍵盤版。");
        $("loading").hidden = true;
      }
    }, 60000);
  } catch (err) {
    console.error(err);
    state.starting = false;
    document.body.classList.remove("in-game");
    $("game-wrap").hidden = true;
    setErr("載入失敗：" + (err?.message || err));
  }
});

// Allow start without camera
$("btn-play").disabled = false;
setCamStatus("未開相機（可先開，或直接用鍵盤開始）");

window.addEventListener("beforeunload", () => {
  if (state.bridge) stopBridge(state.bridge);
});
