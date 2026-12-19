// The demo packages: the app under its own name and id, without the signatures of Zingo Labs.
const { build } = require("../package.json");

const { azureSignOptions, signExts, ...win } = build.win;

module.exports = {
  ...build,
  productName: "Zingo PC Names",
  appId: "io.github.nurswizz.zingo-pc-names",
  afterSign: undefined,
  afterAllArtifactBuild: undefined,
  npmRebuild: false,
  extraMetadata: { main: "build/demoMain.js", productName: "Zingo PC Names" },
  linux: { ...build.linux, target: ["AppImage"], artifactName: "zingo-pc-names-x86_64.AppImage" },
  // Signed ad hoc: Apple silicon runs nothing unsigned, and only Zingo Labs can notarize under their name.
  mac: {
    ...build.mac,
    type: "development",
    identity: "-",
    hardenedRuntime: false,
    notarize: false,
    artifactName: "zingo-pc-names-mac-${arch}.${ext}",
  },
  win: { ...win, target: ["zip"], artifactName: "zingo-pc-names-windows-${arch}.${ext}" },
};
