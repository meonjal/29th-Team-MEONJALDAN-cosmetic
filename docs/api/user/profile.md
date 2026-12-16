# 프로필 조회와 교체

[개발 가이드](../README.md) · [회원 인증](authentication.md) · [관심사](../admin/interest.md) · [브랜드](../admin/brand.md)

| 함수                    | HTTP                            | 성공 | 쓰임                             |
| ----------------------- | ------------------------------- | ---- | -------------------------------- |
| `getMyProfile`          | `GET /api/users/me/profile`     | 200  | 편집 전 원본과 저장 후 최신 상태 |
| `listMyInterests`       | `GET /api/users/me/interests`   | 200  | 선택한 관심사만 필요할 때        |
| `issueStorageUploadUrl` | `POST /api/storage/upload-urls` | 200  | 비공개 사진 한 장의 업로드 권한  |
| `replaceMyProfile`      | `PUT /api/users/me/profile`     | 204  | 편집한 값 전체 저장              |

## 편집 화면

1. 내 프로필을 읽고 전체 관심사 선택지와 브랜드 검색 결과를 ID로 대조한다. 이미 프로필에 선택 정보가 있으면 `listMyInterests`를 중복 호출할 필요가 없다.
2. 신규 사진은 JPEG·PNG·WebP 중 최대 10 MiB다. 파일마다 URL을 발급받고 [직접 PUT](../conventions.md)한 뒤 성공한 `objectKey`를 보관한다. 게시글용 완료 검증 단계는 없다.
3. `nickname`, 비어 있지 않은 `interestIds` 전체와 아래 사진 입력 **한 가지**를 보낸다. 첫 사진이 대표이고 최대 5장이다.
4. 204 이후 `getMyProfile`을 다시 호출해 표시 URL과 선택 상태를 갱신한다.

| 의도                         | 요청                                                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 비공개 사진 유지·추가·재정렬 | 유지할 기존 키와 신규 키를 원하는 순서로 `profileImageObjectKeys`에 담는다.                                     |
| 전체 사진 해제               | `profileImageObjectKeys: []`를 명시한다.                                                                        |
| 기존 외부 사진만 사용        | 서명 없는 HTTP(S) 주소 목록을 `profileImageUrls`에 담는다. 단일 `profileImageUrl`은 이전 클라이언트 호환용이다. |
| 선호 브랜드 유지             | `preferredBrandIds`를 생략한다.                                                                                 |
| 선호 브랜드 전체 해제        | `preferredBrandIds: []`를 보낸다.                                                                               |

비공개 사진의 조회용 서명 URL을 저장 요청에 넣지 않는다. 외부 URL과 키를 한 요청에서 혼합할 수 없으므로 편집 화면에서 교체 범위를 먼저 확인한다. 제거한 키는 다시 사용하지 못한다.

`PROFILE_NICKNAME_TAKEN`이면 별명만 수정하고 다른 입력은 유지한다. `PROFILE_PHOTO_KEY_INVALID`이면 본인 소유 키와 PUT 성공 여부를 확인하고 삭제된 사진은 다시 업로드한다.
