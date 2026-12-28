'use client';

import { useState, type FormEvent } from 'react';
import { Check, Copy } from 'lucide-react';
import { buttonStyles } from '@/components/ui/button';

type ContactMessageFormProps = {
  initialMessage: string;
  whatsappNumber: string | null;
};

export function ContactMessageDemoForm({
  initialMessage,
  whatsappNumber,
}: ContactMessageFormProps) {
  const [prepared, setPrepared] = useState<{ message: string; whatsappHref: string | null } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const message = [
      'Halo NUN ADVENTURE, saya ingin bertanya tentang perjalanan.',
      `Nama: ${String(formData.get('name') ?? '').trim()}`,
      `Email: ${String(formData.get('email') ?? '').trim()}`,
      String(formData.get('message') ?? '').trim(),
    ]
      .filter(Boolean)
      .join('\n');
    const whatsappHref = whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
      : null;

    setPrepared({ message, whatsappHref });
    setCopied(false);
  }

  async function copyMessage() {
    if (!prepared) return;

    try {
      await navigator.clipboard.writeText(prepared.message);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (prepared) {
    return (
      <section aria-live="polite" className="border border-slate-300 bg-white p-5 sm:p-7">
        <Check size={20} className="text-forest" aria-hidden="true" />
        <p className="mt-3 text-xs font-semibold text-forest">LANGKAH BERIKUTNYA</p>
        <h2 className="mt-2 font-editorial text-2xl text-ink">Pesanmu siap diteruskan.</h2>
        {prepared.whatsappHref ? (
          <>
            <p className="mt-2 text-sm leading-6 text-ink-secondary">
              WhatsApp akan terbuka dengan pesan yang sudah disiapkan. Tinjau isinya, lalu tekan
              tombol kirim di WhatsApp untuk meneruskannya.
            </p>
            <a
              href={prepared.whatsappHref}
              target="_blank"
              rel="noreferrer"
              className={buttonStyles({ className: 'mt-5' })}
            >
              Buka WhatsApp
            </a>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-6 text-ink-secondary">
              Nomor WhatsApp resmi belum dikonfigurasi. Salin ringkasan ini untuk diteruskan saat
              kanal kontak NUN ADVENTURE tersedia.
            </p>
            <button
              type="button"
              className={buttonStyles({ className: 'mt-5' })}
              onClick={copyMessage}
            >
              <Copy size={16} aria-hidden="true" /> {copied ? 'Pesan tersalin' : 'Salin pesan'}
            </button>
            <label className="mt-4 grid gap-2 text-xs font-medium text-ink-muted">
              Ringkasan pesan
              <textarea
                readOnly
                rows={6}
                value={prepared.message}
                className="resize-y border border-slate-300 bg-surface px-3 py-2 text-sm font-normal leading-6 text-ink"
              />
            </label>
          </>
        )}
        <button
          type="button"
          className={buttonStyles({ variant: 'secondary', className: 'ml-3 mt-5' })}
          onClick={() => setPrepared(null)}
        >
          Ubah pesan
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="border border-slate-300 bg-white p-5 sm:p-7">
      <p className="text-xs font-semibold text-forest">PERTANYAAN PERJALANAN</p>
      <h2 className="mt-2 font-editorial text-2xl text-ink">Ceritakan rencanamu.</h2>
      <div className="mt-5 grid gap-4">
        <label className="grid gap-2 text-sm font-medium text-ink">
          Nama
          <input
            name="name"
            required
            maxLength={100}
            autoComplete="name"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Email
          <input
            name="email"
            required
            type="email"
            maxLength={254}
            autoComplete="email"
            className="min-h-11 border border-slate-300 bg-surface px-3 text-sm font-normal outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-ink">
          Pesan
          <textarea
            name="message"
            required
            rows={6}
            maxLength={1200}
            defaultValue={initialMessage.slice(0, 1200)}
            className="resize-y border border-slate-300 bg-surface px-3 py-2 text-sm font-normal leading-6 outline-none focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus"
          />
        </label>
      </div>
      <p className="mt-3 text-xs leading-5 text-ink-muted">
        Pesan baru diteruskan setelah kamu meninjau dan mengirimnya melalui WhatsApp. Formulir ini
        tidak menyimpan data.
      </p>
      <button type="submit" className={buttonStyles({ className: 'mt-5' })}>
        Siapkan pesan
      </button>
    </form>
  );
}
