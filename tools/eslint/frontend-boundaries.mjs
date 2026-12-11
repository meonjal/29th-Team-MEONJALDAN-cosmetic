import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import importX from 'eslint-plugin-import-x';

/**
 * 프론트 앱 내부 폴더 경계 (Bulletproof React 방식).
 *
 * - import 방향: 공용(components, hooks, lib, stores, utils) → features → app
 * - feature끼리는 서로 import하지 않는다.
 *
 * @param {string} appRoot 앱 폴더의 절대 경로 (예: import.meta.dirname)
 * @param {{ tsconfig?: string }} [options] `@/` 별칭을 해석할 tsconfig (앱 폴더 기준)
 */
export function frontendBoundaries(
  appRoot,
  { tsconfig = 'tsconfig.json' } = {},
) {
  const src = join(appRoot, 'src');
  const shared = ['components', 'hooks', 'lib', 'stores', 'utils'].map(
    (dir) => `./src/${dir}`,
  );

  let features = [];
  try {
    features = readdirSync(join(src, 'features'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  } catch {
    // features 폴더가 아직 없으면 feature 간 규칙만 생략한다.
  }

  const zones = [
    // features는 app(라우트)을 import하지 않는다.
    {
      target: './src/features',
      from: './src/app',
      message: 'features는 app(라우트)을 import할 수 없습니다.',
    },
    // 공용 폴더는 features와 app을 import하지 않는다.
    ...shared.map((target) => ({
      target,
      from: ['./src/features', './src/app'],
      message: '공용 폴더는 features와 app을 import할 수 없습니다.',
    })),
    // feature끼리 import하지 않는다.
    ...features.map((name) => ({
      target: `./src/features/${name}`,
      from: './src/features',
      except: [`./${name}`],
      message:
        'feature끼리는 서로 import할 수 없습니다. 공용으로 옮기거나 app에서 조합하세요.',
    })),
  ];

  return [
    {
      files: ['src/**/*.{ts,tsx}'],
      // 앱 설정이 이미 import-x를 등록했을 수 있어 별도 이름으로 등록한다.
      plugins: { 'app-boundaries': importX },
      settings: {
        'import-x/resolver-next': [
          createTypeScriptImportResolver({
            project: join(appRoot, tsconfig),
          }),
        ],
      },
      rules: {
        'app-boundaries/no-restricted-paths': [
          'error',
          { basePath: appRoot, zones },
        ],
      },
    },
  ];
}
