import type { Transcript } from "./protocol";

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function formatTranscript({ text, chunks }: Transcript, times: boolean): string {
  if (!text) return "No speech found";
  return times && chunks.length ? chunks.map(({ from, text: part }) => `[${time(from)}] ${part}`).join("\n") : text;
}
