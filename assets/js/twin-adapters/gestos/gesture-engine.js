import { CONFIG } from "./config.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance2d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function getHandSide(result, index, cameraInputMirrored = CONFIG.cameraInputMirrored) {
  const category = result.handedness?.[index]?.[0]?.categoryName?.toLowerCase();
  if (category !== "left" && category !== "right") return null;
  // MediaPipe assumes mirrored selfie input; adapt the category to this camera's
  // observed input orientation.
  return cameraInputMirrored ? category : (category === "left" ? "right" : "left");
}

export function palmMetrics(landmarks) {
  if (!landmarks || landmarks.length !== 21) return null;
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const palmLength = distance2d(wrist, middleMcp);
  if (!Number.isFinite(palmLength) || palmLength < 0.001) return null;
  return {
    center: { x: (wrist.x + middleMcp.x) / 2, y: (wrist.y + middleMcp.y) / 2 },
    palmLength,
  };
}

export function makeCalibrationSample(landmarks) {
  const palm = palmMetrics(landmarks);
  return palm ? { center: palm.center, palmLength: palm.palmLength } : null;
}

export function combineCalibrationSamples(samples) {
  const valid = samples.filter(Boolean);
  if (!valid.length) return null;
  return {
    center: {
      x: valid.reduce((sum, sample) => sum + sample.center.x, 0) / valid.length,
      y: valid.reduce((sum, sample) => sum + sample.center.y, 0) / valid.length,
    },
    palmLength: valid.reduce((sum, sample) => sum + sample.palmLength, 0) / valid.length,
    sampleCount: valid.length,
  };
}

function fingerExtended(landmarks, mcp, pip, tip) {
  const wrist = landmarks[0];
  return distance2d(landmarks[tip], wrist) > distance2d(landmarks[pip], wrist) * CONFIG.gestures.fingerExtensionRatio
    && distance2d(landmarks[tip], landmarks[mcp]) > 0.18 * distance2d(landmarks[0], landmarks[9]);
}

export function getFingerState(landmarks) {
  if (!landmarks || landmarks.length !== 21) return null;
  const palm = palmMetrics(landmarks);
  if (!palm) return null;
  const thumbTipFromWrist = distance2d(landmarks[4], landmarks[0]);
  const thumbBaseFromWrist = distance2d(landmarks[2], landmarks[0]);
  const extended = {
    thumb: thumbTipFromWrist > thumbBaseFromWrist * CONFIG.gestures.thumbExtensionRatio
      && distance2d(landmarks[4], landmarks[2]) > 0.18 * palm.palmLength,
    index: fingerExtended(landmarks, 5, 6, 8),
    middle: fingerExtended(landmarks, 9, 10, 12),
    ring: fingerExtended(landmarks, 13, 14, 16),
    pinky: fingerExtended(landmarks, 17, 18, 20),
  };
  const nonThumbCount = [extended.index, extended.middle, extended.ring, extended.pinky].filter(Boolean).length;
  const thumbVertical = (landmarks[2].y - landmarks[4].y) / palm.palmLength;
  return {
    extended,
    fist: nonThumbCount === 0 && !extended.thumb,
    thumbDirection: extended.thumb && thumbVertical > CONFIG.gestures.thumbDirectionRatio
      ? "up"
      : extended.thumb && thumbVertical < -CONFIG.gestures.thumbDirectionRatio ? "down" : null,
    openPalm: Object.values(extended).every(Boolean),
  };
}

function leftHandCommand(landmarks) {
  const fingers = getFingerState(landmarks);
  if (!fingers) return { kind: "ambiguous", reason: "No se pudieron medir los dedos." };
  const { thumb, index, middle, ring, pinky } = fingers.extended;
  const thumbPose = thumb && !index && !middle && !ring && !pinky;
  if (!thumbPose || !fingers.thumbDirection) return { kind: "neutral", gesture: "Neutral", source: "left" };
  if (fingers.thumbDirection === "up") return { kind: "command", commandId: CONFIG.commands.ADVANCE, gesture: "PULGAR ARRIBA · AVANZAR", source: "left" };
  if (fingers.thumbDirection === "down") return { kind: "command", commandId: CONFIG.commands.REVERSE, gesture: "PULGAR ABAJO · RETROCEDER", source: "left" };
  return { kind: "neutral", gesture: "Neutral", source: "left" };
}

