/* Pose detection: exercises via MediaPipe PoseLandmarker — models self-hosted, no CDN */
let poseLandmarker = null;
let poseReady = false;

async function initPose(video) {
  const vision = await FilesetResolver.forVisionTasks("vendor/tasks-vision/wasm");
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: "models/pose_landmarker_lite.task", delegate },
    runningMode: "VIDEO", numPoses: 1
  });
  try {
    poseLandmarker = await PoseLandmarker.createFromOptions(vision, opts("GPU"));
  } catch (e) {
    poseLandmarker = await PoseLandmarker.createFromOptions(vision, opts("CPU"));
  }
  poseReady = true;
  return true;
}

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function hipAngleDown(lm) {
  const ang = (a, b, c) => {
    const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
    return Math.acos((v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) + 1e-6)) * 180 / Math.PI;
  };
  // side view: shoulder-hip-ankle angle collapses in the bottom of a pushup
  return ang(lm[11], lm[23], lm[27]) < 125 || ang(lm[12], lm[24], lm[28]) < 125;
}

const POSE_CHECKS = {
  // Jumping jack: wrists above shoulders AND ankles spread wide
  "jumping_jack"(lm) {
    return lm[15].y < lm[11].y && lm[16].y < lm[12].y &&
           D(lm[27], lm[28]) > D(lm[23], lm[24]) * 1.6;
  },
  // Arms up: both wrists clearly above head top
  "arms_up"(lm) {
    return lm[15].y < lm[0].y && lm[16].y < lm[0].y;
  },
  // Squat: hips drop below knees
  "squat"(lm) {
    return lm[23].y > lm[25].y && lm[24].y > lm[26].y;
  },
  // Touch nose: wrist near nose
  "touch_nose"(lm) {
    return D(lm[16], lm[0]) < 0.08 || D(lm[15], lm[0]) < 0.08;
  },
  // Pushup (best in SIDE view): hip angle < 125° = bottom position
  "pushup": hipAngleDown
};

/* Exercise tracker factory. Returns {kind, target, reps, tick(lm) -> bool done}. */
function makeExercise(kind, target) {
  let reps = 0, phase = 0, lastPunchT = 0;
  const last = { L: null, R: null };

  function punchTick(lm) {
    const now = performance.now();
    for (const [wrist, shoulder, side] of [[15, 11, "L"], [16, 12, "R"]]) {
      const w = lm[wrist], s = lm[shoulder];
      const ext = Math.hypot(w.x - s.x, w.y - s.y);
      const prev = last[side];
      last[side] = { x: w.x, y: w.y, t: now };
      if (!prev) continue;
      const dt = Math.max(now - prev.t, 1);
      const speed = Math.hypot(w.x - prev.x, w.y - prev.y) / dt;
      if (speed > 0.0012 && ext > 0.30 && now - lastPunchT > 400) {
        lastPunchT = now; reps++;
        return reps >= target;
      }
    }
    return false;
  }

  function phaseTick(lm) {
    const active = POSE_CHECKS[kind](lm);
    if (active && phase === 0) { phase = 1; return false; }
    if (!active && phase === 1) { phase = 0; reps++; return reps >= target; }
    return false;
  }

  return {
    kind, target,
    get reps() { return reps; },
    tick(lm) {
      if (!lm) return false;
      return kind === "punch" ? punchTick(lm) : phaseTick(lm);
    }
  };
}
