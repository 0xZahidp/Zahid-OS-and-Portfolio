'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ArrowUpRight, Star, Layers, Sparkles } from 'lucide-react';
import { Project } from '@/types/profile';
import { GitHubIcon } from '@/components/ui/Icons';
import type { ProjectMediaKind } from './ProjectsSection';
import { isValidHttpUrl } from './ProjectsSection';

interface ProjectDetailModalProps {
  project: Project | null;
  mediaKind?: ProjectMediaKind;
  onClose: () => void;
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

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  project,
  mediaKind = 'unknown',
  onClose,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [project?.id, project?.image_url]);

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [project, onClose]);

  const badgeText =
    project?.highlightBadge ||
    ((project as unknown as Record<string, unknown> | null)?.highlight_badge as string | undefined);
  const imageUrl = project?.image_url?.trim() || '';
  const hasImage = Boolean(imageUrl) && !imgError && mediaKind !== 'error';
  const isScreenshot = hasImage && mediaKind === 'screenshot';

  return (
    <AnimatePresence>
      {project && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xl rounded-3xl border border-line bg-surface text-text shadow-2xl overflow-hidden my-auto"
          >
            {/* Header Strip */}
            <div className="relative p-5 sm:p-6 border-b border-line bg-surface-2/40 overflow-hidden">
              <div
                className="absolute inset-0 opacity-35 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:14px_14px] pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute -right-10 -top-10 size-40 rounded-full bg-accent/15 blur-3xl pointer-events-none"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={onClose}
                aria-label="Close project details"
                className="absolute top-4 right-4 z-20 size-10 rounded-xl border border-line bg-surface text-muted hover:text-text hover:bg-surface-2 grid place-items-center transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>

              <div className="relative z-10 flex items-start gap-3.5 pr-12">
                {!isScreenshot && (
                  hasImage ? (
                    <div className="relative size-12 rounded-xl overflow-hidden flex items-center justify-center shrink-0 border border-line bg-surface-2">
                      <Image
                        src={imageUrl}
                        alt={project.title}
                        fill
                        sizes="48px"
                        className="object-contain p-1.5"
                        unoptimized
                        onError={() => setImgError(true)}
                      />
                    </div>
                  ) : (
                    <div className="size-12 rounded-xl bg-surface-2 border border-line grid place-items-center text-text font-bold text-sm shrink-0">
                      {getInitials(project.title)}
                    </div>
                  )
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="project-modal-title"
                      className="text-lg sm:text-xl font-bold tracking-tight text-text break-words"
                    >
                      {project.title}
                    </h2>
                    {badgeText && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 border border-accent/25 px-2.5 py-0.5 text-[11px] font-medium text-accent">
                        <Sparkles className="size-3 shrink-0" />
                        <span>{badgeText}</span>
                      </span>
                    )}
                  </div>

                  {project.stars !== undefined && project.stars > 0 && (
                    <div className="mt-1 inline-flex items-center gap-1 text-xs font-mono text-muted">
                      <Star className="size-3.5 fill-accent text-accent" />
                      <span className="tabular-nums">{project.stars} stars on GitHub</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5">
              {isScreenshot && (
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-line bg-surface-2">
                  <Image
                    src={imageUrl}
                    alt={`${project.title} screenshot`}
                    fill
                    sizes="(max-width: 640px) 92vw, 560px"
                    className="object-cover object-top"
                    unoptimized
                    onError={() => setImgError(true)}
                  />
                </div>
              )}

              <p className="text-sm leading-relaxed text-muted whitespace-pre-line break-words">
                {project.description}
              </p>

              {/* Stack & Tags */}
              {project.tags && project.tags.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <Layers className="size-3.5 text-accent" />
                    <span>Stack &amp; Focus</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {project.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-surface-2 border border-line px-2.5 py-1 text-xs font-mono text-text"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-3 flex flex-wrap items-center gap-2.5 border-t border-line">
                {isValidHttpUrl(project.project_url) && (
                  <a
                    href={project.project_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-11 rounded-xl bg-[#A43F1B] hover:bg-[#8A3314] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-all"
                  >
                    <span>Visit Live Product</span>
                    <ArrowUpRight className="size-4" />
                  </a>
                )}

                {isValidHttpUrl(project.repository_url) && (
                  <a
                    href={project.repository_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 min-h-11 rounded-xl border border-line bg-surface-2 hover:border-accent/50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-text transition-colors"
                  >
                    <GitHubIcon className="size-4" />
                    <span>View Source</span>
                    <ArrowUpRight className="size-3.5 text-muted" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="ml-auto min-h-11 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-muted hover:text-text hover:bg-surface-2 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
