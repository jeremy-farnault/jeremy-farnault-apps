import type { FaceDetector } from "@mediapipe/tasks-vision";
import type { FaceBox } from "./crop";

// The detector's runtime, pinned to the installed package's version; its model is Voter's own.
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL = "/models/blaze_face_short_range.tflite";

let loading: Promise<FaceDetector> | undefined;

/** Loads the face detector once, in the browser. */
function detector(): Promise<FaceDetector> {
  loading ??= (async () => {
    const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks(WASM);
    return FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL },
      runningMode: "IMAGE",
      minDetectionConfidence: 0.5,
    });
  })();
  loading.catch(() => {
    loading = undefined;
  });
  return loading;
}

/**
 * The faces on a loaded image, largest first, in the image's own pixels. Faces much smaller
 * than the largest (people in the background) are left out.
 */
export async function detectFaces(image: HTMLImageElement): Promise<FaceBox[]> {
  const faces = (await detector())
    .detect(image)
    .detections.flatMap((d) => (d.boundingBox ? [d.boundingBox] : []))
    .map((b) => ({ x: b.originX, y: b.originY, width: b.width, height: b.height }))
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const largest = faces[0];
  if (!largest) return [];
  return faces.filter((f) => f.width * f.height >= largest.width * largest.height * 0.25);
}
