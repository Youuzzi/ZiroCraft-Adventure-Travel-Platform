'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SharePageButton({ title }: { title: string }) {
  const [message, setMessage] = useState('');

  async function sharePage() {
    const shareData = { title, url: window.location.href };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        setMessage('Tautan siap dibagikan.');
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        setMessage('Tautan tidak dapat dibagikan saat ini.');
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(shareData.url);
      setMessage('Tautan tersalin.');
    } catch {
      setMessage('Browser tidak mengizinkan penyalinan tautan.');
    }
  }

  return (
    <div>
      <Button type="button" variant="secondary" onClick={sharePage}>
        {message === 'Tautan tersalin.' ? (
          <Check size={16} aria-hidden="true" />
        ) : (
          <Share2 size={16} aria-hidden="true" />
        )}
        Bagikan
      </Button>
      <p className="sr-only" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
