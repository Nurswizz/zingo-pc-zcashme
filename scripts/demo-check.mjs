// Opens a packed demo with a throwaway wallet and waits for a profile card, looked up over Nym.
// Usage: node scripts/demo-check.mjs <app executable> <screenshot.png> [app arguments]
// Needs playwright-core and a computer without a Zingo wallet. Never prints the seed phrase.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [app, screenshot, ...args] = process.argv.slice(2);
const home = homedir();
const [appData, wallets] = {
  darwin: [join(home, "Library/Application Support"), join(home, "Library/Application Support/Zcash")],
  win32: [process.env.APPDATA, join(process.env.APPDATA ?? "", "Zcash")],
  linux: [process.env.XDG_CONFIG_HOME ?? join(home, ".config"), join(home, ".local/share/.zcash")],
}[process.platform];
const official = () => [wallets, join(appData, "Zingo PC")].filter((folder) => existsSync(folder));
if (official().length) throw new Error(`A Zingo PC has been here already: ${official()}`);

const child = spawn(app, [...args, "--remote-debugging-port=9290"], {
  stdio: ["ignore", "inherit", "inherit"],
  detached: process.platform !== "win32",
});
child.on("error", (error) => {
  throw error;
});
const retry = async (what, attempt, seconds) => {
  for (const end = Date.now() + seconds * 1000; ; await new Promise((resolve) => setTimeout(resolve, 500))) {
    const found = await attempt().catch(() => null);
    if (found) return found;
    if (Date.now() > end) throw new Error(`No ${what} after ${seconds} s`);
  }
};

let page;
try {
  const browser = await retry("window", () => chromium.connectOverCDP("http://127.0.0.1:9290"), 90);
  page = await retry(
    "page",
    async () =>
      browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p.url().startsWith("file:")),
    30,
  );
  const open = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .or(page.getByRole("link", { name, exact: true }))
      .first()
      .click();

  await page
    .getByRole("button", { name: /Create new wallet/i })
    .first()
    .click({ timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Create wallet", exact: true }).last().click();
  await page
    .getByText(/Mixnet ready/i)
    .first()
    .waitFor({ timeout: 120000 });
  await open("Settings");
  await page.getByText("App Security", { exact: true }).first().click();
  await page.getByRole("switch", { name: /Show names/ }).click();
  await open("Address Book");
  await page.waitForTimeout(1000);
  await open("Send");
  const started = Date.now();
  await page
    .getByRole("textbox", { name: /recipient address/i })
    .first()
    .fill("zechariah");
  await page.getByText("zcash.me/zechariah").first().waitFor({ timeout: 60000 });
  console.log(`card over Nym after ${((Date.now() - started) / 1000).toFixed(1)} s`);
  await page.screenshot({ path: screenshot });

  const own = join(appData, "Zingo PC Names", "data", ".zcash");
  if (!existsSync(own) || official().length) throw new Error(`Not only in its own folder: ${official()}`);
  console.log(`wallet in its own folder: ${own}`);
} catch (error) {
  if (page) {
    console.log((await page.locator("body").innerText()).slice(0, 1500));
    await page.screenshot({ path: screenshot });
  }
  throw error;
} finally {
  // An AppImage starts the app as a child of its own, so the whole group goes.
  if (process.platform === "win32") child.kill();
  else process.kill(-child.pid);
}
process.exit(0);
