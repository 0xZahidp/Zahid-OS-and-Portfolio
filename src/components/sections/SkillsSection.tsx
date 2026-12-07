'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Sparkles,
  Globe,
  Wrench,
  Workflow,
  Layers,
  ArrowUpRight,
  Terminal,
  Bot,
} from 'lucide-react';
import { usePortfolio } from '@/context/PortfolioContext';
import {
  ClaudeIcon,
  OpenAIIcon,
  AntigravityIcon,
  OpenCodeIcon,
  LaravelIcon,
  PHPIcon,
  JSIcon,
  LivewireIcon,
  AlpineIcon,
  VueIcon,
  TailwindIcon,
  VSCodeIcon,
  GitIcon,
  GitHubIcon,
} from '@/components/ui/Icons';
import { Skill } from '@/types/profile';
import { isValidHttpUrl } from './ProjectsSection';

export const SkillsSection: React.FC = () => {
  const { content, isLoading } = usePortfolio();
  const skills = useMemo(() => content.skills || [], [content.skills]);
  const projects = useMemo(() => content.projects || [], [content.projects]);

  const [previewKind, setPreviewKind] = useState<'unknown' | 'screenshot' | 'logo' | 'error'>('unknown');

  const getSkillIcon = (id: string, name: string) => {
    const key = (id || name).toLowerCase();
    if (key.includes('claude')) return <ClaudeIcon className="size-3.5 shrink-0" />;
    if (key.includes('openai') || key.includes('gpt')) return <OpenAIIcon className="size-3.5 shrink-0" />;
    if (key.includes('antigravity')) return <AntigravityIcon className="size-3.5 shrink-0" />;
    if (key.includes('opencode')) return <OpenCodeIcon className="size-3.5 shrink-0" />;
    if (key.includes('laravel')) return <LaravelIcon className="size-3.5 shrink-0" />;
    if (key.includes('php')) return <PHPIcon className="size-3.5 shrink-0" />;
    if (key.includes('javascript') || key === 'js') return <JSIcon className="size-3.5 shrink-0" />;
    if (key.includes('livewire')) return <LivewireIcon className="size-3.5 shrink-0" />;
    if (key.includes('alpine')) return <AlpineIcon className="size-3.5 shrink-0" />;
    if (key.includes('vue')) return <VueIcon className="size-3.5 shrink-0" />;
    if (key.includes('tailwind')) return <TailwindIcon className="size-3.5 shrink-0" />;
    if (key.includes('vscode')) return <VSCodeIcon className="size-3.5 shrink-0" />;
    if (key === 'git') return <GitIcon className="size-3.5 shrink-0" />;
    if (key.includes('github')) return <GitHubIcon className="size-3.5 shrink-0" />;
    return <Sparkles className="size-3 shrink-0 text-accent opacity-80" />;
  };

  // Pick a secondary project image for "Web Products" so we NEVER duplicate the featured first project's screenshot
  const webProductPreview = useMemo(() => {
    const featuredImage = projects[0]?.image_url?.trim() || '';
    const candidate = projects.find(
      (p, idx) => idx > 0 && p.image_url?.trim() && p.image_url.trim() !== featuredImage
    );
    return candidate || projects[1] || projects[0] || null;
  }, [projects]);

  // Dynamically derive examples for Internal Tools & Automation from portfolio projects
  const internalToolProjects = useMemo(() => {
    const keywords = ['pos', 'finance', 'ledger', 'command', 'management', 'shared', 'plan', 'workspace', 'tracker', 'os'];
    const matched = projects.filter((p) => {
      const hay = `${p.title} ${p.description} ${(p.tags || []).join(' ')}`.toLowerCase();
      return keywords.some((kw) => hay.includes(kw));
    });
    return (matched.length > 0 ? matched : projects.slice(0, 3)).slice(0, 3);
  }, [projects]);

  const automationHighlights = useMemo(() => {
    const keywords = ['automation', 'bot', 'python', 'telegram', 'sheets', 'ai', 'agent', 'workflow', 'api'];
    const matchedProjects = projects.filter((p) => {
      const hay = `${p.title} ${p.description} ${(p.tags || []).join(' ')}`.toLowerCase();
      return keywords.some((kw) => hay.includes(kw));
    });
    const matchedSkills = skills
      .filter((s) => {
        const k = `${s.id} ${s.name}`.toLowerCase();
        return s.category === 'ai' || keywords.some((kw) => k.includes(kw));
      })
      .slice(0, 4);
    return { matchedProjects: matchedProjects.slice(0, 2), matchedSkills };
  }, [projects, skills]);

  const previewImageUrl = webProductPreview?.image_url?.trim() || '';
  const hasDistinctPreviewImage =
    Boolean(previewImageUrl) &&
    previewImageUrl !== (projects[0]?.image_url?.trim() || '') &&
    previewKind !== 'error';

  const handlePreviewLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setPreviewKind(img.naturalWidth / img.naturalHeight >= 1.35 ? 'screenshot' : 'logo');
    } else {
      setPreviewKind('logo');
    }
  };

  return (
    <section id="skills" aria-labelledby="what-i-build-heading" className="scroll-mt-20 space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Layers className="size-5 text-accent shrink-0" />
          <h2
            id="what-i-build-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-text"
          >
            What I Build
          </h2>
        </div>
        <span className="text-xs font-mono text-muted">
          Products · Systems · Stack
        </span>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-dashed border-line-strong/80 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 animate-pulse" aria-hidden="true">
          <div className="lg:col-span-7 h-64 rounded-xl bg-surface border border-line" />
          <div className="lg:col-span-5 h-64 rounded-xl bg-surface border border-line" />
          <div className="lg:col-span-5 h-48 rounded-xl bg-surface border border-line" />
          <div className="lg:col-span-7 h-48 rounded-xl bg-surface border border-line" />
        </div>
      ) : (
        /* Bento 04 inspired thin dashed frame & asymmetric grid */
        <div className="relative rounded-2xl border border-dashed border-line-strong/80 bg-surface-2/25 p-2.5 sm:p-3">
          {/* Corner editorial ticks */}
          <span aria-hidden="true" className="pointer-events-none absolute -top-1.5 -left-1.5 size-3 text-[10px] leading-3 text-muted/70 font-mono grid place-items-center bg-bg">+</span>
          <span aria-hidden="true" className="pointer-events-none absolute -top-1.5 -right-1.5 size-3 text-[10px] leading-3 text-muted/70 font-mono grid place-items-center bg-bg">+</span>
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 -left-1.5 size-3 text-[10px] leading-3 text-muted/70 font-mono grid place-items-center bg-bg">+</span>
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-1.5 -right-1.5 size-3 text-[10px] leading-3 text-muted/70 font-mono grid place-items-center bg-bg">+</span>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3">
            {/* ================================================================
                CARD 1: Web Products (Large Featured Card on Desktop & Mobile)
               ================================================================ */}
            <article className="lg:col-span-7 rounded-xl border border-dashed border-line-strong/70 bg-surface p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-accent">
                    <Globe className="size-3.5 shrink-0" />
                    <span>01 · Web Products</span>
                  </span>
                  <a
                    href="#work"
                    onClick={(e) => {
                      e.preventDefault();
                      document.querySelector('#work')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="inline-flex items-center gap-1 min-h-11 px-2.5 -mr-2 rounded-lg text-xs font-semibold text-text hover:text-accent transition-colors"
                  >
                    <span>All work</span>
                    <ArrowUpRight className="size-3.5" />
                  </a>
                </div>

                <div>
                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-text">
                    Production web apps built to ship and scale
                  </h3>
                  <p className="mt-1.5 text-sm text-muted leading-relaxed">
                    End-to-end architecture from responsive UI and offline-first state to relational databases, auth, and live deployments.
                  </p>
                </div>
              </div>

              {/* Distinct Secondary Project Preview (never repeats Selected Work's first screenshot) */}
              {webProductPreview && (
                <div className="rounded-xl border border-line bg-surface-2/60 p-3.5 sm:p-4 space-y-3">
                  {hasDistinctPreviewImage && previewKind === 'screenshot' ? (
                    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-line bg-surface">
                      <Image
                        src={previewImageUrl}
                        alt={`${webProductPreview.title} preview`}
                        fill
                        loading="lazy"
                        sizes="(max-width: 1023px) 100vw, 55vw"
                        className="object-cover object-top"
                        unoptimized
                        onError={() => setPreviewKind('error')}
                      />
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {hasDistinctPreviewImage && previewKind !== 'screenshot' && (
                        <div className="relative size-11 rounded-lg border border-line bg-surface overflow-hidden shrink-0">
                          <Image
                            src={previewImageUrl}
                            alt={webProductPreview.title}
                            fill
                            sizes="44px"
                            className="object-contain p-1.5"
                            unoptimized
                            onLoad={handlePreviewLoad}
                            onError={() => setPreviewKind('error')}
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-text truncate">
                          {webProductPreview.title}
                        </p>
                        <p className="text-xs text-muted line-clamp-1">
                          {webProductPreview.description}
                        </p>
                      </div>
                    </div>

                    {isValidHttpUrl(webProductPreview.project_url) && (
                      <a
                        href={webProductPreview.project_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 min-h-11 px-3 rounded-lg bg-[#A43F1B] hover:bg-[#8A3314] text-white text-xs font-semibold shrink-0 transition-colors"
                      >
                        <span>Live</span>
                        <ArrowUpRight className="size-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </article>

            {/* ================================================================
                CARD 2: Internal Tools (Asymmetric Right on Desktop, Compact Row on Mobile)
               ================================================================ */}
            <article className="lg:col-span-5 rounded-xl border border-dashed border-line-strong/70 bg-surface p-4 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3 lg:block">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-accent">
                    <Wrench className="size-3.5 shrink-0" />
                    <span>02 · Internal Tools</span>
                  </span>
                  <h3 className="mt-2 text-base sm:text-lg font-bold tracking-tight text-text">
                    Operational dashboards &amp; utilities
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-muted leading-relaxed">
                    Custom workspaces for POS, ledgers, CRM pipelines, and personal cloud tools.
                  </p>
                </div>

                <Link
                  href="/os"
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3 rounded-xl border border-line bg-surface-2 hover:border-accent/60 text-xs font-semibold text-text shrink-0 lg:hidden transition-colors"
                >
                  <Terminal className="size-3.5 text-accent" />
                  <span>OS</span>
                </Link>
              </div>

              <div className="hidden lg:flex flex-col gap-2">
                {internalToolProjects.map((proj) => (
                  <div
                    key={proj.id || proj.title}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-text truncate">{proj.title}</span>
                    <span className="font-mono text-[11px] text-muted shrink-0">
                      {proj.tags?.[0] || 'System'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="hidden lg:flex items-center justify-between pt-2 border-t border-dashed border-line">
                <span className="text-xs font-mono text-muted">Interactive workspace</span>
                <Link
                  href="/os"
                  className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl bg-[#193C34] hover:opacity-95 text-[#FFFDF8] text-xs font-semibold transition-opacity"
                >
                  <Terminal className="size-3.5 text-[#F4C08A]" />
                  <span>Open Zahid OS</span>
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
            </article>

            {/* ================================================================
                CARD 3: Automation (Deep Forest Green Accent Card, Compact Row on Mobile)
               ================================================================ */}
            <article className="lg:col-span-5 rounded-xl border border-dashed border-white/20 bg-[#193C34] text-[#FFFDF8] p-4 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3 lg:block">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-[#F4C08A]">
                    <Workflow className="size-3.5 shrink-0" />
                    <span>03 · Automation</span>
                  </span>
                  <h3 className="mt-2 text-base sm:text-lg font-bold tracking-tight text-[#FFFDF8]">
                    Bots, pipelines &amp; AI workflows
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#D7E6DF] leading-relaxed">
                    Automated lead radars, Telegram bots, scheduled sync workers, and webhook-driven ops.
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-mono text-[#FFFDF8] shrink-0 lg:hidden">
                  <Bot className="size-3 text-[#F4C08A]" />
                  <span>Auto</span>
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {automationHighlights.matchedSkills.length > 0 ? (
                  automationHighlights.matchedSkills.map((s) => (
                    <span
                      key={s.id || s.name}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-mono text-[#FFFDF8]"
                    >
                      <span>{s.name}</span>
                    </span>
                  ))
                ) : (
                  <>
                    <span className="rounded-md bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-mono text-[#FFFDF8]">
                      Python
                    </span>
                    <span className="rounded-md bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-mono text-[#FFFDF8]">
                      Telegram Bots
                    </span>
                    <span className="rounded-md bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-mono text-[#FFFDF8]">
                      AI Agents
                    </span>
                  </>
                )}
              </div>
            </article>

            {/* ================================================================
                CARD 4: Stack (Asymmetric Wide Bottom Card, Compact Row on Mobile)
               ================================================================ */}
            <article className="lg:col-span-7 rounded-xl border border-dashed border-line-strong/70 bg-surface p-4 sm:p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-accent">
                    <Sparkles className="size-3.5 shrink-0" />
                    <span>04 · Stack</span>
                  </span>
                  <h3 className="mt-1.5 text-base sm:text-lg font-bold tracking-tight text-text">
                    Core technologies &amp; daily tools
                  </h3>
                </div>
                <span className="text-xs font-mono text-muted shrink-0">
                  {skills.length} tools
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {skills.map((skill: Skill) => (
                  <span
                    key={skill.id || skill.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs font-mono text-text transition-colors hover:border-accent select-none"
                  >
                    {getSkillIcon(skill.id, skill.name)}
                    <span>{skill.name}</span>
                  </span>
                ))}
              </div>
            </article>
          </div>
        </div>
      )}
    </section>
  );
};
