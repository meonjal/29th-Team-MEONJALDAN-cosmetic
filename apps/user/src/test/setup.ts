import '@testing-library/jest-dom/vitest';
import { getCosmeticAPIMock } from '@cosmetic/api-client/mocks';
import { setupServer } from 'msw/node';

// API 목은 OpenAPI에서 생성된 MSW 핸들러를 기본으로 쓴다.
// 테스트별 응답은 server.use(getXxxMockHandler(...))로 덮어쓴다.
export const server = setupServer(...getCosmeticAPIMock());

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
