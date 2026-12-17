import { Injectable, ServiceUnavailableException, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'node:child_process';
import { validateDescriptor } from './profile-crypto';
import { captureGuidance } from './capture-guidance';

export abstract class FaceExtractor {
  abstract extract(frames: string[]): Promise<Buffer>;
}

export function identityUnavailable(): ServiceUnavailableException {
  return new ServiceUnavailableException({ error_code: 'DRIVER_IDENTITY_UNAVAILABLE', message: 'Nhận diện cục bộ chưa sẵn sàng. Vui lòng thử lại.' });
}

@Injectable()
export class LocalFaceExtractor extends FaceExtractor {
  private busy = false;
  constructor(private readonly config: ConfigService) { super(); }

  async extract(frames: string[]): Promise<Buffer> {
    if (this.busy) throw new HttpException({ error_code: 'RATE_LIMITED', message: 'Bộ xử lý đang bận. Vui lòng thử lại.' }, 429);
    this.busy = true;
    try {
      return await new Promise<Buffer>((resolve, reject) => {
        // Allowlist: subprocess must not inherit encryption/JWT/HERE/AWS secrets.
        const env: NodeJS.ProcessEnv = {};
        for (const key of ['SystemRoot', 'WINDIR', 'PATH', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']) {
          if (process.env[key]) env[key] = process.env[key];
        }
        env.PYTHONDONTWRITEBYTECODE = '1';
        env.OPENBLAS_NUM_THREADS = '1';
        const child = spawn(this.config.getOrThrow<string>('LOCAL_FACE_PYTHON'),
          ['-B', this.config.getOrThrow<string>('LOCAL_FACE_WORKER'), this.config.getOrThrow<string>('LOCAL_FACE_MODELS_DIR')],
          { shell: false, windowsHide: true, env, stdio: ['pipe', 'pipe', 'ignore'] });
        let output = Buffer.alloc(0);
        let settled = false;
        const done = (err?: Error, result?: Buffer) => {
          if (settled) { result?.fill(0); return; }
          settled = true;
          clearTimeout(timer);
          output.fill(0);
          child.stdin.destroy();
          child.kill();
          if (err) reject(err); else resolve(result!);
        };
        const timer = setTimeout(() => done(identityUnavailable()), 20_000);
        child.on('error', () => done(identityUnavailable()));
        child.stdin.on('error', () => done(identityUnavailable()));
        child.stdout.on('data', (chunk: Buffer) => {
          if (settled) return;
          if (output.length + chunk.length > 4096) { done(identityUnavailable()); return; }
          const next = Buffer.concat([output, chunk]);
          output.fill(0); output = next;
        });
        child.on('close', (code) => {
          if (settled) return;
          try {
            if (code !== 0) throw new Error();
            const parsed: unknown = JSON.parse(output.toString('utf8'));
            if (!parsed || typeof parsed !== 'object') throw new Error();
            const item = parsed as Record<string, unknown>;
            if (item.error === 'capture') {
              done(new HttpException({ error_code: 'DRIVER_CAPTURE_INVALID', message: captureGuidance(item.reason) }, 400)); return;
            }
            if (typeof item.descriptor !== 'string' || !/^[A-Za-z0-9+/]{683}=$/.test(item.descriptor)) throw new Error();
            const result = Buffer.from(item.descriptor, 'base64');
            try { validateDescriptor(result); } catch { result.fill(0); throw new Error(); }
            done(undefined, result);
          } catch { done(identityUnavailable()); }
        });
        const input = Buffer.from(JSON.stringify({ frames }));
        child.stdin.end(input, () => input.fill(0));
      });
    } finally { this.busy = false; }
  }
}
