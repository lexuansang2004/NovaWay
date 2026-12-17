import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';
import { readRoadSignal, type RoadSignalColor } from './roadSignalColor';

const labels = {
  person: 'Người',
  bicycle: 'Xe đạp',
  motorcycle: 'Xe máy',
  car: 'Ô tô',
  bus: 'Xe buýt',
  truck: 'Xe tải',
  dog: 'Chó',
  cat: 'Mèo',
  chair: 'Ghế',
  bench: 'Ghế dài',
  'potted plant': 'Chậu cây',
  backpack: 'Ba lô',
  suitcase: 'Vali',
  'fire hydrant': 'Trụ cứu hỏa',
  'stop sign': 'Biển STOP',
  'traffic light': 'Đèn giao thông',
};

export type RoadObjectKind = keyof typeof labels;

export interface RoadObject {
  kind: RoadObjectKind;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  signalColor?: RoadSignalColor;
}

export interface RoadObjectDetector {
  detect(video: HTMLVideoElement, timestamp: number): RoadObject[];
  close(): void;
}

export async function openRoadObjectDetector(): Promise<RoadObjectDetector> {
  const assets = new URL(import.meta.env.BASE_URL + 'local-road-scan/', window.location.origin);
  const vision = await FilesetResolver.forVisionTasks(assets.href.replace(/\/$/, ''));
  const detector = await ObjectDetector.createFromOptions(vision, {
    baseOptions: { modelAssetPath: new URL('efficientdet-lite0.tflite', assets).href, delegate: 'CPU' },
    runningMode: 'VIDEO',
    scoreThreshold: 0.50,
    maxResults: 12,
    categoryAllowlist: Object.keys(labels),
  });
  const signalCrop = document.createElement('canvas');
  signalCrop.width = signalCrop.height = 48;
  const signalContext = signalCrop.getContext('2d', { willReadFrequently: true });

  return {
    detect(video, timestamp) {
      const width = video.videoWidth;
      const height = video.videoHeight;
      return detector.detectForVideo(video, timestamp).detections.flatMap(detection => {
        const kind = detection.categories[0]?.categoryName as RoadObjectKind | undefined;
        const box = detection.boundingBox;
        if (!kind || !Object.hasOwn(labels, kind) || !box) return [];
        const x = Math.max(0, box.originX);
        const y = Math.max(0, box.originY);
        const right = Math.min(width, box.originX + box.width);
        const bottom = Math.min(height, box.originY + box.height);
        if (!(right > x && bottom > y)) return [];
        const object = { kind, label: labels[kind], x, y, width: right - x, height: bottom - y };
        if (kind !== 'traffic light' || !signalContext || (detection.categories[0]?.score ?? 0) < .62 ||
            box.originX !== x || box.originY !== y || box.originX + box.width !== right || box.originY + box.height !== bottom) return [object];
        return [{ ...object, signalColor: readRoadSignal(signalContext, video, object) }];
      });
    },
    close() { detector.close(); },
  };
}

