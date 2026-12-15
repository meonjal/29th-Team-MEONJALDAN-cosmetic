const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

const target = process.env.COSMETIC_BUILD_TARGET || 'main';
if (!['main', 'user-api', 'admin-api'].includes(target))
  throw Error('Invalid API build target');
module.exports = {
  output: {
    path: join(__dirname, 'dist', target === 'main' ? '' : target),
    clean: true,
    ...(process.env.NODE_ENV !== 'production' && {
      devtoolModuleFilenameTemplate: '[absolute-resource-path]',
    }),
  },
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: `./src/${target}.ts`,
      tsConfig: './tsconfig.app.json',
      assets: ['./src/assets'],
      optimization: false,
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: true,
    }),
  ],
};
