import { randomUUID } from 'node:crypto';

export class PostCommentError extends Error {
  constructor(
    readonly code: 'POST_COMMENT_INVALID_CONTENT' | 'POST_NOT_FOUND',
    message: string,
  ) {
    super(message);
  }
}

export class PostComment {
  private constructor(
    readonly id: string,
    readonly postId: string,
    readonly userId: string,
    readonly content: string,
  ) {}

  static create(postId: string, userId: string, content: string) {
    const text = content.trim();
    if (!text || text.includes('\0') || Array.from(text).length > 200) {
      throw new PostCommentError(
        'POST_COMMENT_INVALID_CONTENT',
        '댓글은 공백을 제외한 내용이 있어야 하며 200자 이하여야 합니다.',
      );
    }
    return new PostComment(randomUUID(), postId, userId, text);
  }
}
