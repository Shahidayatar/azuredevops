#!/bin/bash
set -e

# ====== PRODUCTION CONFIG ======
PUBLISHER="elcaInformatik"
PAT="${AZURE_DEVOPS_PAT}"   # Use environment variable
MANIFEST="vss-extension-prod.json"
EXTENSION_NAME="Exportly"

echo "🚀 Publishing ${EXTENSION_NAME} to Production Marketplace..."

# ====== VERSION CHECK ======
CURRENT_VERSION=$(npx json -f $MANIFEST version)
echo "📦 Current version: $CURRENT_VERSION"

# ====== BUILD ======
echo "🔨 Building extension..."
npm run build

# ====== PACKAGE ======
echo "📦 Packaging production extension..."
tfx extension create --manifest-globs $MANIFEST --output-path ./outputprod

# ====== PUBLISH ======
echo "🚀 Publishing to marketplace..."
tfx extension publish --vsix ./outputprod/*.vsix --publisher $PUBLISHER --token $PAT

# ====== CLEANUP ======
echo "🧹 Cleaning up..."
rm -rf ./outputprod/*.vsix

echo "✅ Production extension published successfully!"
echo "📦 Version: $CURRENT_VERSION"
echo "🔗 https://marketplace.visualstudio.com/items?itemName=${PUBLISHER}.$(npx json -f $MANIFEST id)"
