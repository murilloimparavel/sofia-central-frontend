import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAudioRecorder } from './useAudioRecorder';

const { opusInstances } = vi.hoisted(() => ({ opusInstances: [] as Array<{
  config: Record<string, unknown>;
  stop: import('vitest').Mock<() => Promise<void>>;
  pause: () => void;
  resume: () => void;
}> }));

vi.mock('opus-recorder', () => ({
  default: class MockOpusRecorder {
    config: Record<string, unknown>;
    ondataavailable: (chunk: Uint8Array) => void = () => {};
    start = vi.fn(async () => {});
    stop = vi.fn(async () => {
      this.ondataavailable(new Uint8Array([79, 103, 103, 83]));
    });
    pause = vi.fn();
    resume = vi.fn();

    constructor(config: Record<string, unknown>) {
      this.config = config;
      opusInstances.push(this);
    }
  },
}));

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    warning: vi.fn(),
    success: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}));

// Minimal MediaRecorder mock
class MockMediaRecorder {
  static isTypeSupported = (type: string) => type.includes('webm') || type.includes('ogg');

  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  state = 'inactive';

  constructor(public stream: MediaStream, public options?: MediaRecorderOptions) {}

  start() {
    this.state = 'recording';
    // Emit a data chunk immediately
    this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/webm' }) });
  }

  stop() {
    this.state = 'inactive';
    this.onstop?.();
  }

  pause() { this.state = 'paused'; }
  resume() { this.state = 'recording'; }
}

const mockTrackStop = vi.fn();
const mockStream = {
  getTracks: () => [{ stop: mockTrackStop }],
} as unknown as MediaStream;

