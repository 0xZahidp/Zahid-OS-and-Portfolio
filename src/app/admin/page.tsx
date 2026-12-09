'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import { usePortfolio } from '@/context/PortfolioContext';
import { AdminSidebar, AdminTab } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { LivePreviewPane } from '@/components/admin/LivePreviewPane';
import { useAdminAuth } from '@/context/AdminAuthContext';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { Loader2 } from 'lucide-react';
import { InboxProvider } from '@/context/InboxContext';

// Lazy-loaded Admin Tabs to keep initial bundle lean
const ProfileTab = dynamic(() => import('@/components/admin/tabs/ProfileTab').then((m) => m.ProfileTab));
const BioTab = dynamic(() => import('@/components/admin/tabs/BioTab').then((m) => m.BioTab));
const GitHubTab = dynamic(() => import('@/components/admin/tabs/GitHubTab').then((m) => m.GitHubTab));
const ExperienceTab = dynamic(() => import('@/components/admin/tabs/ExperienceTab').then((m) => m.ExperienceTab));
const ProjectsTab = dynamic(() => import('@/components/admin/tabs/ProjectsTab').then((m) => m.ProjectsTab));
const SkillsTab = dynamic(() => import('@/components/admin/tabs/SkillsTab').then((m) => m.SkillsTab));
const FactsTab = dynamic(() => import('@/components/admin/tabs/FactsTab').then((m) => m.FactsTab));
const SocialsTab = dynamic(() => import('@/components/admin/tabs/SocialsTab').then((m) => m.SocialsTab));
const PeopleTab = dynamic(() => import('@/components/admin/tabs/PeopleTab').then((m) => m.PeopleTab));
const LibraryTab = dynamic(() => import('@/components/admin/tabs/LibraryTab').then((m) => m.LibraryTab));
const ZahidOsTab = dynamic(() => import('@/components/admin/tabs/ZahidOsTab').then((m) => m.ZahidOsTab));
const SupabaseTab = dynamic(() => import('@/components/admin/tabs/SupabaseTab').then((m) => m.SupabaseTab));
const SettingsTab = dynamic(() => import('@/components/admin/tabs/SettingsTab').then((m) => m.SettingsTab));
const InboxTab = dynamic(() => import('@/components/admin/tabs/InboxTab').then((m) => m.InboxTab));
const BackupsTab = dynamic(() => import('@/components/admin/tabs/BackupsTab').then((m) => m.BackupsTab));
const CareerTab = dynamic(() => import('@/components/admin/tabs/CareerTab').then((m) => m.CareerTab));
const LeadsTab = dynamic(() => import('@/components/admin/tabs/LeadsTab').then((m) => m.LeadsTab));
const ClientsTab = dynamic(() => import('@/components/admin/tabs/ClientsTab').then((m) => m.ClientsTab));
const CalendarTab = dynamic(() => import('@/components/admin/tabs/CalendarTab').then((m) => m.CalendarTab));
const HealthTab = dynamic(() => import('@/components/admin/tabs/HealthTab').then((m) => m.HealthTab));
import { confirmModal } from '@/components/ui/ConfirmDialog';

