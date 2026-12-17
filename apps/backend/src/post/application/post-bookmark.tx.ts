import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type {
  BookmarkPostCommand,
  BookmarkPostUseCase,
} from './inbound/bookmark-post.usecase';
import { PostBookmarkCommandPort } from './outbound/post-bookmark-command.port';

@Injectable()
export class PostBookmarkTx implements BookmarkPostUseCase {
  constructor(private readonly bookmarks: PostBookmarkCommandPort) {}

  @Transactional()
  async bookmark({ postId, userId }: BookmarkPostCommand) {
    await this.bookmarks.add(userId, postId);
  }

  @Transactional()
  async unbookmark({ postId, userId }: BookmarkPostCommand) {
    await this.bookmarks.remove(userId, postId);
  }
}
