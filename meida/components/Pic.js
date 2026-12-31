'use client';
import { useEffect, useState } from 'react';
import { picSrc } from '@/lib/pic';

// תמונת מוצר. אם היא לא נטענת מופיע סמל במקום תמונה שבורה
export default function Pic({ src, className, alt = '📦' }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <span aria-hidden="true" className="pic-alt">{alt}</span>;
  return <img className={className} src={picSrc(src)} alt="" loading="lazy" onError={() => setBad(true)} />;
}
