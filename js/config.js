/**
 * All 初值 / starting-assumption numbers from design 02, 03, 05, 06.
 * Tunable later on device. Not product locks.
 */

export const LANDMARK = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT: 31,
  RIGHT_FOOT: 32,
};

export const COM_HIP_WEIGHT = 0.6;
export const COM_SHOULDER_WEIGHT = 0.4;

export const FILTER = {
  positionAvgFrames: 5,
  velocityWindowMs: 100,
  confirmMs: 66,
  confirmMsMax: 100,
  minJointVis: 0.5,
  triggerJointVis: 0.6,
  qualityVis: 0.65,
};

export const DEADZONE = {
  lateralS: 0.12,
  leanDeg: 6,
  hipVertH: 0.04,
  kneeMinDeg: 160,
  ankleRiseH: 0.06,
  thighDeg: 20,
  spikeReturnMs: 120,
};

export const LANE = {
  count: 3,
  start: 0, // character always stays in the center lane
  windupS: 0.18,
  windupLeanDeg: 8,
  windupMinMs: 80,
  triggerS: 0.28,
  triggerLeanDeg: 12,
  triggerMinMs: 80,
  triggerMaxMs: 500,
  cancelS: 0.14,
  cancelLeanDeg: 7,
  returnS: 0.16,
  returnLeanDeg: 7,
  centerBandS: 0.16,
  centerLeanDeg: 7,
  cooldownSameMs: 180,
  cooldownReverseMs: 180,
  compoundWindowMs: 200,
  recoverReverseMs: 200,
  // Kick-induced hip sway still needs a bit more lean so a centre kick
  // does not accidentally confirm a side aim.
  kickTriggerS: 0.32,
  kickTriggerLeanDeg: 14,
  kickWindupS: 0.22,
  kickWindupLeanDeg: 10,
};

export const PUNCH = {
  hangHorizS: 0.6,
  hangBelowH: 0.18,
  extendDepthH: 0.1,
  extendPlanarS: 0.12,
  wristAtShoulderH: 0.1,
  elbowAssistDeg: 145,
  windupSpeedH: 0.8,
  windupMinMs: 50,
  cancelMs: 200,
  hairHoldMs: 250,
  hairDistH: 0.12,
  triggerSpeedH: 1.6,
  triggerSpeedWindowMs: 250,
  triggerMinMs: 80,
  triggerMaxMs: 400,
  clearSpeedH: 2.2,
  justSpeedLoH: 1.6,
  justSpeedHiH: 1.9,
  cooldownMs: 350,
  recoverMs: 350,
  jabElbowDeg: 145,
  hookElbowMinDeg: 70,
  hookElbowMaxDeg: 120,
  latDominantRatio: 1.15,
  fwdDominantRatio: 1.15,
};

export const KICK = {
  idleAnkleH: 0.06,
  idleThighDeg: 20,
  idleHipH: -0.04,
  windupSpeedH: 0.8,
  windupThighDeg: 25,
  windupHipMinH: -0.06,
  cancelMs: 200,
  abortHipH: 0.1,
  triggerAnkleH: 0.18,
  triggerThighDeg: 55,
  triggerAnkleAltH: 0.12,
  triggerSpeedH: 1.2,
  triggerSpeedWindowMs: 300,
  triggerMinMs: 80,
  triggerMaxMs: 450,
  hipMinH: -0.1,
  justAnkleLoH: 0.12,
  justAnkleHiH: 0.18,
  clearAnkleH: 0.22,
  clearThighDeg: 70,
  clearSpeedH: 1.6,
  cooldownMs: 400,
  recoverMs: 400,
  kickKneeDeg: 130,
  kneeThighDeg: 70,
  kneeBendMaxDeg: 100,
  supportAnkleH: 0.06,
};

export const SQUAT = {
  idleKneeDeg: 160,
  idleHipH: -0.04,
  windupKneeDeg: 150,
  windupDropH: 0.06,
  windupSpeedH: 0.3,
  windupSpeedWindowMs: 400,
  cancelMs: 300,
  cancelKneeDeg: 155,
  cancelDropH: 0.05,
  triggerKneeDeg: 115,
  triggerDropH: 0.16,
  triggerMinMs: 150,
  triggerMaxMs: 700,
  justKneeLo: 105,
  justKneeHi: 115,
  justDropLoH: 0.16,
  justDropHiH: 0.18,
  clearKneeDeg: 100,
  clearDropH: 0.22,
  clearVis: 0.7,
  recoverKneeDeg: 150,
  recoverHipH: 0.06,
  cooldownMs: 500,
  punchLockDropH: 0.1,
  punchLockKneeDeg: 140,
};

