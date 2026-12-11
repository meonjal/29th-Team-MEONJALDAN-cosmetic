import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  PhotoDeletion,
  PhotoDeletionPort,
} from '../../application/outbound/photo-deletion.port';

@Injectable()
export class PhotoDeletionAdapter implements PhotoDeletionPort {
  constructor(private readonly db: DataSource) {}
  async claim(keys?: readonly string[]): Promise<PhotoDeletion[]> {
    if (!this.db.isInitialized) return [];
    // 임대가 만료되면 다른 인스턴스가 실패하거나 중단된 작업을 다시 처리한다.
    return this.db.query(
      `WITH due AS (
    SELECT object_key FROM retired_profile_photos WHERE next_attempt_at <= now()
      AND ($1::text[] IS NULL OR object_key=ANY($1))
    ORDER BY next_attempt_at, object_key LIMIT 25 FOR UPDATE SKIP LOCKED
 ), claimed AS (
    UPDATE retired_profile_photos p SET next_attempt_at=now()+interval '1 minute'
    FROM due WHERE p.object_key=due.object_key
    RETURNING p.user_id AS "userId",p.object_key AS key,p.retired_at+interval '6 minutes' <= now() AS final
 ) SELECT * FROM claimed`,
      [keys ?? null],
    );
  }
  async complete(key: string, final: boolean) {
    // 발급된 PUT URL이 만료된 뒤에도 한 번 지워 재업로드된 파일이 남지 않게 한다.
    await this.db.query(
      `UPDATE retired_profile_photos SET next_attempt_at=CASE WHEN $2 THEN NULL ELSE retired_at+interval '6 minutes' END WHERE object_key=$1 AND next_attempt_at IS NOT NULL`,
      [key, final],
    );
  }
}
