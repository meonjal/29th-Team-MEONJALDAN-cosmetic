import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type { MediaUpload } from '../domain/media-upload';
import { MediaPort } from './outbound/media.port';

@Injectable()
export class MediaTx {
  constructor(private readonly repo: MediaPort) {}

  @Transactional()
  async reserve(upload: MediaUpload) {
    await this.repo.insert(upload);
  }
}
