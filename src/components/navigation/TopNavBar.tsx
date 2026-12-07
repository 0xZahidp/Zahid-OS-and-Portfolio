'use client';

import React from 'react';
import { Menu, Search } from 'lucide-react';
import { ZahidLogo } from '@/components/ui/ZahidLogo';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { PremiumFlipButton } from '@/components/ui/PremiumFlipButton';

interface TopNavBarProps {
  onContactClick?: () => void;
  onOpenMobileMenu?: () => void;
}

export const TopNavBar: React.FC<TopNavBarProps> = ({
  onContactClick,
  onOpenMobileMenu,
}) => {
  const navItems = [
    { href: '#work', label: 'Work' },
    { href: '#experience', label: 'Experience' },
    { href: '#skills', label: 'Skills' },
    { href: '#connect', label: 'Connect' },
  ];

  const handleScrollTo = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const el = document.querySelector(href);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleContactAction = () => {
    if (onContactClick) {
      onContactClick();
    } else {
      const el = document.querySelector('#connect');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full h-16 border-b border-line bg-surface/90 backdrop-blur-md transition-colors select-none">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-full flex items-center justify-between gap-4">
        {/* Left: Brand Logo & 0xZahidP */}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2.5 text-text hover:text-accent transition-colors group cursor-pointer"
        >
          <div className="size-8 rounded-lg bg-[#A43F1B] grid place-items-center shadow-xs text-white group-hover:scale-105 transition-transform">
            <ZahidLogo className="size-4.5" />
          </div>
          <span className="font-bold tracking-tight text-base text-text group-hover:text-accent transition-colors">
            0xZahidP
          </span>
        </a>

        {/* Center: Desktop Anchor Links (hidden md:flex items-center gap-6) */}
        <nav
          className="hidden md:flex items-center gap-6"
          aria-label="Main Navigation"
        >
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleScrollTo(e, item.href)}
              className="text-sm font-medium text-muted hover:text-text transition-colors cursor-pointer"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right: Command Palette + Theme Toggle + "Get in touch" Button */}
        <div className="flex items-center gap-2.5">
          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('open-command-palette'))}
            aria-label="Open command palette (⌘K)"
            title="Quick jump (⌘K)"
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-line bg-surface-2/60 hover:border-accent/50 hover:bg-surface-2 text-xs text-muted hover:text-text transition-colors cursor-pointer"
          >
            <Search className="size-3.5" />
            <kbd className="font-mono text-[10px]">⌘K</kbd>
          </button>

          {/* Theme Toggle */}
          <ThemeToggle className="btn btn-secondary size-11 sm:size-9 grid place-items-center rounded-xl" />

          {/* Primary "Get in touch" Button */}
          <div className="hidden sm:block">
            <PremiumFlipButton
              textOne="Get in touch"
              textTwo="Let's talk →"
              onClick={handleContactAction}
              size="sm"
            />
          </div>

          {/* Mobile Hamburger Button */}
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="md:hidden grid size-11 place-items-center rounded-xl border border-line bg-surface-2 text-text hover:bg-surface-3 transition-colors cursor-pointer"
            >
              <Menu className="size-5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
