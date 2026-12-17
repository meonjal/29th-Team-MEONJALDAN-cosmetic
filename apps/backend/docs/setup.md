# 백엔드 로컬 실행과 데이터베이스

[문서 안내](../../../docs/README.md) · [인증 설정](authentication.md) · [미디어 저장소](storage.md) · [Docker 실행](../../../docs/deployment.md#docker-desktop에서-실행)

명령은 `apps/`에서 실행한다. 로컬 통합 서버는 사용자와 관리자 API를 함께 제공한다. PostgreSQL 17을 준비하고 사진·영상 검증을 위해 `ffmpeg`와 `ffprobe`를 PATH에 둔다.

로컬은 [환경 변수 예시](../.env.example)를 참고해 `apps/backend/.env.local`에, 운영은 `BACKEND_ENV`에 앱 계정의 `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`를 설정한다. 로컬에서 Docker의 PostgreSQL에 접속할 때는 `PGHOST=127.0.0.1`과 호스트에 공개된 포트를 사용한다. `/health/readiness`는 업무 API와 같은 Drizzle 연결 풀에서 DB 상태를 확인한다.

## PostgreSQL 17 마이그레이션

빈 DB에서는 [첫 마이그레이션](../db/migrations/0000_init.sql)이 테이블과 시드를 만든다. 이후에는 Drizzle의 적용 이력에 따라 미적용 SQL만 실행한다. 기존 수동 초기화 DB는 스키마와 이력을 먼저 대조한다. 이력이 없는 기존 테이블에 초기 SQL을 재실행하지 않는다.

[두 번째 마이그레이션](../db/migrations/0001_rename_consents_storage_deletions_remove_samples.sql)은 `signup_consents`를 `user_consents`로, `retired_profile_photos`를 `storage_object_deletions`로 변경하고 빈 `samples` 테이블을 제거한다. 샘플 행이 남아 있으면 마이그레이션이 중단된다. 배포 전에 보관이 필요한 데이터를 백업하고 샘플 행을 정리한다. 서버 교체 및 롤백 중에도 이전 버전이 동의와 삭제 기록을 읽고 쓸 수 있도록 기존 이름의 뷰를 유지한다. 샘플 API는 마이그레이션부터 사용할 수 없다.

[업무 테이블과 컬럼 설명](../db/migrations/0008_schema_comments.sql)은 DB에 접속하지 않고도 읽을 수 있다. 이후 설명 변경은 후속 마이그레이션에 기록한다. 적용된 DB에서는 psql의 `\dt+ public.*`로 테이블 설명을 확인하고, `\d+ public.post_product_tags`처럼 테이블을 지정해 컬럼별 의미와 NULL 처리 기준을 확인한다. 새 테이블과 컬럼을 추가할 때는 같은 마이그레이션에 `COMMENT ON TABLE`과 `COMMENT ON COLUMN`을 포함한다.

로컬 수동 실행 시 `apps/`에서 마이그레이션 전용 환경에만 스키마 소유자(맥북은 `cosmetic_adm`)의 `MIGRATION_DATABASE_URL`을 설정한다. 앱 계정 `cosmetic_svc`에는 DDL 권한을 부여하지 않는다. Backend CD와 `connect-backend.sh`는 이미지 교체 전에 자동 적용한다. WAS 자체를 재시작할 때는 실행하지 않는다.

```sh
pnpm nx run backend:db-check
pnpm nx run backend:lint-sql
pnpm nx run backend:db-migrate
unset MIGRATION_DATABASE_URL
pnpm nx serve backend
```

스키마를 변경할 때는 `apps/backend/src/app/schema.ts`를 수정하고 `pnpm nx run backend:db-generate --name=add_column`으로 다음 SQL을 생성한다. 잠금 시간 제한과 시드 변경을 검토한 뒤 SQL과 meta를 함께 커밋한다. Drizzle이 트랜잭션을 관리하므로 SQL에 별도 BEGIN/COMMIT을 추가하지 않는다.

## 기존 DB의 닉네임 중복 확인

기존 DB에 고유 인덱스를 적용하기 전에 아래 쿼리로 중복 그룹 수를 확인한다. 중복이 있으면 데이터를 임의 변경하지 않고 배포 전에 별명을 조정한다.

```sql
SELECT count(*) FROM (
  SELECT lower(nickname COLLATE "C") FROM users WHERE nickname IS NOT NULL
  GROUP BY 1 HAVING count(*) > 1
) AS duplicates;
```

## 초기 데이터

초기 마이그레이션에는 관심사 10개, 브랜드 16개, 상품 분류 108개가 포함된다. 분류는 대분류 12개를 포함해 화장품 및 소품 83개와 뷰티 디바이스 25개로 구성된다. 이후 변경은 [마이그레이션 이력](../db/migrations)에서 확인한다.

## 실행 확인

[준비 상태](http://localhost:3000/health/readiness)에서 DB 연결을 확인한다. [Swagger UI](http://localhost:3000/docs)에서 요청과 응답 예시를 확인하고 실행 모듈별 경로는 [Swagger JSON](http://localhost:3000/docs-json)에서 비교한다.

| 실행 모듈     | Swagger 제목       | 세션 쿠키                |
| ------------- | ------------------ | ------------------------ |
| user-api      | Cosmetic User API  | `cosmetic_session`       |
| admin-api     | Cosmetic Admin API | `cosmetic_admin_session` |
| 로컬 통합 API | Cosmetic API       | 두 쿠키 모두             |

각 서버의 `/docs`와 `/docs-json`은 해당 모듈의 API만 제공한다. 공용 클라이언트는 로컬 통합 API에서 생성한 명세를 사용한다.

브랜드 등록과 검색은 [brand 모듈](../src/brand/brand.module.ts)에서 쓰기와 조회를 분리한다. 쓰기와 조회는 하나의 PostgreSQL 연결 풀과 Drizzle 인스턴스를 공유한다. SQL 변경 시 `pnpm nx run backend:lint-sql`로 Squawk 검사를 실행한 뒤 `pnpm nx e2e backend`로 빈 PostgreSQL에 마이그레이션을 적용해 검증한다. [업무 모듈 작성 규칙](../AGENTS.md)

## 운영 상태 점검

두 API 모두 NestJS Terminus로 상태를 검사한다. `/health/liveness`는 DB에 접근하지 않고, `/health/readiness`는 기존 Drizzle 연결 풀에서 DB와 계정을 확인한다. 정상 응답은 HTTP 200과 `{"status":"ok"}`이며 DB 장애 시 준비 검사만 503을 반환한다. 두 경로는 Swagger와 생성 클라이언트에서 제외한다. 빌드 버전은 호스트에서 `docker compose -f infra/compose.yaml exec -T user-api printenv BUILD_REVISION`으로 확인한다. 관리자 API는 `admin-api`를 지정한다.

## Slack 운영 알림

Slack 앱에 봇 권한 `chat:write`를 부여하고 워크스페이스에 설치한 뒤 대상 채널에 봇을 초대한다. 로컬은 `apps/backend/.env`, Docker Compose는 `.env.user-api`와 `.env.admin-api`에 [예시](../.env.example)를 참고해 `SLACK_NOTIFICATION_BOT_TOKEN`(봇 토큰)과 `SLACK_ALERT_CHANNEL_ID`(채널 ID)를 설정하고 백엔드를 재시작한다. Docker Compose에서는 환경 파일 변경 후 해당 API 컨테이너를 다시 생성한다. 토큰은 Git에 저장하지 않는다.

두 값이 모두 있으면 로컬 실행을 포함해 Nest Logger의 WARN·ERROR와 HTTP 5xx를 같은 Slack 채널로 전송한다. OpenAPI 생성과 logger를 끈 테스트에서는 비활성화된다. HTTP 알림은 요청 원문 대신 라우트 패턴을 사용한다. 문자열 로그는 첫 줄을 최대 300자까지 사용하므로 민감 정보를 기록하지 않는다.

Slack 공식 Node SDK(`@slack/web-api`)와 Block Kit 타입(`@slack/types`)을 사용한다. 제목은 환경(`NODE_ENV`), 서비스명(`SERVICE_NAME`, 기본값 `Cosmetic Backend`), 로그 레벨 순서로 표시한다. 메시지는 코드 블록, 상세 정보는 불릿 목록, 발생 시각은 한국 시각으로 표시한다.

- [ERROR](../src/notification/infra-external/slack/templates/error.template.ts)는 요청, 상태, 코드 위치와 Trace ID를 표시한다. 예외 객체의 원문은 보내지 않고 예외 종류를 사용한다. 번들 환경에서는 빌드된 파일 위치가 표시될 수 있다.
- [WARN](../src/notification/infra-external/slack/templates/warning.template.ts)은 요청과 Trace ID를 표시한다. `logger.warn({ message: '상품 목록 조회 지연', thresholdMs: 500, actualMs: 820 })`처럼 시간 값을 함께 전달하면 `500 ms → 820 ms`도 표시한다.

HTTP 요청이 없으면 로그 출처를 Context로 표시한다. 서버 로그에서 Trace ID 값을 검색해 상세 내용을 확인한다. 같은 요청에서 발생한 경고와 에러는 동일한 ID를 사용하며, 알림이 활성화된 경우 응답 헤더 `X-Request-Id`에도 같은 값이 담긴다. 요청 외부의 로그는 건별 ID를 사용한다.

프로세스별로 한 번에 한 건씩 전송하고 완료 후 1초를 기다린다. 전송 제한 시간은 10초이며 실패 시 로컬에만 기록한다. 처리 중인 건을 포함해 30건을 넘는 알림은 생략한다. 재시도나 영속 저장이 없어 재시작 시 대기 중인 알림이 유실될 수 있다.
