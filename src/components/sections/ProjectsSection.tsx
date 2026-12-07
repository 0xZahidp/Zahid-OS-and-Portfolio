'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Layers, ArrowUpRight, Star } from 'lucide-react';
import { Project } from '@/types/profile';
import { usePortfolio } from '@/context/PortfolioContext';
import { GitHubIcon } from '@/components/ui/Icons';
import { cn } from '@/lib/utils';
import { ProjectDetailModal } from './ProjectDetailModal';

export type ProjectMediaKind = 'unknown' | 'screenshot' | 'portrait' | 'logo' | 'error';

export function isValidHttpUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed);
}

function getDisplayHost(url?: string | null): string {
  if (!isValidHttpUrl(url)) return 'preview';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'preview';
  }
}

function getFirstSentence(text?: string | null): string {
  const clean = (text || '').trim();
  if (!clean) return '';
  const match = clean.match(/^.*?[.!?](?:\s|$)/);
  return match ? match[0].trim() : clean;
}

function getInitials(title: string): string {
  return (
    title
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'P'
  );
}

interface ProjectCardProps {
  project: Project;
  isFirst: boolean;
  mediaKind: ProjectMediaKind;
  onMediaResolved: (id: string, kind: ProjectMediaKind) => void;
  onSelect: (project: Project) => void;
}

