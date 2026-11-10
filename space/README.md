---
title: Groundwork Llm
emoji: 🏢
colorFrom: red
colorTo: yellow
sdk: gradio
sdk_version: 6.31.0
python_version: '3.12'
app_file: app.py
pinned: false
---

# Groundwork answer generator (ZeroGPU)

Source for the free Hugging Face ZeroGPU Space `Deadpool1999/groundwork-llm`. The Groundwork web app
retrieves passages and builds the prompt; the visitor's browser sends that prompt here and streams the
answer back, so each visitor uses their own daily ZeroGPU quota. The Space stores nothing.

- Model: `Qwen/Qwen3-4B-Instruct-2507`, pinned revision, bf16, max 384 new tokens, greedy decoding.
- API: `/generate` (system, user) → streamed text. Inputs over 9,000 characters are rejected.
- Deploy: create a Gradio Space with ZeroGPU hardware and copy these three files (web editor is enough).
