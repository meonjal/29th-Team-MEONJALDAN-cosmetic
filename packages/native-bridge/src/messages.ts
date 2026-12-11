/**
 * 웹(WebView 안의 user 앱) ↔ 네이티브(mobile 앱) 메시지 규격.
 * 새 기능은 여기에 메시지 타입을 먼저 추가하고 양쪽 구현을 맞춘다.
 */

/** 웹 → 네이티브 요청 */
export type WebToNativeMessage =
  | { type: 'haptic'; payload: { style: 'light' | 'medium' | 'heavy' } }
  | { type: 'openExternalUrl'; payload: { url: string } };

/** 네이티브 → 웹 알림 */
export type NativeToWebMessage = {
  type: 'appStateChanged';
  payload: { state: 'active' | 'background' };
};

export type BridgeMessage = WebToNativeMessage | NativeToWebMessage;

const WEB_TO_NATIVE_TYPES: ReadonlySet<WebToNativeMessage['type']> = new Set([
  'haptic',
  'openExternalUrl',
]);

/** postMessage로 받은 문자열을 웹 → 네이티브 메시지로 해석한다. 알 수 없는 형식이면 null. */
export function parseWebToNativeMessage(
  raw: string,
): WebToNativeMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    typeof value !== 'object' ||
    value === null ||
    !('type' in value) ||
    !('payload' in value) ||
    typeof value.type !== 'string' ||
    !WEB_TO_NATIVE_TYPES.has(value.type as WebToNativeMessage['type'])
  ) {
    return null;
  }
  return value as WebToNativeMessage;
}

export function serializeBridgeMessage(message: BridgeMessage): string {
  return JSON.stringify(message);
}
