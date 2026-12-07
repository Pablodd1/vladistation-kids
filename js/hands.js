/* Sign language letters via MediaPipe HandLandmarker (static ASL fingerspelling) — self-hosted */
let handLandmarker = null;
let handsReady = false;

async function initHands() {
  const vision = await FilesetResolver.forVisionTasks("vendor/tasks-vision/wasm");
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: "models/hand_landmarker.task", delegate },
    runningMode: "VIDEO", numHands: 1
  });
  try {
    handLandmarker = await HandLandmarker.createFromOptions(vision, opts("GPU"));
  } catch (e) {
    handLandmarker = await HandLandmarker.createFromOptions(vision, opts("CPU"));
  }
  handsReady = true;
  return true;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

function fingerExtended(lm, tip, pip) { return dist(lm[tip], lm[0]) > dist(lm[pip], lm[0]) * 1.15; }
function fingerCurled(lm, tip, pip) { return dist(lm[tip], lm[0]) < dist(lm[pip], lm[0]) * 1.1; }

/* Recognize static ASL letters with distinct, kid-friendly shapes */
function recognizeLetter(lm) {
  if (!lm) return null;
  const idx = fingerExtended(lm, 8, 6), mid = fingerExtended(lm, 12, 10),
        ring = fingerExtended(lm, 16, 14), pink = fingerExtended(lm, 20, 18),
        thumbOut = dist(lm[4], lm[17]) > dist(lm[3], lm[17]) * 1.1;
  const allCurled = [8,12,16,20].every(t => fingerCurled(lm, t, t-2));

  if (allCurled && thumbOut) return "A";
  if (!idx && !mid && !ring && !pink && dist(lm[4], lm[8]) < 0.05 && !thumbOut) return "B"; // flat hand, thumb tucked
  if (idx && mid && !ring && !pink) return "V";
  if (idx && pink && !mid && !ring) return "L";
  if (idx && mid && ring && pink && !thumbOut) return "B";
  if (idx && !mid && !ring && !pink && thumbOut) return "D";
  if (!idx && mid && ring && pink && thumbOut) return "F";
  if (!idx && !mid && !ring && !pink && !thumbOut) return "S";
  if (mid && ring && !idx && !pink && !thumbOut) return "U";
  if (idx && mid && ring && pink && thumbOut) return "W";
  return null;
}

/* Track a held letter: must be stable N frames before it counts */
function makeSignTracker(expected) {
  let streak = 0;
  return {
    expected,
    tick(lm) {
      const got = recognizeLetter(lm);
      if (got === expected && ++streak >= 12) return true; // ~0.4s held
      if (got !== expected) streak = 0;
      return false;
    }
  };
}
