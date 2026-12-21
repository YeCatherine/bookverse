// Shares the reader's anchor rules (where a highlight lands when a
// chapter's text changed) with the web app through the workspace package
// @bookverse/annotations, linked into node_modules as file:../packages/...
// Metro watches the package's real folder; a bare import from a shared file
// resolves from this app's node_modules. The native app never imports the
// web app (apps/frontend): scripts/workspace.test.mjs enforces it.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const shared = [path.resolve(__dirname, '../packages/annotations')];
const config = getDefaultConfig(__dirname);

config.watchFolders = shared;
const isBare = (name) => !name.startsWith('.') && !path.isAbsolute(name);
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromShared = shared.some((dir) =>
    context.originModulePath.startsWith(dir + path.sep)
  );
  if (fromShared && isBare(moduleName)) {
    return context.resolveRequest(
      { ...context, originModulePath: path.join(__dirname, 'index.js') },
      moduleName,
      platform
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