export const DODGE = {
  triggerDropH: 0.10,
  triggerDropMaxH: 0.16,
  triggerMinMs: 80,
  triggerMaxMs: 350,
  cooldownMs: 400,
  recoverMs: 350,
};

export const JUMP = {
  groundAnkleH: 0.05,
  hipRiseH: 0.10,
  hipRejectH: 0.08,
  ankleSyncMs: 80,
  triggerMinMs: 80,
  triggerMaxMs: 400,
  cooldownMs: 600,
  recoverMs: 500,
  windupSpeedH: 0.4,
};

export const AXIS_DODGE = {
  deadzoneS: 0.16,
  deadzoneLeanDeg: 7,
  aimMaxS: 0.42,
  aimMaxLeanDeg: 16,
  windupS: 0.42,
  windupLeanDeg: 18,
  windupMinMs: 80,
  windupMaxMs: 500,
  triggerS: 0.50,
  triggerLeanDeg: 22,
  exitS: 0.28,
  exitLeanDeg: 12,
  cooldownSameMs: 450,
  cameraShiftW: 0.08,
  cameraMaxW: 0.12,
  immunityMs: 250,
  counterMs: 500,
  counterScore: 40,
  conflictMs: 80,
  outwardSpeedS: 0.7,
  color: "#C9D4E8",
};

export const LANE_HOP = {
  windowMs: 2000,
  telegraphMs: 800,
  redMs: 700,
  postFodderMs: 280,
};

export const CONFLICT = {
  squatVsKickHipH: 0.1,
  punchKickSameMs: 80,
};

/**
 * Disambiguation and hysteresis around the locked nine-move gates.
 * Does not change Trigger lines, cooldowns, COM, lean-aim, or official 25
 * axis-dodge / jump / squat-dodge numeric gates. Shared by both editions.
 * Official 20/02 mark many of those gates as 建議初值（待真機調）; this
 * layer only retunes confirmation, hysteresis, and mutually exclusive rules.
 */
export const DISAMBIG = {
  // Was windupSpeedH * 1.4 = 0.42 H/s, which let a moderate squat fire 蹲閃
  // while still descending through the dodge band.
  dodgeStillDownH: 0.20,
  // Hold 蹲閃 if the hip is in the upper dodge band and still going down,
  // so a continuing squat can cross 0.16 H / 115°.
  dodgeNearSquatDropH: 0.13,
  dodgeReleaseDownH: 0.08,
  // If a dodge-band descent has not reached the squat line by this time
  // (still inside the 350 ms dodge window), fire 蹲閃 rather than missing.
  dodgeForceMs: 280,
  // Support-foot jitter allowed on top of KICK.supportAnkleH (0.06).
  supportSlackH: 0.03,
  // Kick vs 抬腿 fire lines stay 130° / 100°. Window evidence may keep a
  // class if the last frame slipped just across the line.
  footSlipDeg: 8,
  // Hook band stays 70°–120°. Window evidence may keep a hook if the last
  // frame slipped slightly past 120° without reaching the jab line (145°).
  hookElbowSlipDeg: 8,
};

export const WINDOW = {
  latencyReserveMs: [50, 150],
  silhouetteLeadMs: 1200,
  highlightLeadMs: 700,
  break: {
    perfect: [-350, -50],
    goodEarly: [-550, -350],
    goodLate: [-50, 150],
    okEarly: [-700, -550],
    okLate: [150, 280],
    startMs: -700,
    endMs: 280,
  },
  avoid: {
    perfect: [-220, -60],
    goodEarly: [-320, -220],
    goodLate: [-60, 80],
    okEarly: [-420, -320],
    okLate: [80, 180],
    startMs: -420,
    endMs: 180,
  },
};

export const SCORE = {
  perfect: 100,
  good: 70,
  ok: 40,
  avoidC: 40,
  pickup: 30,
  comboCap: 15,
  comboMulPer: 0.1,
  shellHit: 40,
  shellSideBonus: 20,
  shellBreak: 200,
  shellBreakPerSec: 20,
  moveBonus: {
    jab: 10,
    hook: 15,
    punch: 10,
    knee: 10,
    kick: 20,
    foot: 20, // official 27: 模糊腳通用傷用踢腿加分 +20（或較低，待真機）
    dodge: 20,
    squat: 40,
    jump: 20,
  },
  promptMul: 2,
  envKill: 50,
  soldierHit: 40,
  dodgeCounter: 40,
};

