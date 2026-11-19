import { useCallback, useEffect, useRef, useState } from 'react';
import { acquireCallAudio, releaseCallAudio } from '../services/callAudio';
import { appPath } from '../services/appPath';
export const callOutcomeMessage = (reason: string) => reason === 'No answer' ? 'The user is unavailable. Your call was not answered. Please try again later.' : reason === 'Receiver rejected the call' ? 'Your call was declined by the receiver. Please try again later.' : reason === 'Caller cancelled the call' ? 'The caller cancelled the call.' : reason === 'Participant ended the call' ? 'Call ended.' : reason;
export function useCallAudio(ringing: boolean, receiver: boolean) {
  const context = useRef<AudioContext | null>(null);
  const oscillators = useRef<Set<OscillatorNode>>(new Set());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const buffers = useRef<Map<string, AudioBuffer>>(new Map());
  const spokenSource = useRef<AudioBufferSourceNode | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const stopAnnouncement = useCallback(() => {
    try { spokenSource.current?.stop(); } catch { /* already finished */ }
    spokenSource.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);
  const stopTone = useCallback(() => {
    if (timer.current) clearInterval(timer.current); timer.current = null;
    for (const oscillator of oscillators.current) { try { oscillator.stop(); } catch { /* already stopped */ } oscillator.disconnect(); }
    oscillators.current.clear();
  }, []);
  const enable = useCallback(async () => {
    try {
      context.current ??= new AudioContext(); await context.current.resume();
      setEnabled(context.current.state === 'running');
      const ctx = context.current;
      await Promise.all(['call-declined', 'user-unavailable', 'caller-queued'].map(async (name) => {
        if (buffers.current.has(name)) return;
        try { const response = await fetch(appPath('/audio/' + name + '.wav')); if (!response.ok) return; buffers.current.set(name, await ctx.decodeAudioData(await response.arrayBuffer())); }
        catch { /* installed local speech voice remains the fallback */ }
      }));
    } catch { setEnabled(false); }
  }, []);
  const tone = useCallback((frequency: number, start: number, duration: number) => {
    const ctx = context.current; if (!ctx || ctx.state !== 'running') return;
    const oscillator = ctx.createOscillator(); const gain = ctx.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(0.07, start + 0.02); gain.gain.setValueAtTime(0.07, start + duration - 0.02); gain.gain.linearRampToValueAtTime(0, start + duration);
    oscillator.connect(gain); gain.connect(ctx.destination); oscillators.current.add(oscillator);
    oscillator.onended = () => { oscillators.current.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(start); oscillator.stop(start + duration);
  }, []);
  useEffect(() => {
    stopTone(); if (!ringing || !enabled) return;
    stopAnnouncement();
    const pulse = () => { const now = context.current?.currentTime ?? 0; if (receiver) { tone(660, now, 0.25); tone(880, now + 0.35, 0.25); } else { tone(440, now, 0.9); tone(480, now, 0.9); } };
    pulse(); timer.current = setInterval(pulse, receiver ? 2200 : 3000);
    return stopTone;
  }, [ringing, enabled, receiver, stopTone, tone, stopAnnouncement]);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const update = () => setSpeechAvailable(window.speechSynthesis.getVoices().some((voice) => voice.localService && voice.lang.startsWith('en')));
    update(); window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);
  const announce = useCallback((message: string) => {
    stopTone();
    if (context.current?.state !== 'running') return;
    const now = context.current?.currentTime ?? 0; tone(320, now, 0.15); tone(240, now + 0.2, 0.25);
    const name = message.includes('call was declined') ? 'call-declined' : message.includes('user is unavailable') ? 'user-unavailable' : message.includes('in the queue') ? 'caller-queued' : '';
    const buffer = buffers.current.get(name);
    if (buffer && context.current) {
      try { spokenSource.current?.stop(); } catch { /* already finished */ }
      const source = context.current.createBufferSource(); source.buffer = buffer; source.connect(context.current.destination); spokenSource.current = source;
      source.onended = () => { source.disconnect(); if (spokenSource.current === source) spokenSource.current = null; };
      source.start(context.current.currentTime + 0.5); return;
    }
    if (!('speechSynthesis' in window)) return;
    // Only installed voices: do not send internal-network messages to a remote speech service.
    const voice = window.speechSynthesis.getVoices().find((item) => item.localService && item.lang.startsWith('en'));
    if (!voice) return;
    window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(message); utterance.voice = voice; utterance.rate = 0.95; window.speechSynthesis.speak(utterance);
  }, [stopTone, tone]);
  useEffect(() => {
    try { context.current = acquireCallAudio(); } catch { /* unsupported audio device */ }
    const update = () => setEnabled(context.current?.state === 'running');
    const current = context.current;
    current?.addEventListener('statechange', update); update();
    void enable();
    // Restored sessions may have no gesture on this page. Any click/key unlocks audio.
    const interact = () => { if (context.current?.state !== 'running') void enable(); };
    document.addEventListener('pointerdown', interact); document.addEventListener('keydown', interact);
    return () => {
      document.removeEventListener('pointerdown', interact); document.removeEventListener('keydown', interact); current?.removeEventListener('statechange', update);
      stopTone(); stopAnnouncement(); buffers.current.clear(); releaseCallAudio(); context.current = null;
    };
  }, [enable, stopTone, stopAnnouncement]);
  return { enabled, speechAvailable, enable, announce, stopTone, stopAnnouncement };
}
