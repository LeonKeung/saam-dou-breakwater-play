import { LANDMARK as L, COM_HIP_WEIGHT, COM_SHOULDER_WEIGHT, FILTER, PUNCH } from "./config.js";

export function mid(a, b) {
  if (!a || !b) return null;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2 };
}

export function dist(a, b) {
  if (!a || !b) return 0;
  const dz = (a.z || 0) - (b.z || 0);
  return Math.hypot(a.x - b.x, a.y - b.y, dz);
}

export function dist2(a, b) {
  if (!a || !b) return 0;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function vis(p) {
  if (!p) return 0;
  const v = p.visibility ?? p.presence ?? 0;
  return v;
}

export function angleDeg(a, b, c) {
  if (!a || !b || !c) return 0;
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const d = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (d < 1e-8) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / d));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function headRef(lm) {
  const le = lm[L.LEFT_EAR], re = lm[L.RIGHT_EAR];
  if (le && re && vis(le) >= FILTER.minJointVis && vis(re) >= FILTER.minJointVis) {
    return mid(le, re);
  }
  return lm[L.NOSE] || mid(le, re);
}

/** Apply preview mirror in x, then optional extra flip so player-left is decreasing x. */
export function alignLandmarks(raw, { previewMirror = true, leftRightSwap = false, alreadyAligned = false } = {}) {
  if (!raw) return null;
  if (alreadyAligned) return raw.map((p) => (p ? { x: p.x, y: p.y, z: p.z || 0, visibility: vis(p) } : p));
  const flip = previewMirror !== leftRightSwap ? false : true;
  // Front + mirror, no swap: previewMirror=true, swap=false → flip=false after we already mirror?
  // We always apply previewMirror first to match overlay, then maybe invert x again
  // so anatomical left sits on smaller x when that matches "player left = negative".
  const out = raw.map((p) => {
    if (!p) return p;
    let x = previewMirror ? 1 - p.x : p.x;
    return { x, y: p.y, z: p.z || 0, visibility: vis(p) };
  });
  // After preview alignment, front+mirrored: player's left is smaller x (good).
  // Rear + no mirror: player's left is larger x — flip around 0.5 so left is smaller x.
  // leftRightSwap inverts that mapping.
  const needSignFlip = (!previewMirror) !== leftRightSwap;
  if (needSignFlip) {
    for (const p of out) {
      if (p) p.x = 1 - p.x;
    }
  }
  return out;
}

export function cloneLm(lm) {
  return lm.map((p) => (p ? { x: p.x, y: p.y, z: p.z || 0, visibility: vis(p) } : null));
}

export class PoseSmoother {
  constructor() {
    this.buf = [];
  }

  push(lm, t) {
    const item = { t, lm: cloneLm(lm) };
    this.buf.push(item);
    while (this.buf.length > FILTER.positionAvgFrames) this.buf.shift();
    const n = this.buf.length;
    const avg = new Array(33);
    for (let i = 0; i < 33; i++) {
      let x = 0, y = 0, z = 0, v = 0, c = 0;
      for (const b of this.buf) {
        const p = b.lm[i];
        if (!p) continue;
        x += p.x; y += p.y; z += p.z; v += p.visibility; c++;
      }
      avg[i] = c ? { x: x / c, y: y / c, z: z / c, visibility: v / c } : null;
    }
    return { t, lm: avg, n };
  }

  reset() {
    this.buf = [];
  }
}

function get(lm, i) {
  return lm?.[i] || null;
}

export function jointsOf(lm) {
  const ls = get(lm, L.LEFT_SHOULDER), rs = get(lm, L.RIGHT_SHOULDER);
  const lh = get(lm, L.LEFT_HIP), rh = get(lm, L.RIGHT_HIP);
  const lk = get(lm, L.LEFT_KNEE), rk = get(lm, L.RIGHT_KNEE);
  const la = get(lm, L.LEFT_ANKLE), ra = get(lm, L.RIGHT_ANKLE);
  const lw = get(lm, L.LEFT_WRIST), rw = get(lm, L.RIGHT_WRIST);
  const le = get(lm, L.LEFT_ELBOW), re = get(lm, L.RIGHT_ELBOW);
  const head = headRef(lm);
  const shoulderMid = mid(ls, rs);
  const hipMid = mid(lh, rh);
  const ankleMid = mid(la, ra);
  return { ls, rs, lh, rh, lk, rk, la, ra, lw, rw, le, re, head, shoulderMid, hipMid, ankleMid };
}

