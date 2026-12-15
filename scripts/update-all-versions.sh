#!/bin/bash

#
# Copyright [2021-present] [ahoo wang <ahoowang@qq.com> (https://github.com/Ahoo-Wang)].
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#      http://www.apache.org/licenses/LICENSE-2.0
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#

# Simple script to update version for all packages in the workspace
# Usage: ./scripts/update-all-versions.sh <version>

set -e  # Exit on any error

VERSION=${1:-""}

if [ -z "$VERSION" ]; then
  echo "Error: Version argument is required"
  echo "Usage: ./scripts/update-all-versions.sh <version>"
  exit 1
fi

echo "Updating all packages to version $VERSION..."

# Use Node.js to update package.json files
UPDATE_SCRIPT="
const fs = require('fs');
const path = process.argv[1];
const version = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(path, 'utf8'));
  pkg.version = version;
  fs.writeFileSync(path, JSON.stringify(pkg, null, 2) + '\n');
  console.log(pkg.name + ' updated to version ' + version);
} catch (error) {
  console.error('Error updating ' + path + ':', error.message);
  process.exit(1);
}
"

# Update root package.json
echo "Updating root package.json..."
node -e "$UPDATE_SCRIPT" package.json "$VERSION"

# Update all workspace packages
echo "Updating workspace packages..."
for package in packages/*/; do
  if [ -f "$package/package.json" ]; then
    echo "Updating ${package}package.json..."
    node -e "$UPDATE_SCRIPT" "${package}package.json" "$VERSION"
  fi
done

if [ -f "integration-test/package.json" ]; then
  echo "Updating integration-test/package.json..."
  node -e "$UPDATE_SCRIPT" integration-test/package.json "$VERSION"
fi

echo "All packages updated to version $VERSION"
