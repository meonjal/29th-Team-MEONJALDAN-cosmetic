# 비공개 미디어 저장소

[백엔드 실행](setup.md) · [API 공통 규약](../../../docs/api-conventions.md) · [백엔드 배포](../../../docs/deployment.md#백엔드-환경변수)

## 공급자와 접근 권한

두 API는 비공개 R2 버킷 `cosmetic`을 공유한다. 프로필은 `users/{userId}/profile/`, 상품 이미지는 `products/`에 저장한다. 경로 검증은 애플리케이션에서 수행하며 공용 키는 버킷 전체에 접근할 수 있다. GitHub Actions Secret `R2_ENV`에 `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`를 한 줄에 하나씩 `KEY=value` 원문으로 지정한다. CD가 두 API에 `STORAGE_PROVIDER=r2`를 설정한다. `R2_ENV`가 없으면 Base64 `BACKEND_ENV`의 R2 설정을 사용한다. 저장소 설정이 없으면 업로드와 상품 등록은 503을 반환한다.

- 기본 공급자는 R2다. 서버에 `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`를 설정한다. 해당 버킷에만 Object Read & Write 권한을 부여한 R2 자격 증명을 사용한다.
- AWS S3를 사용하려면 `STORAGE_PROVIDER=s3`, `S3_BUCKET`, `AWS_REGION`을 설정한다. AWS SDK 기본 자격 증명 체인을 사용하며 배포 역할에는 대상 버킷의 `users/*/profile/*` 경로에 대한 `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` 권한을 부여한다.
- R2에서는 공개 개발 URL과 공개 사용자 도메인을 연결하지 않는다. S3에서는 Block Public Access를 유지한다. 브라우저 직접 업로드와 조회를 위해 버킷 CORS에 사용자 웹과 관리자 웹의 실제 Origin(로컬은 `http://localhost:4200`, `http://localhost:4300`), `PUT`·`GET` 메서드와 `Content-Type` 헤더를 허용한다. [Cloudflare 서명 URL 가이드](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)를 참고한다.

## 브라우저 업로드

브라우저에서는 실제 파일의 `type`과 `size`로 URL을 발급받고, 아래처럼 파일 본문을 그대로 PUT한다. 브라우저가 파일 크기로 Content-Length를 설정한다. 서명 URL에는 세션 쿠키를 보내지 않는다.

```ts
const uploaded = await fetch(uploadUrl, {
  method: 'PUT',
  credentials: 'omit',
  headers: { 'Content-Type': file.type },
  body: file,
});
if (!uploaded.ok) throw new Error('사진 업로드 실패');
```

서명은 Content-Type과 Content-Length를 포함한다. 서명 URL은 5분간 재사용할 수 있으므로 로그에 남기지 않는다. 저장할 식별자는 파일 용도에 따라 다르다.

| 용도   | 저장할 값      | 업로드 성공 후                                                           |
| ------ | -------------- | ------------------------------------------------------------------------ |
| 프로필 | 본인의 객체 키 | 사진 순서대로 저장한다. 표시할 때는 새 조회용 URL을 사용한다.            |
| 상품   | 이미지 객체 키 | 대표 사진부터 등록한다. DB 롤백으로 업로드한 파일이 삭제되지는 않는다.   |
| 게시글 | 업로드 ID      | 완료 검증을 거쳐 준비된 파일만 첨부한다. 임시 객체 키는 사용하지 않는다. |

## 프로필과 상품 사진

프로필 사진의 허용 형식·크기, 사용자별 키 생성·소유권 검증은 `user` 모듈에서 담당한다. `storage` 모듈은 업무별 경로를 해석하지 않고 공용 `ObjectStoragePort`로 PUT·GET 서명, 존재 확인, 삭제를 제공한다.

JPEG·PNG·WebP를 파일당 최대 10 MiB까지 허용한다. 프로필 사진의 조회용 URL은 5분 뒤 만료되면 다시 조회한다. 기존 사진을 목록에서 빼면 커밋 이후 삭제하며 일시적인 실패는 재시도한다. 순서만 바꾸면 파일을 유지한다.

기존 클라이언트의 `profileImageUrls`에는 HTTP(S) URL을 최대 5개 보낸다. 전달한 순서대로 사진 목록을 교체하고 첫 사진을 대표 이미지로 사용한다. 빈 배열을 보내면 모든 사진을 지운다. GET은 같은 순서의 `profileImageUrls`와 첫 URL인 `profileImageUrl`을 반환한다. 사진이 없으면 각각 `[]`와 `null`이다. 기존 클라이언트는 단일 `profileImageUrl`로 대표 사진만 바꿀 수 있으며 추가 사진은 유지된다. 세 사진 입력 필드 중 하나만 보내야 한다. 가입 시 받은 기존 대표 사진도 목록의 첫 항목이 된다.

## 게시글 사진과 영상

사진은 JPEG·PNG·WebP 10 MiB까지, 영상은 MP4·MOV 50 MiB와 10초까지 허용한다. 완료 단계에서 형식·크기·해상도·재생 시간을 확인한다. 검증한 바이트는 별도 키에 저장하고 영상은 JPEG 썸네일도 만든다. 완료 확인은 재시도할 수 있다.

다른 사용자 소유이거나 없는 ID는 404, PUT 미완료·만료·연결 완료는 409, 검증 실패는 400이다. 파일 검증에 실패하면 새 URL을 요청한다. 저장소 장애 또는 처리량 초과로 503을 받으면 잠시 후 재시도한다. 서버는 프로세스당 최대 2건을 동시에 검증한다. 추가 요청은 최대 10건까지 도착 순서대로 대기한다. 대기열이 가득 찼거나 15초 안에 검증을 시작하지 못하면 503을 반환한다. 이때 같은 업로드 ID로 완료 요청을 다시 보낼 수 있다. 사진은 5천만, 영상은 1천만 화소까지 받는다.

발급 24시간 후 미사용 파일은 만료된다. 서버는 매분 최대 25건씩 임시 파일과 만료된 결과를 삭제하며 실패 시 재시도한다. 공개 게시글의 ATTACHED 원본과 썸네일은 유지한다. 작성자가 삭제하면 같은 트랜잭션에서 storage_object_deletions에 파일별 예약을 남긴다. 게시글 처리기는 post/ 키, 프로필 처리기는 users/ 키만 처리한다. 게시글 파일은 매분 최대 25개씩 임대하고 실패한 키는 1분 뒤 다시 처리한다.

로컬 실행과 백엔드 E2E에는 `ffmpeg`, `ffprobe`가 PATH에 있어야 한다. Docker의 user-api 이미지에는 두 도구가 포함된다. 로컬 테스트는 별도 HTTP 저장소를 사용하며 실제 R2 계정이 필요 없다.

게시글 상세 조회는 작성자의 ATTACHED 원본과 영상 썸네일에 300초간 유효한 GET URL을 발급한다. 파일 URL이 만료되면 상세를 다시 조회한다. 작성 권한용 임시 키로는 조회할 수 없다.
