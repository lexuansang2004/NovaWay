import type { JourneyVoiceArbiter } from './journeyVoice';

export const ROAD_FRAME_FRESH_MS = 850;
const CROWD_OBJECTS = 5;
const CROWD_FRAMES = 3;

export interface RoadCrowdSequence { at: number; frames: number }

export function advanceRoadCrowd(previous: RoadCrowdSequence | null, at: number, objects: number) {
  if (objects < CROWD_OBJECTS) return null;
  if (previous?.at === at) return previous;
  const elapsed = previous ? at - previous.at : Infinity;
  const frames = previous && elapsed >= 250 && elapsed <= 900 ? previous.frames + 1 : 1;
  return { at, frames: Math.min(CROWD_FRAMES, frames) };
}

export function roadCrowdConfirmed(sequence: RoadCrowdSequence | null) {
  return sequence?.frames === CROWD_FRAMES;
}

const warnings = {
  crowd: { cooldown: 20_000, text: 'Nhiều vật thể phía trước. Hãy chú ý quan sát.' },
  departure: { cooldown: 15_000, text: 'Xe phía trước di chuyển.' },
  'red-zone': { cooldown: 15_000, text: '' },
};

export interface RoadCameraWarning { kind: keyof typeof warnings; frameAt: number; trigger?: boolean }

export class RoadCameraVoice {
  private readonly arbiter: Pick<JourneyVoiceArbiter, 'submit' | 'cancel'>;
  private readonly canSpeak: () => boolean;
  private readonly frameClock: () => number;
  private readonly clock: () => number;
  private observation: RoadCameraWarning | null = null;
  private queued = false;
  private readonly lastPlayed = new Map<RoadCameraWarning['kind'], number>();
  private sequence = 0;

  constructor(arbiter: Pick<JourneyVoiceArbiter, 'submit' | 'cancel'>,
    canSpeak: () => boolean, frameClock = () => performance.now(), clock = Date.now) {
    this.arbiter = arbiter;
    this.canSpeak = canSpeak;
    this.frameClock = frameClock;
    this.clock = clock;
  }

  update(observation: RoadCameraWarning | null) {
    if (!observation || !this.canSpeak() || !this.fresh(observation)) {
      this.clear();
      return;
    }
    const previous = this.observation?.kind;
    this.observation = observation;
    const warning = warnings[observation.kind];
    const tone = observation.kind === 'red-zone';
    const cooldownFrom = this.lastPlayed.get(observation.kind) ?? -Infinity;
    const now = this.clock();
    if (previous && previous !== observation.kind) {
      this.queued = false;
      this.arbiter.cancel(previous === 'red-zone' ? 'camera-tone' : 'camera');
    }
    if (this.queued || now - cooldownFrom < warning.cooldown || observation.trigger === false) return;
    let started = false;
    const accepted = this.arbiter.submit({
      key: 'camera:' + ++this.sequence,
      kind: tone ? 'camera-tone' : 'camera',
      text: warning.text,
      expires: now + (tone ? 6_000 : 4_000),
      guardLifecycle: true,
      valid: () => this.canSpeak() && this.observation?.kind === observation.kind && this.fresh(this.observation) &&
        (started || this.observation.trigger !== false),
      onStart: () => {
        started = true;
        this.lastPlayed.set(observation.kind, this.clock());
      },
      onDiscard: () => { if (!started && this.observation?.kind === observation.kind) this.queued = false; },
    });
    if (accepted) this.queued = true;
  }

  private fresh(observation: RoadCameraWarning) {
    const age = this.frameClock() - observation.frameAt;
    return age >= 0 && age <= ROAD_FRAME_FRESH_MS;
  }

  private clear() {
    const previous = this.observation?.kind;
    this.observation = null;
    this.queued = false;
    if (previous) this.arbiter.cancel(previous === 'red-zone' ? 'camera-tone' : 'camera');
  }
}