const TAB_META: Record<AdminTab, { title: string; description: string }> = {
  inbox: {
    title: 'Inbox & Client Communication',
    description: 'Read incoming inquiries, star messages, and compose/dispatch emails via Resend.',
  },
  career: {
    title: 'Career Tracker & Job Pipeline',
    description: 'Confidential tracking for software engineering applications, interview rounds, offers, and proactive follow-ups.',
  },
  leads: {
    title: 'Startup Leads & Outreach Radar',
    description: 'Automated intelligence tracking early hiring posts, seed rounds, verified contacts, and tailored outreach hooks.',
  },
  clients: {
    title: 'Client Projects & Infrastructure Vault',
    description: 'Unified tracker for client projects, domains, registrars, hosting, databases, Git repos, and 2FA-gated encrypted credentials.',
  },
  calendar: {
    title: 'Calendar',
    description: 'Personal and office schedule',
  },
  health: {
    title: 'Personal Health Records & Emergency',
    description: 'Confidential emergency medical card, medications, prescriptions, lab reports, doctor visits, and vitals tracking.',
  },
  profile: {
    title: 'Personal Identity & Hero Roles',
    description: 'Full name, avatar, headline, availability beacon, and company affiliations.',
  },
  bio: {
    title: 'Biography & Narrative Blocks',
    description: 'Multi-paragraph story rendered in the About section of your portfolio.',
  },
  github: {
    title: 'GitHub Sync & Access Token',
    description: 'Configure your GitHub handle, personal token, live stats, and pinned repos.',
  },
  experience: {
    title: 'Career History & Timeline',
    description: 'Professional engineering positions, companies, dates, and achievements.',
  },
  projects: {
    title: 'Featured Portfolio Projects',
    description: 'Showcase web, mobile, SaaS, and open source products you built.',
  },
  skills: {
    title: 'Skills & Tech Stack',
    description: 'Categorized 3D tactile pills across AI, Frameworks, and Tools.',
  },
  facts: {
    title: 'Facts, Location & Languages',
    description: 'Based In clock widget, Remote work setups, and language fluency sliders.',
  },
  socials: {
    title: 'Social Channels & Presence',
    description: 'Connect your GitHub, X/Twitter, LinkedIn, and social platform links.',
  },
  people: {
    title: 'Recommended Creators & Peers',
    description: 'Right sidebar recommendations for creators, mentors, and founders to follow.',
  },
  library: {
    title: 'Library & Curations',
    description: 'Manage curated agent skills, developer bookmarks, focus audio, and voiceovers.',
  },
  os: {
    title: 'Zahid OS • Tools & Cloud Utilities',
    description: 'Modular productivity micro-apps, URL shortener engine, and personal cloud tools.',
  },
  supabase: {
    title: 'Supabase Cloud Integration',
    description: 'Real-time database connection diagnostics, schema migration, and tables.',
  },
  settings: {
    title: 'Settings, Security & Passkeys',
    description: 'Change your password, register Apple Touch ID / YubiKey passkeys, and manage account preferences.',
  },
  security: {
    title: 'Security, Passkeys & Session',
    description: 'Register biometric Passkeys (Apple Touch ID, YubiKey) and manage auth methods.',
  },
  backups: {
    title: 'Backups, Snapshots & Data',
    description: 'Download JSON snapshots, restore previous versions, or reset defaults.',
  },
};

const VALID_ADMIN_TABS: AdminTab[] = [
  'profile',
  'bio',
  'github',
  'experience',
  'projects',
  'skills',
  'facts',
  'socials',
  'people',
  'library',
  'os',
  'career',
  'leads',
  'clients',
  'health',
  'calendar',
  'inbox',
  'supabase',
  'settings',
  'security',
  'backups',
];

const getStoredAdminTab = (): AdminTab => {
  if (typeof window === 'undefined') return 'profile';
  try {
    const params = new URLSearchParams(window.location.search);
    const searchTab = params.get('tab') as AdminTab | null;
    if (searchTab && VALID_ADMIN_TABS.includes(searchTab)) return searchTab;

    const hashTab = window.location.hash.replace('#', '') as AdminTab | null;
    if (hashTab && VALID_ADMIN_TABS.includes(hashTab)) return hashTab;

    const stored = localStorage.getItem('folioframe_admin_tab') as AdminTab | null;
    if (stored && VALID_ADMIN_TABS.includes(stored)) return stored;
  } catch {}
  return 'profile';
};