export const ENERGY = {
  max: 100,
  perfect: 15,
  good: 10,
  ok: 6,
  shellHitFrac: 0.5,
  dashMs: 2200,
  hitHalve: true,
  packAdd: 30,
  packCap: 99,
  lemonMul: 1.3,
  sugarWidenMs: 80,
};

export const SPEED = {
  restV: 0.5,
  intraStepV: 0.04,
  intraEveryMs: 20000,
  intraCapV: 0.12,
  comboV: [
    [5, 0.05],
    [10, 0.1],
    [15, 0.15],
  ],
  capV: 1.6,
  dashMul: 1.5,
  dashCapV: 2.0,
  stageBaseV: [1.0, 1.08, 1.16, 1.22],
  v0Units: 10,
  approachSecAtV0: 2.5,
};

export const SESSION = {
  restSec: 30,
  workDefaultSec: 90,
  workOptions: [60, 90],
  durationsMin: [20, 30, 40],
  defaultCamera: "user",
  defaultPortrait: true,
  readyCountdownMs: 3000,
  emptyGunMs: 10000,
  defaultDifficulty: "mid",
};

/** 開局難度：韌皮同適用硬殼嘅血量／打爆時限。連蹲不跟呢表放大。 */
export const DIFFICULTY = {
  high: { id: "high", label: "高", hp: 12, windowMs: 10000 },
  mid: { id: "mid", label: "中", hp: 10, windowMs: 10000 },
  low: { id: "low", label: "低", hp: 8, windowMs: 15000 },
};

export const DIFFICULTY_ORDER = ["high", "mid", "low"];

export function difficultySpec(id) {
  return DIFFICULTY[id] || DIFFICULTY.mid;
}

export const CALIB = {
  stableMinMs: 1200,
  stableMaxMs: 1500,
  stableMs: 1350,
  comSwingS: 0.05,
  hipSwingH: 0.03,
  kneeChangeDeg: 8,
  jointVis: 0.7,
  kneeMinDeg: 160,
  leanMaxDeg: 8,
  shoulderDropS: 0.15,
  bodyHeightMin: 0.7,
  bodyHeightFloor: 0.55,
  bodyHeightMax: 0.88,
  edgeMarginY: 0.05,
  edgeMarginX: 0.08,
  centerBand: 0.3,
  facingSRatio: 0.7,
  facingMinSH: 0.18,
  hintStickyMs: 800,
  followPromptMs: 4000,
  guideFrameH: [0.75, 0.85],
  failHintAfter: 4,
  countdownMs: 3000,
  recaliMs: 1000,
  shortRecaliMs: 1000,
};

export const FAULT = {
  lightVis: 0.5,
  lightHoldMs: 2000,
  lightGraceMs: 400,
  lightRecoverVis: 0.6,
  lightRecoverMs: 800,
  lightPauseChoiceMs: 20000,
  cropHoldMs: 300,
  cropGraceMs: 400,
  cropRecoverMs: 3000,
  cropPauseHintMs: 12000,
  tooCloseH: 0.88,
  hDriftRatio: 0.15,
  tremorHorizS: 0.08,
  tremorVertH: 0.05,
  tremorWindowMs: 200,
  tremorHoldMs: 1000,
  tremorFlickerMs: 1500,
  tremorGraceMs: 300,
  tremorRecoverMs: 800,
  lowVis: 0.5,
  lowVisHoldMs: 400,
  sideWeakVis: 0.6,
  sideWeakHoldMs: 800,
  lowVisGraceMs: 400,
  lowVisRecoverMs: 600,
  lowVisRecoverVis: 0.6,
  lowVisChoiceMs: 20000,
  missingVis: 0.4,
  missingGraceMs: 400,
  missingPauseMs: 2000,
  missingRecoverMs: 500,
  missingJumpS: 1.0,
  missingChoiceMs: 15000,
  missingAbortMs: 30000,
  leanStuckS: 0.55,
  leanStuckDeg: 28,
  leanStuckMs: 1200,
  leanReturnRatio: 0.7,
  leanRecoverS: 0.2,
  leanRecoverDeg: 10,
  leanRecoverMs: 500,
  blockHoldMs: 300,
  blockGraceMs: 300,
  blockRecoverMs: 800,
  blockChoiceMs: 15000,
  blockAbortMs: 30000,
  distHoldMs: 1000,
  distReturnMs: 3000,
  distReturnRatio: 0.1,
  distRecaliRatio: 0.25,
  rotateAbortMs: 30000,
  recaliFailMax: 3,
  bothWristsMs: 1000,
  bothWristsHintMs: 3000,
  wristRecoverMs: 600,
  twoPersonRecoverMs: 800,
  twoPersonChoiceMs: 20000,
  sitPauseMs: 1500,
  sitRecoverMs: 800,
  sitAbortMs: 30000,
  camLostRetryMs: 5000,
  camLostAbortMs: 10000,
  lowFps: 15,
  lowFpsHoldMs: 2000,
  fpsRecover: 20,
  fpsRecoverMs: 1000,
  driftWindowMs: 9000,
  driftS: 0.2,
  driftFixPerSecS: 0.03,
  restShortLeaveMs: 9000,
  restLongLeaveMs: 10000,
  restReturnStableMs: 600,
};

