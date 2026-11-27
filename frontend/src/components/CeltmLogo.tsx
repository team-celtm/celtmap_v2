import React from 'react';

interface CeltmLogoProps {
  compact?: boolean;
  className?: string;
  imageClassName?: string;
  alt?: string;
}

export default function CeltmLogo({
  compact = false,
  className = '',
  imageClassName = '',
  alt = 'CELTM',
}: CeltmLogoProps) {
  if (compact) {
    return (
      <div className={`relative flex items-center justify-center shrink-0 ${className}`}>
        <img
          src="/celtm-mark.png"
          alt={alt}
          className={`h-full w-auto object-contain ${imageClassName}`}
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center shrink-0 pr-2 ${className}`}>
      <img
        src="/celtm-logo-padded.png"
        alt={alt}
        className={`h-full w-auto max-w-none object-contain object-left ${imageClassName}`}
      />
    </div>
  );
}