export function derive(lm, calib = null, opts = {}) {
  const j = jointsOf(lm);
  const instS = j.shoulderMid && j.ls && j.rs ? dist2(j.ls, j.rs) : 0;
  const instH = j.head && j.ankleMid ? dist2(j.head, j.ankleMid) : 0;
  const S = calib?.S || instS || 0.2;
  const H = calib?.H || instH || 0.76;
  const com = j.hipMid && j.shoulderMid
    ? {
        x: COM_HIP_WEIGHT * j.hipMid.x + COM_SHOULDER_WEIGHT * j.shoulderMid.x,
        y: COM_HIP_WEIGHT * j.hipMid.y + COM_SHOULDER_WEIGHT * j.shoulderMid.y,
      }
    : j.hipMid || j.shoulderMid;

  const midX = calib?.midX ?? (j.shoulderMid && com ? (j.shoulderMid.x + com.x) / 2 : 0.5);
  const shoulderDispS = j.shoulderMid && S ? (j.shoulderMid.x - midX) / S : 0;
  const comDispS = com && S ? (com.x - midX) / S : 0;
  // Average of the two normalized displacements. Negative = player left.
  const lateral = (shoulderDispS + comDispS) / 2;

  // Lean: shoulder→hip vs vertical. Player-left lean is negative (smaller x is left).
  let leanDeg = 0;
  if (j.shoulderMid && j.hipMid) {
    const dx = j.shoulderMid.x - j.hipMid.x;
    const dy = j.hipMid.y - j.shoulderMid.y; // down positive
    leanDeg = (Math.atan2(dx, Math.max(dy, 1e-6)) * 180) / Math.PI;
  }

  const kneeL = angleDeg(j.lh, j.lk, j.la);
  const kneeR = angleDeg(j.rh, j.rk, j.ra);
  const elbowL = angleDeg(j.ls, j.le, j.lw);
  const elbowR = angleDeg(j.rs, j.re, j.rw);

  // Thigh lift vs straight down. Image y increases downward, so down is +y.
  function thighLift(hip, knee) {
    if (!hip || !knee) return 0;
    const dx = knee.x - hip.x;
    const dy = knee.y - hip.y;
    const down = Math.atan2(dx, Math.max(dy, 1e-6));
    return (Math.abs(down) * 180) / Math.PI;
  }
  const thighL = thighLift(j.lh, j.lk);
  const thighR = thighLift(j.rh, j.rk);

  const hipY0 = calib?.hipY ?? j.hipMid?.y ?? 0.5;
  // Up is positive. y increases downward, so drop in y is negative displacement.
  const hipVert = j.hipMid && H ? (hipY0 - j.hipMid.y) / H : 0;
  const ankleLY0 = calib?.ankleLY ?? j.la?.y ?? 0.88;
  const ankleRY0 = calib?.ankleRY ?? j.ra?.y ?? 0.88;
  const ankleLRise = j.la && H ? (ankleLY0 - j.la.y) / H : 0;
  const ankleRRise = j.ra && H ? (ankleRY0 - j.ra.y) / H : 0;

  const wristShoulderL = j.lw && j.ls && S ? dist2(j.lw, j.ls) / S : 0;
  const wristShoulderR = j.rw && j.rs && S ? dist2(j.rw, j.rs) / S : 0;

  const hang = calib?.hang || defaultHang(j, S, H);
  const wristInHangL = inHang(j.lw, j.ls, hang.l, S, H);
  const wristInHangR = inHang(j.rw, j.rs, hang.r, S, H);

  const shoulderDropS = j.ls && j.rs && S ? Math.abs(j.ls.y - j.rs.y) / S : 0;

  return {
    j,
    S,
    H,
    instS,
    instH,
    com,
    midX,
    lateral,
    leanDeg,
    kneeL,
    kneeR,
    elbowL,
    elbowR,
    thighL,
    thighR,
    hipVert,
    ankleLRise,
    ankleRRise,
    wristShoulderL,
    wristShoulderR,
    wristInHangL,
    wristInHangR,
    shoulderDropS,
    vis: visMap(lm),
  };
}

