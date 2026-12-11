import {
  parseWebToNativeMessage,
  type WebToNativeMessage,
} from '@cosmetic/native-bridge';
import { Linking } from 'react-native';

type Handlers = {
  [K in WebToNativeMessage['type']]: (
    payload: Extract<WebToNativeMessage, { type: K }>['payload'],
  ) => Promise<void> | void;
};

/** 메시지 type별 네이티브 처리. native-bridge에 type을 추가하면 여기서 타입 에러로 알려 준다. */
export const handlers: Handlers = {
  haptic: () => {
    // TODO: expo-haptics 도입 시 구현
  },
  openExternalUrl: async ({ url }) => {
    await Linking.openURL(url);
  },
};

/** WebView에서 받은 원본 문자열을 해석해 해당 핸들러를 실행한다. 처리했으면 true. */
export async function handleWebMessage(raw: string): Promise<boolean> {
  const message = parseWebToNativeMessage(raw);
  if (!message) return false;

  const handler = handlers[message.type] as (payload: unknown) => unknown;
  await handler(message.payload);
  return true;
}
