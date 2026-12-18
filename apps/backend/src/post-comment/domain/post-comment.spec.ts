import {
  authorize,
  editContent,
  PostComment,
  PostCommentError,
} from './post-comment';

describe('게시글 댓글', () => {
  const create = (text: string) => PostComment.create('post', 'author', text);

  it.each(['', ' \t\n\u3000', '앞\0뒤', '😊'.repeat(201)])(
    '유효하지 않은 본문을 거부한다 (%#)',
    (text) => {
      expect(() => create(text)).toThrow(PostCommentError);
    },
  );
  it('이모지 200개는 허용하고 앞뒤 공백만 제거한다', () => {
    const content = '😊'.repeat(200);
    expect(create('  ' + content + '\n').content).toBe(content);
  });
  it('반복 작성은 별개의 댓글이며 본문 내부 공백, 줄바꿈과 텍스트를 보존한다', () => {
    const text = '첫 줄  😊\n<후기> https://example.org';
    const comment = create(' ' + text + ' ');
    expect(comment).toMatchObject({
      postId: 'post',
      userId: 'author',
      content: text,
    });
    expect(create(text).id).not.toBe(comment.id);
  });
});

describe('댓글 변경 권한', () => {
  const row = {
    userId: 'a',
    postAuthorId: 'b',
    content: '원문',
    version: 2,
    updatedAt: new Date(),
  };
  it('글쓴이도 다른 사람의 댓글을 변경할 수 없다', () => {
    expect(() => authorize(row, 'b', 'delete')).toThrow('본인 댓글');
    expect(() => authorize(row, 'b', 'edit')).toThrow('본인 댓글');
  });
  it('삭제된 댓글은 작성자의 삭제 재시도만 허용한다', () => {
    const deleted = { ...row, content: null };
    expect(authorize(deleted, 'a', 'delete')).toEqual(deleted);
    expect(() => authorize(deleted, 'b', 'delete')).toThrow('찾을 수 없습니다');
    expect(() => authorize(deleted, 'a', 'edit')).toThrow('찾을 수 없습니다');
  });
  it('본문이 같아도 오래된 버전은 거절하고 최신 버전은 정규화한다', () => {
    expect(() => editContent(row, 1, '원문')).toThrow('변경되었습니다');
    expect(editContent(row, 2, ' 변경 ')).toBe('변경');
  });
});
