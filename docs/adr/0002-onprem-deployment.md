# 0002. Vercel 프론트엔드와 맥 백엔드 배포

## 배경

사용자 웹과 운영자 웹을 Vercel에서 서비스한다. 백엔드는 맥의 Docker Desktop에서 실행하고, Cloudflare 관리형 터널을 통해 HTTPS로 제공한다.

## 결정

- 이미지 빌드 정의는 `apps/backend/Dockerfile`, 실행 구성은 `infra/`에 둔다. pnpm 잠금 파일과 Nx 설정을 함께 사용하므로 빌드 컨텍스트는 저장소 루트다.
- 프론트 CI·CD는 수동 실행한다. 백엔드 CI는 PR과 main push에서 두 API를 검사하고 수동 실행도 지원한다. 프론트 CI는 레포 공통 검사와 선택한 앱 검사를 실행한다. 백엔드 CI는 앱 검증과 OpenAPI 계약 검증을 수행하고, 성공한 `main` 실행에서만 `linux/arm64` 이미지를 GHCR에 발행한다.
- 백엔드는 CI에서 검증한 JavaScript 빌드 결과를 같은 실행의 ARM64 러너에 전달한다. 운영 의존성은 대상 플랫폼에서 별도로 설치해 실행 이미지에 웹·모바일 의존성과 빌드 도구가 들어가지 않도록 한다. 발행 후 컨테이너 검증과 CD의 이미지 다이제스트 검증은 유지한다.
- 프론트 CD는 현재 `main` 커밋에서 성공한 프론트 CI와 선택한 웹 앱의 검사 결과를 확인한다. 각 Vercel 프로젝트를 배포하고, 브라우저의 `/api` 요청은 Next.js가 Cloudflare의 백엔드 주소로 전달한다. Vercel의 Git 변경 자동 배포를 끈다.
- 백엔드 CD는 성공한 `main` 백엔드 CI의 이미지 다이제스트를 확인하고, Tailscale과 SSH를 통해 맥의 백엔드 컨테이너를 교체한다. 맥의 배포 중 상태 확인 실패 시 이전 이미지로 복구를 시도한다. 최신 main push에서 두 API가 교체되면 별도 러너에서 공개 주소의 배포 커밋과 Swagger를 검증한다. 외부 연결 실패는 배포 결과에 기록하되 정상 컨테이너는 유지한다.

### 배포 요청 경로

GitHub Actions가 Tailscale을 통해 SSH 강제 명령으로 배포를 요청한다. 과거 GitHub Deployments와 OIDC를 사용한 HTTP 수신기 및 설치 스크립트는 제거했다. 맥의 SSH 수신기는 계속 사용한다. Cloudflare Worker는 API 요청 라우팅을 담당하므로 배포 수신기와 별도로 관리한다.

## 운영

[GitHub Actions에서 수동 배포](../deployment.md#github-actions에서-수동-배포)에 설정과 실행 절차를 정리한다.

## PostgreSQL 연결

백엔드는 같은 Compose 네트워크의 postgres:5432에 cosmetic_svc로 접속한다. Backend CD는 GitHub Secret BACKEND_ENV를 SSH로 전달하고 맥에서 Base64를 디코딩한다. 앱 비밀번호는 Compose secret으로, 나머지 설정은 env_file로 주입한다. /health/liveness는 프로세스 상태를 확인하고 /health/readiness는 SQL 실행과 계정 및 DB 이름을 확인한다. 배포 후 준비 상태 검사 실패 시 직전 이미지로 돌아간다.
