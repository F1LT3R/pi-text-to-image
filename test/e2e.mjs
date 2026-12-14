process.env.TEXT_TO_IMAGE_MAX_CONCURRENT = "2";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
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
if (!registered || registered.name !== "text_to_image") throw new Error("tool not registered");

const ws = await mkdtemp(join(tmpdir(), "t2i-ws-"));
const pngBytes = Buffer.from("fake-png-bytes");
let activeNow = 0;
let maxActive = 0;
let callCount = 0;
const bodies = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (_url, init) => {
  callCount++;
  bodies.push(JSON.parse(init.body));
  activeNow++;
  maxActive = Math.max(maxActive, activeNow);
  await new Promise((r) => setTimeout(r, 300));
  activeNow--;
  return new Response(JSON.stringify({ data: [{ b64_json: pngBytes.toString("base64") }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};

const ctx = { cwd: ws };
const fail = (msg) => {
  globalThis.fetch = realFetch;
  console.error(`❌ ${msg}`);
  process.exit(1);
};

const r1 = await registered.execute(
  "t1",
  { prompt: "test", path: "/tmp/evil.png" },
  undefined,
  undefined,
  ctx,
);
console.log("T1:", r1.content[0].text);
if (!r1.content[0].text.includes("outside the workspace")) fail("T1: escape not rejected");
if (callCount !== 0) fail("T1: endpoint was called despite rejection");
console.log("✅ T1 passed: outside-workspace path rejected, no HTTP call\n");

const t2 = await Promise.all([
  registered.execute("t2a", { prompt: "one", path: "a.png", size: "512x512" }, undefined, undefined, ctx),
  registered.execute("t2b", { prompt: "two", path: "b.png", size: "512x512" }, undefined, undefined, ctx),
  registered.execute("t2c", { prompt: "three", path: "c.png", size: "512x512" }, undefined, undefined, ctx),
  registered.execute("t2d", { prompt: "four", path: "d.png", size: "512x512", seed: 7 }, undefined, undefined, ctx),
]);
for (const r of t2) console.log("T2:", r.content[0].text);
if (maxActive !== 2) fail(`T2: expected max 2 concurrent requests, saw ${maxActive}`);
if (callCount !== 4) fail(`T2: expected 4 endpoint calls, got ${callCount}`);
if (!t2.some((r) => r.details.queuePosition === 3)) fail("T2: last call should report queuePosition 3");
if (t2[0].details.queuePosition !== 0 || t2[1].details.queuePosition !== 1) {
  fail("T2: first two calls should not report a queue position");
}
if (bodies[3].seed !== 7) fail(`T2: seed not sent to endpoint: ${JSON.stringify(bodies[3])}`);
if (bodies[0].seed !== undefined) fail("T2: seed sent without being requested");
for (const f of ["a.png", "b.png", "c.png", "d.png"]) {
  const b = await readFile(join(ws, f)).catch(() => null);
  if (!b || !b.equals(pngBytes)) fail(`T2: ${f} missing or wrong content`);
}
console.log("✅ T2 passed: cap respected, FIFO queue, seed forwarded, files written\n");

const r4 = await registered.execute("t4", { prompt: "A Red Fox!" }, undefined, undefined, ctx);
console.log("T3:", r4.content[0].text);
const m = r4.content[0].text.match(/to (\S+\.png)/);
if (!m) fail("T3: could not parse destination from result");
if (!m[1].startsWith(join(ws, "images/"))) fail(`T3: not under images/: ${m[1]}`);
if (!/red-fox-/.test(m[1])) fail(`T3: slug missing: ${m[1]}`);
if (!(await existsSync(m[1]))) fail(`T3: file not written: ${m[1]}`);
console.log("✅ T3 passed: default path is <ws>/images/<slug>-<timestamp>.png\n");

const theme = { fg: (c, s) => `⟦${c}⟧${s}`, bold: (s) => s };
const callLines = registered
  .renderCall({ prompt: "a red fox", path: "images/fox.png", size: "512x512" }, theme, { lastComponent: undefined })
  .render(80)
  .join(" ");
console.log("T4 call:", callLines);
for (const needle of ['"a red fox"', "images/fox.png", "512x512"]) {
  if (!callLines.includes(needle)) fail(`T4: renderCall missing ${needle}`);
}

const okRes = registered.renderResult(
  { content: [{ type: "text", text: "Saved" }], details: { path: "\u002Fws/images/fox.png", width: 512, height: 512, elapsedSeconds: 42.3, queuePosition: 1 } },
  { expanded: false, isPartial: false },
  theme,
  {},
);
const okLines = okRes.render(80).join(" ");
console.log("T4 ok:  ", okLines);
for (const needle of ["/ws/images/fox.png", "512x512", "waited behind 1"]) {
  if (!okLines.includes(needle)) fail(`T4: renderResult missing ${needle}`);
}

const partialLines = registered
  .renderResult({ content: [] }, { expanded: false, isPartial: true }, theme, {})
  .render(80)
  .join(" ");
if (!partialLines.includes("Generating")) fail(`T4: isPartial branch missing: ${partialLines}`);

const errLines = registered
  .renderResult({ content: [{ type: "text", text: "x" }], details: { error: "text_to_image: endpoint returned HTTP 500" } }, { expanded: false, isPartial: false }, theme, {})
  .render(80)
  .join(" ");
if (!errLines.includes("HTTP 500")) fail(`T4: error branch missing: ${errLines}`);
console.log("✅ T4 passed: renderCall shows prompt text; renderResult shows status/error\n");

globalThis.fetch = realFetch;
await rm(ws, { recursive: true, force: true });
console.log("✅ ALL TESTS PASSED (real plugin code, stubbed endpoint)");
