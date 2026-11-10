# Groundwork answer generator — a free Hugging Face ZeroGPU Space.
# The Groundwork web app retrieves the passages and builds the prompt; this Space
# only turns that prompt into text. It stores nothing and calls no other service.
import time
from threading import Thread

import gradio as gr
import spaces
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, TextIteratorStreamer

MODEL_ID = "Qwen/Qwen3-4B-Instruct-2507"
REVISION = "cdbee75f17c01a7cc42f958dc650907174af0554"  # pinned weights
MAX_INPUT_CHARS = 9000  # the app's own prompt budget is 7,000 bytes
MAX_NEW_TOKENS = 384

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, revision=REVISION)
# ZeroGPU wants models placed on cuda at import time; the real GPU attaches per call.
model = AutoModelForCausalLM.from_pretrained(MODEL_ID, revision=REVISION, dtype=torch.bfloat16).to("cuda")


# ZeroGPU admits a call only if the requested duration fits the caller's remaining daily
# quota (~120 s anonymous), so request little: answers take under ~8 s on this GPU.
@spaces.GPU(duration=15)
def generate(system: str, user: str):
    system, user = (system or "").strip(), (user or "").strip()
    if not system or not user or len(system) + len(user) > MAX_INPUT_CHARS:
        raise gr.Error("Invalid or oversized prompt.")
    started = time.perf_counter()
    inputs = tokenizer.apply_chat_template(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        add_generation_prompt=True, return_tensors="pt", return_dict=True,
    ).to("cuda")
    streamer = TextIteratorStreamer(tokenizer, skip_prompt=True, skip_special_tokens=True)
    Thread(target=model.generate, kwargs=dict(
        **inputs, streamer=streamer, max_new_tokens=MAX_NEW_TOKENS, do_sample=False,
    )).start()
    text = ""
    for piece in streamer:
        text += piece
        yield text
    # Phase A measurement: GPU time per answer, visible in the Space logs.
    print(f"answer chars={len(text)} gpu_seconds={time.perf_counter() - started:.2f}", flush=True)


with gr.Blocks(title="Groundwork answer generator") as demo:
    gr.Markdown("Answer generator for the Groundwork RAG app. Send a system prompt and a user prompt.")
    system = gr.Textbox(label="System", lines=3)
    user = gr.Textbox(label="User", lines=6)
    answer = gr.Textbox(label="Answer", lines=10)
    gr.Button("Generate").click(generate, [system, user], answer, api_name="generate")

demo.queue(default_concurrency_limit=2).launch()
