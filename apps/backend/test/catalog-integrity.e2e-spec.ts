import { randomUUID } from 'node:crypto';
import { Module, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Propagation, TransactionHost } from '@nestjs-cls/transactional';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { sql } from 'drizzle-orm';
import { AdminApiModule } from '../src/app/admin-api.module';
import { Database, type WriteAdapter } from '../src/app/persistence.module';
import { SessionPort } from '../src/admin-auth/application/outbound/auth.port';
import { BrandTx } from '../src/brand/application/brand.tx';
import { BrandInUse } from '../src/brand/application';
import { InterestTx } from '../src/interest/application/interest.tx';
import { InterestInUse } from '../src/interest/application';
import { ProductTx } from '../src/product/application/product.tx';
import {
  CreateProductCommand,
  ProductBrandMissing,
} from '../src/product/application';
import { UserModule } from '../src/user/user.module';
import { UserTx } from '../src/user/application/user.tx';
import { ReplaceProfileCommand } from '../src/user/application/inbound/dto/replace-profile.dto';
import { PostModule } from '../src/post/post.module';
import { CreatePostCommand, CreatePostUseCase } from '../src/post/application';
import { postgresEnv, testDatabase } from './test-database';

@Module({ imports: [AdminApiModule, UserModule, PostModule] })
class CatalogTestModule {}

describe('카탈로그 참조와 삭제 직렬화', () => {
  const env = process.env;
  let postgres: StartedPostgreSqlContainer;
  let app: INestApplicationContext;
  let db: ReturnType<typeof testDatabase>;
  let host: TransactionHost<WriteAdapter>;
  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(postgres) };
    app = await NestFactory.createApplicationContext(CatalogTestModule, {
      logger: false,
      abortOnError: false,
    });
    db = testDatabase(app.get(Database));
    await db.migrate();
    host = app.get(TransactionHost);
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  it('없는 관리자와 비활성 관리자에 대한 세션 및 잘못된 이력 참조를 거부한다', async () => {
    const sessions = app.get(SessionPort);
    const id = randomUUID();
    await expect(
      host.withTransaction(() => sessions.issue(id, randomUUID())),
    ).rejects.toThrow('활성 관리자만 세션을 발급할 수 있습니다.');
    await expect(
      host.withTransaction(() => sessions.record(id, 'LOGIN')),
    ).rejects.toThrow('이력에 기록할 관리자를 찾을 수 없습니다.');
    await expect(
      host.withTransaction(() => sessions.record(null, 'LOGIN', id)),
    ).rejects.toThrow('이력에 기록할 관리자를 찾을 수 없습니다.');
    await db.query(
      "insert into admins(id,login_id,name,password_hash,status) values ($1,'disabled','운영자','hash','DISABLED')",
      [id],
    );
    await expect(
      host.withTransaction(() => sessions.issue(id, randomUUID())),
    ).rejects.toThrow('활성 관리자만 세션을 발급할 수 있습니다.');
    expect(await db.query('select id from admin_sessions')).toHaveLength(0);
    expect(await db.query('select id from admin_login_histories')).toHaveLength(
      0,
    );
  });

  // 첫 작업의 실제 쓰기 완료 후 별도 연결에서 두 번째 작업을 실행한다.
  // PostgreSQL이 행 잠금 대기를 확인한 경우에만 첫 트랜잭션을 종료한다.
  async function race(
    first: () => Promise<unknown>,
    second: () => Promise<unknown>,
    rollback: boolean,
  ) {
    const abort = new Error('첫 작업 취소');
    let waiting!: Promise<unknown>;
    await host
      .withTransaction(async () => {
        await first();
        waiting = host.withTransaction(Propagation.RequiresNew, second).then(
          () => null,
          (error: unknown) => error,
        );
        const deadline = Date.now() + 3500;
        while (Date.now() < deadline) {
          const result = await host.tx.execute(
            sql`select 1 from pg_locks where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))`,
          );
          if (result.rows.length) {
            if (rollback) throw abort;
            return;
          }
        }
        throw new Error('두 번째 작업의 잠금 대기 없음');
      })
      .catch((error) => {
        if (error !== abort) throw error;
      });
    return waiting;
  }

  let profileSequence = 0;
  describe.each([
    ['상품', 'brands', 'products', 'brand_id'],
    ['선호 브랜드', 'brands', 'user_preferred_brands', 'brand_id'],
    ['프로필 관심사', 'interests', 'user_interests', 'interest_id'],
    ['게시글 주제', 'interests', 'post_topics', 'interest_id'],
  ])('%s', (_, parent, child, key) => {
    it.each([
      [true, false],
      [false, false],
      [true, true],
      [false, true],
    ])(
      '삭제 선점 %s, 선점 작업 롤백 %s',
      async (deleteFirst, rollback) => {
        const id = randomUUID(),
          userId = randomUUID(),
          mediaId = randomUUID(),
          interestId = randomUUID();
        await db.query(
          `insert into ${parent}(id,name,sort_order) values ($1,$2,0)`,
          [id, id],
        );
        await db.query('insert into users(id) values ($1)', [userId]);
        await db.query(
          'insert into notification_settings(user_id) values ($1)',
          [userId],
        );
        await db.query(
          'insert into interests(id,name,sort_order) values ($1,$2,0)',
          [interestId, interestId],
        );
        if (child === 'post_topics')
          await db.query(
            `insert into media_uploads(id,user_id,media_type,content_type,file_size,temp_key,object_key,width,height,status,expires_at)
      values ($1,$2,'IMAGE','image/png',10,$3,$4,10,10,'READY',now()+interval '1 hour')`,
            [mediaId, userId, randomUUID(), randomUUID()],
          );
        const brand = parent === 'brands';
        const remove = () =>
          brand
            ? app.get(BrandTx).remove({ id })
            : app.get(InterestTx).remove({ id });
        const write = async () => {
          if (child === 'products')
            return app.get(ProductTx).create(
              new CreateProductCommand({
                brandId: id,
                categoryId: 'a180a1ac-7554-4e0f-ae3a-000000000005',
                name: '크림',
                variants: [{}],
                images: [{ objectKey: 'products/cream.webp' }],
              }),
            );
          if (child === 'post_topics')
            return app.get(CreatePostUseCase).create(
              new CreatePostCommand(userId, {
                mediaUploadIds: [mediaId],
                topicIds: [interestId, id],
              }),
            );
          return app
            .get(UserTx)
            .replaceProfile(
              new ReplaceProfileCommand(
                userId,
                '회원' + ++profileSequence,
                undefined,
                brand ? [interestId] : [interestId, id],
                brand ? [id] : undefined,
                [],
              ),
            );
        };
        const result = deleteFirst
          ? await race(remove, write, rollback)
          : await race(write, remove, rollback);
        if (rollback) expect(result).toBeNull();
        else if (!deleteFirst)
          expect(result).toBeInstanceOf(brand ? BrandInUse : InterestInUse);
        else if (child === 'products')
          expect(result).toBeInstanceOf(ProductBrandMissing);
        else if (child === 'post_topics')
          expect(result).toMatchObject({ code: 'POST_TOPIC_NOT_FOUND' });
        else
          expect(result).toMatchObject({
            field: brand ? 'preferredBrandIds' : 'interestIds',
          });
        const retained = deleteFirst === rollback ? 1 : 0;
        expect(
          await db.query(`select id from ${parent} where id=$1`, [id]),
        ).toHaveLength(retained);
        expect(
          await db.query(`select ${key} from ${child} where ${key}=$1`, [id]),
        ).toHaveLength(retained);
      },
      10000,
    );
  });
});
