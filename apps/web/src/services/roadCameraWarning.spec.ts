import { describe, expect, it, vi } from 'vitest';
import { JourneyVoiceArbiter, type SpeechPort, type VoiceJob } from './journeyVoice';
import { advanceRoadCrowd, roadCrowdConfirmed, RoadCameraVoice } from './roadCameraWarning';
import { roadObjectCount, roadVehicleBand, visibleRoadItems, type RoadImage } from './roadObjectPresentation';
import type { RoadObject } from './roadObjectDetector';

describe('road camera warnings', () => {
  it('uses inclusive red and yellow distance limits and leaves missing estimates in the default color', () => {
    expect([undefined, 50, 50.01, 100, 100.01].map(roadVehicleBand)).toEqual([null, 'red', 'yellow', 'yellow', null]);
  });
  it('counts distinct detections beyond the overlay and waits for three unique frames', () => {
    const objects: RoadObject[] = [10, 30, 50, 70, 90].map(x =>
      ({ kind: 'person', label: 'Người', x, y: 10, width: 10, height: 20 }));
    const frame: RoadImage = { width: 105, height: 100, objects: [...objects, objects[1], { ...objects[2], kind: 'traffic light' }] };
    expect(roadObjectCount(frame)).toBe(5);
    expect(visibleRoadItems(frame, null)).toHaveLength(3);
    expect(visibleRoadItems(frame, null, objects[0]).map(item => item.object)).toContain(objects[0]);
    const first = advanceRoadCrowd(null, 0, 5);
    const second = advanceRoadCrowd(first, 500, 5);
    expect(roadCrowdConfirmed(advanceRoadCrowd(second, 500, 5))).toBe(false);
    expect(roadCrowdConfirmed(advanceRoadCrowd(second, 1000, 5))).toBe(true);
    expect(roadCrowdConfirmed(advanceRoadCrowd(second, 1600, 5))).toBe(false);
    expect(advanceRoadCrowd(second, 1000, 4)).toBeNull();
  });

  it('warns once per episode, upgrades crowd, and honors pause, staleness and cooldown', () => {
    let now = 1000;
    let enabled = true;
    const submit = vi.fn((job: VoiceJob) => { job.onStart?.(); return true; });
    const cancel = vi.fn();
    const camera = new RoadCameraVoice({ submit, cancel }, () => enabled, () => now, () => now);
    camera.update({ frameAt: now, kind: 'crowd' });
    camera.update({ frameAt: now += 500, kind: 'crowd' });
    camera.update({ frameAt: now += 500, kind: 'red-zone', trigger: false });
    expect(submit).toHaveBeenCalledTimes(1);
    camera.update({ frameAt: now += 500, kind: 'red-zone', trigger: true });
    camera.update({ frameAt: now += 500, kind: 'red-zone', trigger: false });
    expect(submit.mock.calls.map(([job]) => job.kind)).toEqual(['camera', 'camera-tone']);
    const previous = submit.mock.calls[1][0];
    expect(previous.valid()).toBe(true);
    now += 900;
    expect(previous.valid()).toBe(false);
    camera.update(null);
    expect(cancel).toHaveBeenLastCalledWith('camera-tone');
    camera.update({ frameAt: now, kind: 'red-zone' });
    now += 20_000;
    enabled = false;
    camera.update({ frameAt: now, kind: 'red-zone' });
    expect(submit).toHaveBeenCalledTimes(2);
    enabled = true;
    camera.update({ frameAt: now, kind: 'red-zone' });
    expect(submit).toHaveBeenCalledTimes(3);
  });

  it('speaks the departure cue once even if the vehicle remains in the frame', () => {
    let now = 1000;
    const submit = vi.fn((job: VoiceJob) => { job.onStart?.(); return true; });
    const camera = new RoadCameraVoice({ submit, cancel: vi.fn() }, () => true, () => now, () => now);
    camera.update({ frameAt: now, kind: 'departure' });
    camera.update({ frameAt: now += 500, kind: 'departure' });
    expect(submit.mock.calls.map(([job]) => job.text)).toEqual(['Xe phía trước di chuyển.']);
  });

  it('lets a turn finish and drops camera audio that is no longer fresh', async () => {
    let now = 1000;
    let finish = () => {};
    const play = vi.fn<SpeechPort['play']>((_text, kind, _signal, onStart) => {
      onStart?.();
      return kind === 'navigation' ? new Promise(resolve => { finish = resolve; }) : Promise.resolve();
    });
    const arbiter = new JourneyVoiceArbiter({ available: () => true, play }, undefined, () => now);
    const camera = new RoadCameraVoice(arbiter, () => true, () => now, () => now);
    arbiter.submit({ key: 'turn', kind: 'navigation', text: 'Rẽ phải', valid: () => true, expires: 8000 });
    await Promise.resolve();
    camera.update({ kind: 'crowd', frameAt: now });
    expect(play.mock.calls.map(call => call[1])).toEqual(['navigation']);
    now += 900;
    finish();
    for (let microtask = 0; microtask < 6; microtask++) await Promise.resolve();
    expect(play.mock.calls.map(call => call[1])).toEqual(['navigation']);
    arbiter.close();
  });
});
