export const LANGUAGES = [
  "en", "sk", "cs", "de", "fr", "es", "it", "pt", "pl", "nl", "hu", "uk", "ru", "ja", "ko", "zh", "tr",
  "ar", "sv", "da", "no", "fi", "ro", "bg", "hr", "sr", "sl", "el", "he", "hi", "id", "vi", "th",
];

export type ModelSize = "tiny" | "base" | "small";

export interface Chunk {
  text: string;
  from: number;
  to: number | null;
}

export interface Transcript {
  text: string;
  language: string;
  chunks: Chunk[];
}

export interface Job {
  id: number;
  audio: Float32Array;
  model: ModelSize;
  language?: string;
  translate: boolean;
}

export type Progress =
  | { stage: "download"; percent: number }
  | { stage: "transcribe"; text: string };

export type Answer =
  | { id: number; progress: Progress }
  | { id: number; transcript: Transcript }
  | { id: number; error: string };
