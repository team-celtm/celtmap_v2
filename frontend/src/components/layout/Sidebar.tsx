import { useAuth } from '../../context/AuthContext';
import React from 'react';
import { useNavigation } from '../../context/NavigationContext';
import { TabType } from '../../types';
import CeltmLogo from '../CeltmLogo';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export interface NavItem {
  id: TabType;
  num: string;
  label: string;
  icon: string;
}

export const RESTORED_PRIMARY_NAV: NavItem[] = [
  { id: 'evidence-intake', num: '01', label: 'Evidence intake', icon: 'upload_file' },
  { id: 'career-fit', num: '02', label: 'Career fit', icon: 'track_changes' },
  { id: 'assessment', num: '03', label: 'Assessment', icon: 'quiz' },
  { id: 'capability-reading', num: '04', label: 'Capability reading', icon: 'analytics' },
  { id: 'roadmap', num: '05', label: 'Roadmap', icon: 'alt_route' },
  { id: 'skills-passport', num: '06', label: 'Skills Passport', icon: 'badge' },
  { id: 'opportunities', num: '07', label: 'Opportunities', icon: 'work' },
  { id: 'freshness', num: '08', label: 'Freshness', icon: 'hourglass_top' },
  { id: 'weekly-briefing', num: '09', label: 'Weekly briefing', icon: 'newspaper' },
  { id: 'practice', num: '10', label: 'Practice', icon: 'terminal' },
];

