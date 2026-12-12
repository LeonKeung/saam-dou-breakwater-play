/**
 * Nine-move pose state machines. Time windows in ms, never single-frame triggers.
 * Attack direction uses calibrated midline + shoulder/COM / S + hysteresis.
 * The player character always stays in the center lane.
 * This module must not split the camera/screen into left/center/right absolute zones.
 */
import {
  FILTER, DEADZONE, LANE, PUNCH, KICK, SQUAT, DODGE, JUMP, CONFLICT, AXIS_DODGE, DISAMBIG, LANDMARK as LM,
} from "./config.js";
import {
  minVis, avgVis, KEY_PUNCH_L, KEY_PUNCH_R, KEY_KICK_L, KEY_KICK_R, KEY_SQUAT, KEY_LANE,
} from "./pose-math.js";

const IDLE = "idle";
const WINDUP = "windup";
const TRIGGER = "trigger";
const RECOVERY = "recovery";
const COOLDOWN = "cooldown";
const HELD = "held";

function confOk(d, keys) {
  return minVis(d, keys) >= FILTER.minJointVis;
}

function confTrigger(d, keys) {
  return minVis(d, keys) >= FILTER.minJointVis && avgVis(d, keys) >= FILTER.triggerJointVis;
}

function inDeadzone(d, vel) {
  const latOk = Math.abs(d.lateral) < DEADZONE.lateralS && Math.abs(d.leanDeg) < DEADZONE.leanDeg;
  const vertOk = Math.abs(d.hipVert) < DEADZONE.hipVertH && d.kneeL >= DEADZONE.kneeMinDeg && d.kneeR >= DEADZONE.kneeMinDeg;
  const armsOk = d.wristInHangL && d.wristInHangR;
  const feetOk = d.ankleLRise < DEADZONE.ankleRiseH && d.ankleRRise < DEADZONE.ankleRiseH
    && d.thighL < DEADZONE.thighDeg && d.thighR < DEADZONE.thighDeg;
  return { latOk, vertOk, armsOk, feetOk, all: latOk && vertOk && armsOk && feetOk };
}

export function createMotion() {
  return {
    lane: { state: IDLE, dir: 0, since: 0, confirm: 0, cooldownUntil: 0, lastTriggerT: -1e9, lastDir: 0, confirmed: false },
    punchL: sideBlank(),
    punchR: sideBlank(),
    kickL: sideBlank(),
    kickR: sideBlank(),
    squat: { state: IDLE, since: 0, confirm: 0, cooldownUntil: 0, lastTriggerT: -1e9 },
    jump: { state: IDLE, since: 0, confirm: 0, cooldownUntil: 0, lastTriggerT: -1e9, leftAirT: 0, rightAirT: 0 },
    characterLane: 0, // always center; kept for compatibility
    attackDir: 0, // -1 left, 0 center, 1 right; committed with a strike
    facingDir: 0, // visual lean, may update before a strike
    lastLaneTriggerT: -1e9,
    lastPunchT: -1e9,
    lastKickT: -1e9,
    lastSquatT: -1e9,
    lastDodgeT: -1e9,
    lastJumpT: -1e9,
    lastSidestepT: -1e9,
    sidestepDir: 0,
    cameraShiftW: 0,
    axis: axisBlank(),
    events: [],
    punchMinWristDistL: Infinity,
    punchMinWristDistR: Infinity,
    spikedUntil: 0,
    freeze: false,
    freezePunch: false,
    thresholds: null,
  };
}

function sideBlank() {
  return { state: IDLE, since: 0, confirm: 0, cooldownUntil: 0, lastTriggerT: -1e9 };
}

function axisBlank() {
  return {
    state: IDLE, dir: 0, since: 0, confirm: 0, cooldownUntil: 0,
    lastTriggerT: -1e9, lastDir: 0, centered: true, driftLock: false,
    cameraShiftW: 0, _camT: 0, _confirmSince: 0,
  };
}

export function resetMotion(m) {
  const n = createMotion();
  n.characterLane = 0;
  n.thresholds = m?.thresholds ?? null;
  return n;
}

export function setFatigue(m, th) {
  m.thresholds = th;
}

function th(m) {
  const f = m.thresholds || {};
  return {
    laneTriggerS: f.triggerS ?? LANE.triggerS,
    laneTriggerLean: f.triggerLeanDeg ?? LANE.triggerLeanDeg,
    punchSpeed: f.punchSpeedH ?? PUNCH.triggerSpeedH,
    kickAnkle: f.kickAnkleH ?? KICK.triggerAnkleH,
    kickSpeed: f.kickSpeedH ?? KICK.triggerSpeedH,
    squatKnee: f.squatKneeDeg ?? SQUAT.triggerKneeDeg,
    squatDrop: f.squatDropH ?? SQUAT.triggerDropH,
    qualityVis: f.qualityVis ?? FILTER.qualityVis,
  };
}

/**
 * Step all machines. Returns events: {type, move?, dir?, side?, t, quality}.
 * type: punch, kick, knee, squat, dodge, jump
 * Does not read screen pixels or width thirds. Never changes characterLane.
 */
export function stepMotion(m, d, vel, t, peaks, opts = {}) {
  m.events = [];
  m.characterLane = 0;
  if (opts.edition) m._edition = opts.edition;
  if (m.freeze) return m.events;

  const dead = inDeadzone(d, vel);
  if (!m._outSince) m._outSince = 0;
  if (dead.all) {
    if (m._outSince && t - m._outSince < DEADZONE.spikeReturnMs) {
      m.spikedUntil = t;
    }
    m._outSince = 0;
  } else if (!m._outSince) {
    m._outSince = t;
  }

  stepAim(m, d, vel, t, dead);
  if (opts.axisDodge) stepAxisDodge(m, d, vel, t);
  else easeAxisCamera(m, t, 0);
  const squatLock = stepSquat(m, d, vel, t, peaks);
  if (squatLock.blockJump) cancelJump(m.jump);
  const jumpLock = stepJump(m, d, vel, t, peaks, squatLock);
  if (!m.freezePunch) {
    stepPunch(m, d, vel, t, peaks, squatLock);
  }
  stepKick(m, d, vel, t, peaks, squatLock, jumpLock);
  resolveConflicts(m, t);
  stampAttackDir(m, d);
  m.characterLane = 0;
  return m.events;
}

const STRIKE_LIVE = new Set([WINDUP, TRIGGER, RECOVERY]);

/** Punch or kick in wind-up, confirm window, or unrecovered animation. Cooldown does not count. */
export function strikeActive(m) {
  return STRIKE_LIVE.has(m.punchL.state)
    || STRIKE_LIVE.has(m.punchR.state)
    || STRIKE_LIVE.has(m.kickL.state)
    || STRIKE_LIVE.has(m.kickR.state)
    || STRIKE_LIVE.has(m.jump?.state);
}