function defaultHang(j, S, H) {
  return {
    l: { sx: j.ls?.x ?? 0.4, sy: j.ls?.y ?? 0.28 },
    r: { sx: j.rs?.x ?? 0.6, sy: j.rs?.y ?? 0.28 },
  };
}

export function inHang(wrist, shoulder, hang, S, H) {
  if (!wrist || !shoulder) return false;
  const hx = hang?.sx ?? shoulder.x;
  const horiz = Math.abs(wrist.x - hx);
  const below = wrist.y - shoulder.y;
  return horiz < PUNCH.hangHorizS * S && below >= PUNCH.hangBelowH * H;
}

function visMap(lm) {
  const idx = [
    L.NOSE, L.LEFT_EAR, L.RIGHT_EAR,
    L.LEFT_SHOULDER, L.RIGHT_SHOULDER,
    L.LEFT_ELBOW, L.RIGHT_ELBOW,
    L.LEFT_WRIST, L.RIGHT_WRIST,
    L.LEFT_HIP, L.RIGHT_HIP,
    L.LEFT_KNEE, L.RIGHT_KNEE,
    L.LEFT_ANKLE, L.RIGHT_ANKLE,
  ];
  const m = {};
  for (const i of idx) m[i] = vis(get(lm, i));
  return m;
}

export function minVis(d, keys) {
  let m = 1;
  for (const k of keys) {
    const v = d.vis[k] ?? 0;
    if (v < m) m = v;
  }
  return m;
}

export function avgVis(d, keys) {
  if (!keys.length) return 0;
  return keys.reduce((s, k) => s + (d.vis[k] ?? 0), 0) / keys.length;
}

export function allInFrame(j, marginX = 0.08, marginY = 0.05) {
  const pts = [j.head, j.ls, j.rs, j.lh, j.rh, j.lk, j.rk, j.la, j.ra];
  for (const p of pts) {
    if (!p) return false;
    if (p.x < marginX || p.x > 1 - marginX) return false;
    if (p.y < marginY || p.y > 1 - marginY) return false;
  }
  return true;
}

export function wristsInFrame(j, marginX = 0.08, marginY = 0.05) {
  for (const p of [j.lw, j.rw]) {
    if (!p) return false;
    if (p.x < marginX || p.x > 1 - marginX) return false;
    if (p.y < marginY || p.y > 1 - marginY) return false;
  }
  return true;
}

/** History of derived snapshots used for velocities. */
export class DerivedHistory {
  constructor() {
    this.buf = [];
  }

  push(d, t) {
    this.buf.push({ t, d });
    while (this.buf.length > 16) this.buf.shift();
  }

  reset() {
    this.buf = [];
  }

  atOrBefore(t, windowMs = FILTER.velocityWindowMs) {
    const target = t - windowMs;
    let best = this.buf[0];
    for (const b of this.buf) {
      if (b.t <= target) best = b;
    }
    return best;
  }

  velocity(t, windowMs = FILTER.velocityWindowMs) {
    const prev = this.atOrBefore(t, windowMs);
    const cur = this.buf[this.buf.length - 1];
    if (!prev || !cur || cur.t <= prev.t) {
      return emptyVel();
    }
    const dt = (cur.t - prev.t) / 1000;
    const H = cur.d.H || 1;
    const S = cur.d.S || 1;
    const j0 = prev.d.j, j1 = cur.d.j;
    const v = (a, b) => (a && b ? { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt, z: ((b.z || 0) - (a.z || 0)) / dt } : { x: 0, y: 0, z: 0 });
    const wristL = v(j0.lw, j1.lw);
    const wristR = v(j0.rw, j1.rw);
    const ankleL = v(j0.la, j1.la);
    const ankleR = v(j0.ra, j1.ra);
    const hip = v(j0.hipMid, j1.hipMid);
    const kneeL = v(j0.lk, j1.lk);
    const kneeR = v(j0.rk, j1.rk);
    const com = v(prev.d.com, cur.d.com);
    // Up is negative y; report up-positive speeds in H/s
    const speedH = (vel) => Math.hypot(vel.x, vel.y) / H;
    const upH = (vel) => -vel.y / H;
    // Toward-camera is negative z in the pose factory / MediaPipe convention.
    const fwdH = (vel) => -vel.z / H;
    const latH = (vel) => Math.abs(vel.x) / H;
    return {
      dt,
      lateralS: (cur.d.lateral - prev.d.lateral) / dt, // S/s (lateral already /S)
      leanDeg: (cur.d.leanDeg - prev.d.leanDeg) / dt,
      wristLSpeedH: speedH(wristL),
      wristRSpeedH: speedH(wristR),
      wristLUpH: upH(wristL),
      wristRUpH: upH(wristR),
      wristLLatH: latH(wristL),
      wristRLatH: latH(wristR),
      wristLFwdH: fwdH(wristL),
      wristRFwdH: fwdH(wristR),
      wristL: { x: wristL.x / H, y: wristL.y / H, z: wristL.z / H },
      wristR: { x: wristR.x / H, y: wristR.y / H, z: wristR.z / H },
      ankleLSpeedH: speedH(ankleL),
      ankleRSpeedH: speedH(ankleR),
      ankleLUpH: upH(ankleL),
      ankleRUpH: upH(ankleR),
      ankleLFwdH: fwdH(ankleL),
      ankleRFwdH: fwdH(ankleR),
      kneeLUpH: upH(kneeL),
      kneeRUpH: upH(kneeR),
      hipUpH: upH(hip),
      hipDownH: -upH(hip),
      comXS: com.x / S / dt,
    };
  }

