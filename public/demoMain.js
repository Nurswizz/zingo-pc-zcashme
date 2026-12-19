// Entry point of the demo package only (scripts/demo-appimage.sh). It keeps wallet files in a
// folder of its own, so a wallet of the official Zingo PC on the same computer is never touched.
const path = require("path");
const { app } = require("electron");

process.env.XDG_DATA_HOME = path.join(app.getPath("userData"), "data");
require("./electron.js");