export const DENSITY = {
  openPer10: 2.0,
  openMs90: 15000,
  openMs60: 8000,
  stageFirstMul: 0.9,
  mainPer10: 3.0,
  endPer10: 3.6,
  endMs90: 20000,
  endMs60: 15000,
  challengeOpenMs: 7000,
  challengeMainPer10: 3.6,
  challengeEndPer10: 4.0,
  challengeEndMs: 18000,
  maxPressure: 3,
  maxPressureChallengeEnd: 4,
  restPickupMax: 1,
  minGapMs: 800,
  emptyGunMs: 10000,
  maxQuietMs: 3500,
};

export const FATIGUE = {
  lightAfterMs: 15 * 60 * 1000,
  lighterAfterMs: 25 * 60 * 1000,
  light: {
    triggerS: 0.28,
    triggerLeanDeg: 12,
    punchSpeedH: 1.45,
    kickAnkleH: 0.16,
    kickSpeedH: 1.1,
    squatKneeDeg: 125,
    squatDropH: 0.14,
    breakEndMs: 350,
    qualityVis: 0.6,
  },
  lighter: {
    triggerS: 0.26,
    triggerLeanDeg: 11,
    punchSpeedH: 1.35,
    kickAnkleH: 0.15,
    kickSpeedH: 1.05,
    squatKneeDeg: 130,
    squatDropH: 0.13,
    breakEndMs: 400,
    qualityVis: 0.58,
  },
};

/** 要害連打（硬殼跳屍）初值，見 design 13。次數／時限／密度待真機調參。 */
export const SHELL = {
  hitEnergyFrac: 0.5, // of a normal Good break
  spawnBufferMs: 1000, // remaining WORK must exceed window + this
  heavyChance: 0.15,
  maxTypical: 1,
  maxChallenge: 2,
  trialMode: "punch",
  modes: {
    punch: {
      id: "punch",
      type: "A",
      action: "punch",
      label: "出拳",
      color: "#E83A4A",
      // Legacy only — common 連拳 has been folded into 韌皮. Planner no longer spawns this mode.
      common: { need: 10, windowMs: 8000 },
      heavy: { need: 10, windowMs: 8000 },
    },
    altPunch: {
      id: "altPunch",
      type: "A",
      action: "punch",
      alternate: true,
      label: "左右拳",
      color: "#E83A4A",
      common: { need: 10, windowMs: 10000 },
      heavy: { need: 10, windowMs: 10000 },
    },
    punchKick: {
      id: "punchKick",
      type: "A",
      action: "mix",
      mix: true,
      label: "拳踢",
      color: "#E83A4A",
      common: { need: 10, windowMs: 10000 },
      heavy: { need: 10, windowMs: 10000 },
    },
    squat: {
      id: "squat",
      type: "B",
      action: "squat",
      label: "蹲",
      color: "#2EC8C0",
      common: { need: 2, windowMs: 6000 },
      heavy: { need: 3, windowMs: 8000 },
    },
  },
};


