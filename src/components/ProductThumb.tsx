import { useState } from 'react';
import { initials } from '../format';

interface ProductThumbProps {
  name: string;
  imageUrl?: string | null;
  className?: string;
}

export function ProductThumb({ name, imageUrl, className = 'thumb' }: ProductThumbProps) {
  const [failed, setFailed] = useState(false);

  if (!imageUrl || failed) {
    return (
      <span className={`${className} thumb-fallback`} aria-hidden="true">
        {initials(name)}
      </span>
    );
  }

  return (
    <img
      className={className}
      src={imageUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}
