export function deviceError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Device access denied. Allow camera and microphone in browser and Windows settings.';
    if (error.name === 'NotReadableError' || error.name === 'AbortError') return 'The selected device could not start. It may be busy in another browser or application. Your previous device is retained.';
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return 'The selected device is unavailable. Reconnect it or choose another device.';
    if (error.name === 'InvalidModificationError') return 'This device cannot replace the current track. Start a new call with the required device.';
  }
  if (error instanceof Error && error.message === 'A device switch is already in progress.') return error.message;
  if (error instanceof Error && error.message === 'No active video sender.') return 'This call started without a camera. Start a new call with an available camera to enable video.';
  return 'Device switching failed. The previous device is retained; try another device or start a new call.';
}
