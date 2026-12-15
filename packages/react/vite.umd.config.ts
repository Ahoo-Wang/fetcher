/*
 * Copyright [2021-present] [ahoo wang <ahoowang@qq.com> (https://github.com/Ahoo-Wang)].
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *      http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { defineConfig, type PluginOption } from 'vite';
import base from './vite.config.js';

function withoutDts(plugins: PluginOption[] | undefined): PluginOption[] {
  return (plugins ?? []).flatMap(plugin => {
    if (Array.isArray(plugin)) {
      return [withoutDts(plugin)];
    }
    if (
      plugin &&
      typeof plugin === 'object' &&
      'name' in plugin &&
      plugin.name === 'unplugin-dts'
    ) {
      return [];
    }
    return [plugin];
  });
}

// UMD is a single bundle; ESM entrypoints share their core modules and emit
// declaration files in the main build.
export default defineConfig({
  ...base,
  plugins: withoutDts(base.plugins),
  build: {
    ...base.build,
    emptyOutDir: false,
    lib: {
      entry: 'src/index.ts',
      name: 'FetcherReact',
      formats: ['umd'],
      fileName: () => 'index.umd.cjs',
    },
  },
});
