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

import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { resolve } from 'node:path';
import type { OpenAPI, Reference, Schema } from '../src';

// A 3.1 document using JSON Schema 2020-12 keywords. The value of this test is
// that it type-checks; at run time it only confirms the shape survives.
const cursorPage: Schema = {
  $id: 'https://example.test/schemas/cursor-page',
  $dynamicAnchor: 'page',
  $comment: 'A page of rows and the cursor of the next one.',
  type: 'object',
  $defs: {
    row: { type: 'object', additionalProperties: true },
    recursive: { $dynamicRef: '#page' },
  },
  properties: {
    rows: {
      type: 'array',
      items: {
        $ref: '#/$defs/row',
        summary: 'Row entry',
        description: 'A single row in the cursor page.',
      },
    },
    cursor: { type: 'string', contentEncoding: 'base64' },
    range: {
      type: 'array',
      prefixItems: [{ type: 'integer' }, { type: 'integer' }],
      // Keep Schema.items as `Schema | Reference` (excluding boolean) for
      // downstream compatibility with `wow-generator`.
      unevaluatedItems: false,
    },
  },
  patternProperties: { '^x-': {} },
  propertyNames: { pattern: '^[a-z]' },
  dependentRequired: { cursor: ['rows'] },
  unevaluatedProperties: false,
  if: { properties: { cursor: { const: null } } },
  then: { required: ['rows'] },
  else: { required: ['rows', 'cursor'] },
  examples: [{ rows: [], cursor: null }],
};

const document: OpenAPI = {
  openapi: '3.1.0',
  info: { title: 'Rows', version: '1.0.0' },
  paths: {},
  components: { schemas: { CursorPage: cursorPage } },
};

describe('OpenAPI 3.1 schemas', () => {
  it('accept JSON Schema 2020-12 keywords', () => {
    expect(document.components?.schemas?.CursorPage).toBe(cursorPage);
  });

  it('keep $ref as what tells a Reference from a Schema', () => {
    const refOrSchema = (value: Schema | Reference): string =>
      '$ref' in value ? value.$ref : (value.type?.toString() ?? 'untyped');
    expect(refOrSchema({ $ref: '#/$defs/row' })).toBe('#/$defs/row');
    expect(refOrSchema(cursorPage)).toBe('object');
  });

  it('keep Schema.items as Schema | Reference for downstream wow-generator compatibility', () => {
    const fileName = resolve('test/schema-items-compat-contract.ts');
    const source = `import type { Reference, Schema } from '../src';
function resolveItem(item: Reference | Schema): Reference | Schema {
  return item;
}
export function readItems(schema: Schema) {
  return schema.items ? resolveItem(schema.items) : undefined;
}
// Schema.items intentionally stays \`Schema | Reference\` (no boolean) to keep
// downstream \`wow-generator\` compatible.
// @ts-expect-error boolean schema is intentionally disallowed on Schema.items.
export const booleanItems: Schema = { type: 'array', items: false };
`;
    const options: ts.CompilerOptions = {
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      types: [],
    };
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (name, version, onError, shouldCreateNewSourceFile) =>
      name === fileName
        ? ts.createSourceFile(name, source, version)
        : getSourceFile(name, version, onError, shouldCreateNewSourceFile);
    const program = ts.createProgram([fileName], options, host);
    const diagnostics = ts
      .getPreEmitDiagnostics(program)
      .map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
    expect(diagnostics).toEqual([]);
  }, 30_000);
});