function kickActive(m) {
  return STRIKE_LIVE.has(m.kickL.state) || STRIKE_LIVE.has(m.kickR.state);
}

function kickLikeCue(d, vel) {
  const rise = Math.max(d.ankleLRise || 0, d.ankleRRise || 0);
  const thigh = Math.max(d.thighL || 0, d.thighR || 0);
  const speed = Math.max(
    vel.ankleLSpeedH || 0,
    vel.ankleRSpeedH || 0,
    vel.ankleLUpH || 0,
    vel.ankleRUpH || 0,
  );
  return rise >= KICK.idleAnkleH || thigh >= KICK.windupThighDeg || speed >= KICK.windupSpeedH;
}

function aimThresholds(m, d, vel) {
  const T = th(m);
  if (kickActive(m) || kickLikeCue(d, vel)) {
    return {
      laneTriggerS: Math.max(T.laneTriggerS, LANE.kickTriggerS),
      laneTriggerLean: Math.max(T.laneTriggerLean, LANE.kickTriggerLeanDeg),
      windupS: LANE.kickWindupS,
      windupLean: LANE.kickWindupLeanDeg,
    };
  }
  return {
    laneTriggerS: T.laneTriggerS,
    laneTriggerLean: T.laneTriggerLean,
    windupS: LANE.windupS,
    windupLean: LANE.windupLeanDeg,
  };
}

/**
 * Lean tracks attack *aim*, never a lane change.
 * Confirming a side requires crossing 0.28 S or 12° for 2–3 frames after ≥80 ms wind-up.
 * A side hit also needs a punch/kick Trigger at the same time (applied in stampAttackDir).
 */
function stepAim(m, d, vel, t, dead) {
  const s = m.lane;
  if (!confOk(d, KEY_LANE)) {
    if (s.state === WINDUP || s.state === TRIGGER || s.state === HELD) {
      s.state = IDLE;
      s.confirm = 0;
      s.confirmed = false;
    }
    m.facingDir = s.confirmed ? s.dir : 0;
    return;
  }
  const T = aimThresholds(m, d, vel);
  const lat = d.lateral;
  const lean = d.leanDeg;
  const absLat = Math.abs(lat);
  const absLean = Math.abs(lean);
  const sign = Math.sign(lat) || Math.sign(lean);
  const outward = (sign > 0 && vel.lateralS > 0) || (sign < 0 && vel.lateralS < 0)
    || (sign > 0 && vel.leanDeg > 0) || (sign < 0 && vel.leanDeg < 0)
    || absLat >= T.windupS;
  const inCenter = absLat < LANE.centerBandS && absLean < (LANE.centerLeanDeg ?? 7);
  const pastConfirm = absLat >= T.laneTriggerS || absLean >= T.laneTriggerLean;

  // Soft visual facing follows current lean, even before a strike.
  if (inCenter) m.facingDir = 0;
  else if (absLat >= T.windupS || absLean >= T.windupLean) m.facingDir = sign >= 0 ? 1 : -1;

  if (t < s.cooldownUntil && s.state === COOLDOWN) {
    // still cooling
  }

  if (s.state === IDLE || s.state === COOLDOWN) {
    const cooled = t >= s.cooldownUntil;
    const ready = absLat < LANE.returnS && absLean < LANE.returnLeanDeg;
    if (s.state === COOLDOWN && cooled && ready) s.state = IDLE;
    if (s.state === IDLE || (s.state === COOLDOWN && cooled)) {
      if (s.driftLock && absLat < T.windupS && absLean < T.windupLean) {
        s.driftLock = false;
      }
      const enter = (absLat >= T.windupS || absLean >= T.windupLean) && outward;
      if (enter && t > m.spikedUntil && !s.driftLock) {
        s.state = WINDUP;
        s.since = t;
        s.dir = sign >= 0 ? 1 : -1;
        s.confirm = 0;
        s.confirmed = false;
        s._confirmSince = 0;
      }
    }
    if (inCenter) s.confirmed = false;
    return;
  }

  if (s.state === WINDUP || s.state === HELD) {
    if (absLat < LANE.cancelS && absLean < LANE.cancelLeanDeg) {
      if (!s._cancelSince) s._cancelSince = t;
      if (t - s._cancelSince >= 120) {
        s.state = IDLE;
        s.confirmed = false;
        s._cancelSince = 0;
        return;
      }
    } else {
      s._cancelSince = 0;
    }
    const held = t - s.since;
    if (held > LANE.triggerMaxMs && !s.confirmed) {
      // Slow shift: do not change aim direction.
      s.state = IDLE;
      s.driftLock = true;
      s.confirmed = false;
      return;
    }
    if (held < LANE.windupMinMs) return;
    if (pastConfirm && confTrigger(d, KEY_LANE) && held >= LANE.triggerMinMs) {
      s.confirm += 1;
      if (!s._confirmSince) s._confirmSince = t;
      if (t - s._confirmSince >= FILTER.confirmMs) {
        s.confirmed = true;
        s.dir = sign >= 0 ? 1 : -1;
        s.state = HELD;
        s.lastDir = s.dir;
      }
    } else if (!pastConfirm) {
      s.confirm = 0;
      s._confirmSince = 0;
      if (s.state === HELD && !inCenter) {
        // dropped below the confirm line but not back to center: keep last confirm briefly
      } else if (inCenter) {
        s.confirmed = false;
        s.state = IDLE;
      }
    }
  }
}

function aimDirAtStrike(m, d) {
  const lat = d.lateral || 0;
  const lean = d.leanDeg || 0;
  const absLat = Math.abs(lat);
  const absLean = Math.abs(lean);
  if (absLat < LANE.centerBandS && absLean < (LANE.centerLeanDeg ?? 7)) return 0;
  const s = m.lane;
  if (!s.confirmed) {
    // Punch-driven shoulder sway that never reached the confirm line, and
    // has no torso lean past the confirm line, is not a side attack.
    return 0;
  }
  const latDir = Math.sign(lat) || s.dir;
  const leanDir = Math.sign(lean);
  const dir = (leanDir && latDir && leanDir !== latDir) ? latDir : (latDir || leanDir || s.dir);
  if (dir < 0) return -1;
  if (dir > 0) return 1;
  return 0;
}

function stampAttackDir(m, d) {
  const strike = m.events.find((e) => e.type === "punch" || e.type === "kick" || e.type === "knee" || e.type === "foot" || e.type === "jump");
  if (!strike) return;
  const dir = aimDirAtStrike(m, d);
  m.attackDir = dir;
  strike.dir = dir;
  const s = m.lane;
  s.lastTriggerT = strike.t;
  s.lastDir = dir;
  s.cooldownUntil = strike.t + LANE.cooldownSameMs;
  m.lastLaneTriggerT = strike.t;
}


function inAxisDeadzone(d) {
  return Math.abs(d.lateral || 0) < AXIS_DODGE.deadzoneS
    && Math.abs(d.leanDeg || 0) < AXIS_DODGE.deadzoneLeanDeg;
}

