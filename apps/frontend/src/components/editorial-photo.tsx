import Image from 'next/image';
import { cn } from '@/lib/utils';

type EditorialPhotoProps = {
  src: string;
  alt: string;
  caption: string;
  photographer?: string;
  photoHref?: string;
  source?: string;
  sourceHref?: string;
  className?: string;
  frameClassName: string;
  imageClassName?: string;
  captionClassName?: string;
  captionOnDark?: boolean;
  priority?: boolean;
  sizes: string;
  unoptimized?: boolean;
};

export function EditorialPhoto({
  src,
  alt,
  caption,
  className,
  frameClassName,
  imageClassName,
  captionClassName,
  captionOnDark = false,
  priority = false,
  sizes,
  unoptimized = false,
}: EditorialPhotoProps) {
  return (
    <figure className={cn('min-w-0', className)}>
      <div className={cn('relative overflow-hidden bg-surface-muted', frameClassName)}>
        <Image
          src={src}
          alt={alt}
          fill
          priority={priority}
          sizes={sizes}
          unoptimized={unoptimized}
          className={cn('object-cover', imageClassName)}
        />
      </div>
      <figcaption
        className={cn(
          'mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs leading-5',
          captionOnDark ? 'text-white/90' : 'text-ink-muted',
          captionClassName,
        )}
      >
        <span>{caption}</span>
      </figcaption>
    </figure>
  );
}
