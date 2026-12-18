const { readFileSync } = require('fs');

const swcJestConfig = JSON.parse(
  readFileSync(`${__dirname}/../.spec.swcrc`, 'utf-8'),
);
swcJestConfig.swcrc = false;

// HTTP와 실제 의존성(DB 등)을 거치는 테스트. 캐시하지 않는다.
module.exports = {
  watchman: false,
  displayName: 'backend-e2e',
  preset: './jest.preset.js',
  testEnvironment: 'node',
  rootDir: '..',
  testMatch: ['<rootDir>/test/**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.[tj]s$': ['@swc/jest', swcJestConfig],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
};