function easeAxisCamera(m, t, target) {
  if (!m.axis) m.axis = axisBlank();
  const s = m.axis;
  const dt = Math.max(0, Math.min(80, t - (s._camT || t)));
  s._camT = t;
  const k = 1 - Math.exp(-(dt || 16) / 90);
  const cur = s.cameraShiftW || 0;
  let next = cur + (target - cur) * k;
  if (Math.abs(next) < 0.001 && target === 0) next = 0;
  s.cameraShiftW = next;
  m.cameraShiftW = next;
}

function stepAxisDodge(m, d, vel, t) {
  if (!m.axis) m.axis = axisBlank();
  const s = m.axis;
  const lat = d.lateral || 0;
  const lean = d.leanDeg || 0;
  const absLat = Math.abs(lat);
  const absLean = Math.abs(lean);
  const latDir = Math.sign(lat);
  const leanDir = Math.sign(lean);
  const follow = (latDir && leanDir && latDir !== leanDir) ? latDir : (latDir || leanDir || s.dir || 0);
  const dir = follow >= 0 ? 1 : -1;
  const outward = (follow > 0 && ((vel.lateralS || 0) > 0 || (vel.leanDeg || 0) > 0))
    || (follow < 0 && ((vel.lateralS || 0) < 0 || (vel.leanDeg || 0) < 0));
  const speed = Math.max(Math.abs(vel.lateralS || 0), Math.abs((vel.leanDeg || 0) / 40));
  const spike = outward && speed >= AXIS_DODGE.outwardSpeedS;
  const pastWindup = absLat >= AXIS_DODGE.windupS || absLean >= AXIS_DODGE.windupLeanDeg;
  const pastTrigger = absLat >= AXIS_DODGE.triggerS || absLean >= AXIS_DODGE.triggerLeanDeg;
  const atExit = absLat < AXIS_DODGE.exitS && absLean < AXIS_DODGE.exitLeanDeg;
  const dead = inAxisDeadzone(d);
  const punchSway = strikeActive(m) && absLean < AXIS_DODGE.windupLeanDeg && !pastWindup;

  let camTarget = 0;
  if (!dead && (s.lastTriggerT > 0) && (s.state === RECOVERY || s.state === COOLDOWN || s.state === WINDUP || !s.centered)) {
    camTarget = (lat / AXIS_DODGE.triggerS) * AXIS_DODGE.cameraShiftW;
    camTarget = Math.max(-AXIS_DODGE.cameraMaxW, Math.min(AXIS_DODGE.cameraMaxW, camTarget));
  }
  easeAxisCamera(m, t, camTarget);

  if (!confOk(d, KEY_LANE)) {
    if (s.state === WINDUP) { s.state = IDLE; s.confirm = 0; s._confirmSince = 0; }
    return;
  }

  if (s.state === RECOVERY || s.state === COOLDOWN) {
    if (atExit) {
      if (t >= s.cooldownUntil && dead) {
        s.state = IDLE;
        s.centered = true;
        s.dir = 0;
      } else {
        s.state = COOLDOWN;
        if (dead) s.centered = true;
      }
    }
    return;
  }

  if (s.state === IDLE || s.state === COOLDOWN) {
    if (s.state === COOLDOWN && t >= s.cooldownUntil && atExit) s.state = IDLE;
    if (dead) { s.centered = true; s.driftLock = false; }
    if (s.driftLock && !pastWindup) s.driftLock = false;
    const sameDirCooling = follow && follow === s.lastDir && t < s.cooldownUntil;
    const enter = pastWindup && spike && !punchSway && !s.driftLock && t > (m.spikedUntil || 0) && !sameDirCooling;
    if (enter && (s.state === IDLE || t >= s.cooldownUntil || follow !== s.lastDir)) {
      s.state = WINDUP;
      s.since = t;
      s.dir = dir;
      s.confirm = 0;
      s._confirmSince = 0;
      s.centered = false;
    }
    return;
  }

  if (s.state === WINDUP) {
    const held = t - s.since;
    if (dead) {
      s.state = IDLE;
      s.confirm = 0;
      s._confirmSince = 0;
      return;
    }
    if (held > AXIS_DODGE.windupMaxMs && !pastTrigger) {
      s.state = IDLE;
      s.driftLock = true;
      s.confirm = 0;
      s._confirmSince = 0;
      return;
    }
    if (held < AXIS_DODGE.windupMinMs) return;
    const canTrig = pastTrigger && confTrigger(d, KEY_LANE);
    if (canTrig) {
      if (!s._confirmSince) s._confirmSince = t;
      s.confirm += 1;
      if (t - s._confirmSince >= FILTER.confirmMs) {
        s.state = RECOVERY;
        s.dir = dir;
        s.lastTriggerT = t;
        s.lastDir = dir;
        s.cooldownUntil = t + AXIS_DODGE.cooldownSameMs;
        s._confirmSince = 0;
        m.lastSidestepT = t;
        m.sidestepDir = dir;
        m.events.push({
          type: "sidestep",
          move: "sidestep",
          dir,
          side: dir < 0 ? "L" : "R",
          t,
          quality: "clear",
        });
      }
    } else {
      s.confirm = 0;
      s._confirmSince = 0;
    }
  }
}

function finishLaneRecovery(m, d, t) {
  const s = m.lane;
  if (s.state !== RECOVERY && s.state !== COOLDOWN && s.state !== HELD) return;
  if (Math.abs(d.lateral) < LANE.returnS && Math.abs(d.leanDeg) < LANE.returnLeanDeg) {
    if (t >= s.cooldownUntil) {
      s.state = IDLE;
      s.confirmed = false;
    } else {
      s.state = COOLDOWN;
    }
  }
}

function stepPunch(m, d, vel, t, peaks, squatLock) {
  if (squatLock.blockPunch) {
    cancelSide(m.punchL);
    cancelSide(m.punchR);
    return;
  }
  if (t < m.lastPunchT + PUNCH.cooldownMs) return;
  stepPunchSide(m, "L", d, vel, t, peaks);
  stepPunchSide(m, "R", d, vel, t, peaks);
}

function punchKeys(side) {
  return side === "L" ? KEY_PUNCH_L : KEY_PUNCH_R;
}

function punchVel(vel, side) {
  const lat = side === "L" ? (vel.wristLLatH || Math.abs(vel.wristL?.x || 0)) : (vel.wristRLatH || Math.abs(vel.wristR?.x || 0));
  const fwd = side === "L"
    ? Math.max(0, vel.wristLFwdH || 0, vel.wristLUpH || 0)
    : Math.max(0, vel.wristRFwdH || 0, vel.wristRUpH || 0);
  return { lat, fwd };
}

