'use client';

import React from 'react';

export const ProfileBanner: React.FC = () => {
  return (
    <div className="relative overflow-hidden h-28 sm:h-36 w-full rounded-2xl border border-line bg-surface-2/40 mb-6 select-none">
      {/* Editorial Dot Grid Pattern */}
      <div
        className="absolute inset-0 opacity-40 dark:opacity-30 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px]"
        aria-hidden="true"
      />

      {/* Subtle Warm Amber/Copper Accent Corner Sheen */}
      <div
        className="absolute -right-12 -top-12 size-48 rounded-full bg-accent/10 blur-3xl pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute -left-12 -bottom-12 size-48 rounded-full bg-accent/5 blur-3xl pointer-events-none"
        aria-hidden="true"
      />

      {/* Hairline Editorial Accent Line at Bottom */}
      <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent" />

      {/* Floating Micro-Status Pills */}
      <div className="pointer-events-none absolute top-3 inset-x-3.5 flex items-center justify-between text-[11px] font-mono">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 backdrop-blur-md px-2.5 py-1 text-muted shadow-2xs">
          <span className="size-1.5 rounded-full bg-accent animate-pulse" />
          <span>zahidp.com</span>
        </span>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 backdrop-blur-md px-2.5 py-1 text-muted shadow-2xs">
          <span>Press</span>
          <kbd className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-text border border-line">
            ⌘K
          </kbd>
          <span>to jump</span>
        </span>
      </div>
    </div>
  );
};
