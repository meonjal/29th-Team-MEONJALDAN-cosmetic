import { TransactionHost } from '@nestjs-cls/transactional';
import { Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  Database,
  requireUser,
  type WriteAdapter,
} from '../../../app/persistence.module';
import { mediaUploads as uploads } from '../../../app/schema';
import type {
  MediaPort,
  UploadRecord,
  Verified,
} from '../../application/outbound/media.port';
import type { MediaUpload } from '../../domain/media-upload';
@Injectable()
export class MediaAdapter implements MediaPort {
  constructor(
    private readonly db: Database,
    private readonly host: TransactionHost<WriteAdapter>,
  ) {}
  async insert(upload: MediaUpload) {
    await requireUser(this.host.tx, upload.userId);
    await this.host.tx.insert(uploads).values({ ...upload });
  }
  async find(userId: string, id: string) {
    const [row] = await this.db.client
      .select()
      .from(uploads)
      .where(and(eq(uploads.userId, userId), eq(uploads.id, id)));
    return row;
  }
  async stage(id: string, keys: string[]) {
    // 원격 쓰기보다 먼저 경로를 기록해 프로세스가 종료돼도 미완료 파일을 정리한다.
    const rows = await this.db.client
      .update(uploads)
      .set({
        stagedKeys: sql`array_cat(${uploads.stagedKeys},${sql.param(keys)}::text[])`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(uploads.id, id),
          eq(uploads.status, 'PENDING'),
          gt(uploads.expiresAt, sql`now()`),
        ),
      )
      .returning({ id: uploads.id });
    return rows.length === 1;
  }
  async finish(upload: UploadRecord, verified: Verified | null) {
    // 외부 I/O 동안 DB 잠금을 잡지 않고 첫 번째 유효한 상태 전이만 수락한다.
    const [row] = await this.db.client
      .update(uploads)
      .set({
        ...verified,
        stagedKeys: verified
          ? sql`array_remove(array_remove(${uploads.stagedKeys},${verified.objectKey}::text),${verified.thumbnailObjectKey}::text)`
          : undefined,
        status: verified ? 'READY' : 'FAILED',
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(uploads.userId, upload.userId),
          eq(uploads.id, upload.id),
          eq(uploads.status, 'PENDING'),
          gt(uploads.expiresAt, sql`now()`),
        ),
      )
      .returning();
    return row;
  }
  async claimRetired() {
    if (!this.db.configured) return [];
    // 프로필 사진과 같은 큐를 사용하되 서버에서 생성한 게시글 키만 임대한다.
    const result = await this.db.client.execute<{
      key: string;
      userId: string;
    }>(sql`
      WITH due AS (
        SELECT object_key FROM storage_object_deletions
        WHERE next_attempt_at <= now() AND object_key LIKE 'post/%'
        ORDER BY next_attempt_at, object_key LIMIT 25 FOR UPDATE SKIP LOCKED
      )
      UPDATE storage_object_deletions d SET next_attempt_at=now()+interval '1 minute'
      FROM due WHERE d.object_key=due.object_key
      RETURNING d.object_key AS key,d.user_id AS "userId"`);
    return result.rows;
  }
  async finishRetired(key: string) {
    await this.db.client.execute(sql`
      UPDATE storage_object_deletions SET next_attempt_at=NULL WHERE object_key=${key}`);
  }
  async due() {
    if (!this.db.configured) return [];
    // 만료 처리를 먼저 확정해야 이후 게시글 연결과 삭제가 경합하지 않는다.
    const batch = this.db.client
      .select({ id: uploads.id })
      .from(uploads)
      .where(
        and(
          isNull(uploads.cleanedAt),
          lte(uploads.expiresAt, sql`now()`),
          sql`(cardinality(${uploads.stagedKeys})=0 or ${uploads.updatedAt} <= now()-interval '2 minutes')`,
        ),
      )
      .orderBy(uploads.updatedAt, uploads.id)
      .limit(25)
      .for('update', { skipLocked: true });
    return this.db.client
      .update(uploads)
      .set({
        status: sql`case when ${uploads.status}='ATTACHED' then 'ATTACHED' else 'EXPIRED' end`,
        updatedAt: new Date(),
      })
      .where(inArray(uploads.id, batch))
      .returning();
  }
  async cleaned(id: string) {
    await this.db.client
      .update(uploads)
      .set({ cleanedAt: new Date(), stagedKeys: [] })
      .where(eq(uploads.id, id));
  }
}
