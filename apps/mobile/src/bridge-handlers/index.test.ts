import { serializeBridgeMessage } from '@cosmetic/native-bridge';
import { Linking } from 'react-native';
import { handleWebMessage } from './index';
import { WEB_URL } from '../core/config';

describe('handleWebMessage', () => {
  it('openExternalUrl 메시지를 받으면 URL을 연다', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    const handled = await handleWebMessage(
      serializeBridgeMessage({
        type: 'openExternalUrl',
        payload: { url: 'https://example.com' },
      }),
      WEB_URL,
    );

    expect(handled).toBe(true);
    expect(openURL).toHaveBeenCalledWith('https://example.com');
  });

  it('카카오 페이지의 메시지는 네이티브 동작을 실행하지 않는다', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockClear();
    const message = serializeBridgeMessage({
      type: 'openExternalUrl',
      payload: { url: 'https://example.com' },
    });
    expect(
      await handleWebMessage(message, 'https://accounts.kakao.com/login'),
    ).toBe(false);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('알 수 없는 메시지는 처리하지 않는다', async () => {
    expect(await handleWebMessage('not-json', WEB_URL)).toBe(false);
  });
});
