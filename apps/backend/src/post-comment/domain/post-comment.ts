import { randomUUID } from 'node:crypto';

export class PostCommentError extends Error {
  constructor(
    readonly code:
      | 'POST_COMMENT_INVALID_CONTENT'
      | 'POST_NOT_FOUND'
      | 'POST_COMMENT_NOT_FOUND'
      | 'POST_COMMENT_FORBIDDEN'
      | 'POST_COMMENT_VERSION_CONFLICT',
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
    return new PostComment(randomUUID(), postId, userId, normalize(content));
  }
}

export type StoredComment = {
  userId: string;
  content: string | null;
  version: number;
  updatedAt: Date;
  postAuthorId: string;
};

export function authorize(
  comment: StoredComment | undefined,
  userId: string,
  action: 'edit' | 'delete',
) {
  if (
    !comment ||
    (comment.content === null &&
      (action === 'edit' || comment.userId !== userId))
  )
    throw new PostCommentError(
      'POST_COMMENT_NOT_FOUND',
      '댓글을 찾을 수 없습니다.',
    );
  if (comment.userId !== userId)
    throw new PostCommentError(
      'POST_COMMENT_FORBIDDEN',
      '본인 댓글만 변경할 수 있습니다.',
    );
  return comment;
}
export function editContent(
  comment: StoredComment,
  expectedVersion: number,
  content: string,
) {
  if (comment.version !== expectedVersion)
    throw new PostCommentError(
      'POST_COMMENT_VERSION_CONFLICT',
      '댓글이 변경되었습니다. 다시 조회하세요.',
    );
  return normalize(content);
}
function normalize(content: string) {
  const text = content.trim();
  if (!text || text.includes('\0') || Array.from(text).length > 200) {
    throw new PostCommentError(
      'POST_COMMENT_INVALID_CONTENT',
      '댓글은 공백을 제외한 내용이 있어야 하며 200자 이하여야 합니다.',
    );
  }
  return text;
}
