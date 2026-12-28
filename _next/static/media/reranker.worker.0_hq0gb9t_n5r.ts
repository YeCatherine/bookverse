/// <reference lib="webworker" />
/**
 * Scores how well texts answer a question with a small cross-encoder
 * (Transformers.js on WebAssembly), away from the page's own thread. The
 * browser keeps the model after the first download.
 */
import {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  env,
} from '@huggingface/transformers';
import type { FromReranker, ToReranker } from './reranker';

declare const self: DedicatedWorkerGlobalScope;

const MODEL = 'Xenova/ms-marco-MiniLM-L-6-v2';
const REVISION = 'a09144355adeed5f58c8ed011d209bf8ee5a1fec';
const BATCH = 8;

env.allowLocalModels = false;
// The build holds the runtime that Transformers.js would fetch from a CDN, so
// only the model itself comes from another site. Older Safari needs a variant
// that is not in the build and keeps the CDN.
const { wasm } = env.backends.onnx;
if (wasm && /\.asyncify\./.test(JSON.stringify(wasm.wasmPaths ?? ''))) {
  wasm.wasmPaths = undefined;
}

const post = (message: FromReranker) => self.postMessage(message);

async function load() {
  const files = new Map<string, [number, number]>();
  const options = {
    revision: REVISION,
    progress_callback: (event: object) => {
      const { file, loaded, total } = event as Record<string, unknown>;
      if (typeof file !== 'string' || !loaded || !total) return;
      files.set(file, [Number(loaded), Number(total)]);
      const sum = (i: 0 | 1) =>
        Array.from(files.values()).reduce((n, sizes) => n + sizes[i], 0);
      post({ type: 'progress', loaded: sum(0), total: sum(1) });
    },
  };
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(MODEL, options),
    AutoModelForSequenceClassification.from_pretrained(MODEL, {
      ...options,
      dtype: 'q8',
      device: 'wasm',
    }),
  ]);
  return { tokenizer, model };
}

let loading: ReturnType<typeof load> | null = null;

async function score(question: string, texts: string[]) {
  loading ??= load();
  // A failed download is tried again next time.
  loading.catch(() => (loading = null));
  const { tokenizer, model } = await loading;
  const scores: number[] = [];
  for (let at = 0; at < texts.length; at += BATCH) {
    const batch = texts.slice(at, at + BATCH);
    const inputs = tokenizer(
      batch.map(() => question),
      { text_pair: batch, padding: true, truncation: true },
    );
    const { logits } = await model(inputs);
    scores.push(...Array.from(logits.data as Float32Array));
  }
  return scores;
}

self.onmessage = async ({ data }: MessageEvent<ToReranker>) => {
  const { id, question, texts } = data;
  try {
    post({ type: 'scores', id, scores: await score(question, texts) });
  } catch (error) {
    post({
      type: 'error',
      id,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
