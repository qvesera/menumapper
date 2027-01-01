'use client';

import { Share2 } from 'lucide-react';
import { IconButton } from '@/components/ui/button';
import { shareOrCopy, sharePayload, type SharePayload, type ShareTarget } from '@/lib/share';

interface ShareButtonProps {
  target: ShareTarget;
  /** Accessible name: say what is being shared, not just "Share". */
  label: string;
  tone?: 'light' | 'plain';
  className?: string;
  onToast?: (message: string) => void;
}

type NavigatorWithShare = Navigator & { share?: (data: SharePayload) => Promise<void> };

/** Share sheet on phones, copy link elsewhere. The payload itself is lib/share.ts. */
export function ShareButton({
  target,
  label,
  tone = 'light',
  className,
  onToast,
}: ShareButtonProps) {
  const handleShare = async () => {
    const nav = navigator as NavigatorWithShare;
    const outcome = await shareOrCopy(sharePayload(target, window.location.origin), {
      share: typeof nav.share === 'function' ? (data) => nav.share!(data) : undefined,
      clipboard: nav.clipboard,
    });
    if (outcome === 'copied') onToast?.('Link copied');
    else if (outcome === 'unavailable') onToast?.('Could not share this link');
  };

  return (
    <IconButton
      label={label}
      tone={tone}
      className={className}
      onClick={() => void handleShare()}
    >
      <Share2 className="h-4 w-4" aria-hidden="true" />
    </IconButton>
  );
}
