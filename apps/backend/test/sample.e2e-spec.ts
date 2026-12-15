import type { INestApplication } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { Database } from '../src/app/persistence.module';
import { testDatabase } from './test-database';
import { createApp } from '../src/app/create-app';
import {
  RegisterSampleCommand,
  GetSampleCommand,
  SampleNotFound,
  SampleUseCase,
} from '../src/sample/application';

it('DB가 설정되지 않으면 샘플 요청에 503을 반환한다', async () => {
  const url = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const app = await createApp({ logger: false });
    try {
      await app.init();
      await request(app.getHttpServer())
        .post('/api/samples')
        .send({ name: '토너' })
        .expect(503);
    } finally {
      await app.close();
    }
  } finally {
    if (url !== undefined) process.env.DATABASE_URL = url;
  }
});

describe('/api/samples', () => {
  let app: INestApplication;
  let postgres: StartedPostgreSqlContainer;
  const originalUrl = process.env.DATABASE_URL;
  const originalReadUrl = process.env.READ_DATABASE_URL;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env.DATABASE_URL = postgres.getConnectionUri();
    process.env.READ_DATABASE_URL = postgres.getConnectionUri();
    app = await createApp({ logger: false });
    await app.init();
    const db = testDatabase(app.get(Database));
    await db.migrate();
  }, 120000);

  afterAll(async () => {
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    if (originalReadUrl === undefined) delete process.env.READ_DATABASE_URL;
    else process.env.READ_DATABASE_URL = originalReadUrl;
    await app?.close();
    await postgres?.stop();
  }, 30000);

  it('URL 기반 연결과 마이그레이션 재실행을 검증한다', async () => {
    const db = testDatabase(app.get(Database));
    await db.migrate();
    expect(await db.query('SELECT id FROM interests')).toHaveLength(10);
    await request(app.getHttpServer())
      .get('/api/ready')
      .expect(200, { status: 'ok' });
  });

  it('등록한 샘플을 ID로 조회한다', async () => {
    const http = request(app.getHttpServer());
    const { body } = await http
      .post('/api/samples')
      .send({ name: ' 토너 ' })
      .expect(201);
    await http
      .get('/api/samples/' + body.data.id)
      .expect(200, { data: { id: body.data.id, name: '토너' } });
  });

  it('별도 조회 연결은 커밋 전 변경을 읽지 않는다', async () => {
    const samples = app.get(SampleUseCase);
    await app.get(TransactionHost).withTransaction(async () => {
      const { id } = await samples.register(
        new RegisterSampleCommand('미커밋'),
      );
      await expect(samples.get(new GetSampleCommand(id))).rejects.toThrow(
        SampleNotFound,
      );
    });
  });

  it('입력 오류와 조회 결과 없음을 구분한다', async () => {
    const http = request(app.getHttpServer());
    for (const name of [42, '  ', '가'.repeat(101)]) {
      await http.post('/api/samples').send({ name }).expect(400);
    }
    await http.get('/api/samples/invalid').expect(400, {
      error: {
        code: 'VALIDATION_FAILED',
        message: '입력값을 확인하세요.',
        fields: { id: ['올바른 UUID가 필요합니다.'] },
      },
    });
    const invalid = await http
      .post('/api/samples')
      .send({ extra: true })
      .expect(400);
    expect(invalid.body.error).toEqual({
      code: 'VALIDATION_FAILED',
      message: expect.any(String),
      fields: { extra: expect.any(Array), name: expect.any(Array) },
    });
    const missing = await http
      .get('/api/samples/00000000-0000-4000-8000-000000000000')
      .expect(404);
    expect(missing.body).toEqual({
      error: {
        code: 'SAMPLE_NOT_FOUND',
        message: '샘플을 찾을 수 없습니다.',
      },
    });
  });

  it('바깥 트랜잭션을 롤백해도 동시에 등록한 별도 요청은 유지된다', async () => {
    const samples = app.get(SampleUseCase);
    const host = app.get(TransactionHost);
    const rollback = host.withTransaction(async () => {
      await samples.register(new RegisterSampleCommand('롤백'));
      throw new Error('취소');
    });
    await Promise.all([
      expect(rollback).rejects.toThrow('취소'),
      samples.register(new RegisterSampleCommand('유지')),
    ]);
    const rows = await testDatabase(app.get(Database)).query(
      "SELECT name FROM samples WHERE name IN ('롤백', '유지')",
    );
    expect(rows).toEqual([{ name: '유지' }]);
  });
});
