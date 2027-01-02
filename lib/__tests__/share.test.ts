import { describe, expect, it, vi } from 'vitest';
import {
  isShareCancel,
  shareOrCopy,
  sharePayload,
  sharePath,
  shareText,
  shareTitle,
} from '@/lib/share';

describe('share links', () => {
  it('points at the menu, the passport log and the table', () => {
    expect(sharePath({ kind: 'venue', slug: 'kora-bistro', name: 'Kora Bistro' })).toBe(
      '/venue/kora-bistro'
    );
    expect(
      sharePath({ kind: 'review', handle: 'banana', logId: 'log-1' })
    ).toBe('/u/banana#log-log-1');
    expect(sharePath({ kind: 'table', code: 'abc123' })).toBe('/table/ABC123');
  });

  it('names the thing being shared, not the app', () => {
    expect(shareTitle({ kind: 'venue', slug: 'x', name: 'Kora Bistro' })).toBe(
      'Kora Bistro on DishLog'
    );
    expect(shareTitle({ kind: 'table', code: 'abc123' })).toBe('Join table ABC123 on DishLog');
    expect(
      shareTitle({ kind: 'review', handle: 'banana', logId: 'l1', dishName: 'Paneer Tikka' })
    ).toBe('Paneer Tikka on DishLog');
  });

  it('writes a sentence a recipient can read without the link', () => {
    expect(
      shareText({
        kind: 'venue',
        slug: 'kora-bistro',
        name: 'Kora Bistro',
        detail: 'Koregaon Park',
      })
    ).toBe('Kora Bistro, Koregaon Park. Menu, check-offs and picks on DishLog.');
    expect(
      shareText({
        kind: 'review',
        handle: 'banana',
        logId: 'l1',
        dishName: 'Paneer Tikka',
        venueName: 'Kora Bistro',
      })
    ).toBe('@banana at Kora Bistro on Paneer Tikka on DishLog.');
    expect(shareText({ kind: 'table', code: 'abc123', venueName: 'Kora Bistro' })).toBe(
      'Split the bill at Kora Bistro. Join table ABC123 on DishLog.'
    );
  });

  it('builds an absolute url and does not double the slash', () => {
    const payload = sharePayload(
      { kind: 'venue', slug: 'kora-bistro', name: 'Kora Bistro' },
      'https://dishlog.test/'
    );
    expect(payload.url).toBe('https://dishlog.test/venue/kora-bistro');
    expect(payload.title).toBe('Kora Bistro on DishLog');
  });
});

describe('shareOrCopy', () => {
  const payload = sharePayload({ kind: 'table', code: 'abc123' }, 'https://dishlog.test');

  it('prefers the native sheet and does not touch the clipboard', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(shareOrCopy(payload, { share, clipboard: { writeText } })).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith(payload);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('treats a cancelled sheet as cancelled, not as a failure', async () => {
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    const writeText = vi.fn();
    await expect(
      shareOrCopy(payload, { share: vi.fn().mockRejectedValue(abort), clipboard: { writeText } })
    ).resolves.toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
    expect(isShareCancel(abort)).toBe(true);
    expect(isShareCancel(new Error('nope'))).toBe(false);
  });

  it('falls back to the clipboard when the sheet refuses the payload', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(
      shareOrCopy(payload, {
        share: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
        clipboard: { writeText },
      })
    ).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith('https://dishlog.test/table/ABC123');
  });

  it('reports unavailable when the clipboard is blocked too', async () => {
    await expect(
      shareOrCopy(payload, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
    ).resolves.toBe('unavailable');
    await expect(shareOrCopy(payload, {})).resolves.toBe('unavailable');
  });
});
