/** WebView가 띄울 user 웹 주소. 환경별 값은 EXPO_PUBLIC_WEB_URL로 주입한다. */
export const WEB_URL =
  process.env.EXPO_PUBLIC_WEB_URL ?? 'http://localhost:4200';
