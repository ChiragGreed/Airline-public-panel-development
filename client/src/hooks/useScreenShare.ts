import { useCallback, useEffect, useRef, useState } from 'react';
export function useScreenShare(camera: MediaStream | null, replace: (kind: 'audio' | 'video', track: MediaStreamTrack) => Promise<void>) {
  const [sharing, setSharing] = useState(false);
  const display = useRef<MediaStream | null>(null);
  const epoch = useRef(0);
  const latestCamera = useRef(camera); latestCamera.current = camera;
  const stop = useCallback(async () => {
    epoch.current++;
    const media = display.current; display.current = null;
    media?.getTracks().forEach((track) => { track.onended = null; track.stop(); });
    setSharing(false);
    const track = latestCamera.current?.getVideoTracks()[0];
    if (track && media) await replace('video', track);
  }, [replace]);
  const start = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Screen sharing is unavailable in this browser.');
    const before = latestCamera.current;
    const version = epoch.current;
    const media = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    const track = media.getVideoTracks()[0];
    if (!track || version !== epoch.current || !latestCamera.current || before !== latestCamera.current) { media.getTracks().forEach((item) => item.stop()); return; }
    try { await replace('video', track); } catch (error) { media.getTracks().forEach((item) => item.stop()); throw error; }
    if (version !== epoch.current) { media.getTracks().forEach((item) => item.stop()); return; }
    display.current = media; setSharing(true); track.onended = () => { void stop().catch(() => {}); };
  };
  useEffect(() => { if (!camera) void stop().catch(() => {}); }, [camera, stop]);
  useEffect(() => () => { epoch.current++; display.current?.getTracks().forEach((track) => { track.onended = null; track.stop(); }); display.current = null; }, []);
  return { sharing, start, stop };
}