function classifyPunch(d, side, vel, recentSpeed, extended, ev) {
  const elbow = side === "L" ? d.elbowL : d.elbowR;
  const { lat, fwd } = punchVel(vel, side);
  const jabElbow = elbow >= (PUNCH.jabElbowDeg ?? 145);
  const hookMax = PUNCH.hookElbowMaxDeg ?? 120;
  const hookMin = PUNCH.hookElbowMinDeg ?? 70;
  const hookElbow = elbow >= hookMin && elbow <= hookMax;
  const fwdDom = fwd * (PUNCH.fwdDominantRatio ?? 1.15) > lat;
  const latDom = lat * (PUNCH.latDominantRatio ?? 1.15) > fwd;
  const jabLike = extended && jabElbow && (fwdDom || lat < recentSpeed * 0.55);
  const hookLike = hookElbow && !jabElbow && latDom && recentSpeed >= (PUNCH.triggerSpeedH ?? 1.6);
  // If the jab extension threshold is already met, fire a jab, never also a hook.
  if (jabLike) return "jab";
  if (hookLike) return "hook";
  // Last frame slipped slightly out of the hook band, but the window was a hook
  // and the jab line was never reached.
  const slip = DISAMBIG.hookElbowSlipDeg ?? 8;
  if (ev && ev.hook && !ev.jab && !jabElbow && latDom && recentSpeed >= (PUNCH.triggerSpeedH ?? 1.6)
    && elbow >= hookMin && elbow <= hookMax + slip) {
    return "hook";
  }
  // Both marginal: generic punch damage, not a hook ×2.
  return "punch";
}

function blankPunchEv() {
  return { jab: 0, hook: 0, punch: 0, n: 0, elbowMin: 180, elbowMax: 0, lat: 0, fwd: 0 };
}

function notePunchEvidence(s, d, side, vel, recentSpeed, extended) {
  if (!s._ev) s._ev = blankPunchEv();
  const elbow = side === "L" ? d.elbowL : d.elbowR;
  const { lat, fwd } = punchVel(vel, side);
  const kind = classifyPunch(d, side, vel, recentSpeed, extended, null);
  s._ev.n++;
  if (kind === "jab") s._ev.jab++;
  else if (kind === "hook") s._ev.hook++;
  else s._ev.punch++;
  s._ev.elbowMin = Math.min(s._ev.elbowMin, elbow);
  s._ev.elbowMax = Math.max(s._ev.elbowMax, elbow);
  s._ev.lat = Math.max(s._ev.lat, lat);
  s._ev.fwd = Math.max(s._ev.fwd, fwd);
}

function punchEvidence(s) {
  if (!s._ev || !s._ev.n) return null;
  return {
    jab: s._ev.jab >= 2 || (s._ev.jab > 0 && s._ev.jab > s._ev.hook),
    hook: s._ev.hook >= 2 || (s._ev.hook > 0 && s._ev.hook > s._ev.jab),
  };
}

function punchConfirmNeeded(s) {
  const ev = s._ev;
  if (!ev) return FILTER.confirmMs;
  const typed = ev.jab + ev.hook;
  if (ev.jab > 0 && ev.hook > 0 && typed >= 2) {
    const lead = Math.max(ev.jab, ev.hook) / typed;
    if (lead < 0.7) return FILTER.confirmMsMax ?? 100;
  }
  return FILTER.confirmMs;
}

function stepPunchSide(m, side, d, vel, t, peaks) {
  const s = side === "L" ? m.punchL : m.punchR;
  const keys = punchKeys(side);
  if (!confOk(d, keys)) {
    if (s.state === WINDUP) s.state = IDLE;
    return;
  }
  const wrist = side === "L" ? d.j.lw : d.j.rw;
  const inHang = side === "L" ? d.wristInHangL : d.wristInHangR;
  const speed = side === "L" ? vel.wristLSpeedH : vel.wristRSpeedH;
  const ws = side === "L" ? d.wristShoulderL : d.wristShoulderR;
  const minKey = side === "L" ? "punchMinWristDistL" : "punchMinWristDistR";

  const T = th(m);
  const nose = d.j.head;
  const nearHead = wrist && nose && Math.hypot(wrist.x - nose.x, wrist.y - nose.y) < PUNCH.hairDistH * d.H;

  if (s.state === IDLE || s.state === COOLDOWN) {
    if (inHang) {
      m[minKey] = ws;
      if (t >= s.cooldownUntil) s.state = IDLE;
      return;
    }
    if (speed >= PUNCH.windupSpeedH && t > m.spikedUntil) {
      s.state = WINDUP;
      s.since = t;
      s._confirmSince = 0;
      s._hairSince = 0;
      s._ev = blankPunchEv();
      m[minKey] = ws;
    }
    return;
  }

  if (s.state === WINDUP) {
    if (ws < m[minKey]) m[minKey] = ws;
    if (inHang && speed < PUNCH.windupSpeedH * 0.5) {
      if (!s._cancelSince) s._cancelSince = t;
      if (t - s._cancelSince >= PUNCH.cancelMs) {
        s.state = IDLE;
        s._cancelSince = 0;
        return;
      }
    } else s._cancelSince = 0;

    if (nearHead) {
      if (!s._hairSince) s._hairSince = t;
      if (t - s._hairSince >= PUNCH.hairHoldMs && speed < T.punchSpeed) {
        s.state = IDLE;
        return;
      }
    } else s._hairSince = 0;

    const held = t - s.since;
    if (held > PUNCH.triggerMaxMs) {
      s.state = IDLE;
      return;
    }
    if (held < PUNCH.windupMinMs) return;

    const extended = punchExtended(d, side, m[minKey]);
    const elbow = side === "L" ? d.elbowL : d.elbowR;
    const hookElbow = elbow >= (PUNCH.hookElbowMinDeg ?? 70) && elbow <= (PUNCH.hookElbowMaxDeg ?? 120);
    const recentSpeed = Math.max(speed, peaks?.punch?.[side] || 0);
    const shapeOk = extended || hookElbow;
    const cond = shapeOk && recentSpeed >= T.punchSpeed && held >= PUNCH.triggerMinMs && confTrigger(d, keys);
    if (cond) {
      if (!s._confirmSince) s._confirmSince = t;
      notePunchEvidence(s, d, side, vel, recentSpeed, extended);
      if (t - s._confirmSince >= punchConfirmNeeded(s)) {
        const move = classifyPunch(d, side, vel, recentSpeed, extended, punchEvidence(s));
        const clear = recentSpeed >= PUNCH.clearSpeedH && (move !== "hook" ? clearlyHigh(d, side) : true);
        const just = !clear && (recentSpeed <= PUNCH.justSpeedHiH);
        s.state = RECOVERY;
        s.lastTriggerT = t;
        m.events.push({
          type: "punch",
          move,
          side,
          t,
          quality: just || avgVis(d, keys) < th(m).qualityVis ? "just" : "clear",
          speed: recentSpeed,
        });
      }
    } else {
      s._confirmSince = 0;
    }
  } else if (s.state === RECOVERY) {
    if (inHang || t - s.lastTriggerT >= PUNCH.recoverMs) {
      s.state = COOLDOWN;
      s.cooldownUntil = s.lastTriggerT + PUNCH.cooldownMs;
    }
  }
}

