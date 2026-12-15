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

import { AntdProvider } from '../shared/AntdProvider.js';
import { ScenarioFrame } from '../shared/ScenarioFrame.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { installDocumentationFetchFixture } from '../fixtures/http';
import { ReactRequests } from './ReactRequests';

const scene = {
  domain: 'React requests',
  summary:
    'Run success, HTTP error, and cancellation flows with useFetcher and Fetcher.',
  fixture: 'Documentation fetch fixture · api.example.test',
  setup:
    'A Fetcher client and deterministic documentation HTTP fixture are installed.',
  observe:
    'Status and output reflect loaded users, HttpStatusValidationError, or idle after abort.',
};

const meta = {
  decorators: [
    (Story, context) => (
      <AntdProvider>
        <ScenarioFrame title={context.name} {...scene}>
          <Story />
        </ScenarioFrame>
      </AntdProvider>
    ),
  ],
  title: 'Docs/React requests',
  component: ReactRequests,
  beforeEach: installDocumentationFetchFixture,
  args: { baseURL: 'https://api.example.test' },
  parameters: {
    controls: { disable: true },
    docs: { story: { inline: false, height: '480px' } },
  },
} satisfies Meta<typeof ReactRequests>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {};

export const Failure: Story = {};

export const Cancellation: Story = {};
