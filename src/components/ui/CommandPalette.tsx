'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  User,
  Layers,
  Users,
  Mail,
  BookOpen,
  Headphones,
  Terminal,
  Map,
  Shield,
  ArrowRight,
  Command,
  Briefcase,
} from 'lucide-react';

interface CommandPaletteProps {
  onNavigate?: (section: string) => void;
}

interface CommandItem {
  id: string;
  label: string;
  hint: string;
  group: 'Navigation' | 'Interactive Apps';
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ onNavigate }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToOrNavigate = (anchor: string, route: string) => {
    const el = document.querySelector(anchor);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (onNavigate) {
      onNavigate(route);
    } else {
      window.location.href = `/${route === 'profile' ? '' : route}`;
    }
  };

  const items: CommandItem[] = useMemo(
    () => [
      {
        id: 'work',
        label: 'Selected Work & Projects',
        hint: 'Shipped products & case studies',
        group: 'Navigation',
        icon: <Layers className="size-4 text-accent" />,
        action: () => scrollToOrNavigate('#work', 'projects'),
      },
      {
        id: 'experience',
        label: 'Experience & Timeline',
        hint: 'Engineering & Web3 growth roles',
        group: 'Navigation',
        icon: <Briefcase className="size-4 text-accent" />,
        action: () => scrollToOrNavigate('#experience', 'profile'),
      },
      {
        id: 'skills',
        label: 'Skills & Tech Stack',
        hint: 'AI, Full-Stack & Web3 tools',
        group: 'Navigation',
        icon: <User className="size-4 text-accent" />,
        action: () => scrollToOrNavigate('#skills', 'profile'),
      },
      {
        id: 'connect',
        label: 'Connect & Inquiries',
        hint: 'Send a direct message',
        group: 'Navigation',
        icon: <Mail className="size-4 text-accent" />,
        action: () => scrollToOrNavigate('#connect', 'contact'),
      },
      {
        id: 'people',
        label: 'People & Network',
        hint: 'Founders, engineers & peers',
        group: 'Navigation',
        icon: <Users className="size-4 text-accent" />,
        action: () => {
          window.location.href = '/people';
        },
      },
      {
        id: 'library',
        label: 'Library & Curations',
        hint: 'Bookmarks, skills & resources',
        group: 'Navigation',
        icon: <BookOpen className="size-4 text-accent" />,
        action: () => {
          window.location.href = '/library';
        },
      },
      {
        id: 'os',
        label: 'Launch Zahid OS',
        hint: 'Interactive web desktop & cloud tools',
        group: 'Interactive Apps',
        icon: <Terminal className="size-4 text-accent" />,
        action: () => {
          window.location.href = '/os';
        },
      },
      {
        id: 'focus',
        label: 'Focus Studio',
        hint: 'Ambient soundscapes & deep work',
        group: 'Interactive Apps',
        icon: <Headphones className="size-4 text-accent" />,
        action: () => {
          window.location.href = '/focus';
        },
      },
      {
        id: 'travel',
        label: 'Travel Explorer Map',
        hint: 'District map & travel log',
        group: 'Interactive Apps',
        icon: <Map className="size-4 text-accent" />,
        action: () => {
          window.location.href = '/travel';
        },
      },
      {
        id: 'admin',
        label: 'FolioFrame Studio',
        hint: 'CMS & private workspace',
        group: 'Interactive Apps',
        icon: <Shield className="size-4 text-muted" />,
        action: () => {
          window.location.href = '/admin';
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onNavigate]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    const handleOpenEvent = () => setIsOpen(true);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('open-command-palette', handleOpenEvent);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('open-command-palette', handleOpenEvent);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  const handleSelect = (item: CommandItem) => {
    setIsOpen(false);
    item.action();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      handleSelect(filtered[activeIndex]);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-line bg-surface shadow-2xl overflow-hidden"
          >
            {/* Search input */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-line">
              <Search className="size-4 text-muted shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Jump to section, launch Zahid OS, or open tool..."
                className="flex-1 bg-transparent text-sm text-text placeholder:text-muted focus:outline-hidden"
              />
              <kbd className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] font-mono text-muted">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[340px] overflow-y-auto p-2 [scrollbar-width:thin]">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted">
                  No matching commands for &ldquo;{query}&rdquo;
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {filtered.map((item, idx) => {
                    const isSelected = idx === activeIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect(item)}
                          className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                            isSelected ? 'bg-surface-2 text-text' : 'text-muted hover:bg-surface-2/60'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="grid size-8 place-items-center rounded-lg bg-surface-2 border border-line shrink-0">
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-text truncate">{item.label}</p>
                              <p className="text-[11px] text-muted truncate">{item.hint}</p>
                            </div>
                          </div>
                          <ArrowRight
                            className={`size-3.5 shrink-0 transition-opacity ${
                              isSelected ? 'opacity-100 text-accent' : 'opacity-0'
                            }`}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 py-2 border-t border-line bg-surface-2/40 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Command className="size-3" />
                <span>Quick Navigation</span>
              </span>
              <span>↑↓ to navigate · ↵ to open</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