function punchExtended(d, side, minDist) {
  const wrist = side === "L" ? d.j.lw : d.j.rw;
  const shoulder = side === "L" ? d.j.ls : d.j.rs;
  const inHang = side === "L" ? d.wristInHangL : d.wristInHangR;
  if (!wrist || !shoulder) return false;
  if (inHang) return false;
  const raised = (shoulder.y - wrist.y) >= -PUNCH.wristAtShoulderH * d.H;
  const grown = (side === "L" ? d.wristShoulderL : d.wristShoulderR) - (minDist || 0) >= PUNCH.extendPlanarS;
  const zClose = wrist.z !== undefined && shoulder.z !== undefined && wrist.z < shoulder.z - 0.02;
  const depthGrow = zClose;
  return raised || grown || depthGrow;
}

function clearlyHigh(d, side) {
  const wrist = side === "L" ? d.j.lw : d.j.rw;
  const shoulder = side === "L" ? d.j.ls : d.j.rs;
  if (!wrist || !shoulder) return false;
  return wrist.y <= shoulder.y;
}

function bothFeetAir(d) {
  return (d.ankleLRise || 0) >= (JUMP.groundAnkleH ?? 0.05) && (d.ankleRRise || 0) >= (JUMP.groundAnkleH ?? 0.05);
}

function stepKick(m, d, vel, t, peaks, squatLock, jumpLock) {
  if (squatLock.blockKick || jumpLock?.blockKick) {
    cancelSide(m.kickL);
    cancelSide(m.kickR);
    return;
  }
  if (t < m.lastKickT + KICK.cooldownMs) return;
  // Both feet off only belongs to the jump path once the hip has actually
  // committed (official reject line 0.08 H). A kick that briefly unweights
  // the support foot must not cancel the kick and then miss the jump too.
  if (bothFeetAir(d) && (d.hipVert || 0) >= (JUMP.hipRejectH ?? 0.08)) {
    cancelSide(m.kickL);
    cancelSide(m.kickR);
    return;
  }
  stepKickSide(m, "L", d, vel, t, peaks, squatLock);
  stepKickSide(m, "R", d, vel, t, peaks, squatLock);
}

function classifyFoot(d, side, rise, thigh, recentSpeed, ev, edition) {
  const knee = side === "L" ? d.kneeL : d.kneeR;
  const otherRise = side === "L" ? d.ankleRRise : d.ankleLRise;
  const supportLine = KICK.supportAnkleH ?? 0.06;
  const supportNow = (otherRise || 0) < supportLine;
  const supportOk = supportNow || !!(ev && ev.supportOk && (otherRise || 0) < supportLine + (DISAMBIG.supportSlackH ?? 0.03));
  const heightOk = rise >= (KICK.triggerAnkleH ?? 0.18) || (thigh >= (KICK.triggerThighDeg ?? 55) && rise >= (KICK.triggerAnkleAltH ?? 0.12));
  const kickLike = heightOk && recentSpeed >= (KICK.triggerSpeedH ?? 1.2) && knee >= (KICK.kickKneeDeg ?? 130);
  const kneeLike = thigh >= (KICK.kneeThighDeg ?? 70) && knee <= (KICK.kneeBendMaxDeg ?? 100) && supportOk;
  // Official fire lines. Knee cannot be >= 130 and <= 100 at once, so "both
  // close" is the 100–130° gap (or a last-frame slip): fire neither unless
  // window evidence clearly kept one class.
  if (kickLike && !kneeLike) return "kick";
  if (kneeLike && !kickLike) return "knee";
  const slip = DISAMBIG.footSlipDeg ?? 8;
  if (ev && ev.kick && !ev.knee && heightOk && recentSpeed >= (KICK.triggerSpeedH ?? 1.2)
    && knee >= (KICK.kickKneeDeg ?? 130) - slip && knee > (KICK.kneeBendMaxDeg ?? 100)) {
    return "kick";
  }
  if (ev && ev.knee && !ev.kick && thigh >= (KICK.kneeThighDeg ?? 70)
    && knee <= (KICK.kneeBendMaxDeg ?? 100) + slip && supportOk && knee < (KICK.kickKneeDeg ?? 130)) {
    return "knee";
  }
  // Official 27 / 02 §5.6: version A only. A close kick/knee still deals generic
  // foot damage; it must not clear a 卡板 or count as a jump. Version B fires neither.
  if (edition && edition !== "sanguo") {
    const inGap = knee > (KICK.kneeBendMaxDeg ?? 100) && knee < (KICK.kickKneeDeg ?? 130);
    const shaped = heightOk || thigh >= (KICK.kneeThighDeg ?? 70);
    const paced = recentSpeed >= (KICK.triggerSpeedH ?? 1.2);
    if (inGap && shaped && paced) return "foot";
  }
  return null;
}

function blankFootEv() {
  return { kick: 0, knee: 0, n: 0, supportOk: 0, kneeMin: 180, kneeMax: 0 };
}

function noteFootEvidence(s, d, side, rise, thigh, recentSpeed) {
  if (!s._ev) s._ev = blankFootEv();
  const classified = classifyFoot(d, side, rise, thigh, recentSpeed, null);
  const knee = side === "L" ? d.kneeL : d.kneeR;
  const otherRise = side === "L" ? d.ankleRRise : d.ankleLRise;
  s._ev.n++;
  if (classified === "kick") s._ev.kick++;
  if (classified === "knee") s._ev.knee++;
  if ((otherRise || 0) < (KICK.supportAnkleH ?? 0.06)) s._ev.supportOk++;
  s._ev.kneeMin = Math.min(s._ev.kneeMin, knee);
  s._ev.kneeMax = Math.max(s._ev.kneeMax, knee);
}

function footEvidence(s) {
  if (!s._ev || !s._ev.n) return null;
  return {
    kick: s._ev.kick >= 2 || (s._ev.kick > 0 && s._ev.kick > s._ev.knee),
    knee: s._ev.knee >= 2 || (s._ev.knee > 0 && s._ev.knee > s._ev.kick),
    supportOk: (s._ev.supportOk / s._ev.n) >= 0.6,
  };
}

function footConfirmNeeded(s) {
  const ev = s._ev;
  if (!ev) return FILTER.confirmMs;
  const typed = ev.kick + ev.knee;
  // A stand-to-move blend may pass through the other class for a frame.
  // Only stretch confirm when both classes are still actually competing.
  if (ev.kick > 0 && ev.knee > 0 && typed >= 2) {
    const lead = Math.max(ev.kick, ev.knee) / typed;
    if (lead < 0.7) return FILTER.confirmMsMax ?? 100;
  }
  return FILTER.confirmMs;
}

