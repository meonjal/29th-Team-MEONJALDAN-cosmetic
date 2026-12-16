# 사진·영상과 상품 태그로 게시글 작성

[개발 가이드](../README.md) · [회원 인증](authentication.md) · [상품 등록](../admin/product.md)

| 함수                      | HTTP                                        | 성공 | 다음 단계                                       |
| ------------------------- | ------------------------------------------- | ---- | ----------------------------------------------- |
| `issuePostMediaUpload`    | `POST /api/posts/media/upload-urls`         | 200  | 파일별 `uploadUrl`과 `uploadId`를 보관          |
| `completePostMediaUpload` | `POST /api/posts/media/{uploadId}/complete` | 200  | 본문 없이 호출하고 READY 확인                   |
| `createPost`              | `POST /api/posts`                           | 201  | `data.id`와 `data.createdAt`으로 작성 성공 표시 |

## 파일 한 개를 준비하는 예시

`file.type`이 지원 목록에 속하는지 먼저 확인한다. JPEG, PNG, WebP는 10 MiB까지, MP4, MOV는 50 MiB까지이며 영상 길이는 최대 10초다.

```ts
import {
  issuePostMediaUpload,
  completePostMediaUpload,
  createPost,
} from '@cosmetic/api-client';

async function publishJpeg(file: File, productVariantId: string) {
  if (file.type !== 'image/jpeg') throw new Error('JPEG 파일을 선택하세요.');
  const { data } = await issuePostMediaUpload({
    contentType: 'image/jpeg',
    contentLength: file.size,
  });
  const put = await fetch(data.uploadUrl, {
    method: 'PUT',
    credentials: 'omit',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!put.ok) throw new Error('파일 업로드에 실패했습니다.');
  const ready = await completePostMediaUpload(data.uploadId);
  return createPost({
    mediaUploadIds: [ready.data.uploadId],
    productTags: [
      { productVariantId },
      { brandName: '예시 브랜드', productName: '크림', variantName: '50ml' },
    ],
  });
}
```

여러 파일은 검증 완료 순서와 관계없이 사용자가 정한 순서로 ID를 모아 **한 번만** 작성한다. 사진과 영상을 합쳐 1~10개이며 첫 항목이 대표다. 본문은 최대 2,000자이고 공백만 보내면 본문 없이 저장된다.

## 상품 태그 선택

- 등록 상품은 기본 옵션까지 `productVariantId` 하나만 보낸다. 상품 자체 ID는 사용할 수 없다. 현재 사용자용 상품 검색 API는 없으므로 옵션 ID를 확보하지 못하면 직접 입력 또는 태그 생략을 제공한다.
- 직접 입력은 브랜드명과 상품명이 필수다. 옵션명이 없으면 필드를 생략한다. 한 항목에 등록 ID와 이름을 섞지 않는다.
- 태그는 최대 20개다. 같은 상품의 다른 옵션은 함께 쓸 수 있다. 동일 옵션과 앞뒤 공백만 다른 동일 직접 입력은 중복이다.

## 실패한 단계부터 복구

| 상황                                              | 처리                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| PUT 실패                                          | 완료 호출을 보류한다. URL이 만료되면 새 URL을 발급받는다.                                         |
| 완료 응답 유실                                    | 첨부 전이고 기한 안이면 같은 업로드 ID로 완료를 재호출할 수 있다.                                 |
| 검증 실패 또는 `POST_MEDIA_EXPIRED`               | 새 업로드부터 시작한다. PUT URL 수명과 발급 후 24시간인 첨부 기한을 구분한다.                     |
| `POST_PRODUCT_VARIANT_NOT_FOUND`                  | 해당 옵션을 제거하거나 다시 선택한다. 저장 실패 시 다른 READY 파일은 기한 안에 재사용할 수 있다.  |
| 작성 응답 유실 또는 `POST_MEDIA_ALREADY_ATTACHED` | 이미 작성됐을 수 있다. 중복 제출을 막고 결과 미확인 상태를 표시한다. 현재 게시글 조회 API는 없다. |