function rightHandCommand(landmarks) {
  const fingers = getFingerState(landmarks);
  if (!fingers) return { kind: "ambiguous", reason: "No se pudieron medir los dedos." };
  if (fingers.fist) return { kind: "neutral", gesture: "Puño", source: "right" };
  const { thumb, index, middle, ring, pinky } = fingers.extended;
  const onlyIndex = index && !middle && !ring && !pinky;
  const indexAndMiddle = index && middle && !ring && !pinky;
  const thumbsUp = thumb && !index && !middle && !ring && !pinky && fingers.thumbDirection === "up";
  if (thumbsUp) return { kind: "command", commandId: CONFIG.commands.LIGHTS, gesture: "PULGAR ARRIBA · LUCES", source: "right" };
  if (onlyIndex) return { kind: "command", commandId: CONFIG.commands.RAISE_FORKS, gesture: "ÍNDICE · SUBIR HORQUILLAS", source: "right" };
  if (indexAndMiddle) return { kind: "command", commandId: CONFIG.commands.LOWER_FORKS, gesture: "ÍNDICE + MEDIO · BAJAR HORQUILLAS", source: "right" };
  return { kind: "neutral", gesture: "Neutral", source: "right" };
}

export function getGestureCandidate(hands, calibration = {}) {
  const left = hands.find(hand => hand.side === "left");
  const right = hands.find(hand => hand.side === "right");
  if (!left && !right) return { kind: "lost", gesture: "Sin seguimiento", reason: "No se detectan manos." };

  const leftState = left ? getFingerState(left.landmarks) : null;
  const rightState = right ? getFingerState(right.landmarks) : null;
  if (leftState?.openPalm || rightState?.openPalm) return { kind: "stop", commandId: CONFIG.commands.STOP, gesture: "PALMA ABIERTA · DETENER", immediate: true };
  const leftFist = leftState?.fist;
  const rightFist = rightState?.fist;
  if (leftFist && rightFist) return { kind: "stop", commandId: CONFIG.commands.STOP, gesture: "AMBOS PUÑOS · DETENER", immediate: true };

  const leftCandidate = left ? leftHandCommand(left.landmarks) : { kind: "neutral", gesture: "Sin mano izquierda" };
  const rightCandidate = right ? rightHandCommand(right.landmarks) : { kind: "neutral", gesture: "Sin mano derecha" };
  const diagonalCommands = {
    "1:5": [CONFIG.commands.ADVANCE_LEFT, "AVANZAR + IZQUIERDA"],
    "1:6": [CONFIG.commands.ADVANCE_RIGHT, "AVANZAR + DERECHA"],
    "2:5": [CONFIG.commands.REVERSE_LEFT, "RETROCEDER + IZQUIERDA"],
    "2:6": [CONFIG.commands.REVERSE_RIGHT, "RETROCEDER + DERECHA"],
  };
  const diagonal = diagonalCommands[`${leftCandidate.commandId}:${rightCandidate.commandId}`];
  if (diagonal) return { kind: "command", commandId: diagonal[0], gesture: diagonal[1], source: "both" };

  const candidates = [leftCandidate, rightCandidate];
  const commands = candidates.filter(candidate => candidate.kind === "command");
  if (commands.length > 1) {
    return { kind: "stop", commandId: CONFIG.commands.STOP, gesture: "CONFLICTO · DETENER", reason: "Se detectaron dos comandos simultáneos.", immediate: true };
  }
  if (commands.length === 1) return commands[0];
  const unsupported = candidates.find(candidate => candidate.kind === "unsupported");
  if (unsupported) return { ...unsupported, kind: "ambiguous" };
  const ambiguous = candidates.find(candidate => candidate.kind === "ambiguous");
  if (ambiguous) return ambiguous;
  return { kind: "neutral", gesture: candidates.map(candidate => candidate.gesture).filter(Boolean).join(" + ") || "Neutral" };
}
