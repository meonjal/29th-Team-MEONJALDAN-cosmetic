import { MediaTx } from './media.tx';
import { MediaVerificationQueue } from './media-verification-queue';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ObjectStoragePort, ObjectMismatch } from '../../storage/application';
import {
  InvalidMedia,
  UploadConflict,
  UploadMissing,
} from '../domain/media-upload';
import type {
  IssueMedia,
  MediaUseCase,
  ReadyMedia,
} from './inbound/media.usecase';
import {
  MediaInspector,
  MediaPort,
  type UploadRecord,
} from './outbound/media.port';

@Injectable()
export class MediaService implements MediaUseCase {
  private readonly queue = new MediaVerificationQueue();
  constructor(
    private readonly tx: MediaTx,
    private readonly repo: MediaPort,
    private readonly storage: ObjectStoragePort,
    private readonly inspector: MediaInspector,
  ) {}
  async issue({ upload }: IssueMedia) {
    const expiresInSeconds = 300;
    const uploadUrl = await this.storage.presignPut(
      {
        key: upload.tempKey,
        contentLength: upload.fileSize,
        contentType: upload.contentType,
      },
      expiresInSeconds,
    );
    await this.tx.reserve(upload);
    return {
      uploadId: upload.id,
      objectKey: upload.tempKey,
      uploadUrl,
      expiresInSeconds,
    };
  }
  private async current(userId: string, id: string) {
    const row = await this.repo.find(userId, id);
    if (!row) throw new UploadMissing();
    if (row.expiresAt.getTime() <= Date.now() || row.status === 'EXPIRED')
      throw new UploadConflict('만료된 업로드입니다.');
    if (row.status === 'FAILED')
      throw new InvalidMedia(
        '검증에 실패한 파일입니다. 새 업로드를 요청하세요.',
      );
    if (row.status === 'ATTACHED')
      throw new UploadConflict('이미 게시글에 연결된 파일입니다.');
    return row;
  }
  private result(row: UploadRecord): ReadyMedia {
    if (row.status !== 'READY' || !row.width || !row.height)
      throw new UploadConflict('업로드 상태를 다시 확인하세요.');
    return {
      uploadId: row.id,
      mediaType: row.mediaType,
      fileSize: row.fileSize,
      width: row.width,
      height: row.height,
      durationMs: row.durationMs,
      status: 'READY',
    };
  }
  async complete(userId: string, id: string) {
    const row = await this.current(userId, id);
    if (row.status === 'READY') return this.result(row);
    return this.queue.run(async () => {
      // 대기 중 만료되거나 다른 요청에서 검증을 마쳤을 수 있다.
      const current = await this.current(userId, id);
      return current.status === 'READY'
        ? this.result(current)
        : this.verify(current);
    });
  }
  private async verify(row: UploadRecord) {
    const { userId, id } = row;
    let data: Buffer, meta: Awaited<ReturnType<MediaInspector['inspect']>>;
    try {
      const bytes = await this.storage.readUpload({
        key: row.tempKey,
        contentType: row.contentType,
        contentLength: row.fileSize,
      });
      if (!bytes) throw new UploadConflict('파일 업로드를 먼저 완료하세요.');
      data = bytes;
      meta = await this.inspector.inspect(row.contentType, data);
    } catch (error) {
      if (!(error instanceof InvalidMedia || error instanceof ObjectMismatch))
        throw error;
      if (!(await this.repo.finish(row, null)))
        return this.result(await this.current(userId, id));
      throw error instanceof InvalidMedia
        ? error
        : new InvalidMedia('업로드 파일 크기 또는 형식이 다릅니다.');
    }
    // 서명된 임시 키를 최종 파일로 사용하지 않는다. 검증한 바이트만 별도 경로에 보관한다.
    const token = randomUUID();
    const objectKey = `post/${userId}/${row.mediaType === 'VIDEO' ? 'videos' : 'images'}/${token}.${row.tempKey.split('.').pop()}`;
    const thumbnailObjectKey = meta.thumbnail
      ? `post/${userId}/thumbnails/${token}.jpg`
      : null;
    if (
      !(await this.repo.stage(
        id,
        thumbnailObjectKey ? [objectKey, thumbnailObjectKey] : [objectKey],
      ))
    )
      return this.result(await this.current(userId, id));
    try {
      await this.storage.writeObject(objectKey, row.contentType, data);
      if (meta.thumbnail && thumbnailObjectKey)
        await this.storage.writeObject(
          thumbnailObjectKey,
          'image/jpeg',
          meta.thumbnail,
        );
    } catch (e) {
      await this.discard(objectKey, thumbnailObjectKey);
      throw e;
    }
    const { width, height, durationMs } = meta;
    const saved = await this.repo.finish(row, {
      width,
      height,
      durationMs,
      objectKey,
      thumbnailObjectKey,
    });
    if (saved) return this.result(saved);
    await this.discard(objectKey, thumbnailObjectKey);
    return this.result(await this.current(userId, id));
  }
  private async discard(key: string, thumbnail: string | null) {
    for (const k of [key, thumbnail])
      if (k)
        await this.storage
          .deleteObject(k)
          .catch(() => Logger.warn('미디어 임시 결과 삭제 실패'));
  }
}
