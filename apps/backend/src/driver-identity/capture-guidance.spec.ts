import { captureGuidance } from './capture-guidance';
describe('allowlisted capture guidance', () => {
  it.each([
    ['NO_FACE', 'Nhìn trực diện'], ['MULTIPLE_FACES', 'một mình bạn'], ['FACE_TOO_SMALL', 'gần hơn'],
    ['FACE_CLIPPED', 'trán, cằm'], ['TOO_DARK', 'thiếu sáng'], ['TOO_BRIGHT', 'sáng quá'],
    ['BLURRED', 'ổn định'], ['INCONSISTENT', 'nhất quán'],
  ])('maps %s to a fixed useful message', (reason, text) => { expect(captureGuidance(reason)).toContain(text); });
  it.each([undefined, null, 'constructor', '__proto__', 'arbitrary-private-worker-value', { reason: 'NO_FACE' }])('unknown reason never leaks worker content', reason => {
    expect(captureGuidance(reason)).toBe(captureGuidance('INVALID_CAPTURE'));
  });
});
