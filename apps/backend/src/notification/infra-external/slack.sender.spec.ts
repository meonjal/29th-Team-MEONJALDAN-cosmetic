import { WebClient } from '@slack/web-api';
import { SlackSender } from './slack.sender';

const alert = {
  level: 'WARN',
  source: 'Catalog',
  summary: 'slow query',
  occurredAt: '2026-12-16T00:00:00Z',
} as const;

afterEach(() => {
  jest.restoreAllMocks();
});

it('SDK로 지정 채널에 Block Kit과 일반 텍스트 미리보기를 함께 전달한다', async () => {
  const post = jest
    .spyOn(WebClient.prototype, 'apiCall')
    .mockResolvedValue({ ok: true });
  await new SlackSender('test-bot', 'C123').send(alert);
  expect(post).toHaveBeenCalledWith(
    'chat.postMessage',
    expect.objectContaining({
      channel: 'C123',
      text: expect.stringContaining('Cosmetic Backend · WARN'),
      blocks: expect.arrayContaining([
        expect.objectContaining({ type: 'header' }),
      ]),
      unfurl_links: false,
      unfurl_media: false,
    }),
  );
  expect(JSON.stringify(post.mock.calls[0][1])).not.toContain('test-bot');
});

it('SDK의 전송 실패를 리스너로 전달한다', async () => {
  jest
    .spyOn(WebClient.prototype, 'apiCall')
    .mockRejectedValue(new Error('rate_limited'));
  await expect(new SlackSender('test-bot', 'C123').send(alert)).rejects.toThrow(
    'rate_limited',
  );
});

it('Slack 전송 요청에 10초 제한을 적용한다', async () => {
  const { signal } = new AbortController();
  const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);
  const request = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(Response.json({ ok: true }));

  await new SlackSender('test-bot', 'C123').send(alert);

  expect(timeout).toHaveBeenCalledWith(10_000);
  expect(request).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ signal }),
  );
});
