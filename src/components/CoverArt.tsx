import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface CoverArtProps {
  title: string;
  coverUrl?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const PALETTES = [
  { bg: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)', accent: '#f59e0b' },
  { bg: 'linear-gradient(145deg, #312e81 0%, #1e1b4b 100%)', accent: '#38bdf8' },
  { bg: 'linear-gradient(145deg, #3f1d2b 0%, #1f0e16 100%)', accent: '#fb7185' },
  { bg: 'linear-gradient(145deg, #134e4a 0%, #042f2e 100%)', accent: '#34d399' },
  { bg: 'linear-gradient(145deg, #3b2f20 0%, #1c160e 100%)', accent: '#fbbf24' },
  { bg: 'linear-gradient(145deg, #27272a 0%, #18181b 100%)', accent: '#e14b56' },
];

function hashTitle(title: string): number {
  let h = 0;
  for (let i = 0; i < title.length; i++) {
    h = (h * 31 + title.charCodeAt(i)) >>> 0;
  }
  return h % PALETTES.length;
}

export function CoverArt({ title, coverUrl, className = '', size = 'md' }: CoverArtProps) {
  const [failed, setFailed] = useState(false);
  const cleanUrl = (coverUrl || '').trim();
  const palette = PALETTES[hashTitle(title || 'Novel')];

  if (cleanUrl && !failed) {
    return (
      <div
        className={`relative overflow-hidden bg-[var(--surface-alt)] border border-[var(--bd)] ${className}`}
      >
        <img
          src={cleanUrl}
          alt={`Sampul ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      </div>
    );
  }

  const titleClasses =
    size === 'sm'
      ? 'text-[10px] leading-tight'
      : size === 'lg'
      ? 'text-sm leading-snug'
      : 'text-xs leading-snug';

  return (
    <div
      style={{ background: palette.bg }}
      className={`relative overflow-hidden border border-white/10 flex flex-col justify-between p-2.5 select-none text-white ${className}`}
    >
      {/* Subtle book spine crease */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/40 to-transparent"
      />
      <div className="relative z-10 flex items-center justify-between pl-1">
        <BookOpen className="w-3.5 h-3.5 opacity-75" style={{ color: palette.accent }} />
        <span
          className="w-4 h-0.5 rounded-full opacity-75"
          style={{ backgroundColor: palette.accent }}
        />
      </div>
      <div className="relative z-10 pl-1 pt-2">
        <p className={`font-semibold text-white/95 line-clamp-4 break-words ${titleClasses}`}>
          {title || 'Tanpa Judul'}
        </p>
      </div>
    </div>
  );
}
