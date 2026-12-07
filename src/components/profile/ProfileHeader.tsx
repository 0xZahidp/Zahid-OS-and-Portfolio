'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MapPin, Briefcase, ArrowDown, TrendingUp, Sparkles, Code2, Terminal } from 'lucide-react';
import { Profile } from '@/types/profile';
import {
  GitHubIcon,
  XIcon,
  LinkedInIcon,
  TelegramIcon,
} from '@/components/ui/Icons';

interface ProfileHeaderProps {
  profile: Profile;
  onContactClick?: () => void;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  profile,
  onContactClick,
}) => {
  const handleScrollToWork = (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.querySelector('#work');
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

  const defaultRoles = [
    {
      title: 'Jr. Software Engineer',
      company: 'TwinForce Solutions Ltd',
      company_url: 'https://twinforce.net',
      company_logo: '/uploads/logos/logo-scholar-quest-1793536616620.png',
    },
    {
      title: 'CTO & Co-Founder',
      company: 'Dhakaiya Bites',
      company_url: 'https://dhakaiyabites-zeta.vercel.app/',
      company_logo: '/uploads/logos/logo-dhakaiya-bites-1793536613357.png',
    },
  ];

  const roles = (profile.roles && profile.roles.length > 0) ? profile.roles : defaultRoles;

  return (
    <section className="grid items-center lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-14">
      <div className="min-w-0">
      {/* 1. Name & Identity Row: Avatar + Name + Availability Chip */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative size-12 sm:size-15 rounded-xl border border-line bg-surface-2 overflow-hidden shadow-xs ring-1 ring-black/5 dark:ring-white/10 shrink-0">
            <Image
              src={profile.avatar_url || '/images/avatar.webp'}
              alt={profile.full_name}
              width={64}
              height={64}
              priority
              className="size-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-semibold tracking-tight text-text break-words">
              {profile.full_name}
            </div>
            <div className="text-xs font-mono text-muted truncate">
              @{profile.username || '0xZahidp'}
            </div>
          </div>
        </div>

        {/* Availability Chip */}
        <button
          type="button"
          onClick={handleContactAction}
          className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 min-h-9 text-xs font-medium text-accent hover:bg-accent/15 transition-colors cursor-pointer select-none text-left"
        >
          <span className="relative flex size-2 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex size-full rounded-full bg-accent opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-accent" />
          </span>
          <span>Available for select freelance &amp; full-time roles</span>
        </button>
      </div>

      {/* Roles & Location (Identity context) */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs sm:text-sm text-muted">
        <div className="inline-flex flex-wrap items-center gap-1.5">
          <Briefcase className="size-3.5 text-muted shrink-0" />
          {roles.map((role, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-muted/60">·</span>}
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                <span>{role.title} at</span>
                <a
                  href={role.company_url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-text underline decoration-line-strong underline-offset-2 hover:text-accent hover:decoration-accent transition-colors"
                >
                  {role.company}
                </a>
              </span>
            </React.Fragment>
          ))}
        </div>

        <span className="hidden sm:inline text-muted/60">·</span>

        <div className="inline-flex items-center gap-1 text-muted">
          <MapPin className="size-3.5 text-muted shrink-0" />
          <span>{profile.location || 'Dhaka, Bangladesh'}</span>
        </div>
      </div>

      {/* 2. Large Bold Headline with deliberate measure */}
      <h1 className="mt-5 sm:mt-6 max-w-[18ch] sm:max-w-[22ch] text-balance text-[1.625rem] leading-[1.15] sm:text-[2.35rem] sm:leading-[1.1] lg:text-[3.35rem] lg:leading-[1.06] font-bold tracking-[-0.035em] text-text break-words">
        {profile.headline}
      </h1>

      {/* 3. Actions Row: View work (Primary #A43F1B) + Get in touch (Secondary) + Zahid OS */}
      <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleScrollToWork}
            className="inline-flex items-center justify-center bg-[#A43F1B] hover:bg-[#8A3314] active:scale-[0.98] text-white min-h-11 px-5 rounded-xl text-sm font-semibold gap-2 shadow-xs border border-transparent dark:border-white/15 transition-all cursor-pointer"
          >
            <span>View work</span>
            <ArrowDown className="size-4" />
          </button>

          <button
            type="button"
            onClick={handleContactAction}
            className="inline-flex items-center justify-center min-h-11 px-5 rounded-xl border border-line-strong bg-surface hover:border-accent/60 hover:bg-surface-2 active:scale-[0.98] text-sm font-semibold text-text transition-all cursor-pointer"
          >
            <span>Get in touch</span>
          </button>

          <Link
            href="/os"
            className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border border-line bg-surface-2/60 hover:border-accent/60 hover:bg-surface-2 text-sm font-medium text-text transition-all"
          >
            <Terminal className="size-4 text-accent" />
            <span>Zahid OS</span>
          </Link>
        </div>

        {/* Inline Social Icons (Telegram, GitHub, X, LinkedIn) */}
        <div className="hidden xl:flex items-center gap-2 text-muted">
          <a
            href="https://t.me/0xZahidP"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Telegram"
            className="btn btn-secondary size-9 grid place-items-center rounded-xl hover:text-text cursor-pointer"
          >
            <TelegramIcon className="size-4" />
          </a>
          <a
            href="https://github.com/0xZahidp"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            className="btn btn-secondary size-9 grid place-items-center rounded-xl hover:text-text cursor-pointer"
          >
            <GitHubIcon className="size-4" />
          </a>
          <a
            href="https://x.com/0xZahidP"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="X"
            className="btn btn-secondary size-9 grid place-items-center rounded-xl hover:text-text cursor-pointer"
          >
            <XIcon className="size-3.5" />
          </a>
          <a
            href="https://linkedin.com/in/0xZahidp"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn"
            className="btn btn-secondary size-9 grid place-items-center rounded-xl hover:text-text cursor-pointer"
          >
            <LinkedInIcon className="size-4" />
          </a>
        </div>
      </div>
      </div>
      {/* 4. Proof-of-Work Metrics Panel (#193C34 Deep Forest Green) */}
      <div
        aria-label="Key milestones and stats"
        className="mt-6 flex flex-col divide-y divide-white/15 rounded-2xl bg-[#193C34] text-[#FFFDF8] px-4 py-2 sm:grid sm:grid-cols-3 sm:divide-y-0 sm:divide-x sm:p-5 lg:mt-0 lg:grid-cols-1 lg:divide-x-0 lg:divide-y lg:px-6 lg:py-4 shadow-sm border border-black/10 dark:border-white/10"
      >
        <div className="min-w-0 flex items-center justify-between gap-3 py-3 sm:block sm:px-3 sm:py-1 lg:px-0 lg:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#D7E6DF]">
              <TrendingUp className="size-3.5 text-[#F4C08A] shrink-0" />
              <span>Web3 Scale</span>
            </div>
            <p className="mt-0.5 text-xs text-[#C6DBD1] sm:hidden">Users at NexGami</p>
          </div>
          <p className="font-mono text-xl sm:mt-1.5 sm:text-2xl font-bold tracking-tight text-[#FFFDF8] tabular-nums shrink-0">
            500K+
          </p>
          <p className="hidden sm:block mt-0.5 text-xs text-[#C6DBD1]">Users at NexGami</p>
        </div>

        <div className="min-w-0 flex items-center justify-between gap-3 py-3 sm:block sm:px-3 sm:py-1 lg:px-0 lg:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#D7E6DF]">
              <Sparkles className="size-3.5 text-[#F4C08A] shrink-0" />
              <span>Capital Raised</span>
            </div>
            <p className="mt-0.5 text-xs text-[#C6DBD1] sm:hidden">Ecosystem &amp; Growth</p>
          </div>
          <p className="font-mono text-xl sm:mt-1.5 sm:text-2xl font-bold tracking-tight text-[#FFFDF8] tabular-nums shrink-0">
            $5M+
          </p>
          <p className="hidden sm:block mt-0.5 text-xs text-[#C6DBD1]">Ecosystem &amp; Growth</p>
        </div>

        <div className="min-w-0 flex items-center justify-between gap-3 py-3 sm:block sm:px-3 sm:py-1 lg:px-0 lg:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#D7E6DF]">
              <Code2 className="size-3.5 text-[#F4C08A] shrink-0" />
              <span>Builder Stack</span>
            </div>
            <p className="mt-0.5 text-xs text-[#C6DBD1] sm:hidden">Next.js · Web3 · AI</p>
          </div>
          <p className="font-mono text-lg sm:mt-1.5 sm:text-2xl font-bold tracking-tight text-[#FFFDF8] shrink-0">
            Full-Stack
          </p>
          <p className="hidden sm:block mt-0.5 text-xs text-[#C6DBD1]">Next.js · Web3 · AI</p>
        </div>
      </div>

    </section>
  );
};