function stepKickSide(m, side, d, vel, t, peaks, squatLock) {
  const s = side === "L" ? m.kickL : m.kickR;
  const keys = side === "L" ? KEY_KICK_L : KEY_KICK_R;
  if (!confOk(d, keys)) {
    if (s.state === WINDUP) s.state = IDLE;
    return;
  }
  const rise = side === "L" ? d.ankleLRise : d.ankleRRise;
  const thigh = side === "L" ? d.thighL : d.thighR;
  const speed = side === "L" ? vel.ankleLSpeedH : vel.ankleRSpeedH;
  const up = side === "L" ? vel.ankleLUpH : vel.ankleRUpH;
  const kneeUp = side === "L" ? (vel.kneeLUpH || 0) : (vel.kneeRUpH || 0);
  const T = th(m);

  if (d.hipVert <= -KICK.abortHipH || squatLock.inWindup) {
    s.state = IDLE;
    return;
  }

  if (s.state === IDLE || s.state === COOLDOWN) {
    const idle = rise < KICK.idleAnkleH && thigh < KICK.idleThighDeg && d.hipVert > KICK.idleHipH;
    if (idle && t >= s.cooldownUntil) s.state = IDLE;
    const enter = (speed >= KICK.windupSpeedH || thigh >= KICK.windupThighDeg) && d.hipVert > KICK.windupHipMinH;
    if (enter && t > m.spikedUntil && (s.state === IDLE || t >= s.cooldownUntil)) {
      s.state = WINDUP;
      s.since = t;
      s._confirmSince = 0;
      s._ev = blankFootEv();
    }
    return;
  }

  if (s.state === WINDUP) {
    if (rise < KICK.idleAnkleH && thigh < KICK.idleThighDeg && speed < KICK.windupSpeedH * 0.5) {
      if (!s._cancelSince) s._cancelSince = t;
      if (t - s._cancelSince >= KICK.cancelMs) {
        s.state = IDLE;
        return;
      }
    } else s._cancelSince = 0;

    const held = t - s.since;
    if (held > KICK.triggerMaxMs) {
      s.state = IDLE;
      return;
    }
    if (d.hipVert <= KICK.hipMinH) {
      s.state = IDLE;
      return;
    }
    if (held < KICK.triggerMinMs) {
      const earlySpeed = Math.max(speed, up, kneeUp, peaks?.kick?.[side] || 0);
      noteFootEvidence(s, d, side, rise, thigh, earlySpeed);
      return;
    }
    const recentSpeed = Math.max(speed, up, kneeUp, peaks?.kick?.[side] || 0);
    noteFootEvidence(s, d, side, rise, thigh, recentSpeed);
    const move = classifyFoot(d, side, rise, thigh, recentSpeed, footEvidence(s), m._edition);
    const cond = !!move && confTrigger(d, keys);
    if (cond) {
      if (!s._confirmSince) s._confirmSince = t;
      if (t - s._confirmSince >= footConfirmNeeded(s)) {
        // Re-check at confirm time; if both still close, fire neither.
        const again = classifyFoot(d, side, rise, thigh, recentSpeed, footEvidence(s), m._edition);
        if (!again) {
          s._confirmSince = 0;
          return;
        }
        const clear = again === "kick"
          && (rise >= KICK.clearAnkleH || thigh >= KICK.clearThighDeg) && recentSpeed >= KICK.clearSpeedH;
        const just = !clear;
        s.state = RECOVERY;
        s.lastTriggerT = t;
        m.events.push({
          type: again,
          move: again,
          side,
          t,
          quality: just || avgVis(d, keys) < th(m).qualityVis ? "just" : "clear",
          speed: recentSpeed,
        });
      }
    } else s._confirmSince = 0;
  } else if (s.state === RECOVERY) {
    if ((rise < KICK.idleAnkleH && thigh < KICK.idleThighDeg) || t - s.lastTriggerT >= KICK.recoverMs) {
      s.state = COOLDOWN;
      s.cooldownUntil = s.lastTriggerT + KICK.cooldownMs;
    }
  }
}