  peakSince(t0, pick) {
    let peak = 0;
    for (const b of this.buf) {
      if (b.t < t0) continue;
    }
    return peak;
  }

  peakVelSince(t0, select) {
    let peak = 0;
    // Need velocities at each sample after t0. Approximate using adjacent pairs.
    for (let i = 1; i < this.buf.length; i++) {
      const a = this.buf[i - 1], b = this.buf[i];
      if (b.t < t0) continue;
      const dt = (b.t - a.t) / 1000;
      if (dt <= 0) continue;
      const val = select(a, b, dt);
      if (val > peak) peak = val;
    }
    return peak;
  }
}

function emptyVel() {
  return {
    dt: 0,
    lateralS: 0,
    leanDeg: 0,
    wristLSpeedH: 0,
    wristRSpeedH: 0,
    wristLUpH: 0,
    wristRUpH: 0,
    wristLLatH: 0,
    wristRLatH: 0,
    wristLFwdH: 0,
    wristRFwdH: 0,
    wristL: { x: 0, y: 0, z: 0 },
    wristR: { x: 0, y: 0, z: 0 },
    ankleLSpeedH: 0,
    ankleRSpeedH: 0,
    ankleLUpH: 0,
    ankleRUpH: 0,
    ankleLFwdH: 0,
    ankleRFwdH: 0,
    kneeLUpH: 0,
    kneeRUpH: 0,
    hipUpH: 0,
    hipDownH: 0,
    comXS: 0,
  };
}

export const KEY_GUIDE = [
  L.NOSE, L.LEFT_SHOULDER, L.RIGHT_SHOULDER,
  L.LEFT_HIP, L.RIGHT_HIP, L.LEFT_KNEE, L.RIGHT_KNEE,
  L.LEFT_ANKLE, L.RIGHT_ANKLE,
];

export const KEY_PUNCH_L = [L.LEFT_SHOULDER, L.LEFT_ELBOW, L.LEFT_WRIST];
export const KEY_PUNCH_R = [L.RIGHT_SHOULDER, L.RIGHT_ELBOW, L.RIGHT_WRIST];
export const KEY_KICK_L = [L.LEFT_HIP, L.LEFT_KNEE, L.LEFT_ANKLE];
export const KEY_KICK_R = [L.RIGHT_HIP, L.RIGHT_KNEE, L.RIGHT_ANKLE];
export const KEY_SQUAT = [L.LEFT_HIP, L.RIGHT_HIP, L.LEFT_KNEE, L.RIGHT_KNEE, L.LEFT_ANKLE, L.RIGHT_ANKLE];
export const KEY_LANE = [L.LEFT_SHOULDER, L.RIGHT_SHOULDER, L.LEFT_HIP, L.RIGHT_HIP];
export const KEY_CORE = [
  L.NOSE, L.LEFT_SHOULDER, L.RIGHT_SHOULDER,
  L.LEFT_HIP, L.RIGHT_HIP, L.LEFT_KNEE, L.RIGHT_KNEE,
  L.LEFT_ANKLE, L.RIGHT_ANKLE,
];
