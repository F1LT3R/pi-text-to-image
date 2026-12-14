# Changelog

All notable changes to this project are documented here.

## [Unreleased]

### Added

- Support for `flux3-klein-5.6b` on DGX Spark (sglang diffusion server at `http://spark-two:30010`), including new endpoint/model/default-size defaults and a `TEXT_TO_IMAGE_MAX_CONCURRENT` setting.
- Optional `seed` tool parameter for deterministic generation (same prompt + seed reproduces the same image).

### Changed

- Concurrency: the endpoint now serves up to four images at once, so the strict FIFO serial queue is replaced by a concurrency limiter capped at 4 (configurable); excess calls still queue FIFO with position reporting.
- Default image size is now `1024x1024`.