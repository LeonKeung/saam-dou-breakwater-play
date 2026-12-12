export function createCamera() {
  return {
    stream: null,
    facing: "user",
    devices: [],
    error: "",
    ready: false,
    video: null,
  };
}

export async function listCameras(cam) {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  cam.devices = all.filter((d) => d.kind === "videoinput");
  return cam.devices;
}

export async function requestCamera(cam, videoEl, facing = cam.facing || "user") {
  cam.error = "";
  if (!navigator.mediaDevices?.getUserMedia) {
    cam.error = "no-api";
    cam.ready = false;
    return false;
  }
  stopCamera(cam);
  cam.facing = facing;
  const landscape = typeof window !== "undefined" && window.innerWidth >= window.innerHeight;
  const constraints = {
    audio: false,
    video: {
      facingMode: { ideal: facing },
      width: { ideal: landscape ? 1280 : 720 },
      height: { ideal: landscape ? 720 : 1280 },
      aspectRatio: { ideal: landscape ? 16 / 9 : 9 / 16 },
      frameRate: { ideal: 30, min: 15 },
    },
  };
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    cam.stream = stream;
    cam.ready = true;
    if (videoEl) {
      videoEl.srcObject = stream;
      cam.video = videoEl;
      await videoEl.play().catch(() => {});
      applyPreviewAspect(videoEl);
    }
    await listCameras(cam);
    return true;
  } catch (err) {
    cam.ready = false;
    cam.error = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError" ? "denied" : "missing";
    return false;
  }
}

export function stopCamera(cam) {
  if (cam.stream) {
    for (const t of cam.stream.getTracks()) t.stop();
  }
  cam.stream = null;
  cam.ready = false;
}

export function isMirrored(cam) {
  return cam.facing === "user";
}

/** Size the gold preview frame to the actual stream so contain does not pillarbox inside it. */
export function applyPreviewAspect(video, box) {
  const el = video || (typeof document !== "undefined" ? document.getElementById("cam") : null);
  const frame = box || (typeof document !== "undefined" ? document.getElementById("cam-box") : null);
  if (!el?.videoWidth || !el.videoHeight) return;
  const ar = el.videoWidth / el.videoHeight;
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--cam-aspect", String(ar));
  }
  if (frame) frame.style.aspectRatio = `${el.videoWidth} / ${el.videoHeight}`;
}
