# Changelog

All notable changes to this project are documented here.

## [0.2.0] - 2026-12-14

### Added

- Support for `flux3-klein-5.6b` on DGX Spark (sglang diffusion server at `http://spark-two:30010`), including new endpoint/model/default-size defaults and a `TEXT_TO_IMAGE_MAX_CONCURRENT` setting.
- Optional `seed` tool parameter for deterministic generation (same prompt + seed reproduces the same image).

### Changed

- Concurrency: the endpoint now serves up to four images at once, so the strict FIFO serial queue is replaced by a concurrency limiter capped at 4 (configurable); excess calls still queue FIFO with position reporting.
- Default image size is now `1024x1024`.
- Relative `url` responses from the endpoint are resolved against the endpoint origin (sglang returns `/v1/images/<id>/content` when no `response_format` is sent).
- Output format is sniffed by magic bytes: a JPEG body is saved with a `.jpg` extension instead of masquerading as `.png`.