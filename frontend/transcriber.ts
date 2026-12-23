import type { ExtensionContext, Message } from "@wailscord/api";
import { loadAudio } from "./audio";
import type { Answer, Job, ModelSize, Progress, Transcript } from "./protocol";

const VOICE = 1 << 13;
const KEPT = 300;
const IDLE = 5 * 60_000;

export type State = { progress: Progress } | { transcript: Transcript } | { error: string };

interface Waiting {
  key: string;
  resolve(transcript: Transcript): void;
  reject(error: Error): void;
}

export const isVoiceMessage = ({ flags = 0, attachments }: Message) => (flags & VOICE) !== 0 && attachments.length > 0;

export class Transcriber {
  private worker?: Worker;
  private idle?: ReturnType<typeof setTimeout>;
  private nextId = 1;
  private saved: Record<string, Transcript> = {};
  private readonly waiting = new Map<number, Waiting>();
  private readonly running = new Map<string, Promise<Transcript>>();
  private readonly states = new Map<string, State>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly ctx: ExtensionContext) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  async open() {
    this.saved = await this.ctx.storage.get<Record<string, Transcript>>("transcripts") ?? {};
    this.changed();
  }

  state(message: Message): State | undefined {
    const key = this.key(message), saved = this.saved[key];
    return this.states.get(key) ?? (saved && { transcript: saved });
  }

  transcribe(message: Message): Promise<Transcript> {
    const key = this.key(message), saved = this.saved[key];
    if (saved) return Promise.resolve(saved);
    const running = this.running.get(key) ?? this.run(key, message).finally(() => this.running.delete(key));
    this.running.set(key, running);
    return running;
  }

  stop(reason = "The transcription was stopped") {
    clearTimeout(this.idle);
    this.worker?.terminate();
    this.worker = undefined;
    for (const { reject } of this.waiting.values()) reject(new Error(reason));
    this.waiting.clear();
  }

  private options() {
    const { model, language, translate } = this.ctx.settings.get();
    return { model: (model ?? "base") as ModelSize, language: language === "auto" ? undefined : language as string | undefined, translate: translate === true };
  }

  private key({ id }: Message) {
    const { model, language = "auto", translate } = this.options();
    return [id, model, language, translate ? "translate" : ""].join(":");
  }

  private async run(key: string, message: Message): Promise<Transcript> {
    this.set(key, { progress: { stage: "transcribe", text: "" } });
    try {
      const [attachment] = message.attachments;
      if (!attachment || !isVoiceMessage(message)) throw new Error("This is not a voice message");
      const audio = await loadAudio(attachment);
      const transcript = await this.send(key, { ...this.options(), audio });
      this.states.delete(key);
      this.saved = Object.fromEntries([...Object.entries(this.saved), [key, transcript]].slice(-KEPT));
      this.changed();
      await this.ctx.storage.set("transcripts", this.saved);
      return transcript;
    } catch (error) {
      this.set(key, { error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  private send(key: string, job: Omit<Job, "id">): Promise<Transcript> {
    clearTimeout(this.idle);
    this.worker ??= this.start();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { key, resolve, reject });
      this.worker?.postMessage({ ...job, id } satisfies Job, [job.audio.buffer]);
    });
  }

  private start(): Worker {
    const worker = new Worker(import.meta.url.replace(/[^/]*$/, "worker.js"), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Answer>) => this.receive(data);
    worker.onerror = ({ message }) => this.stop(message || "The speech model could not start");
    return worker;
  }

  private receive(answer: Answer) {
    const job = this.waiting.get(answer.id);
    if (!job) return;
    if ("progress" in answer) return this.set(job.key, { progress: answer.progress });
    this.waiting.delete(answer.id);
    if ("transcript" in answer) job.resolve(answer.transcript);
    else job.reject(new Error(answer.error));
    if (!this.waiting.size) this.idle = setTimeout(() => this.stop(), IDLE);
  }

  private set(key: string, state: State) {
    this.states.set(key, state);
    this.changed();
  }

  private changed() {
    for (const fn of this.listeners) fn();
  }
}
