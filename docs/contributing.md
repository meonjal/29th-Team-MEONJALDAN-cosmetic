# 브랜치부터 PR까지

[프로젝트 지침](../AGENTS.md) · [문서 안내](README.md)

## 1. 작업 시작

이 저장소는 트렁크 기반으로 개발한다. 최신 `main`에서 짧게 유지할 작업 브랜치를 만들고 PR로 `main`에 병합한다. 작업 전 현재 변경 사항과 대상 앱의 AGENTS.md를 확인한다.

아래는 백엔드 테스트를 추가할 때의 예시다. 브랜치 이름은 변경 목적을 드러내도록 정한다.

```sh
git status --short
git fetch origin main
git switch -c test/backend-architecture-guardrails origin/main
```

## 2. 커밋 나누기

Conventional Commits의 `type(scope): 요약` 형식을 사용한다. scope는 변경 대상 프로젝트 이름이다. 아래 예시처럼 제목에서 무엇이 달라지는지 알 수 있게 쓴다.

| 변경             | 커밋 제목 예시                                   |
| ---------------- | ------------------------------------------------ |
| 사용자 웹 기능   | `feat(user): 프로필 사진 순서 변경 추가`         |
| 백엔드 오류 수정 | `fix(backend): 이미 첨부한 미디어의 재사용 차단` |
| 관리자 웹 테스트 | `test(admin): 잠긴 계정의 로그인 실패 검증`      |
| 백엔드 문서      | `docs(backend): 트랜잭션 경계 설명 보완`         |

한 PR에 여러 작업이 있다면 독립적으로 검토할 수 있는 변경부터 나눈다. 기능과 그 동작을 보장하는 테스트는 함께 검토할 수 있도록 구성한다. 커밋 전에 `git diff --cached`로 포함할 파일과 비밀 값 노출 여부를 확인한다.

## 3. 검증과 리뷰

- pnpm 명령은 `apps/`에서 실행한다. `pnpm check`로 영향받는 프로젝트의 린트, 타입, 테스트를 확인한다. 커밋 시 [Lefthook](../lefthook.yml)이 대상 파일의 린트·포맷과 문서 검사를, 푸시 시 영향받는 프로젝트 검사를 실행한다.
- 문서를 변경하면 `pnpm docs:check`를 실행한다. API 계약을 변경하면 `pnpm api:generate` 후 `pnpm api:check`를 실행하고 생성물 변경을 함께 커밋한다.
- [PR 템플릿](../.github/pull_request_template.md)에 변경 이유, 영향 범위와 검증 결과를 작성한다. 화면 변경은 스크린샷을 첨부하고 저장소 전체에 영향을 주는 설계 결정은 [ADR](adr/)에 남긴다.
- 프론트·백엔드 CI는 수동 실행이다. GitHub Actions에서 작업 브랜치와 검증할 앱 또는 모듈을 선택한다. PR의 검증 결과를 공유할 때는 검증한 커밋과 실행 링크를 함께 남긴다.
