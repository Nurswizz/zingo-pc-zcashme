// Entry point of the demo packages only (scripts/demo-package.sh). It keeps the demo apart from an
// official Zingo PC on the same computer: its own wallet folder, its own lock setting in the system
// keychain, and "zcash:" links stay with the app that has them.
const path = require("path");
const { app } = require("electron");

if (!require("./native.node").set_wallet_base_dir(path.join(app.getPath("userData"), "data", ".zcash"))) {
  throw new Error("The demo could not set its own wallet folder.");
}

try {
  const keytar = require("keytar");
  const { getPassword, setPassword } = keytar;
  keytar.getPassword = (_service, account) => getPassword(app.getName(), account);
  keytar.setPassword = (_service, account, value) => setPassword(app.getName(), account, value);
} catch {
  // No system keychain here: electron.js keeps the setting in the demo's own settings.json.
}

app.setAsDefaultProtocolClient = () => false;

require("./electron.js");
