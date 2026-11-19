// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMediaDevices } from '../src/hooks/useMediaDevices';
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function mediaDeviceMock(capture: () => Promise<MediaStream>) {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(capture), enumerateDevices: async () => [], addEventListener: vi.fn(), removeEventListener: vi.fn() } });
}
describe('capture lifecycle', () => {
  it('does not reacquire the active microphone through its communications alias', async () => {
    const track = { kind: 'audio', readyState: 'live', enabled: true, getSettings: () => ({ deviceId: 'physical-mic', groupId: 'mic-group' }), stop: vi.fn() };
    const stream = { getTracks: () => [track], getVideoTracks: () => [] } as unknown as MediaStream;
    mediaDeviceMock(async () => stream);
    vi.spyOn(navigator.mediaDevices, 'enumerateDevices').mockResolvedValue([{ deviceId: 'communications', kind: 'audioinput', groupId: 'mic-group' } as MediaDeviceInfo]);
    const { result } = renderHook(useMediaDevices);
    await act(async () => { await result.current.prepare(); });
    const replace = vi.fn();
    await act(async () => { await result.current.replaceDevice('audio', 'communications', replace); });
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled(); expect(track.stop).not.toHaveBeenCalled();
  });
  it('keeps the old capture when a different device cannot start', async () => {
    const track = { kind: 'audio', readyState: 'live', enabled: true, getSettings: () => ({ deviceId: 'old-mic' }), stop: vi.fn() };
    const stream = { getTracks: () => [track], getVideoTracks: () => [] } as unknown as MediaStream;
    mediaDeviceMock(async () => stream);
    const { result } = renderHook(useMediaDevices);
    await act(async () => { await result.current.prepare(); });
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(new DOMException('Busy', 'NotReadableError'));
    await act(async () => { await expect(result.current.replaceDevice('audio', 'another-mic', vi.fn())).rejects.toMatchObject({ name: 'NotReadableError' }); });
    expect(track.stop).not.toHaveBeenCalled(); expect(result.current.stream).toBe(stream);
  });
  it('stops tracks when permission completes after the screen is unmounted', async () => {
    let finish!: (stream: MediaStream) => void;
    mediaDeviceMock(() => new Promise((resolve) => { finish = resolve; }));
    const stopped = vi.fn(); const stream = { getTracks: () => [{ stop: stopped }] } as unknown as MediaStream;
    const { result, unmount } = renderHook(useMediaDevices);
    let capture!: Promise<MediaStream>;
    act(() => { capture = result.current.prepare(); });
    unmount(); finish(stream);
    await expect(capture).rejects.toThrow('cancelled'); expect(stopped).toHaveBeenCalledOnce();
  });
  it('does not leave a stream or retry capture after permission denial', async () => {
    mediaDeviceMock(async () => { throw new DOMException('Denied', 'NotAllowedError'); });
    const { result } = renderHook(useMediaDevices);
    await act(async () => { await expect(result.current.prepare()).rejects.toMatchObject({ name: 'NotAllowedError' }); });
    expect(result.current.stream).toBeNull(); expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledOnce();
  });
});
