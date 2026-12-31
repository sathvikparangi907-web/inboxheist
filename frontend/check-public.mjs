// Stops the public website from being published with anything private in it.
// It reads every file in dist, which is exactly what goes online.
import { readdirSync, readFileSync } from "node:fs";

const BANNED = {
  "a file path from a computer": /[a-z]:[\\/]+(users|program files|windows)|\/(users|home|mnt)\/[a-z]|\\\\?(appdata|onedrive)/i,
  "a token or key": /gh[pousr]_\w{20}|github_pat_|sk-[\w-]{20}|AKIA[0-9A-Z]{16}|hf_\w{20}|-----BEGIN|\beyJ[\w-]{20}/,
};
let bad = 0, count = 0;
for (const entry of readdirSync("dist", { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const name = `${entry.parentPath}/${entry.name}`, text = readFileSync(name, "utf8");
  count++;
  const found = Object.entries(BANNED).flatMap(([what, pattern]) => (pattern.test(text) ? [`${what}: ${pattern.exec(text)[0]}`] : []));
  // Every made-up address ends in .test, a name that can never belong to a real person.
  if (!name.endsWith(".woff2")) for (const [address] of text.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/gi)) if (!address.endsWith(".test")) found.push(`an email address that is not fake: ${address}`);
  if (name.endsWith(".map")) found.push("a source map");
  for (const what of found) { bad++; console.error(`${name} has ${what}`); }
}
if (!count || bad) process.exit(1);
console.log(`Checked ${count} files: only fake data.`);