const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  isFirst,
  mediaKind,
  onMediaResolved,
  onSelect,
}) => {
  const badgeText =
    project.highlightBadge ||
    ((project as unknown as Record<string, unknown>).highlight_badge as string | undefined);
  const imageUrl = project.image_url?.trim() || '';
  const hasImage = Boolean(imageUrl) && mediaKind !== 'error';
  const isScreenshot = hasImage && mediaKind === 'screenshot';
  const isPortrait = hasImage && mediaKind === 'portrait';
  const isFeaturedVisual = isFirst && (isScreenshot || isPortrait);
  const keyId = project.id || project.title;

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const ratio = img.naturalWidth / img.naturalHeight;
      if (ratio >= 1.35) {
        onMediaResolved(keyId, 'screenshot');
      } else if (ratio <= 0.78) {
        onMediaResolved(keyId, 'portrait');
      } else {
        onMediaResolved(keyId, 'logo');
      }
    } else {
      onMediaResolved(keyId, 'logo');
    }
  };

  const handleImageError = () => {
    onMediaResolved(keyId, 'error');
  };

  if (isFeaturedVisual) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(project)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(project);
          }
        }}
        className="group md:col-span-2 lg:col-span-3 rounded-2xl border border-line border-t-2 border-t-accent bg-surface p-4 sm:p-6 transition-all duration-200 hover:border-accent/60 hover:-translate-y-0.5 shadow-2xs hover:shadow-md cursor-pointer text-left"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-5 lg:gap-7 items-center">
          {/* Featured Preview: Thin Safari Browser Frame (Web) or Portrait Crop (Mobile) */}
          {isPortrait ? (
            <div className="relative flex items-center justify-center rounded-xl border border-line bg-surface-2/70 p-4 overflow-hidden">
              <div className="relative aspect-[9/16] w-full max-w-[200px] overflow-hidden rounded-[22px] border-2 border-line-strong bg-surface shadow-md">
                <Image
                  src={imageUrl}
                  alt={`${project.title} mobile screen preview`}
                  fill
                  priority
                  sizes="200px"
                  className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                  unoptimized
                  onError={handleImageError}
                />
              </div>
              <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#193C34]/95 border border-white/15 px-2.5 py-1 text-[11px] font-mono font-semibold text-[#FFFDF8] shadow-xs">
                <span className="size-1.5 rounded-full bg-[#F4C08A]" aria-hidden="true" />
                <span>Featured</span>
              </span>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-line bg-surface-2 shadow-xs">
              {/* Thin Safari-inspired Browser Chrome */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-line bg-surface-2/90">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="size-2 rounded-full bg-line-strong" />
                  <span className="size-2 rounded-full bg-line-strong" />
                  <span className="size-2 rounded-full bg-line-strong" />
                </div>
                <span className="rounded-md bg-surface px-2.5 py-0.5 text-[10px] font-mono text-muted border border-line truncate max-w-[65%]">
                  {getDisplayHost(project.project_url)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#193C34] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#FFFDF8] shrink-0">
                  Featured
                </span>
              </div>

              <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface">
                <Image
                  src={imageUrl}
                  alt={`${project.title} web preview`}
                  fill
                  priority
                  sizes="(max-width: 1023px) 100vw, 60vw"
                  className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                  unoptimized
                  onError={handleImageError}
                />
              </div>
            </div>
          )}

          {/* Featured Details */}
          <div className="min-w-0 flex flex-col justify-between h-full">
            <div>
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {badgeText && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 border border-accent/25 px-2.5 py-0.5 text-[11px] font-medium text-accent max-w-full">
                      <span aria-hidden="true">↗</span>
                      <span className="truncate">{badgeText}</span>
                    </span>
                  )}
                </div>
                <div
                  className="size-9 rounded-xl border border-line bg-surface-2 grid place-items-center text-muted group-hover:text-accent group-hover:border-accent/40 transition-colors shrink-0"
                  aria-hidden="true"
                >
                  <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-text group-hover:text-accent transition-colors break-words">
                {project.title}
              </h3>
              <p className="mt-2.5 text-sm sm:text-[15px] text-muted leading-relaxed break-words">
                {getFirstSentence(project.description)}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-line/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {project.tags?.slice(0, 5).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-surface-2 border border-line px-2.5 py-1 text-[11px] font-mono text-muted select-none"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-2.5 text-xs font-mono text-muted shrink-0">
                {project.stars !== undefined && project.stars > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Star className="size-3.5 fill-accent text-accent" />
                    <span className="tabular-nums">{project.stars}</span>
                  </span>
                )}
                {isValidHttpUrl(project.repository_url) && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.open(project.repository_url, '_blank', 'noopener,noreferrer');
                    }}
                    aria-label={`Open ${project.title} GitHub repository`}
                    className="text-muted hover:text-text transition-colors p-2 rounded-lg hover:bg-surface-2 cursor-pointer"
                    title="GitHub repo"
                  >
                    <GitHubIcon className="size-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(project)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(project);
        }
      }}
      className={cn(
        'group h-full rounded-2xl border border-line bg-surface p-5 sm:p-6 transition-all duration-200 hover:border-accent/60 hover:-translate-y-0.5 shadow-2xs hover:shadow-sm flex flex-col justify-between cursor-pointer text-left',
        isFirst && 'border-t-2 border-t-accent'
      )}
    >
      <div className="min-w-0">
        {/* Screenshot preview banner when a real landscape screenshot is available */}
        {isScreenshot && (
          <div className="relative mb-4 aspect-[16/10] w-full overflow-hidden rounded-xl border border-line bg-surface-2">
            <Image
              src={imageUrl}
              alt={`${project.title} screenshot`}
              fill
              loading="lazy"
              sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw"
              className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
              unoptimized
              onError={handleImageError}
            />
          </div>
        )}

        {/* Top Bar: Logo/Monogram (when not a wide screenshot) + Badge + Open Arrow */}
        <div className="flex items-start justify-between gap-3 mb-3.5">
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            {!isScreenshot && (
              hasImage ? (
                <div className="relative size-11 rounded-xl overflow-hidden flex items-center justify-center shrink-0 border border-line bg-surface-2">
                  <Image
                    src={imageUrl}
                    alt={project.title}
                    fill
                    sizes="44px"
                    className="object-contain p-1.5"
                    unoptimized
                    onLoad={handleImageLoad}
                    onError={handleImageError}
                  />
                </div>
              ) : (
                <div className="size-11 rounded-xl bg-surface-2 border border-line grid place-items-center text-text font-bold text-sm shrink-0">
                  {getInitials(project.title)}
                </div>
              )
            )}

            {badgeText && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 border border-accent/25 px-2.5 py-0.5 text-[11px] font-medium text-accent max-w-full">
                <span aria-hidden="true">↗</span>
                <span className="truncate">{badgeText}</span>
              </span>
            )}
          </div>

          <div
            className="size-8 rounded-lg border border-line bg-surface-2 grid place-items-center text-muted group-hover:text-accent group-hover:border-accent/40 transition-colors shrink-0"
            aria-hidden="true"
          >
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </div>
        </div>

        {/* Title & Description */}
        <h3 className="text-base sm:text-lg font-bold tracking-tight text-text group-hover:text-accent transition-colors break-words line-clamp-2">
          {project.title}
        </h3>
        <p className="mt-1.5 text-sm text-muted leading-relaxed line-clamp-3 break-words">
          {project.description}
        </p>
      </div>

      {/* Footer: Tags & Repo Link */}
      <div className="mt-5 pt-4 border-t border-line/60 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {project.tags?.slice(0, 4).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-surface-2 border border-line px-2 py-0.5 text-[11px] font-mono text-muted select-none max-w-full truncate"
            >
              {tag}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-muted shrink-0">
          {project.stars !== undefined && project.stars > 0 && (
            <span className="inline-flex items-center gap-1">
              <Star className="size-3 fill-accent text-accent" />
              <span className="tabular-nums">{project.stars}</span>
            </span>
          )}
          {isValidHttpUrl(project.repository_url) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.open(project.repository_url, '_blank', 'noopener,noreferrer');
              }}
              aria-label={`Open ${project.title} GitHub repository`}
              className="text-muted hover:text-text transition-colors p-1.5 rounded-lg hover:bg-surface-2 cursor-pointer"
              title="GitHub repo"
            >
              <GitHubIcon className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ProjectsSection: React.FC = () => {
  const { content, isLoading } = usePortfolio();
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [mediaKinds, setMediaKinds] = useState<Record<string, ProjectMediaKind>>({});
  const projectsData = content.projects || [];

  const handleMediaResolved = (id: string, kind: ProjectMediaKind) => {
    setMediaKinds((prev) => (prev[id] === kind ? prev : { ...prev, [id]: kind }));
  };

  const selectedKey = selectedProject ? selectedProject.id || selectedProject.title : '';

  return (
    <section id="work" aria-labelledby="work-heading" className="scroll-mt-20">
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Layers className="size-5 text-accent shrink-0" />
          <h2
            id="work-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-text"
          >
            Selected Work
          </h2>
        </div>
        <span className="text-xs font-mono text-muted">
          {projectsData.length} projects shipped
        </span>
      </div>

      {isLoading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 animate-pulse"
          aria-hidden="true"
        >
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl border border-line bg-surface p-5 space-y-3" />
          ))}
        </div>
      ) : projectsData.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center">
          <Layers className="size-6 text-muted mx-auto mb-2" />
          <p className="text-sm font-medium text-text">Projects coming soon.</p>
        </div>
      ) : (
        /* Phone: 1 col | Tablet (md): 2 cols | Large desktop (lg): 3 cols — preserves exact data order */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {projectsData.map((project, idx) => {
            const keyId = project.id || project.title;
            return (
              <ProjectCard
                key={keyId}
                project={project}
                isFirst={idx === 0}
                mediaKind={mediaKinds[keyId] || 'unknown'}
                onMediaResolved={handleMediaResolved}
                onSelect={setSelectedProject}
              />
            );
          })}
        </div>
      )}

      {/* Interactive Case Study Modal */}
      <ProjectDetailModal
        project={selectedProject}
        mediaKind={selectedKey ? mediaKinds[selectedKey] || 'unknown' : 'unknown'}
        onClose={() => setSelectedProject(null)}
      />
    </section>
  );
};
