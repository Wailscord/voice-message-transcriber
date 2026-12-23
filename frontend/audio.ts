import { mediaUrl, type Attachment } from "@wailscord/api";

const RATE = 16_000;
const LONGEST = 20 * 60;
const LARGEST = 25_000_000;

export async function loadAudio({ url, size, duration_secs = 0 }: Attachment): Promise<Float32Array> {
  if (size > LARGEST || duration_secs > LONGEST) throw new Error("This recording is too long");
  const response = await fetch(mediaUrl(url));
  if (!response.ok) throw new Error("The voice message could not be loaded");
  const buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await response.arrayBuffer());
  const { numberOfChannels, length } = buffer;
  const mono = new Float32Array(length);
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) mono[i] = (mono[i] ?? 0) + (samples[i] ?? 0) / numberOfChannels;
  }
  return mono;
}