function AdminDashboardInner() {
  const { user, isLocalBypass, isLoading, mfaLevel, bypassLocalAuth } = useAdminAuth();
  const {
    isDirty,
    isSaving,
    errorMessage,
    saveContent,
    resetToDefault,
    exportJson,
  } = usePortfolio();

  const [activeTab, setActiveTabState] = useState<AdminTab>(getStoredAdminTab);
  const [showPreview, setShowPreview] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [supabaseReady, setSupabaseReady] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showLoadingFallback, setShowLoadingFallback] = useState<boolean>(false);

  const setActiveTab = useCallback((tab: AdminTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('folioframe_admin_tab', tab);
        const url = new URL(window.location.href);
        if (url.searchParams.get('tab') !== tab) {
          url.searchParams.set('tab', tab);
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      } catch {}
    }
  }, []);

  // Sync active tab on mount and listen to browser navigation (back/forward)
  useEffect(() => {
    const initial = getStoredAdminTab();
    setActiveTabState(initial);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.get('tab') !== initial) {
          url.searchParams.set('tab', initial);
          window.history.replaceState(null, '', url.pathname + url.search + url.hash);
        }
      } catch {}
    }

    const handlePopState = () => {
      const popped = getStoredAdminTab();
      setActiveTabState(popped);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!isLoading) {
      setShowLoadingFallback(false);
      return;
    }
    const timer = setTimeout(() => {
      setShowLoadingFallback(true);
    }, 250);
    return () => clearTimeout(timer);
  }, [isLoading]);

  // Check Supabase status
  const checkSupabase = async () => {
    try {
      const res = await fetch('/api/supabase-status');
      const data = await res.json();
      setSupabaseReady(data.isReady || false);
    } catch {
      setSupabaseReady(false);
    }
  };

  useEffect(() => {
    checkSupabase();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const handleSave = useCallback(async () => {
    const res = await saveContent();
    if (res.success) {
      if (res.deletionsSkipped) {
        showToast('Saved, but removals were not applied. Reload and try again');
      } else {
        showToast('✓ All changes saved successfully to disk and Supabase!');
      }
      checkSupabase();
    } else {
      if (res.conflict) {
        showToast('✕ This data changed elsewhere, reload before saving');
      } else {
        showToast(`✕ Failed to save: ${res.error || errorMessage || 'Check server logs or console.'}`);
      }
    }
  }, [saveContent, errorMessage]);

  const handleReset = async () => {
    const ok = await confirmModal({
      title: 'Reset Portfolio Data',
      message: 'Are you sure you want to reset all data to default template? Any unsaved edits will be discarded.',
      confirmText: 'Reset to Default',
      type: 'warning',
    });
    if (ok) {
      resetToDefault();
      showToast('✓ Reset to default template.');
    }
  };

  // Keyboard shortcut Ctrl+S or Cmd+S
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'calendar' && (e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, handleSave]);

  const currentMeta = TAB_META[activeTab] || {
    title: 'Settings',
    description: 'Manage your portfolio content.',
  };

  const renderActiveTabContent = () => {
    switch (activeTab) {
      case 'inbox':
        return <InboxTab />;
      case 'profile':
        return <ProfileTab />;
      case 'bio':
        return <BioTab />;
      case 'github':
        return <GitHubTab />;
      case 'experience':
        return <ExperienceTab />;
      case 'projects':
        return <ProjectsTab />;
      case 'skills':
        return <SkillsTab />;
      case 'facts':
        return <FactsTab />;
      case 'socials':
        return <SocialsTab />;
      case 'people':
        return <PeopleTab />;
      case 'library':
        return <LibraryTab />;
      case 'os':
        return <ZahidOsTab />;
      case 'career':
        return <CareerTab />;
      case 'leads':
        return <LeadsTab />;
      case 'clients':
        return <ClientsTab />;
      case 'health':
        return <HealthTab />;
      case 'calendar':
        return <CalendarTab key={user?.id} />;
      case 'supabase':
        return <SupabaseTab />;
      case 'settings':
      case 'security':
        return <SettingsTab />;
      case 'backups':
        return <BackupsTab />;
      default:
        return <ProfileTab />;
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div
        suppressHydrationWarning
        className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 px-4 select-none"
      >
        <div
          suppressHydrationWarning
          className="size-11 rounded-2xl bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 grid place-items-center"
        >
          <Loader2 className="size-5.5 animate-spin" />
        </div>
        <p className="text-xs font-semibold text-ink-3">Verifying authentication session...</p>

        {showLoadingFallback && (
          <div className="flex flex-col items-center gap-2 mt-2 animate-fade-in text-center">
            <p className="text-[11px] text-ink-4">Session check taking longer than expected?</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  window.location.reload();
                }}
                className="px-3 py-1.5 rounded-xl border border-line hover:bg-surface-2 text-xs font-semibold text-ink-2 cursor-pointer transition-colors"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={bypassLocalAuth}
                className="px-3 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold cursor-pointer transition-colors shadow-xs"
              >
                Continue to Admin
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Gated login if not authenticated and not in local bypass
  if (!user && !isLocalBypass) {
    return <AdminLogin />;
  }

  // Route protection: If MFA is enabled (nextLevel === 'aal2'), require AAL2 before allowing access to admin pages
  if (user && !isLocalBypass && mfaLevel?.nextLevel === 'aal2' && mfaLevel?.currentLevel !== 'aal2') {
    if (typeof window !== 'undefined') {
      window.location.href = '/admin/mfa';
    }
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 select-none">
        <div className="size-11 rounded-2xl bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 grid place-items-center">
          <Loader2 className="size-5.5 animate-spin" />
        </div>
        <p className="text-xs font-semibold text-ink-3">Two-factor authentication required. Redirecting...</p>
      </div>
    );
  }

  return (
    <div suppressHydrationWarning className="min-h-screen bg-surface flex flex-col font-sans">
      {/* 2-Column Layout: Sidebar + Main Workspace */}
      <div className="flex flex-1 min-h-screen">
        {/* Left Vertical Navigation Sidebar & Mobile Drawer */}
        <AdminSidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          supabaseReady={supabaseReady}
          onSave={handleSave}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        {/* Right Main Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Sticky Header */}
          <AdminHeader
            activeTab={activeTab}
            tabTitle={currentMeta.title}
            tabDescription={currentMeta.description}
            isDirty={isDirty}
            isSaving={isSaving}
            showPreview={showPreview}
            onTogglePreview={() => setShowPreview(!showPreview)}
            onSave={handleSave}
            onReset={handleReset}
            onExport={exportJson}
            onToggleMobileMenu={() => setIsMobileMenuOpen((open) => !open)}
          />

          {/* Body: Editor Workspace + Optional Live Preview Pane */}
          <div className="flex-1 flex">
            {/* Form Editor Column */}
            <main
              className={`flex-1 overflow-y-auto w-full min-w-0 ${
                activeTab === 'career' || activeTab === 'leads' || activeTab === 'health' || activeTab === 'inbox' || activeTab === 'calendar'
                  ? 'p-0 max-w-none'
                  : 'p-3.5 sm:p-6 lg:p-8 max-w-5xl mx-auto'
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.15 }}
                >
                  {renderActiveTabContent()}
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Optional Side-by-Side Live Preview Pane */}
            {showPreview && activeTab !== 'calendar' && (
              <LivePreviewPane onClose={() => setShowPreview(false)} />
            )}
          </div>
        </div>
      </div>

      {/* Floating Save Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 backdrop-blur-md ${
              toastMessage.startsWith('✕')
                ? 'bg-rose-500/90 text-white border-rose-600 shadow-rose-500/20'
                : toastMessage.includes('removals were not applied')
                  ? 'bg-amber-600/90 text-white border-amber-700 shadow-amber-500/20'
                  : 'bg-emerald-600/90 text-white border-emerald-700 shadow-emerald-500/20'
            }`}
          >
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <InboxProvider>
      <AdminDashboardInner />
    </InboxProvider>
  );
}
