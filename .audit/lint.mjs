// Compact lint listing: node .audit/lint.mjs
import { spawnSync } from "node:child_process";

const run = spawnSync(process.execPath, ["node_modules/eslint/bin/eslint.js", "--format", "json"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
let total = 0;
for (const file of JSON.parse(run.stdout)) {
  const path = file.filePath.split("milweb-headquarters")[1].replaceAll("\\", "/");
  for (const message of file.messages) {
    total += 1;
    console.log(`${path}:${message.line}:${message.column} ${message.ruleId} | ${message.message.split("\n")[0].slice(0, 120)}`);
  }
}
console.log(total === 0 ? "lint clean" : `${total} problem(s)`);
