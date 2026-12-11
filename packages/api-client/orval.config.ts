import { defineConfig } from 'orval';

// 원본: apps/backend/openapi.json (`nx run backend:openapi`로 생성)
export default defineConfig({
  api: {
    input: { target: '../../apps/backend/openapi.json' },
    output: {
      mode: 'split',
      target: 'src/generated/api.ts',
      schemas: 'src/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      mock: true,
      clean: true,
      formatter: 'prettier',
      tsconfig: './tsconfig.lib.json',
      packageJson: '../../package.json',
      override: {
        mutator: { path: 'src/lib/http.ts', name: 'http' },
        fetch: { includeHttpResponseReturnType: false },
      },
    },
  },
});
