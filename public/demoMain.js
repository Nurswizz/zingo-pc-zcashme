// Entry point of the demo packages only (scripts/demo-package.sh). It keeps wallet files in a
// folder of its own, so a wallet of the official Zingo PC on the same computer is never touched.
const path = require("path");
const { app } = require("electron");

if (!require("./native.node").set_wallet_base_dir(path.join(app.getPath("userData"), "data", ".zcash"))) {
  throw new Error("The demo could not set its own wallet folder.");
}
require("./electron.js");
