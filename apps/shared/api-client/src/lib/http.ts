/**
 * orval이 생성한 모든 요청이 거치는 fetch 래퍼(mutator).
 * 인증 헤더, 공통 에러 처리는 여기에 추가한다.
 */
let baseUrl = '';

export function setApiBaseUrl(url: string): void {
  baseUrl = url.replace(/\/$/, '');
}

export class ApiError<T = unknown> extends Error {
  constructor(
    readonly status: number,
    readonly body: T,
    readonly requestId: string | null = null,
  ) {
    super(`API request failed with status ${status}`);
    this.name = 'ApiError';
  }
}

export async function http<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes((init?.method ?? 'GET').toUpperCase())
  )
    headers.set('X-CSRF-Protection', '1');
  const response = await fetch(`${baseUrl}${url}`, {
    ...init,
    credentials: 'include',
    headers,
  });
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      body,
      response.headers.get('X-Request-Id'),
    );
  }
  return body as T;
}

// Orval은 ErrorType을 생성된 React Query 훅의 오류 타입으로 사용한다.
export type ErrorType<T> = ApiError<T>;
