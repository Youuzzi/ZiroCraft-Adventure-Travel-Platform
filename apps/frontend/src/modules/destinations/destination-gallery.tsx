'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { VisualAsset } from '@/lib/visual-assets';

export function DestinationGallery({
  photos,
  destinationName,
}: {
  photos: VisualAsset[];
  destinationName: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const visiblePhotos = photos.slice(0, 5);
  const activePhoto = activeIndex === null ? null : photos[activeIndex];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activePhoto && !dialog.open) dialog.showModal();
    if (!activePhoto && dialog.open) dialog.close();
  }, [activePhoto]);

  function showRelativePhoto(offset: number) {
    setActiveIndex((current) => {
      if (current === null || photos.length === 0) return current;
      return (current + offset + photos.length) % photos.length;
    });
  }

  if (photos.length === 0) return null;

  return (
    <>
      <section aria-label={`Galeri ${destinationName}`} className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:grid-rows-2">
          {visiblePhotos.map((photo, index) => (
            <button
              key={photo.src}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`Lihat foto ${index + 1}: ${photo.caption}`}
              className={`group relative min-h-0 overflow-hidden bg-surface-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                index === 0
                  ? 'col-span-2 aspect-[4/3] sm:row-span-2 sm:aspect-auto'
                  : 'aspect-square'
              }`}
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(min-width: 640px) 25vw, 50vw"
                className="object-cover transition-transform duration-slow ease-travel group-hover:scale-[1.03]"
                priority={index === 0}
              />
              {index === visiblePhotos.length - 1 && photos.length > visiblePhotos.length && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/50 font-editorial text-3xl text-white">
                  +{photos.length - visiblePhotos.length} foto
                </span>
              )}
            </button>
          ))}
        </div>
      </section>

      <dialog
        ref={dialogRef}
        aria-label={`Galeri foto ${destinationName}`}
        onClose={() => setActiveIndex(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
        className="m-auto max-h-[92vh] w-[min(96vw,1100px)] max-w-none border-0 bg-ink p-3 text-white shadow-floating backdrop:bg-black/85 sm:p-5"
      >
        {activePhoto && (
          <div>
            <div className="mb-3 flex items-center justify-between gap-4">
              <p className="text-sm text-white/80">
                {activeIndex! + 1} / {photos.length} · {activePhoto.caption}
              </p>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="flex size-10 items-center justify-center border border-white/30 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-focus"
                aria-label="Tutup galeri"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="relative aspect-[4/3] max-h-[75vh] bg-black sm:aspect-[16/10]">
              <Image
                src={activePhoto.src}
                alt={activePhoto.alt}
                fill
                sizes="96vw"
                className="object-contain"
              />
              <button
                type="button"
                onClick={() => showRelativePhoto(-1)}
                className="absolute left-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center bg-black/70 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-focus"
                aria-label="Foto sebelumnya"
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => showRelativePhoto(1)}
                className="absolute right-2 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center bg-black/70 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-focus"
                aria-label="Foto berikutnya"
              >
                <ArrowRight size={19} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
