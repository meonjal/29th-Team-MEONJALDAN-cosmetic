# mobile (Expo, WebView 셸)

루트 [AGENTS.md](../../AGENTS.md)를 먼저 따른다.

화면은 `apps/web/user` 웹이 담당한다. 이 앱은 WebView와 네이티브 기능만 맡는다.
그래서 features 구조를 쓰지 않는다.

## 폴더 구조

```
src/
├── app/               # Expo Router. WebView 화면 하나
├── webview/           # WebView 래퍼, 메시지 수신
├── bridge-handlers/   # 웹 → 네이티브 메시지 type별 처리
└── core/              # 설정, 초기화
```

## 웹 ↔ 네이티브 기능 추가 순서

1. `apps/shared/native-bridge/src/messages.ts`에 메시지 타입을 추가한다.
2. `src/bridge-handlers/index.ts`의 `handlers`에 구현을 추가한다. 빠뜨리면 타입 에러가 난다.
3. 핸들러 테스트를 `src/bridge-handlers/`에 추가한다.
4. 웹(`apps/web/user`)에서 메시지를 보내는 쪽을 구현한다.

## 실행·테스트

- 실행: `pnpm nx start mobile`. 웹 주소는 `EXPO_PUBLIC_WEB_URL`([.env.example](.env.example)).
- [카카오 로그인](../web/user/AGENTS.md#카카오-로그인과-세션)을 시험할 때는 `EXPO_PUBLIC_WEB_URL`과 등록한 콜백의 호스트·포트를 일치시킨다.
- Android 에뮬레이터에서 호스트의 루프백 주소로 접속할 때는 `adb reverse tcp:4200 tcp:4200`처럼 실제 사용자 웹 포트를 연결한다. Metro도 루프백으로 열면 8081 포트도 연결한다.
- iOS 시뮬레이터에서 Expo Go 홈만 보이면 Metro를 먼저 실행하고 `pnpm nx run mobile:open-ios`로 프로젝트 URL을 지정한다. 이 명령은 부팅한 시뮬레이터가 한 대이고 SDK 56용 Expo Go가 설치된 환경에서 사용한다.
- 모바일 React는 React Native 렌더러의 정확한 버전(현재 19.2.3)에 맞춘다.
- 네이티브 패키지는 Expo SDK 호환 버전으로 `apps/package.json`에 추가하고, 이 앱 package.json에는 `"*"`로 선언한다.
- 테스트: `pnpm nx test mobile` (jest-expo). 모바일 E2E는 아직 두지 않는다.
