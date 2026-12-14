# 🖼️🤖 pi-text-to-image

> **Generate images from text with Pi.** A Pi Coding Agent extension that lets any agent
> summon 🎨 artwork from a plain text prompt — powered by your **local FLUX endpoint**,
> saved safely **inside the workspace**, with up to 🚦 **four images generating at once**.

✨ *Agents can't see pixels. This plugin makes them able to make them.*

---

## 📦 What it does

- 🧠 **Agent-facing tool** — `text_to_image` is registered as a first-class Pi tool the LLM can call like `bash` or `read`.
- ⚡ **Local generation** — POSTs to an OpenAI-compatible `/v1/images/generations` endpoint (default: `flux3-klein-5.6b` on `http://spark-two:30010`). No cloud, no API bills. 💸
- 📁 **Workspace-only output** — the agent chooses *where* the PNG lands, but it **cannot** land outside the workspace. Ever. 🔒
- 🚦 **4-way concurrency** — the endpoint serves up to **four images at once**; the plugin caps concurrent requests at 4 and queues anything beyond that FIFO, telling the agent how far ahead it is. ⏳
- 🎲 **Deterministic seeds** — pass an optional `seed` so the same prompt reproduces the same image.
- 👀 **Verify with `image_describe`** — pixels never reach the main model. The tool returns a path; the agent feeds it to the `image_describe` tool to *see* the result. 🔄 That tool comes from the companion plugin [pi-paste-image-to-model](https://github.com/F1LT3R/pi-paste-image-to-model#%EF%B8%8F-agent-tool-image_describe) — optional, not a dependency (see [Related](#-related)).
- 🐢 **No dependencies** — plain TypeScript + Node builtins. Zero `npm install`. 🪶

---

## 🛠️ The `text_to_image` tool

### 🎛️ Agent-controllable parameters

| Parameter | Required | Default | Description |
|-----------|:--------:|---------|-------------|
| `prompt` | ✅ | — | Text description of the image. Be specific: subject, setting, lighting, style. 📝 |
| `path` | — | `images/<slug>-<timestamp>.png` | Where the image lands, **inside the workspace** (relative or absolute). Omit for the default location. 📍 |
| `size` | — | `1024x1024` | Image size as `WIDTHxHEIGHT` (e.g. `"512x512"`, `"1024x1024"`). 📐 |
| `seed` | — | — | Optional non-negative integer. Same prompt + seed reproduces the same image. 🎲 |

### 🔐 Operator-configured (setup — the agent CANNOT change these)

| Setting | Env override | Default |
|---------|--------------|---------|
| `endpoint` | `TEXT_TO_IMAGE_ENDPOINT` | `http://spark-two:30010/v1/images/generations` |
| `model` | `TEXT_TO_IMAGE_MODEL` | `flux3-klein-5.6b` |
| `apiKey` | `TEXT_TO_IMAGE_API_KEY` | *(empty — sent as `Bearer` only when set)* |
| `defaultSize` | `TEXT_TO_IMAGE_DEFAULT_SIZE` | `1024x1024` |
| `timeoutSeconds` | `TEXT_TO_IMAGE_TIMEOUT_SECONDS` | `300` |
| `maxConcurrent` | `TEXT_TO_IMAGE_MAX_CONCURRENT` | `4` |

The model name is **locked at setup time** by design: it is not a tool parameter, so no
agent can point the tool at a different model. ✋

---

## 📲 Install

Drop it into the Pi plugin system (user scope, all projects):

Via npm (published):

```bash
pi install npm:pi-text-to-image
```

Via git:

```bash
pi install git:github.com/F1LT3R/pi-text-to-image
```

Check it's registered:

```bash
pi list
```

That's it — no `npm install`, no build step (Pi loads TypeScript directly via jiti). 🪄

### 🧪 Quick end-to-end test

```bash
cd /Users/user/repos/pi-text-to-image
pi -p "Use the text_to_image tool once: prompt='a red fox in a snowy pine forest at dusk', path='images/fox.png', size='512x512'. Then confirm the file exists." --model s2-qwen-3.8/qwen-3.8b-500k --thinking off --no-session
```

---

## 🚦 Concurrency behavior

The FLUX endpoint (sglang diffusion server on DGX Spark) serves **up to four images at
once**. The plugin keeps an in-process limiter:

```
request A ──► [ A | B | C | D ] ──► endpoint (4 at a time)
request E ──►    ↑ (told "4 images ahead — at its 4-image limit")
```

- 🚦 Up to `maxConcurrent` (default 4) requests generate **in parallel**.
- ⏭️ Requests beyond the cap wait for a free slot, strictly in order (FIFO).
- 💥 A failed request never clogs the queue — the next one goes straight ahead.
- ⏳ The tool reports the queue position to the agent via progress updates.

*(Queue scope is per Pi process — perfect for local single-user use.)*

---

## 🔒 Workspace safety

Images may **only** land inside the workspace:

- 📂 Relative paths resolve against the working directory.
- 🚫 Any destination that resolves outside the workspace (`..`, absolute paths escaping the root) is **rejected**.
- 🖼️ The endpoint produces PNG or JPEG (sniffed by magic bytes): missing extensions get `.png` appended; a JPEG body landing on a `.png` path is saved as `.jpg`; other extensions are rejected.
- 📁 Parent directories are created automatically (`images/foo/bar.png` just works).
- 🕊️ Default name: `images/<prompt-slug>-<timestamp>.png` — no accidental overwrites.

---

## 👀 Workflow: generate → verify

```
        ┌─────────────────┐   text_to_image    ┌────────────────────┐
 agent ─┤ prompt + path   ───────────────────► │ FLUX endpoint      │
        │ + size + seed   │  (up to 4 at once) │ (flux3-klein-5.6b) │
        └─────────────────┘                    └─────────┬──────────┘
                                                         │ b64_json PNG
        ┌─────────────────┐   image_describe   ┌─────────▼──────────┐
 agent ◄┤ "red fox? yes"  ◄─────────────────── │ workspace/fox.png  │
        └─────────────────┘ (vision model desc)└────────────────────┘
```

1. 🖌️ Agent calls `text_to_image` → gets back the saved file path.
2. 🔍 Agent calls `image_describe` on that path → gets a text description from the vision model.
3. ✅ Agent can now confirm the image matches the prompt before telling the user it's done.

---

## 🎨 What you see in the TUI

Custom `renderCall` / `renderResult` keep the requested image text visible on the call line:

```
🔧 text_to_image "a red fox in a snowy pine forest at dusk" → images/fox.png (512x512)
   ⏳ Generating… (up to 4 at a time)
   ✓ /Users/you/proj/images/fox.png 512x512 · 42.3s · waited behind 1
```

- 💬 The **prompt** is always shown, with `→ dest`, `(size)`, and `seed=` dimmed beside it.
- ⏳ While running, the partial state shows the concurrency status instead of a blank box.
- ✅ On success: saved path, dimensions, and elapsed time. On failure: the error message.
- 📖 `ctrl+e` / expand adds a reminder to verify with `image_describe`.

---

## 🧪 Testing

```bash
# 1️⃣ The endpoint itself (raw curl — DGX Spark)
curl -s http://spark-two:30010/v1/images/generations \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"a red fox in snow","size":"1024x1024","n":1,"seed":1,"response_format":"b64_json"}' \
  | jq -r '.data[0].b64_json' | base64 --decode > fox.png

# 2️⃣ The plugin end-to-end (print mode) — see "Quick end-to-end test" above
pi -p "Use the text_to_image tool once: prompt='a red fox in a snowy pine forest at dusk', path='images/fox.png', size='512x512'. Then confirm the file exists."

# 3️⃣ Verify the result with image_describe (inside any Pi session)
#    → just ask the agent: "check images/fox.png with image_describe"

# 4️⃣ The plugin's own test suite (stubbed endpoint, no LLM)
node test/e2e.mjs
```

---

## 🗂️ Repo layout

```
pi-text-to-image/
├── index.ts        # 🧩 the extension: tool registration, limiter, safety
├── package.json    # 📦 pi package metadata (pi.extensions)
├── test/
│   └── e2e.mjs     # 🧪 runs the real plugin code with a stubbed endpoint (concurrency cap, workspace safety, default path, TUI rendering)
└── README.md       # 📖 you are here
```

---

## ⚠️ Notes & scope

- 🏠 **Local plugin for local use** — single endpoint, single user, PNG output only.
- 🐢 512×512 ≈ 30–60 s on the local machine; 1024×1024 takes longer. The agent is *told* the request is queued, not frozen.
- 🚫 Intentionally simple: no model switching (locked by design), no cloud fallback.
- 🩹 Errors are returned as normal tool results (the `image_describe` convention) so the agent can read them and self-correct.

---

## 🧩 Related

- [pi-paste-image-to-model](https://github.com/F1LT3R/pi-paste-image-to-model) — the companion plugin that provides the `image_describe` tool referenced throughout this README (see [its `image_describe` section](https://github.com/F1LT3R/pi-paste-image-to-model#%EF%B8%8F-agent-tool-image_describe)). It sends an image file to a vision model and injects the text description into the agent's context — the "eyes" that let an agent verify a generated image matches the prompt. This plugin does **not** depend on it; install it if you want the verify step in the loop.

---

*Made with ⚡ and 🦊, powered by FLUX.*