export const Sidebar: React.FC = () => {
  const { logout } = useAuth();
  const {
    activeTab,
    setActiveTab,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
    toggleMobileMenu,
    navigateToLanding,
    userAvatar,
  } = useNavigation();

  // Close mobile drawer on Esc
  useEscapeKey(() => setIsMobileMenuOpen(false), isMobileMenuOpen);

  const isHomeActive = activeTab === 'dashboard';

  return (
    <>
      {/* Desktop Floating Liquid Glass Sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className="hidden lg:flex fixed left-3.5 top-3.5 bottom-3.5 w-[66px] z-50 flex-col items-center justify-between py-4 rounded-[34px] liquid-glass-sidebar overflow-visible select-none"
      >
        {/* Top: Brand Sparkle / Logo */}
        <div className="flex flex-col items-center w-full shrink-0">
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={() => setActiveTab('dashboard')}
              className="w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer transition-all duration-200 hover:bg-white/40 dark:hover:bg-white/10"
              title="CELTM Dashboard (Home)"
              aria-label="CELTM Dashboard (Home)"
            >
              <CeltmLogo compact className="h-7 w-7 transition-transform duration-200 group-hover:scale-110" imageClassName="h-6 w-auto" />
            </button>

            {/* Floating frosted liquid-glass pill (matching user uploaded reference) */}
            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  CELTM Platform
                </span>
              </div>
            </div>
          </div>

          <div className="w-6 h-[1px] bg-slate-400/20 dark:bg-white/10 my-2 shrink-0" />
        </div>

        {/* Center: Navigation Stack (Home + 10 Primary Items) */}
        <div className="flex-1 flex flex-col items-center justify-center w-full gap-1 my-1">
          {/* Dashboard / Home */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={() => setActiveTab('dashboard')}
              aria-label="Dashboard Overview"
              className={`relative w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer liquid-glass-icon-btn ${
                isHomeActive
                  ? 'liquid-glass-active-tile text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/10'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] liquid-glass-icon ${
                  isHomeActive
                    ? 'scale-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.7)] text-white'
                    : ''
                }`}
              >
                space_dashboard
              </span>
            </button>

            {/* Floating frosted liquid-glass pill */}
            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  Dashboard Overview
                </span>
              </div>
            </div>
          </div>

          {/* 10 Restored Primary Nav Items */}
          {RESTORED_PRIMARY_NAV.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <div key={item.id} className="relative group flex items-center justify-center w-full">
                <button
                  onClick={() => setActiveTab(item.id)}
                  aria-label={`${item.num}. ${item.label}`}
                  className={`relative w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer liquid-glass-icon-btn ${
                    isActive
                      ? 'liquid-glass-active-tile text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/10'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[20px] liquid-glass-icon ${
                      isActive
                        ? 'scale-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.7)] text-white'
                        : ''
                    }`}
                  >
                    {item.icon}
                  </span>
                </button>

                {/* Floating frosted liquid-glass pill */}
                <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
                  <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
                  <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                    <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                      {item.label}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom: Settings, Exit, and Profile Avatar */}
        <div className="flex flex-col items-center w-full shrink-0 gap-1">
          <div className="w-6 h-[1px] bg-slate-400/20 dark:bg-white/10 my-1 shrink-0" />

          {/* Settings */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={() => setActiveTab('settings')}
              aria-label="Settings & Accounts"
              className={`relative w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer liquid-glass-icon-btn ${
                activeTab === 'settings'
                  ? 'liquid-glass-active-tile text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-white hover:bg-white/40 dark:hover:bg-white/10'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] liquid-glass-icon ${
                  activeTab === 'settings'
                    ? 'scale-105 drop-shadow-[0_0_8px_rgba(255,255,255,0.7)] text-white'
                    : ''
                }`}
              >
                settings
              </span>
            </button>

            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  Settings
                </span>
              </div>
            </div>
          </div>

          {/* Exit to Landing */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={() => navigateToLanding()}
              aria-label="Exit Platform"
              className="relative w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer liquid-glass-icon-btn text-slate-600 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-500/10"
            >
              <span className="material-symbols-outlined text-[20px] liquid-glass-icon">
                logout
              </span>
            </button>

            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  Exit Platform
                </span>
              </div>
            </div>
          </div>

          {/* User Profile Avatar Thumbnail */}
          <div className="relative group flex items-center justify-center shrink-0 mt-1">
            <button
              onClick={() => setActiveTab('skills-passport')}
              aria-label="View Skills Passport Profile"
              className="w-9 h-9 rounded-full ring-2 ring-purple-500/30 hover:ring-purple-500/70 overflow-hidden cursor-pointer transition-all duration-200 hover:scale-105 shadow-xs"
            >
              <img
                src={userAvatar || '/avatars/avatar-1.png'}
                alt="Profile Avatar"
                className="w-full h-full object-cover"
              />
            </button>

            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  Skills Passport
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* MOBILE / TABLET BOTTOM NAVIGATION BAR (Compact 4 Key Items) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-surface-container-lowest/95 dark:bg-[#0c0c0e]/95 backdrop-blur-xl border-t border-outline-variant/30 dark:border-white/10 z-30 flex items-center justify-around px-2 shadow-lg">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center p-1.5 rounded-xl transition-colors cursor-pointer ${
            isHomeActive ? 'text-primary font-bold' : 'text-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">space_dashboard</span>
          <span className="text-[10px] tracking-tight">Home</span>
        </button>

        <button
          onClick={() => setActiveTab('roadmap')}
          className={`flex flex-col items-center justify-center p-1.5 rounded-xl transition-colors cursor-pointer ${
            activeTab === 'roadmap' ? 'text-primary font-bold' : 'text-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">alt_route</span>
          <span className="text-[10px] tracking-tight">Roadmap</span>
        </button>

        <button
          onClick={() => setActiveTab('assessment')}
          className={`flex flex-col items-center justify-center p-1.5 rounded-xl transition-colors cursor-pointer ${
            activeTab === 'assessment' || activeTab === 'assessments' ? 'text-primary font-bold' : 'text-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">quiz</span>
          <span className="text-[10px] tracking-tight">Assessment</span>
        </button>

        <button
          onClick={toggleMobileMenu}
          className={`flex flex-col items-center justify-center p-1.5 rounded-xl transition-colors cursor-pointer ${
            isMobileMenuOpen ? 'text-primary font-bold' : 'text-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-[22px]">menu_open</span>
          <span className="text-[10px] tracking-tight font-medium">All Sections</span>
        </button>
      </nav>

      {/* MOBILE FULL NAVIGATION DRAWER (Reaches All 10 Restored Sections Clearly) */}
      {isMobileMenuOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMobileMenuOpen(false);
          }}
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end animate-fadeIn"
        >
          <div className="w-[85%] max-w-sm h-full bg-surface-container-lowest dark:bg-[#111114] border-l border-outline-variant/30 p-5 flex flex-col shadow-2xl overflow-y-auto">
            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant/30">
              <div className="flex items-center gap-2">
                <CeltmLogo compact className="h-6 w-auto" />
                <span className="font-display font-bold text-sm tracking-tight text-on-surface">
                  All 10 Sections
                </span>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Dashboard Home link in drawer */}
            <div className="py-2 border-b border-outline-variant/20">
              <button
                onClick={() => {
                  setActiveTab('dashboard');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-colors cursor-pointer ${
                  isHomeActive
                    ? 'bg-primary/15 text-primary font-bold'
                    : 'hover:bg-surface-container text-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">space_dashboard</span>
                <span className="text-xs font-semibold">Dashboard Overview</span>
              </button>
            </div>

            {/* All 10 Restored Navigation Sections */}
            <div className="flex-1 py-3 space-y-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-on-surface-variant px-3 block mb-1">
                Full Curriculum & Modules
              </span>
              {RESTORED_PRIMARY_NAV.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-xl text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-r from-[#7c3aed] to-[#9333ea] text-white font-bold shadow-md'
                        : 'hover:bg-surface-container text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                      <span className="text-xs font-medium">{item.label}</span>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-md ${
                        isActive ? 'bg-white/20 text-white' : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      {item.num}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Drawer Footer Utilities */}
            <div className="pt-3 border-t border-outline-variant/30 flex flex-col gap-2">
              <button
                onClick={() => {
                  setActiveTab('settings');
                  setIsMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-surface-container text-on-surface text-left text-xs font-medium cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">settings</span>
                <span>Settings & Account</span>
              </button>

              <button
                onClick={() => {
                  navigateToLanding();
                  setIsMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-red-500/10 text-red-500 text-left text-xs font-medium cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">logout</span>
                <span>Exit Platform</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
