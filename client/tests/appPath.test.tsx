import { describe, expect, it } from 'vitest';
import { appRoute, legacyInlineCallId, legacyInlineClientAddress, workspaceRoute } from '../src/services/appPath';

describe('Calling App routes', () => {
  it('maps legacy Inline notification URLs to the receiver-only route', () => {
    expect(appRoute('/videoCall/Inline/12345')).toBe('/inline');
    expect(appRoute('/1to1callingapp/videoCall/Inline/278/10.66.92.129')).toBe('/inline');
    expect(appRoute('/videoCall/Inline/abc-123')).toBe('/inline');
    expect(appRoute('/receiver')).toBe('/receiver');
  });

  it('opens the operational workspace on receiver and embedded Inline routes', () => {
    expect(workspaceRoute('/receiver')).toBe('/');
    expect(workspaceRoute('/1to1callingapp/receiver')).toBe('/');
    expect(workspaceRoute('/inline')).toBe('/');
    expect(workspaceRoute('/1to1callingapp/videoCall/Inline/278/10.66.92.129')).toBe('/');
  });

  it('extracts only numeric vrdata IDs from legacy notification URLs', () => {
    expect(legacyInlineCallId('/1to1callingapp/videoCall/Inline/166147')).toBe('166147');
    expect(legacyInlineCallId('/1to1callingapp/videoCall/Inline/278/10.66.92.129')).toBe('278');
    expect(legacyInlineCallId('/videoCall/Inline/abc-123')).toBeUndefined();
  });

  it('extracts only valid IPv4 address path segments for server-side verification', () => {
    expect(legacyInlineClientAddress('/1to1callingapp/videoCall/Inline/278/10.66.92.129')).toBe('10.66.92.129');
    expect(legacyInlineClientAddress('/videoCall/Inline/278/999.66.92.129')).toBeUndefined();
    expect(legacyInlineClientAddress('/videoCall/Inline/278/host.example')).toBeUndefined();
  });
});
