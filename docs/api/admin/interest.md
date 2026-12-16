# 관심사 등록과 선택

[관리자 로그인](authentication.md) 후 선택지를 관리한다. 회원의 기존 선택은 [프로필](../user/profile.md)에서 별도로 읽는다.

| 함수                  | 요청                               | 성공 | 화면 처리                                 |
| --------------------- | ---------------------------------- | ---- | ----------------------------------------- |
| `createAdminInterest` | `POST /api/admin/interests`        | 201  | 새 선택지 등록                            |
| `updateAdminInterest` | `PATCH /api/admin/interests/{id}`  | 200  | 이름이나 정렬 순서 중 하나 이상 전달      |
| `deleteAdminInterest` | `DELETE /api/admin/interests/{id}` | 204  | 회원이 선택하지 않은 항목만 삭제          |
| `listInterests`       | `GET /api/interests`               | 200  | 회원 API에서 로그인 없이 전체 선택지 조회 |

이름은 앞뒤 공백을 제거한 1~40자다. 정렬 순서 기본값은 1000이고 작은 값부터 표시한다. 순서가 같으면 ID로 정렬한다. 목록은 `offset`과 `limit`(기본 20, 최대 100)으로 읽는다. 회원이 선택한 항목은 ID로 대조한다. 이름이 바뀌어도 선택 상태를 유지한다.