/** 主力韌皮 10 血、每 5 下後退、壓陣窗。見 design 14 §3–5。 */
export const TOUGH = {
  hp: 10,
  retreatEvery: 5,
  retreatMs: 600,       // 0.4–0.8 s mid
  windowAMs: 10000,
  windowBMs: 10000,
  spawnBufferMs: 1000,
  gapMinMs: 300,
  gapMaxMs: 600,
  expectedBreakAMs: 6200,
  expectedBreakBMs: 10000,
  maxLaneActive: 1,
  maxScreenActive: 2,
  maxFaceOpen: 1,
  visualsA: ["jiangshi", "elite"],
  visualsB: ["short-jiangshi", "child-jiangshi"],
  fodderA: ["flying-head", "lantern-ghost"],
  fodderB: ["bags", "stool", "cone", "foam"],
};

export const PALETTE = {
  dodgeHint: "#C9D4E8",
  hudText: "#F4F0E8",
  hudOutline: "#0A0808",
  punch: "#E83A4A",
  kick: "#E8B430",
  squatCue: "#2EC8C0",
  combo: "#E8B43A",
  energy: "#3CB8C8",
  hitPip: "#E83A4A",
  hitPipGone: "#3A2424",
};

export const ENEMY = {
  robe: "#1A2840",
  robeDark: "#0E1624",
  gold: "#D4B44A",
  face: "#C5D0CC",
  talisman: "#F5E050",
  cinnabar: "#B43228",
  feather: "#2E6A44",
  hat: "#101014",
};

export const TELEGRAPH = {
  silhouetteLeadMs: 1200,
  highlightLeadMs: 700,
  punchLabel: "出拳",
  kickLabel: "踢腿",
  altPunchLabel: "左右拳",
  punchKickLabel: "拳踢",
  squatLabel: "蹲",
  punchColor: "#E83A4A",
  kickColor: "#E8B430",
  squatColor: "#2EC8C0",
};

export const MENU = {
  raiseHoldStartMs: 1000,
  raiseHoldRestMs: 650,
  raiseHoldResultsMs: 1000,
  raiseAboveShoulderH: 0.12,
};

export const STAGES = [
  {
    id: 1, name: "霓虹夜街", family: "neon", temp: "warm",
    sky: "#241410", mid: "#2A1C1A", far: "#3A2A28", ground: "#2A1C1A",
    accent: "#E8B43A", neon: "#C43A6E", laneEdge: "#3CA8C8", wet: true,
  },
  {
    id: 2, name: "貨櫃碼頭", family: "terminal", temp: "cold",
    sky: "#0C1C24", mid: "#1A2428", far: "#2A3840", ground: "#1A2428",
    accent: "#D8E8F0", neon: "#3CA0A8", laneEdge: "#5EC0C8",
    containers: ["#B43A32", "#2A6A8A", "#C8A028", "#3A6A48"],
  },
  {
    id: 3, name: "舊式地下鐵月台", family: "metro", temp: "tube",
    sky: "#1C1E1E", mid: "#262628", far: "#3A3C3C", ground: "#262628",
    accent: "#D0DCE0", neon: "#C8A028", laneEdge: "#C8A028",
    tileA: "#7A2A2A", tileB: "#2A4A6A", tileC: "#C8A028",
  },
  {
    id: 4, name: "九龍天台同海濱", family: "rooftop", temp: "ink",
    sky: "#0A1020", mid: "#2C2A2C", far: "#1A1C24", ground: "#2C2A2C",
    accent: "#E0B050", neon: "#8A9AAA", laneEdge: "#3CA8C8",
  },
];

export const BUFFS = [
  { id: "glove", name: "燈籠拳套", desc: "擊破基礎分 ×1.3" },
  { id: "sugar", name: "街口糖水", desc: "擊破窗外沿放寬 80ms" },
  { id: "pack", name: "便攜能量包", desc: "下回合開始能量 +30" },
  { id: "tea", name: "冰室奶茶", desc: "下一段 WORK 第一次命中唔斷連擊、亦唔回落能量" },
];