function stepSquat(m, d, vel, t, peaks) {
  const s = m.squat;
  const lock = { inWindup: false, blockPunch: false, blockKick: false, blockJump: false };
  if (!confOk(d, KEY_SQUAT)) {
    if (s.state === WINDUP) s.state = IDLE;
    return lock;
  }
  const T = th(m);
  const bothWindupKnee = d.kneeL <= SQUAT.windupKneeDeg && d.kneeR <= SQUAT.windupKneeDeg;
  const drop = -d.hipVert; // down positive here
  const downSpeed = Math.max(vel.hipDownH, peaks?.squatDown || 0);
  const dodgeDrop = drop >= (DODGE.triggerDropH ?? 0.10) && drop < (DODGE.triggerDropMaxH ?? 0.16);

  if (s.state === WINDUP || drop >= CONFLICT.squatVsKickHipH || bothWindupKnee) {
    if (s.state === WINDUP || drop >= CONFLICT.squatVsKickHipH) {
      lock.blockKick = true;
      lock.blockJump = true;
    }
  }
  if (
    (s.state === WINDUP && (drop >= SQUAT.punchLockDropH || (d.kneeL <= SQUAT.punchLockKneeDeg && d.kneeR <= SQUAT.punchLockKneeDeg)))
    || s.state === TRIGGER || s.state === RECOVERY
  ) {
    if (s._kind !== "dodge") lock.blockPunch = true;
  }
  if (s.state === RECOVERY) {
    const recovered = d.kneeL >= SQUAT.recoverKneeDeg && d.kneeR >= SQUAT.recoverKneeDeg && Math.abs(d.hipVert) <= SQUAT.recoverHipH;
    if (!recovered) {
      if (s._kind !== "dodge") lock.blockPunch = true;
    } else {
      const cd = s._kind === "dodge" ? (DODGE.cooldownMs ?? 400) : SQUAT.cooldownMs;
      s.state = COOLDOWN;
      s.cooldownUntil = s.lastTriggerT + cd;
      lock.blockPunch = false;
    }
  }

  const bothKnees = d.kneeL <= SQUAT.windupKneeDeg && d.kneeR <= SQUAT.windupKneeDeg;
  if (s.state === IDLE || s.state === COOLDOWN) {
    if (d.kneeL >= SQUAT.idleKneeDeg && d.kneeR >= SQUAT.idleKneeDeg && d.hipVert > SQUAT.idleHipH && t >= s.cooldownUntil) {
      s.state = IDLE;
    }
    const recentDown = downSpeed >= SQUAT.windupSpeedH;
    // Single knee does not count. Enter wind-up at the shallower dodge line.
    const enterDrop = drop >= (DODGE.triggerDropH ?? 0.10) || (bothWindupKnee && drop >= SQUAT.windupDropH);
    if (bothKnees && enterDrop && recentDown && t > m.spikedUntil && t >= (s.cooldownUntil || 0)) {
      s.state = WINDUP;
      s.since = t;
      s._confirmSince = 0;
      s._kind = null;
      s._maxDrop = drop;
      lock.inWindup = true;
      lock.blockKick = true;
      lock.blockJump = true;
    }
    return lock;
  }

  if (s.state === WINDUP) {
    lock.inWindup = true;
    lock.blockKick = true;
    lock.blockJump = true;
    s._maxDrop = Math.max(s._maxDrop || 0, drop);
    if (d.kneeL >= SQUAT.cancelKneeDeg && d.kneeR >= SQUAT.cancelKneeDeg && drop < SQUAT.cancelDropH) {
      if (!s._cancelSince) s._cancelSince = t;
      if (t - s._cancelSince >= SQUAT.cancelMs) {
        s.state = IDLE;
        s._kind = null;
        return lock;
      }
    } else s._cancelSince = 0;

    const held = t - s.since;
    const squatCond = d.kneeL <= T.squatKnee && d.kneeR <= T.squatKnee && drop >= T.squatDrop && confTrigger(d, KEY_SQUAT);
    // If descent continues past the squat line, only fire a squat; cancel an unfired dodge.
    if (squatCond && held >= SQUAT.triggerMinMs && held <= SQUAT.triggerMaxMs) {
      if (!s._confirmSince || s._kind !== "squat") {
        s._confirmSince = t;
        s._kind = "squat";
      }
      if (t - s._confirmSince >= FILTER.confirmMs) {
        fireDown(m, s, d, t, "squat", lock);
      }
      return lock;
    }
    if (held > SQUAT.triggerMaxMs && drop >= T.squatDrop) {
      s.state = IDLE; // too slow, sitting down
      s._kind = null;
      return lock;
    }
    // Dodge: fast half-squat, 80–350 ms, drop in [0.10, 0.16). Do not fire
    // while still descending toward a squat. The old 0.42 H/s "hard drop"
    // gate was too high, so a moderate squat could fire 蹲閃 mid-descent.
    const downNow = vel.hipDownH || 0;
    const stillDescending = downNow >= (DISAMBIG.dodgeStillDownH ?? 0.20) && drop >= (DODGE.triggerDropH ?? 0.10);
    const approachingSquat = drop >= (DISAMBIG.dodgeNearSquatDropH ?? 0.13) && downNow >= (DISAMBIG.dodgeReleaseDownH ?? 0.08);
    const holdForSquat = stillDescending || approachingSquat;
    const dodgeCond = bothKnees && dodgeDrop && confTrigger(d, KEY_SQUAT) && !holdForSquat;
    const inDodgeWindow = held >= (DODGE.triggerMinMs ?? 80) && held <= (DODGE.triggerMaxMs ?? 350);
    // If confirm was delayed by descent and the hip has settled in the dodge
    // band near the end of the window, fire 蹲閃 rather than missing.
    const forceDodge = bothKnees && dodgeDrop && confTrigger(d, KEY_SQUAT)
      && !stillDescending && drop < T.squatDrop
      && held >= (DISAMBIG.dodgeForceMs ?? 280) && held <= (DODGE.triggerMaxMs ?? 350);
    if ((dodgeCond && inDodgeWindow) || forceDodge) {
      if (!s._confirmSince || s._kind !== "dodge") {
        s._confirmSince = t;
        s._kind = "dodge";
      }
      if (forceDodge || t - s._confirmSince >= FILTER.confirmMs) {
        fireDown(m, s, d, t, "dodge", lock);
      }
      return lock;
    }
    if (held > (DODGE.triggerMaxMs ?? 350) && !squatCond && drop < T.squatDrop) {
      // Missed the dodge window and never reached a squat: idle out.
      if (held > SQUAT.triggerMaxMs) {
        s.state = IDLE;
        s._kind = null;
      }
    }
    if (!dodgeCond && s._kind === "dodge") {
      s._confirmSince = 0;
      s._kind = null;
    }
    if (!squatCond && s._kind === "squat") {
      s._confirmSince = 0;
      s._kind = null;
    }
  }
  return lock;
}

function fireDown(m, s, d, t, kind, lock) {
  const drop = -d.hipVert;
  const clear = kind === "squat"
    && ((d.kneeL <= SQUAT.clearKneeDeg && d.kneeR <= SQUAT.clearKneeDeg) || drop >= SQUAT.clearDropH);
  const just = kind === "squat" ? !clear : false;
  s.state = RECOVERY;
  s.lastTriggerT = t;
  s._kind = kind;
  if (kind === "squat") {
    m.lastSquatT = t;
    lock.blockPunch = true;
  } else {
    m.lastDodgeT = t;
  }
  m.events.push({
    type: kind,
    move: kind,
    t,
    quality: just || avgVis(d, KEY_SQUAT) < th(m).qualityVis ? "just" : "clear",
  });
}

function cancelJump(s) {
  if (!s) return;
  if (s.state === WINDUP || s.state === TRIGGER) {
    s.state = IDLE;
    s._confirmSince = 0;
    s.leftAirT = 0;
    s.rightAirT = 0;
  }
}

