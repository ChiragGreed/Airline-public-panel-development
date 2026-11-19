// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { captureMedia } from '../src/services/captureMedia';
afterEach(() => vi.unstubAllGlobals());
it('continues with microphone only when the camera cannot start', async () => {
  const stream = {} as MediaStream;
  const getUserMedia = vi.fn().mockRejectedValueOnce(new DOMException('busy', 'NotReadableError')).mockResolvedValueOnce(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  expect(await captureMedia()).toBe(stream);
  expect(getUserMedia).toHaveBeenLastCalledWith({ audio: true, video: false });
});
it('continues with camera only when no microphone is available', async () => {
  const stream = {} as MediaStream;
  const getUserMedia = vi.fn()
    .mockRejectedValueOnce(new DOMException('microphone unavailable', 'NotFoundError'))
    .mockRejectedValueOnce(new DOMException('microphone unavailable', 'NotFoundError'))
    .mockResolvedValueOnce(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  expect(await captureMedia()).toBe(stream);
  expect(getUserMedia).toHaveBeenNthCalledWith(3, { audio: false, video: true });
});
it('preserves denied permission without retrying capture', async () => {
  const error = new DOMException('denied', 'NotAllowedError');
  const getUserMedia = vi.fn().mockRejectedValue(error);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  await expect(captureMedia()).rejects.toBe(error);
  expect(getUserMedia).toHaveBeenCalledTimes(1);
});
it('preserves the microphone error if audio-only capture also fails', async () => {
  const error = new DOMException('microphone busy', 'NotReadableError');
  const getUserMedia = vi.fn()
    .mockRejectedValueOnce(new DOMException('camera busy', 'NotReadableError'))
    .mockRejectedValueOnce(error)
    .mockRejectedValueOnce(new DOMException('camera unavailable', 'NotFoundError'));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  await expect(captureMedia()).rejects.toBe(error);
});