export const COPY = {
  title: "三道街機",
  subtitle: "面向鏡頭 · 三車道街機",
  durationMode: "時長模式",
  workLen: "回合時長",
  trial: "試玩 1 回合",
  start: "開始",
  frontCam: "前攝",
  rearCam: "後攝",
  swapLR: "左右對調",
  needCamera: "需要鏡頭先可以玩",
  noCamera: "找不到可用鏡頭，或權限未開。",
  guide: "企喺鏡頭前約 1 至 2 米，全身入畫，面向鏡頭。",
  holdStill: "保持立正，直到採樣穩定",
  poseFollow: "虛線跟住你嘅頭同手。試下向左行、再向右行。",
  poseFollowShort: "虛線跟住你嘅頭同手",
  poseLost: "而家讀唔到你嘅身體，請全身入返畫面",
  poseRead: "已讀到你嘅動作",
  back: "返回",
  skipBuff: "跳過",
  restSafe: "安全區",
  ready: "準備",
  playAgain: "再來一局",
  toStart: "返回開始",
  quit: "結束本局",
  work: "回合",
  stage: "關卡",
  combo: "連擊",
  score: "分數",
  energy: "能量",
  dash: "無敵衝刺",
  complete: "整局完成",
  aborted: "本局中止",
  portrait: "請將手機直放並放穩",
  raiseHint: "舉左手／右手揀，舉實約一秒確認；手機亦可遙控",
  raiseRest: "撳「跳過」即結束休息（未揀補給當唔要，已揀就保留）。舉手取消休息，唔會帶走補給。想休息滿 30 秒又要補給，用觸控揀補給格。",
  laneDisclaimer: "角色車道示意，不是鏡頭感應區",
  axisDisclaimer: "中軸同左右閃避示意，不是螢幕感應區",
  dodgeLeft: "閃左！",
  dodgeRight: "閃右！",
  dodged: "閃過",
  poseMon: "姿勢監察",
  teaMark: "奶茶",
  takeAndGo: "舉手取消休息",
  raiseCancel: "舉手取消休息",
  touchPick: "觸控揀呢邊",
  emptyGun: "空槍",
  difficulty: "難度",
  diffHigh: "高",
  diffMid: "中",
  diffLow: "低",
  workLabel: "回合時長",
  fullscreen: "全",
  fullscreenExit: "退",
  nearHint: "行後少少，頭同腳都要入畫；可改後置或廣角",
  farHint: "再近少少，等鏡頭睇清你嘅關節",
  weakPoint: "要害",
  breakShell: "破！",
  sideBonus: "左右 +20",
  editionPick: "版本選擇",
  editionJiangshi: "殭屍版本",
  editionSanguo: "三國戰場版本",
  needEdition: "先揀版本先可以開始",
  viewAngle: "遊玩視角",
  viewThird: "第三人稱",
  viewFirst: "第一身",
};


/** TV far-distance type as a fraction of screen height H, from design 10 §2 / §4. Do not lower these minima. */
export const TYPE = {
  label: 0.035,          // 最低可讀字／提示、標籤 3.5% H
  numeral: 0.065,        // 常駐數字（分數、連擊、時長格）6–7% H
  title: 0.11,           // 開場標題 10–12% H
  subtitle: 0.035,       // 副標 3.5% H
  workCountdown: 0.09,   // WORK 中央倒數 8–10% H
  restCountdown: 0.20,   // REST 中央倒數 18–22% H
  grade: 0.07,           // Perfect 等 6–8% H
  buffName: 0.05,        // 補給名稱 4.5–5.5% H
  restSummary: 0.05,     // REST 街機摘要 4.5–5.5% H
  hudRound: 0.037,       // 回合 03／10  3.5–4% H
  resultsTitle: 0.065,   // 整局完成 6–7% H
  resultsScore: 0.13,    // 總分 12–14% H
  resultsGrade: 0.05,    // 等級次數 ≥ 5% H
  resultsProgress: 0.04, // 進度 3.5–4.5% H
};

export const FOCUS = {
  high: { id: "high", label: "上段出擊", mix: { A: 0.45, B: 0.15, C: 0.25, D: 0.15 } },
  low: { id: "low", label: "走位踢擊", mix: { A: 0.15, B: 0.35, C: 0.35, D: 0.15 } },
  mix: { id: "mix", label: "混合連擊", mix: { A: 0.3, B: 0.25, C: 0.3, D: 0.15 } },
  dense: { id: "dense", label: "關卡挑戰", mix: { A: 0.3, B: 0.3, C: 0.28, D: 0.12 } },
  dashSet: { id: "dashSet", label: "關卡挑戰", mix: { A: 0.35, B: 0.35, C: 0.18, D: 0.12 } },
};

export const REGULAR_FOCUS = ["high", "low", "mix"];

