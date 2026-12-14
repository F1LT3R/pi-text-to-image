import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PI_DIR =
  "/Users/user/.nvm/versions/node/v22.20.0/lib/node_modules/@earendil-works/pi-coding-agent";
const PLUGIN = new URL("../index.ts", import.meta.url).pathname;

const require = createRequire(join(PI_DIR, "noop.js"));
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url, {
  alias: {
    typebox: require.resolve("typebox"),
    "@earendil-works/pi-tui": require.resolve("@earendil-works/pi-tui"),
  },
});

const { default: makeExt } = await jiti.import(PLUGIN);

let registered = null;
makeExt({ registerTool: (def) => (registered = def) });

const ws = await mkdtemp(join(tmpdir(), "t2i-live-"));
const ctx = { cwd: ws };

const t0 = Date.now();
const results = await Promise.all([
  registered.execute("l1", { prompt: "a red fox in snow", path: "live/fox1.jpg", size: "512x512", seed: 1 }, undefined, undefined, ctx),
  registered.execute("l2", { prompt: "a red fox in snow", path: "live/fox2.jpg", size: "512x512", seed: 1 }, undefined, undefined, ctx),
  registered.execute("l3", { prompt: "a blue bird on a wire", path: "live/bird.png", size: "512x512" }, undefined, undefined, ctx),
  registered.execute("l4", { prompt: "a green car on a road", path: "live/car.png", size: "512x512" }, undefined, undefined, ctx),
]);
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

for (const r of results) console.log(r.content[0].text);

const b1 = await readFile(join(ws, "live/fox1.jpg"));
const b2 = await readFile(join(ws, "live/fox2.jpg"));
const same = b1.equals(b2);
console.log(`elapsed: ${elapsed}s | seed reproducibility (fox1 == fox2): ${same}`);
if (!same) console.log("NOTE: seeds did not reproduce identical bytes");

await rm(ws, { recursive: true, force: true });
console.log("✅ LIVE TEST DONE");
