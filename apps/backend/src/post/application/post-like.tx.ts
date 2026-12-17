import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type {
  LikePostCommand,
  LikePostUseCase,
} from './inbound/like-post.usecase';
import { PostLikeCommandPort } from './outbound/post-like-command.port';

@Injectable()
export class PostLikeTx implements LikePostUseCase {
  constructor(private readonly likes: PostLikeCommandPort) {}

  @Transactional()
  async like({ postId, userId }: LikePostCommand) {
    await this.likes.add(postId, userId);
  }

  @Transactional()
  async unlike({ postId, userId }: LikePostCommand) {
    await this.likes.remove(postId, userId);
  }
}
