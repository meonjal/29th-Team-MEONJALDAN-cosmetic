import {
  parseWebToNativeMessage,
  type WebToNativeMessage,
} from '@cosmetic/native-bridge';
import { Linking } from 'react-native';
import { WEB_URL } from '../core/config';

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
export async function handleWebMessage(
  raw: string,
  sourceUrl: string,
): Promise<boolean> {
  // 카카오 인증 페이지에서도 WebView가 열려 있으므로 사용자 웹에서 온 메시지만 처리한다.
  try {
    if (new URL(sourceUrl).origin !== new URL(WEB_URL).origin) return false;
  } catch {
    return false;
  }
  const message = parseWebToNativeMessage(raw);
  if (!message) return false;

  const handler = handlers[message.type] as (payload: unknown) => unknown;
  await handler(message.payload);
  return true;
}
