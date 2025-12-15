#!/bin/bash
set -e

# ====== CONFIG ======
PUBLISHER="elcaInformatik"
PAT="${AZURE_DEVOPS_PAT}"   # Use environment variable
MANIFEST="vss-extension.json"

# ====== VERSION BUMP ======
echo "Bumping version..."
npx json -I -f $MANIFEST -e "this.version=this.version.replace(/(\d+)$/, x => +x+1)"
echo "New version: $(npx json -f $MANIFEST version)"

# ====== BUILD ======
echo "Building extension..."
npm run build

# ====== PACKAGE ======
echo "Packaging extension..."
tfx extension create --manifest-globs $MANIFEST --output-path ./output

# ====== PUBLISH ======
echo "Publishing extension..."
tfx extension publish --vsix ./output/*.vsix --publisher $PUBLISHER --token $PAT

# ====== CLEANUP ======
echo "Cleaning up..."
rm -rf ./output/*.vsix

echo "✅ Extension published successfully!"
echo "📦 Version: $(npx json -f $MANIFEST version)"
echo "🔗 https://marketplace.visualstudio.com/items?itemName=${PUBLISHER}.$(npx json -f $MANIFEST id)"
