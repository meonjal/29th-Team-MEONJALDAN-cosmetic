import { parseWebToNativeMessage, serializeBridgeMessage } from './messages';

describe('parseWebToNativeMessage', () => {
  it('알려진 메시지를 해석한다', () => {
    const raw = serializeBridgeMessage({
      type: 'haptic',
      payload: { style: 'light' },
    });

    expect(parseWebToNativeMessage(raw)).toEqual({
      type: 'haptic',
      payload: { style: 'light' },
    });
  });

  it('JSON이 아니면 null을 돌려준다', () => {
    expect(parseWebToNativeMessage('not-json')).toBeNull();
  });

  it('알 수 없는 type이면 null을 돌려준다', () => {
    expect(
      parseWebToNativeMessage(JSON.stringify({ type: 'unknown', payload: {} })),
    ).toBeNull();
  });
});
