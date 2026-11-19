import { useCallback, useEffect, useRef, useState } from 'react';
import { captureMedia } from '../services/captureMedia';
export function useMediaDevices() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const current = useRef<MediaStream | null>(null);
  const epoch = useRef(0);
  const inflight = useRef<Promise<MediaStream> | null>(null);
  const switching = useRef(false);
  const refresh = useCallback(async () => {
    if (navigator.mediaDevices) setDevices(await navigator.mediaDevices.enumerateDevices());
  }, []);
  const stop = useCallback(() => {
    epoch.current++; inflight.current = null;
    current.current?.getTracks().forEach((track) => track.stop());
    current.current = null; setStream(null); setMuted(false); setCameraOff(false);
  }, []);
  const prepare = useCallback(async () => {
    if (current.current) return current.current;
    if (inflight.current) return inflight.current;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera and microphone require localhost or an HTTPS connection.');
    const version = epoch.current;
    const capture = async () => {
      const media = await captureMedia();
      if (version !== epoch.current) { media.getTracks().forEach((track) => track.stop()); throw new Error('Media setup cancelled.'); }
      current.current = media; setStream(media); setCameraOff(!media.getVideoTracks().length);
      await refresh().catch(() => {});
      return media;
    };
    const promise = capture(); inflight.current = promise;
    try { return await promise; } finally { if (inflight.current === promise) inflight.current = null; }
  }, [refresh]);
  const toggleMic = () => { const tracks = current.current?.getAudioTracks() ?? []; const enabled = !tracks.some((track) => track.enabled); tracks.forEach((track) => { track.enabled = enabled; }); setMuted(!enabled); };
  const toggleCamera = () => { const tracks = current.current?.getVideoTracks() ?? []; const enabled = !tracks.some((track) => track.enabled); tracks.forEach((track) => { track.enabled = enabled; }); setCameraOff(!enabled); };
  const replaceDevice = async (kind: 'audio' | 'video', deviceId: string, replace: (kind: 'audio' | 'video', track: MediaStreamTrack) => Promise<void>) => {
    const existing = current.current; if (!existing) return;
    const old = existing.getTracks().find((item) => item.kind === kind);
    const settings = old?.getSettings();
    const alias = kind === 'audio' && ['default', 'communications'].includes(deviceId);
    // Windows aliases may reference the device already in use. Reopening it
    // can fail on exclusive hardware even when permission is granted.
    const selectedDevice = devices.find(item => item.deviceId === deviceId && item.kind === (kind === 'audio' ? 'audioinput' : 'videoinput'));
    if (old?.readyState === 'live' && (settings?.deviceId === deviceId || (alias && settings?.groupId && settings.groupId === selectedDevice?.groupId))) return;
    if (switching.current) throw new Error('A device switch is already in progress.');
    switching.current = true;
    try {
      const version = epoch.current;
      const captured = await navigator.mediaDevices.getUserMedia(kind === 'audio' ? { audio: { deviceId: { exact: deviceId } }, video: false } : { audio: false, video: { deviceId: { exact: deviceId } } });
      const track = captured.getTracks()[0];
      if (!track || version !== epoch.current) { captured.getTracks().forEach((item) => item.stop()); return; }
      track.enabled = old?.enabled ?? true;
      try { await replace(kind, track); } catch (error) { track.stop(); throw error; }
      if (version !== epoch.current) { track.stop(); return; }
      if (old) { existing.removeTrack(old); old.stop(); }
      existing.addTrack(track); setStream(new MediaStream(existing.getTracks()));
    } finally { switching.current = false; }
  };
  useEffect(() => {
    void refresh().catch(() => {});
    navigator.mediaDevices?.addEventListener('devicechange', refresh);
    return () => { navigator.mediaDevices?.removeEventListener('devicechange', refresh); stop(); };
  }, [refresh, stop]);
  return { stream, devices, muted, cameraOff, prepare, stop, toggleMic, toggleCamera, replaceDevice };
}
