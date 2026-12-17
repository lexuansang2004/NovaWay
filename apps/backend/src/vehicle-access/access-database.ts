import { HttpException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';

export const accessUnavailable = () => new ServiceUnavailableException({ error_code: 'VEHICLE_ACCESS_UNAVAILABLE', message: 'Kết nối và quyền phương tiện chưa sẵn sàng. Vui lòng thử lại.' });

@Injectable()
export class AccessDatabase {
  constructor(readonly source: DataSource, private readonly config: ConfigService) {}
  enabled(): boolean { return this.config.get<boolean>('VEHICLE_ACCESS_ENABLED') === true && this.config.get<string>('NODE_ENV') !== 'production'; }
  async run<T>(work: (m: EntityManager) => Promise<T>): Promise<T> {
    if (!this.enabled()) throw accessUnavailable();
    try {
      return await this.source.transaction(async m => {
        await m.query("SET LOCAL lock_timeout='3s'");
        await m.query("SET LOCAL statement_timeout='8s'");
        await m.query("SET LOCAL idle_in_transaction_session_timeout='30s'");
        return work(m);
      });
    } catch (e) {
      if (e instanceof HttpException) throw e;
      // No driver error, SQL parameters, document content or token in responses/logs.
      throw accessUnavailable();
    }
  }
  async pairLock(m: EntityManager, a: string, b: string): Promise<void> {
    await m.query("SELECT pg_advisory_xact_lock(hashtextextended('novaway-connection:' || $1,0))", [[a,b].sort().join(':')]);
  }
}
