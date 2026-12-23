import { Tensor, WhisperTextStreamer, env, pipeline, type AutomaticSpeechRecognitionPipeline, type WhisperTokenizer } from "@huggingface/transformers";
import runtimeScript from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import runtime from "../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import { modelCache, onDownload } from "./modelCache";
import { LANGUAGES, type Answer, type Chunk, type Job, type ModelSize, type Progress, type Transcript } from "./protocol";

const RATE = 16_000, WINDOW = 30, STRIDE = 5;

env.allowLocalModels = false;
env.useBrowserCache = false;
env.useWasmCache = false;
env.useCustomCache = true;
env.customCache = modelCache;
const { wasm } = env.backends.onnx;
if (wasm) wasm.wasmPaths = { mjs: runtimeScript, wasm: runtime };

let loaded: { size: ModelSize; recognize: AutomaticSpeechRecognitionPipeline } | undefined;

async function load(size: ModelSize, report: (progress: Progress) => void) {
  if (loaded?.size === size) return loaded.recognize;
  await loaded?.recognize.dispose();
  loaded = undefined;
  const stop = onDownload((done, total) => { if (total > 1_000_000) report({ stage: "download", percent: Math.floor(done / total * 100) }); });
  try {
    const recognize = await pipeline("automatic-speech-recognition", `onnx-community/whisper-${size}`, { device: "wasm", dtype: "q8" });
    loaded = { size, recognize };
    return recognize;
  } finally {
    stop();
  }
}

function whisperTokens(config: object) {
  if (!("decoder_start_token_id" in config && "lang_to_id" in config)) throw new Error("The speech model can't detect languages");
  return { start: Number(config.decoder_start_token_id), languages: config.lang_to_id as Record<string, number> };
}

async function detectLanguage({ model, processor }: AutomaticSpeechRecognitionPipeline, audio: Float32Array): Promise<string> {
  const { input_features } = await processor(audio.subarray(0, RATE * WINDOW));
  const { start, languages } = whisperTokens(model.generation_config ?? {});
  const { logits } = await model({ input_features, decoder_input_ids: new Tensor("int64", [BigInt(start)], [1, 1]) }) as { logits: { data: Float32Array } };
  const score = (language: string) => logits.data[languages[`<|${language}|>`] ?? -1] ?? -Infinity;
  return LANGUAGES.reduce((best, language) => score(language) > score(best) ? language : best);
}

async function transcribe({ audio, model, language, translate }: Job, report: (progress: Progress) => void): Promise<Transcript> {
  const recognize = await load(model, report);
  report({ stage: "transcribe", text: "" });
  const spoken = language ?? await detectLanguage(recognize, audio);
  let text = "";
  const streamer = new WhisperTextStreamer(recognize.tokenizer as WhisperTokenizer, {
    skip_prompt: true,
    callback_function: (piece) => {
      text += piece;
      report({ stage: "transcribe", text });
    },
  });
  const output = await recognize(audio, { do_sample: false, chunk_length_s: WINDOW, stride_length_s: STRIDE, return_timestamps: true, language: spoken, task: translate ? "translate" : "transcribe", streamer });
  const result = Array.isArray(output) ? output[0] : output;
  const parts: { text: string; timestamp: [number, number | null] }[] = result?.chunks ?? [];
  const chunks = parts.map(({ text: part, timestamp: [from, to] }): Chunk => ({ text: part.trim(), from, to }));
  return { text: result?.text.trim() ?? "", language: spoken, chunks };
}

const answer = (message: Answer) => postMessage(message);
let queue = Promise.resolve();

onmessage = ({ data }: MessageEvent<Job>) => {
  const { id } = data;
  queue = queue.then(() => transcribe(data, (progress) => answer({ id, progress })))
    .then((transcript) => answer({ id, transcript }), (error: unknown) => answer({ id, error: error instanceof Error ? error.message : String(error) }));
};
