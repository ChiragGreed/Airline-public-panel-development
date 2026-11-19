export async function captureMedia(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } });
  } catch (error) {
    if (error instanceof DOMException && ['NotFoundError', 'OverconstrainedError', 'NotReadableError', 'AbortError'].includes(error.name)) {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch (audioError) {
        if (!(audioError instanceof DOMException) || !['NotFoundError', 'OverconstrainedError', 'NotReadableError', 'AbortError'].includes(audioError.name)) {
          throw audioError;
        }
        try {
          return await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
        } catch {
          throw audioError;
        }
      }
    }
    throw error;
  }
}