/** Phone portrait type, design 10 §5.3. Not a copy of TV % H. */
export const TYPE_PHONE = {
  label: 0.065,          // 6–7% H  → 8–10 mm
  numeral: 0.10,         // 9–11% H → 12–15 mm
  title: 0.10,
  subtitle: 0.065,
  workCountdown: 0.145,  // 13–16% H → 18–22 mm
  restCountdown: 0.24,   // 22–26% H → 28–36 mm
  grade: 0.105,          // 9–12% H  → 12–16 mm
  buffName: 0.08,        // 7–9% H   → 10–12 mm
  restSummary: 0.08,
  hudRound: 0.065,
  resultsTitle: 0.10,
  resultsScore: 0.14,
  resultsGrade: 0.10,
  resultsProgress: 0.065,
};

/** Kept for reference only. Landscape play now uses the official TV TYPE, including phone screen-mirroring. */
export const TYPE_PHONE_LAND = {
  label: 0.135,
  numeral: 0.20,
  title: 0.20,
  subtitle: 0.135,
  workCountdown: 0.30,
  restCountdown: 0.48,
  grade: 0.20,
  buffName: 0.16,
  restSummary: 0.16,
  hudRound: 0.135,
  resultsTitle: 0.20,
  resultsScore: 0.22,
  resultsGrade: 0.20,
  resultsProgress: 0.135,
};

/** CSS short-edge below this (px) is a phone play screen when held upright, not a 70" TV. */
export const PHONE_SHORT_MAX_PX = 600;

/** Landscape (including a phone held sideways for TV mirroring) uses the official 16:9 TV layout. Portrait keeps the phone HUD. */
export function viewportKind(w, h) {
  const width = Number(w);
  const height = Number(h);
  if (width >= height) return "tv";
  return "portrait";
}

export function typeForLayout(layout) {
  if (layout === "portrait") return TYPE_PHONE;
  return TYPE;
}

export function emptyGunStartMs(workSec) {
  return Math.max(0, (workSec || SESSION.workDefaultSec) * 1000 - (SESSION.emptyGunMs || 10000));
}

export function moveLabel(move, side) {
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
  if (move === "jump") return "跳躍";
  if (move === "squat") return "深蹲";
  if (move === "dodge") return "蹲閃";
  if (move === "foot") return "腳";
  if (move === "sidestep") {
    if (side === "L") return "閃左";
    if (side === "R") return "閃右";
    return "閃避";
  }
  return "";
}

/** Version A free-input family labels (official 27 / 20 §2.4). Not used in a 指定招 window or by 三國. */
export function familyMoveLabel(move, side) {
  if (move === "jab" || move === "hook" || move === "punch") {
    if (side === "L") return "左出拳";
    if (side === "R") return "右出拳";
    return "出拳";
  }
  if (move === "kick") return "飛踢";
  if (move === "knee") return "抬腿";
  if (move === "foot") return "腳";
  if (move === "squat" || move === "dodge") return "蹲";
  if (move === "jump") return "跳躍";
  return moveLabel(move, side);
}

/** Collapse jab/hook to generic punch for version A free input. Cue-window events stay fine-grained. */
export function applyZombieFreeInput(ev) {
  if (!ev) return ev;
  const out = { ...ev };
  if (out.move === "jab" || out.move === "hook") out.move = "punch";
  return out;
}

export function zombieHitView(ev, { edition, cueOpen } = {}) {
  const free = edition !== "sanguo" && !cueOpen;
  const scored = free ? applyZombieFreeInput(ev) : ev;
  const move = scored?.move || scored?.type;
  const label = free ? familyMoveLabel(move, scored?.side) : moveLabel(move, scored?.side);
  return { ev: scored, free, label: label || "" };
}

export function moveCueText(cue) {
  if (!cue || !cue.move) return "";
  const label = moveLabel(cue.move, cue.side);
  return label ? `${label}！` : "";
}

export function moveBonusOf(move) {
  return (SCORE.moveBonus && SCORE.moveBonus[move]) || 0;
}

export function cueMatches(ev, cue) {
  if (!ev || !cue || !cue.move) return false;
  if (ev.move !== cue.move) return false;
  if (cue.side && ev.side && ev.side !== cue.side) return false;
  return true;
}

export function isStrikeMove(type) {
  return type === "punch" || type === "kick" || type === "knee" || type === "foot" || type === "jump";
}

export function isDownMove(type) {
  return type === "squat" || type === "dodge";
}
