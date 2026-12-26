// Finds a browser that is already on this computer. Nothing is ever downloaded.

import fs from "node:fs";
import path from "node:path";

const { env } = process;

const PLACES = {
  win32: [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).flatMap((folder) => [
    path.join(folder, "Microsoft/Edge/Application/msedge.exe"),
    path.join(folder, "Google/Chrome/Application/chrome.exe"),
    path.join(folder, "Chromium/Application/chrome.exe"),
  ]),
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"].flatMap((name) =>
    (env.PATH ?? "").split(":").map((folder) => path.join(folder, name)),
  ),
};

/** The program of a browser that is made of Chromium. The variable `BROWSER_PATH` names another one. */
export function findBrowser() {
  if (env.BROWSER_PATH) return env.BROWSER_PATH;
  const found = (PLACES[process.platform] ?? PLACES.linux).find((file) => fs.existsSync(file));
  if (!found) throw new Error("no Chrome, Edge or Chromium was found. BROWSER_PATH can say where one is");
  return found;
}
