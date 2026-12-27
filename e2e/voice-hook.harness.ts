import { createElement, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { useAudioRecorder } from '../src/hooks/chat/useAudioRecorder';

const media = navigator.mediaDevices;
const capture = media.getUserMedia.bind(media);
const tracks: MediaStreamTrack[] = [];
media.getUserMedia = async options => {
  const stream = await capture(options);
  tracks.push(...stream.getTracks());
  return stream;
};

function VoiceProbe() {
  const recorder = useAudioRecorder({ preferWhatsAppCloudFormat: true });
  useEffect(() => {
    const file = recorder.recordingData?.file;
    if (!file) return;
    void file.arrayBuffer().then(buffer => {
      const bytes = new Uint8Array(buffer);
      const header = new TextDecoder().decode(bytes.slice(0, 128));
      document.body.dataset.audio = JSON.stringify({
        mime: file.type,
        size: file.size,
        magic: header.slice(0, 4),
        opus: header.includes('OpusHead'),
        captures: tracks.length,
        ended: tracks.every(track => track.readyState === 'ended'),
      });
    });
  }, [recorder.recordingData]);

  return createElement('div', {},
    createElement('button', { onClick: recorder.startRecording }, 'Capture voice'),
    createElement('button', { disabled: !recorder.isRecording, onClick: recorder.stopRecording }, 'Finish voice'),
    createElement('output', {}, String(recorder.duration)),
  );
}

createRoot(document.body.appendChild(document.createElement('div'))).render(createElement(VoiceProbe));
