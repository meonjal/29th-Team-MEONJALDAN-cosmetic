# 관리자 로그인

[공통 호출 규칙](../conventions.md) · [계정 관리](admin-management.md)

| 함수                     | 요청                              | 성공 | 다음 동작                                        |
| ------------------------ | --------------------------------- | ---- | ------------------------------------------------ |
| `loginAdmin`             | `POST /api/admin/auth/login`      | 200  | 응답의 mustChangePassword 확인                   |
| `getCurrentAdmin`        | `GET /api/admin/auth/me`          | 200  | 새로고침 후 관리자 세션 복원                     |
| `changeAdminPassword`    | `PATCH /api/admin/auth/password`  | 204  | 모든 세션이 해제되므로 새 비밀번호로 다시 로그인 |
| `logoutAdmin`            | `POST /api/admin/auth/logout`     | 204  | 현재 브라우저의 관리자 상태 삭제                 |
| `logoutAllAdminSessions` | `POST /api/admin/auth/logout-all` | 204  | 다른 기기까지 로그아웃                           |

1. 로그인에도 `X-CSRF-Protection: 1`을 보낸다. 비밀번호는 로컬 저장소나 로그에 남기지 않는다.
2. `mustChangePassword`가 true면 비밀번호 변경 화면으로 보낸다. 내 정보, 비밀번호 변경, 로그아웃 외의 관리 작업은 제한된다. 새 비밀번호는 10~128자로 이전 비밀번호, 아이디, 흔한 비밀번호, 단순 반복을 피한다.
3. 관리자 세션은 유휴 30분, 발급 후 최대 8시간이다. 만료 시 관리자 로그인으로 이동한다.

`401 ADMIN_LOGIN_FAILED`는 공통 안내를 표시한다. 연속 5회 실패하면 계정이 잠긴다. 기다려도 풀리지 않으므로 다른 관리자에게 해제를 요청한다. 429 발생 시 자동 재시도와 중복 제출을 중단한다.
