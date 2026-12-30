# Visual Story and Agent CLI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the twelve-screen yearbook into an image-led visual story and add a noninteractive CLI for agents.

**Architecture:** Keep the existing story facts and privacy engine. Add a scene-visual mapping layer for local demo imagery and user photos, update React and standalone HTML rendering together, and expose the existing import, inspect, override, validation, and export functions through Node CLI commands.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Node.js, Sharp for CLI image processing, local WebP assets.

**Spec:** User-approved twelve-page image journal and CLI design from the conversation.

## Global Constraints

- Twelve fixed scenes and existing privacy behavior remain intact.
- Every demo scene has a meaningful local visual; non-user imagery is labeled.
- No runtime external image, font, analytics, or API requests.
- Keep main text short and preserve native vertical scrolling and reduced motion.
- CLI commands support `--json`, avoid interactive prompts, and never overwrite source files.

## Tasks

### Task 1: Assets and visual mapping

- [x] Generate original textures, download licensed photos, record licenses, create responsive WebP files, and test scene-to-visual assignment.

### Task 2: Image-led React story

- [x] Add varied editorial layouts, large imagery, captions, loading priorities, mobile treatment, and tests while keeping overrides and navigation.

### Task 3: Standalone story HTML

- [x] Render equivalent visuals with safe inline images, no scripts or external requests, and test all twelve scenes.

### Task 4: Agent CLI

- [x] Implement `init`, `agent-guide`, `import`, `inspect`, `story set/reset`, `photo add`, `validate`, `render`, and `serve`; test machine-readable output and exit codes.

### Task 5: Documentation and samples

- [x] Update README, agent guide, sample JSON, and asset licenses.

### Task 6: Verification and release

- [ ] Run full tests/build, exercise CLI end to end, inspect desktop/mobile rendering and downloads, merge, and push GitHub.
