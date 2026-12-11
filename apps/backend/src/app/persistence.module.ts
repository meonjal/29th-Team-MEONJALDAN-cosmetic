import { ApiHttpException } from './http/error-response';
import {
  Injectable,
  Logger,
  Module,
  type CanActivate,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Pool } from 'pg';
import { SampleEntity } from '../sample/infra-persistence/command/sample.entity';
import { InterestEntity } from '../interest/infra-persistence/command/interest.entity';
import { BrandEntity } from '../brand/infra-persistence/command/brand.entity';
import { UserEntity } from '../user/infra-persistence/command/user.entity';
import { SocialLoginNonceEntity } from '../auth/infra-persistence/command/social-login-nonce.entity';

@Injectable()
export class DatabaseGuard implements CanActivate {
  constructor(private readonly database: DataSource) {}

  canActivate(): boolean {
    if (!this.database.isInitialized)
      throw new ApiHttpException(
        503,
        'DATABASE_UNAVAILABLE',
        'DB 연결이 필요합니다.',
      );
    return true;
  }
}

@Module({
  providers: [
    {
      provide: Pool,
      useFactory: () => {
        const pool = new Pool({
          connectionString:
            process.env.READ_DATABASE_URL || process.env.DATABASE_URL,
          max: 5,
          connectionTimeoutMillis: 5000,
        });
        pool.on('error', () =>
          Logger.error(
            '조회 DB 유휴 연결이 종료됐습니다.',
            '데이터베이스 연결',
          ),
        );
        return pool;
      },
    },
    {
      provide: DataSource,
      useFactory: async () => {
        const url = process.env.OPENAPI_OUTPUT
          ? undefined
          : process.env.DATABASE_URL;
        const database = new DataSource({
          type: 'postgres',
          url,
          entities: [
            SampleEntity,
            UserEntity,
            SocialLoginNonceEntity,
            InterestEntity,
            BrandEntity,
          ],
          synchronize: false,
        });
        return url ? database.initialize() : database;
      },
    },
  ],
  exports: [DataSource, Pool],
})
export class PersistenceModule implements OnApplicationShutdown {
  constructor(
    private readonly database: DataSource,
    private readonly reads: Pool,
  ) {}

  async onApplicationShutdown() {
    await Promise.all([
      this.reads.end(),
      this.database.isInitialized && this.database.destroy(),
    ]);
  }
}