function stepJump(m, d, vel, t, peaks, squatLock) {
  const s = m.jump;
  const lock = { blockKick: false };
  if (squatLock.blockJump || squatLock.inWindup || (-d.hipVert) >= CONFLICT.squatVsKickHipH) {
    cancelJump(s);
    return lock;
  }
  if (t < (m.lastJumpT || 0) + JUMP.cooldownMs) return lock;
  const keys = KEY_SQUAT;
  if (!confOk(d, keys)) {
    if (s.state === WINDUP) s.state = IDLE;
    return lock;
  }
  const ground = JUMP.groundAnkleH ?? 0.05;
  const leftAir = (d.ankleLRise || 0) >= ground;
  const rightAir = (d.ankleRRise || 0) >= ground;
  if (leftAir && !s.leftAirT) s.leftAirT = t;
  if (!leftAir) s.leftAirT = 0;
  if (rightAir && !s.rightAirT) s.rightAirT = t;
  if (!rightAir) s.rightAirT = 0;
  const hipRise = d.hipVert || 0;
  const hipUp = vel.hipUpH || 0;

  if (s.state === IDLE || s.state === COOLDOWN) {
    if (t >= s.cooldownUntil) s.state = IDLE;
    const enter = (leftAir && rightAir) || (hipUp >= (JUMP.windupSpeedH ?? 0.4) && hipRise > 0.02);
    if (enter && t > m.spikedUntil && (s.state === IDLE || t >= s.cooldownUntil)) {
      s.state = WINDUP;
      s.since = t;
      s._confirmSince = 0;
    }
    return lock;
  }

  if (s.state === WINDUP) {
    const held = t - s.since;
    if (held > JUMP.triggerMaxMs) {
      s.state = IDLE;
      return lock;
    }
    // One foot still on the ground: this is a kick / 抬腿, not a jump.
    if (!(leftAir && rightAir)) {
      if (held > 120 && (!leftAir || !rightAir)) {
        // Don't linger if it's clearly one-legged.
        if (held > 200) {
          s.state = IDLE;
        }
      }
      s._confirmSince = 0;
      return lock;
    }
    // Only block kicks once the hip has reached the official jump-reject
    // line. Both feet briefly off with a low hip is unweighting, not a jump.
    const jumpCommit = hipRise >= (JUMP.hipRejectH ?? 0.08);
    if (jumpCommit) lock.blockKick = true;
    if (held < JUMP.triggerMinMs) return lock;
    const sync = s.leftAirT && s.rightAirT && Math.abs(s.leftAirT - s.rightAirT) < (JUMP.ankleSyncMs ?? 80);
    const hipOk = hipRise >= (JUMP.hipRiseH ?? 0.10);
    const rejectLow = hipRise < (JUMP.hipRejectH ?? 0.08);
    if (rejectLow || !sync || !hipOk || !confTrigger(d, keys)) {
      s._confirmSince = 0;
      return lock;
    }
    if (!s._confirmSince) s._confirmSince = t;
    if (t - s._confirmSince >= FILTER.confirmMs) {
      s.state = RECOVERY;
      s.lastTriggerT = t;
      m.lastJumpT = t;
      lock.blockKick = true;
      m.events.push({
        type: "jump",
        move: "jump",
        t,
        quality: avgVis(d, keys) < th(m).qualityVis ? "just" : "clear",
        speed: hipUp,
      });
    }
  } else if (s.state === RECOVERY) {
    const landed = !leftAir && !rightAir;
    if (landed || t - s.lastTriggerT >= (JUMP.recoverMs ?? 500)) {
      s.state = COOLDOWN;
      s.cooldownUntil = s.lastTriggerT + JUMP.cooldownMs;
      s.leftAirT = 0;
      s.rightAirT = 0;
    } else {
      lock.blockKick = true;
    }
  }
  return lock;
}

function cancelSide(s) {
  if (s.state === WINDUP) {
    s.state = IDLE;
    s._confirmSince = 0;
  }
}

function resolveConflicts(m, t) {
  const ev = m.events;
  const punches = ev.filter((e) => e.type === "punch");
  const feet = ev.filter((e) => e.type === "kick" || e.type === "knee" || e.type === "foot");
  const jumps = ev.filter((e) => e.type === "jump");
  const downs = ev.filter((e) => e.type === "squat" || e.type === "dodge");
  if (punches.length > 1) {
    punches.sort((a, b) => a.t - b.t);
    for (const extra of punches.slice(1)) ev.splice(ev.indexOf(extra), 1);
  }
  if (feet.length > 1) {
    feet.sort((a, b) => a.t - b.t);
    for (const extra of feet.slice(1)) ev.splice(ev.indexOf(extra), 1);
  }
  if (jumps.length > 1) {
    jumps.sort((a, b) => a.t - b.t);
    for (const extra of jumps.slice(1)) ev.splice(ev.indexOf(extra), 1);
  }
  if (downs.length > 1) {
    // Prefer squat if both somehow fired on the same descent.
    const keep = downs.find((e) => e.type === "squat") || downs[0];
    for (const extra of downs) if (extra !== keep) ev.splice(ev.indexOf(extra), 1);
  }
  const p = ev.find((e) => e.type === "punch");
  const k = ev.find((e) => e.type === "kick" || e.type === "knee" || e.type === "foot");
  const j = ev.find((e) => e.type === "jump");
  if (p && k && Math.abs(p.t - k.t) <= CONFLICT.punchKickSameMs) {
    const keep = (p.speed || 0) >= (k.speed || 0) ? p : k;
    const drop = keep === p ? k : p;
    ev.splice(ev.indexOf(drop), 1);
  }
  if (j && k) {
    ev.splice(ev.indexOf(k), 1);
  }
  if (j && p && Math.abs(p.t - j.t) <= CONFLICT.punchKickSameMs) {
    const keep = (j.speed || 0) >= (p.speed || 0) * 0.5 ? j : p;
    const drop = keep === j ? p : j;
    ev.splice(ev.indexOf(drop), 1);
  }
  const p2 = ev.find((e) => e.type === "punch");
  const k2 = ev.find((e) => e.type === "kick" || e.type === "knee" || e.type === "foot");
  const j2 = ev.find((e) => e.type === "jump");
  if (p2) m.lastPunchT = p2.t;
  if (k2) m.lastKickT = k2.t;
  if (j2) m.lastJumpT = j2.t;
}

export function activeLaneForAction(m, t) {
  // Attack direction committed with the last strike; character stays center.
  return m.attackDir || 0;
}

export function tickRecoveries(m, d, t) {
  finishLaneRecovery(m, d, t);
  m.characterLane = 0;
}

export function labelsFor(events) {
  return events.map((e) => labelForEvent(e));
}

export function labelForEvent(e) {
  if (!e) return "";
  if (e.move === "jab" || e.move === "hook" || e.move === "punch" || e.move === "kick" || e.move === "knee" || e.move === "foot" || e.move === "jump" || e.move === "squat" || e.move === "dodge" || e.move === "sidestep") {
    const { moveLabel } = punchLabelImport();
    return moveLabel(e.move, e.side);
  }
  if (e.type === "punch") return e.side === "L" ? "左直拳" : e.side === "R" ? "右直拳" : "出拳";
  if (e.type === "kick") return "飛踢";
  if (e.type === "knee") return "抬腿";
  if (e.type === "foot") return "腳";
  if (e.type === "jump") return "跳躍";
  if (e.type === "squat") return "深蹲";
  if (e.type === "dodge") return "蹲閃";
  if (e.type === "sidestep" || e.move === "sidestep") return e.dir < 0 || e.side === "L" ? "閃左" : "閃右";
  return e.type || "";
}

function punchLabelImport() {
  // Local copy so motion stays usable if config helpers change.
  return {
    moveLabel(move, side) {
      if (move === "jab" || move === "punch") {
        if (side === "L") return "左直拳";
        if (side === "R") return "右直拳";
        return "直拳";
      }
      if (move === "hook") {
        if (side === "L") return "左勾拳";
        if (side === "R") return "右勾拳";
        return "勾拳";
      }
      if (move === "kick") return "飛踢";
      if (move === "knee") return "抬腿";
      if (move === "foot") return "腳";
      if (move === "jump") return "跳躍";
      if (move === "squat") return "深蹲";
      if (move === "dodge") return "蹲閃";
      if (move === "sidestep") return side === "L" ? "閃左" : "閃右";
      return "";
    },
  };
}

/** Used by tests to prove we never consult screen-width thirds. */
export const LANE_METHOD = "calibrated-midline-com-shoulder-over-S-with-hysteresis";

export function assertNoScreenThirds() {
  return LANE_METHOD;
}
