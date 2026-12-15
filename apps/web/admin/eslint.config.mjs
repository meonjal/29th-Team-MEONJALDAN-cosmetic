import nx from '@nx/eslint-plugin';
import nextVitals from 'eslint-config-next/core-web-vitals';
import baseConfig from '../../../eslint.config.mjs';
import { frontendBoundaries } from '../../../tools/eslint/frontend-boundaries.mjs';

const eslintConfig = [
  ...nextVitals,
  ...nx.configs['flat/react-typescript'],
  ...baseConfig,
  ...frontendBoundaries(import.meta.dirname),
  {
    ignores: ['.next/**/*', '**/out-tsc'],
  },
];

export default eslintConfig;
