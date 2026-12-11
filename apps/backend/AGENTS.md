# backend (NestJS)

루트 [AGENTS.md](../../AGENTS.md)를 먼저 따른다.

## 폴더 구조

업무(도메인)별 모듈로 나누고, 모듈 안은 헥사고날·클린 아키텍처로 구성한다.

```
src/
├── app/                     # 루트 모듈, 앱 생성(create-app.ts)
├── <domain>/
│   ├── domain/              # 엔티티, 도메인 규칙. Nest·DB에 의존하지 않는다
│   ├── application/         # 유스케이스, 포트(인터페이스)
│   ├── adapters/
│   │   ├── in/http/         # 컨트롤러, 요청·응답 DTO
│   │   └── out/persistence/ # 리포지토리 구현
│   └── <domain>.module.ts
└── health/                  # 헬스 체크 (도메인이 아니라 단순 구조)
```

- 의존 방향: `adapters → application → domain`. domain은 아무것도 import하지 않는다.
- 다른 도메인 모듈은 그 모듈이 export한 유스케이스로만 쓴다.

## API 계약

- 요청·응답 DTO에 `@ApiProperty`, 컨트롤러에 `@ApiOkResponse` 등을 빠짐없이 붙인다. 이것이 프론트 타입의 원본이다.
- operationId는 메서드 이름이 된다 (`getHealth` → `useGetHealth`). 메서드 이름은 레포 전체에서 겹치지 않게 짓는다.
- API를 바꾸면 `pnpm api:generate`를 실행하고 `openapi.json`과 생성물을 같이 커밋한다.
- 로컬 Swagger: `pnpm nx serve backend` 후 `http://localhost:3000/docs`.

## 테스트

- 단위: 파일 옆 `*.spec.ts`. domain·application은 DB 없이, 포트를 가짜로 바꿔 테스트한다. `pnpm nx test backend`
- E2E: `test/*.e2e-spec.ts`. `createApp()`으로 실제 앱을 띄워 HTTP로 검증한다. DB가 생기면 Testcontainers로 띄운다. `pnpm nx e2e backend` (캐시 안 함)
