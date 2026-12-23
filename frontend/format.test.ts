import { expect, test } from "vitest";
import manifest from "../manifest.json";
import { formatTranscript } from "./format";
import { LANGUAGES } from "./protocol";

const transcript = { text: "Hello there. Bye.", language: "en", chunks: [{ text: "Hello there.", from: 0, to: 2 }, { text: "Bye.", from: 65.4, to: null }] };

test("times are shown only when asked for", () => {
  expect(formatTranscript(transcript, false)).toBe("Hello there. Bye.");
  expect(formatTranscript(transcript, true)).toBe("[0:00] Hello there.\n[1:05] Bye.");
});

test("silence says so", () => {
  expect(formatTranscript({ text: "", language: "en", chunks: [] }, true)).toBe("No speech found");
});

test("every language of the setting can be detected, and no other", () => {
  const setting = manifest.settings.find(({ key }) => key === "language");
  expect(setting?.options?.map(({ value }) => value).filter((value) => value !== "auto")).toEqual(LANGUAGES);
});
