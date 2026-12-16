# 관리자 계정 관리

[관리자 로그인](authentication.md) 후 비밀번호 변경이 끝난 세션을 사용한다.

| 함수                 | 요청                                         | 성공 | 화면 처리                                                |
| -------------------- | -------------------------------------------- | ---- | -------------------------------------------------------- |
| `createAdmin`        | `POST /api/admin/admins`                     | 201  | data.admin과 최초 1회 표시할 data.temporaryPassword 수신 |
| `listAdmins`         | `GET /api/admin/admins`                      | 200  | 로그인 ID 순으로 계정 목록 표시                          |
| `getAdmin`           | `GET /api/admin/admins/{id}`                 | 200  | 작업 전 대상의 상태 확인                                 |
| `renameAdmin`        | `PATCH /api/admin/admins/{id}`               | 200  | 이름만 수정. 본인도 가능                                 |
| `unlockAdmin`        | `POST /api/admin/admins/{id}/unlock`         | 200  | LOCKED → ACTIVE, 실패 횟수 초기화                        |
| `disableAdmin`       | `POST /api/admin/admins/{id}/disable`        | 200  | ACTIVE 또는 LOCKED → DISABLED, 세션 해제                 |
| `enableAdmin`        | `POST /api/admin/admins/{id}/enable`         | 200  | DISABLED → ACTIVE, 다시 로그인 필요                      |
| `resetAdminPassword` | `POST /api/admin/admins/{id}/reset-password` | 200  | 임시 비밀번호 표시, 기존 세션 해제                       |
| `getAdminHistory`    | `GET /api/admin/admins/{id}/login-histories` | 200  | 최신 이력부터 offset과 limit으로 조회                    |

- 계정 생성 또는 초기화 시 임시 비밀번호를 한 번만 전달한다. 캐시와 분석 이벤트에서 제외한다. 분실하면 다른 관리자가 다시 초기화한다.
- 비밀번호 초기화는 계정 상태를 유지한다. 잠긴 계정이라면 별도로 잠금을 해제한다. 다음 로그인에서는 비밀번호를 변경해야 한다.
- 본인에게는 잠금 해제, 비활성화, 활성화, 초기화 버튼을 숨긴다(`403 ADMIN_SELF_FORBIDDEN`). `409 ADMIN_STATE_CONFLICT`가 발생하면 상세를 다시 읽고 가능한 작업을 갱신한다.