const mockAudioContext = {
  createAnalyser: () => ({
    fftSize: 256,
    frequencyBinCount: 128,
    getByteFrequencyData: vi.fn(),
  }),
  createMediaStreamSource: () => ({ connect: vi.fn() }),
  close: vi.fn(),
};

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.useFakeTimers();

  Object.defineProperty(global, 'MediaRecorder', {
    value: MockMediaRecorder,
    writable: true,
  });

  Object.defineProperty(global.navigator, 'mediaDevices', {
    value: {
      getUserMedia: vi.fn().mockResolvedValue(mockStream),
    },
    writable: true,
  });

  Object.defineProperty(global, 'AudioContext', {
    value: vi.fn(() => mockAudioContext),
    writable: true,
  });

  Object.defineProperty(global, 'URL', {
    value: { createObjectURL: vi.fn(() => 'blob:mock'), revokeObjectURL: vi.fn() },
    writable: true,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('useAudioRecorder', () => {
  beforeEach(() => {
    opusInstances.length = 0;
  });

  it('starts with no recording', () => {
    const { result } = renderHook(() => useAudioRecorder());

    expect(result.current.isRecording).toBe(false);
    expect(result.current.hasRecording).toBe(false);
    expect(result.current.duration).toBe(0);
  });

  it('sets isRecording to true after startRecording', async () => {
    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });

    expect(result.current.isRecording).toBe(true);
  });

  it('sets hasRecording to true after stopRecording', async () => {
    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });

    act(() => {
      result.current.stopRecording();
    });

    expect(result.current.hasRecording).toBe(true);
    expect(result.current.isRecording).toBe(false);
  });

  it('releases an unsent recording URL when the owner unmounts', async () => {
    const { result, unmount } = renderHook(() => useAudioRecorder());
    await act(async () => { await result.current.startRecording(); });
    act(() => result.current.stopRecording());
    const url = result.current.recordingData?.url;
    expect(url).toBe('blob:mock');
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(url);
  });

  it('increments duration while recording', async () => {
    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.duration).toBeGreaterThan(0);
  });

  it('pauses and resumes recording', async () => {
    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });

    act(() => { result.current.pauseRecording(); });
    expect(result.current.isPaused).toBe(true);

    act(() => { result.current.resumeRecording(); });
    expect(result.current.isPaused).toBe(false);
  });

  it('deletes recording and resets state', async () => {
    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      await result.current.startRecording();
    });
    act(() => { result.current.stopRecording(); });
    act(() => { result.current.deleteRecording(); });

    expect(result.current.hasRecording).toBe(false);
    expect(result.current.recordingData).toBeNull();
  });

  it('auto-stops and calls onMaxDurationReached after 5 minutes (C3)', async () => {
    const onMaxDurationReached = vi.fn();
    const { result } = renderHook(() =>
      useAudioRecorder({ onMaxDurationReached }),
    );

    await act(async () => {
      await result.current.startRecording();
    });

    // Advance past the 5-minute cap and flush all state updates
    await act(async () => {
      vi.advanceTimersByTime(300_000 + 500);
    });

    expect(onMaxDurationReached).toHaveBeenCalledOnce();
    expect(result.current.isRecording).toBe(false);
  });

  it('does not trigger cap callback if stopped before 5 minutes', async () => {
    const onMaxDurationReached = vi.fn();
    const { result } = renderHook(() =>
      useAudioRecorder({ onMaxDurationReached }),
    );

    await act(async () => {
      await result.current.startRecording();
    });

    act(() => {
      vi.advanceTimersByTime(60_000); // 1 minute
      result.current.stopRecording();
    });

    act(() => {
      vi.advanceTimersByTime(300_000); // advance past cap after stop
    });

    expect(onMaxDurationReached).not.toHaveBeenCalled();
  });

  it('prevents duplicate recordings from starting simultaneously', async () => {
    const { result } = renderHook(() => useAudioRecorder());

    await act(async () => {
      // Trigger two concurrent starts
      await Promise.all([
        result.current.startRecording(),
        result.current.startRecording(),
      ]);
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledOnce();
  });

  it('uses the self-hosted OGG/Opus encoder for WhatsApp Cloud recordings', async () => {
    const { result } = renderHook(() => useAudioRecorder({ preferWhatsAppCloudFormat: true }));

    await act(async () => {
      await result.current.startRecording();
    });

    expect(opusInstances).toHaveLength(1);
    expect(opusInstances[0].config).toMatchObject({
      encoderPath: '/opus-recorder/encoderWorker.min.js',
      encoderApplication: 2048,
      encoderSampleRate: 48000,
      encoderBitRate: 48000,
      numberOfChannels: 1,
      encoderComplexity: 10,
      streamPages: true,
      rawOpus: false,
    });
    expect(result.current.isRecording).toBe(true);

    await act(async () => {
      result.current.stopRecording();
      await Promise.resolve();
    });

    expect(result.current.recordingData?.file.type).toBe('audio/ogg');
    expect(result.current.hasRecording).toBe(true);
  });

  it('pauses and resumes the OGG/Opus encoder with the recording controls', async () => {
    const { result } = renderHook(() => useAudioRecorder({ preferWhatsAppCloudFormat: true }));

    await act(async () => {
      await result.current.startRecording();
    });
    act(() => result.current.pauseRecording());
    act(() => result.current.resumeRecording());

    expect(opusInstances[0].pause).toHaveBeenCalledOnce();
    expect(opusInstances[0].resume).toHaveBeenCalledOnce();
  });

  it('cancels an OGG/Opus recording without publishing a recording result', async () => {
    const { result } = renderHook(() => useAudioRecorder({ preferWhatsAppCloudFormat: true }));

    await act(async () => {
      await result.current.startRecording();
    });
    act(() => result.current.cancelRecording());

    expect(opusInstances[0].stop).toHaveBeenCalledOnce();
    expect(result.current.hasRecording).toBe(false);
    expect(result.current.recordingData).toBeNull();
    expect(result.current.isRecording).toBe(false);
  });

  it('ignores a late encoder stop after cancellation and a new recording starts', async () => {
    const { result } = renderHook(() => useAudioRecorder({ preferWhatsAppCloudFormat: true }));

    await act(async () => {
      await result.current.startRecording();
    });
    let finishOldStop: (() => void) | undefined;
    opusInstances[0].stop.mockImplementation(
      () => new Promise<void>(resolve => { finishOldStop = resolve; }),
    );

    act(() => result.current.stopRecording());
    act(() => result.current.cancelRecording());
    await act(async () => {
      await result.current.startRecording();
    });
    expect(result.current.isRecording).toBe(true);
    expect(opusInstances).toHaveLength(2);

    await act(async () => {
      finishOldStop?.();
      await Promise.resolve();
    });

    expect(result.current.isRecording).toBe(true);
    expect(result.current.recordingData).toBeNull();
    expect(result.current.hasRecording).toBe(false);
  });

  it('stops microphone and encoder resources when the PTT recorder unmounts', async () => {
    mockTrackStop.mockClear();
    const { result, unmount } = renderHook(() => useAudioRecorder({ preferWhatsAppCloudFormat: true }));

    await act(async () => {
      await result.current.startRecording();
    });
    unmount();

    expect(opusInstances[0].stop).toHaveBeenCalledOnce();
    expect(mockTrackStop).toHaveBeenCalledOnce();
    await Promise.resolve();
    expect(mockAudioContext.close).toHaveBeenCalled();
  });
});
