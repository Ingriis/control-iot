import { CONFIG } from "./config.js";

export class HandTracker {
  #landmarker = null;
  async initialize(onStatus = () => {}) {
    onStatus("Cargando MediaPipe…");
    const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
    const vision = await FilesetResolver.forVisionTasks(CONFIG.mediapipe.wasmRoot);
    this.#landmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: CONFIG.mediapipe.modelUrl, delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: CONFIG.mediapipe.numHands,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    onStatus("Modelo listo");
  }
  detect(video, timestamp) {
    if (!this.#landmarker) throw new Error("El modelo de manos no está inicializado.");
    return this.#landmarker.detectForVideo(video, timestamp);
  }
  close() { this.#landmarker?.close(); this.#landmarker = null; }
}
