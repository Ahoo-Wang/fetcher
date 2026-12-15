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

/**
 * Reference object definitions for OpenAPI Specification
 */

/**
 * Reference object to allow referencing components in the document
 *
 * @property $ref - JSON Pointer to the target component
 * @property summary - A short summary which by default SHOULD override that of the referenced component (3.1)
 * @property description - A description which by default SHOULD override that of the referenced component (3.1)
 */
export interface Reference {
  $ref: string;
  /** Short summary overriding the referenced component (3.1). */
  summary?: string;
  /** Description overriding the referenced component (3.1). */
  description?: string;
}

/**
 * Utility type to check if an object is a reference
 */
export type IsReference<T> = T extends { $ref: string } ? T : never;
