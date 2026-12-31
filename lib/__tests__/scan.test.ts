import { describe, it, expect } from 'vitest';
import { validateScanFile, scanErrorMessage, MAX_SCAN_IMAGE_BYTES } from '../scan/client';
import { getProvider, manualProvider } from '../scan/provider';
describe('validateScanFile', () => {
  it('accepts the allowed image types under 5 MB', () => {
    expect(validateScanFile({ type: 'image/jpeg', size: 1024 })).toBeNull();
    expect(validateScanFile({ type: 'image/png', size: 1024 })).toBeNull();
    expect(validateScanFile({ type: 'image/webp', size: 1024 })).toBeNull();
  });

  it('rejects other types and oversized files', () => {
    expect(validateScanFile({ type: 'application/pdf', size: 10 })).toMatch(/JPEG, PNG or WebP/);
    expect(validateScanFile({ type: 'image/jpeg', size: MAX_SCAN_IMAGE_BYTES + 1 })).toMatch(/5 MB/);
  });
});

describe('scanErrorMessage', () => {
  it('maps known API errors', () => {
    expect(scanErrorMessage(new Error('rate_limited'))).toMatch(/too many scan requests/i);
    expect(scanErrorMessage(new Error('not_venue_member'))).toMatch(/owner or a manager/i);
    expect(scanErrorMessage(new Error('note_or_image_required'))).toMatch(/note or a photo/i);
  });

  it('falls back to the raw message', () => {
    expect(scanErrorMessage(new Error('boom'))).toBe('boom');
    expect(scanErrorMessage(null)).toBe('Something went wrong.');
  });
});

describe('scan provider', () => {
  it('defaults to the manual provider (no vendor configured)', async () => {
    const provider = getProvider();
    expect(provider.name).toBe('manual');
    const result = await provider.extract({ images: [] });
    expect(result.items).toEqual([]);
    expect(result.confidence).toBeNull();
  });

  it('manual provider never invents dishes', async () => {
    const result = await manualProvider.extract({ images: [{ dataUrl: 'data:image/jpeg;base64,AA==' }], note: 'hi' });
    expect(result).toEqual({ items: [], confidence: null, provider: 'manual' });
  });
});
