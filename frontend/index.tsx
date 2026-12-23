import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, CopyButton, Text, defineExtension, type Message } from "@wailscord/api";
import { formatTranscript } from "./format";
import { clearModels, modelsSize } from "./modelCache";
import { Transcriber, isVoiceMessage, type State } from "./transcriber";
import "./style.css";

const RECENT = 24 * 3_600_000;

export default defineExtension((ctx) => {
  const { data, discord, settings, tools, ui } = ctx;
  const transcriber = new Transcriber(ctx);
  const run = (message: Message) => { transcriber.transcribe(message).catch((error: unknown) => console.warn("[voice-message-transcriber]", error)); };

  function Result({ state, message }: { state: State; message: Message }) {
    const { timestamps } = settings.use();
    if ("error" in state) return <><Text role="alert" variant="body-sm/normal" color="text-feedback-critical">{state.error}</Text><Button size="small" variant="secondary" onClick={() => run(message)}>Try Again</Button></>;
    if ("progress" in state) {
      const { progress } = state;
      return <Text variant="body-sm/normal" color="text-muted" aria-live="polite">{progress.stage === "download" ? `Downloading the speech model: ${progress.percent}%` : progress.text || "Transcribing..."}</Text>;
    }
    const text = formatTranscript(state.transcript, timestamps === true);
    return <><Text variant="body-md/normal" className="voice-message-transcriber-text">{text}</Text>{state.transcript.text && <CopyButton text={text} label="Copy" size="small" variant="secondary" />}</>;
  }

  function Voice({ message }: { message: Message }) {
    const { automatic } = settings.use();
    const state = useSyncExternalStore(transcriber.subscribe, () => JSON.stringify(transcriber.state(message)) ?? "");
    const recent = Date.now() - Date.parse(message.timestamp) < RECENT;
    useEffect(() => { if (automatic === true && recent && !state) run(message); }, [automatic, recent, state, message]);
    return <div className="voice-message-transcriber">
      {state ? <Result state={JSON.parse(state) as State} message={message} /> : <Button size="small" variant="secondary" onClick={() => run(message)}>Transcribe</Button>}
    </div>;
  }

  function Page() {
    const [size, setSize] = useState<number>();
    const read = () => { modelsSize().then(setSize, () => setSize(undefined)); };
    useEffect(read, []);
    return <div className="voice-message-transcriber-page">
      <Text>{size ? `The speech models use ${Math.round(size / 1_000_000)} MB on this device.` : "No speech model is downloaded."}</Text>
      <Button variant="critical-secondary" disabled={!size} onClick={() => { transcriber.stop(); clearModels().then(read, () => ui.toast("The models could not be deleted", { kind: "error" })); }}>Delete Models</Button>
    </div>;
  }

  ui.addSlot("message.accessories", ({ message }) => isVoiceMessage(message) && <Voice message={message} />);
  ui.addSettingsSection({ id: "voice-message-transcriber", label: "VoiceMessageTranscriber", group: "extensions", component: Page });
  tools.handle<{ message: [string, string] }>("transcribe", async ({ arguments: { message: [channel_id, message_id] } }) => {
    const message = data.getMessage(channel_id, message_id) ?? (await discord.request<Message[]>("GET", `/channels/${channel_id}/messages`, { query: { around: message_id, limit: "1" } })).find(({ id }) => id === message_id);
    if (!message || !isVoiceMessage(message)) throw new Error("This is not a voice message");
    return transcriber.transcribe(message);
  });
  transcriber.open().catch((error: unknown) => console.warn("[voice-message-transcriber]", error));
  return () => transcriber.stop();
});
