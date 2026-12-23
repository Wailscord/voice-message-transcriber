# VoiceMessageTranscriber

Turns voice messages into text in [Wailscord](https://github.com/Wailscord/app). Whisper runs on your own device, so no recording leaves it.

![A transcribed voice message](screenshot.webp)

Click Transcribe below a voice message. The first time, it downloads the speech model from [Hugging Face](https://huggingface.co/onnx-community). You choose its size in the settings, along with the spoken language, a translation to English, times and automatic transcription. The settings page deletes downloaded models.

AI agents can use the tool `transcribe`.

## Install

In Wailscord, open Settings > Extensions > Browse and find VoiceMessageTranscriber.

## Development

```sh
npm install
npm run build
npm test
```

## Credits

Based on [VoiceMessageTranscriber](https://github.com/Equicord/Equicord/tree/main/src/equicordplugins/voiceMessageTranscriber.desktop) from Equicord by TheSun and tt, under the GPL-3.0. It uses [Transformers.js](https://github.com/huggingface/transformers.js) (Apache-2.0), [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT) and OpenAI's [Whisper](https://github.com/openai/whisper) (MIT).
