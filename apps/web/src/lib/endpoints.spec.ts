import { describe, expect, it } from 'vitest';
import { resolveRealtimeUrl } from './endpoints';

describe('shared API/realtime deployment', () => {
  it.each([
    ['http://localhost:3000/api', undefined, 'http://localhost:5173', 'http://localhost:3000/realtime'],
    ['http://localhost:3019/api', undefined, 'http://localhost:5173', 'http://localhost:3019/realtime'],
    ['http://127.0.0.1:3019/api/', '  ', 'http://localhost:5173', 'http://127.0.0.1:3019/realtime'],
    ['https://api.example.test/api', '', 'https://app.example.test', 'https://api.example.test/realtime'],
    ['/api', undefined, 'https://app.example.test', 'https://app.example.test/realtime'],
    ['https://api.example.test/api', 'https://live.example.test/', 'https://app.example.test', 'https://live.example.test/realtime'],
    ['/api', '/live/', 'https://app.example.test', 'https://app.example.test/live/realtime'],
  ] as const)('resolves API %s and override %s', (api, ws, page, expected) => {
    expect(resolveRealtimeUrl(api, ws, page!)).toBe(expected);
  });
  it.each(['file:///private', 'https://user:password@example.test'])('rejects invalid or credential-bearing overrides', ws => {
    expect(() => resolveRealtimeUrl('/api', ws, 'https://app.example.test')).toThrow('Cấu hình');
  });
});
