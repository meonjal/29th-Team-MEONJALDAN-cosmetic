import { PostComment, PostCommentError } from './post-comment';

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
