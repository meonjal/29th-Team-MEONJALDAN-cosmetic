# 0002. Vercel 프론트엔드와 맥 백엔드 수동 배포

## 배경

사용자 웹과 운영자 웹을 Vercel에서 서비스한다. 백엔드는 맥의 Docker Desktop에서 실행하고, Nginx와 Cloudflare 관리형 터널을 거쳐 HTTPS로 제공한다.

## 결정

- 네 CI·CD 워크플로를 GitHub Actions에서 각각 수동 실행한다. 프론트 CI는 레포 공통 검사와 선택한 앱 검사를 실행한다. 백엔드 CI는 앱 검증과 OpenAPI 계약 검증을 수행하고, 성공한 `main` 실행에서만 `linux/arm64` 이미지를 GHCR에 발행한다.
- 프론트 CD는 현재 `main` 커밋에서 성공한 프론트 CI와 선택한 웹 앱의 검사 결과를 확인한다. 각 Vercel 프로젝트를 배포하고, 브라우저의 `/api` 요청은 Next.js가 Cloudflare의 백엔드 주소로 전달한다. Vercel의 Git 변경 자동 배포를 끈다.
- 백엔드 CD는 성공한 `main` 백엔드 CI의 이미지 다이제스트를 확인하고, 기존 Cloudflare Tunnel을 통해 GitHub OIDC로 인증된 요청을 맥에 전달한다. 맥은 백엔드 컨테이너를 교체하고 공개 `/api/health`를 확인한다. 검사에 실패하면 이전 백엔드 이미지로 복구를 시도한다.
- 맥 배포 에이전트는 지정된 저장소의 `backend-cd.yml`이 `main`에서 수동 실행된 요청만 허용한다. GitHub API로 실행과 배포 요청을 대조하고, 맥에 보관한 토큰으로 GHCR 이미지를 읽고 GitHub에 배포 결과를 기록한다.

## 운영

[GitHub Actions에서 수동 배포](../../README.md#github-actions에서-수동-배포)에 설정과 실행 절차를 정리한다.
