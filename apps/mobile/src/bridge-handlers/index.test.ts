import { serializeBridgeMessage } from '@cosmetic/native-bridge';
import { Linking } from 'react-native';
import { handleWebMessage } from './index';

describe('handleWebMessage', () => {
  it('openExternalUrl 메시지를 받으면 URL을 연다', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

    const handled = await handleWebMessage(
      serializeBridgeMessage({
        type: 'openExternalUrl',
        payload: { url: 'https://example.com' },
      }),
    );

    expect(handled).toBe(true);
    expect(openURL).toHaveBeenCalledWith('https://example.com');
  });

  it('알 수 없는 메시지는 처리하지 않는다', async () => {
    expect(await handleWebMessage('not-json')).toBe(false);
  });
});
