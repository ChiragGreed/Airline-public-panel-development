import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const created: AudioContextStub[] = [];
class AudioContextStub {
  constructor() { created.push(this); }
  state = 'suspended';
  resume = vi.fn(async () => { this.state = 'running'; });
  close = vi.fn(async () => { this.state = 'closed'; });
}
beforeEach(() => { created.length = 0; vi.useFakeTimers(); vi.resetModules(); vi.stubGlobal('AudioContext', AudioContextStub); });
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });
describe('gesture-unlocked call audio ownership', () => {
  it('preserves the login-unlocked context through effect replay and closes it on final release', async () => {
    const audio = await import('../src/services/callAudio');
    await audio.unlockCallAudio();
    const first = audio.acquireCallAudio() as unknown as AudioContextStub;
    expect(first.state).toBe('running');
    audio.releaseCallAudio();
    expect(audio.acquireCallAudio()).toBe(first);
    await vi.runAllTimersAsync(); expect(first.close).not.toHaveBeenCalled();
    audio.releaseCallAudio(); await vi.runAllTimersAsync(); expect(first.close).toHaveBeenCalledOnce();
  });
  it('closes an unclaimed context after failed login instead of retaining audio resources', async () => {
    const audio = await import('../src/services/callAudio');
    await audio.unlockCallAudio(); await vi.advanceTimersByTimeAsync(30000);
    expect(created[0]?.close).toHaveBeenCalledOnce();
    const next = audio.acquireCallAudio() as unknown as AudioContextStub;
    expect(next.state).toBe('suspended'); audio.releaseCallAudio(); await vi.runAllTimersAsync();
  });
});
