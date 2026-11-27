import { useAuth } from '../../context/AuthContext';
import React from 'react';
import { useNavigation, InstitutionTab } from '../../context/NavigationContext';
import { useStaff } from '../../context/StaffContext';
import CeltmLogo from '../CeltmLogo';

interface NavItem {
  id: InstitutionTab;
  label: string;
  icon: string;
  badge?: number | string;
  badgeColor?: string;
  adminOnly?: boolean;
}

export const InstitutionSidebar: React.FC = () => {
  const { logout } = useAuth();
  const {
    institutionTab,
    setInstitutionTab,
    navigateToLanding,
    isMobileMenuOpen,
    setIsMobileMenuOpen,
  } = useNavigation();

  const { staffUser, submissions, assessments, recommendations } = useStaff();

  const pendingSubmissionsCount = submissions.filter((s) => s.gradingStatus === 'pending').length;
  const liveAssessmentsCount = assessments.filter((a) => a.status === 'live').length;
  const pendingRecsCount = recommendations.filter((r) => r.status === 'pending').length;

  const NAV_ITEMS: NavItem[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: 'dashboard',
    },
    {
      id: 'students',
      label: 'Students',
      icon: 'school',
    },
    {
      id: 'classes',
      label: 'Classes',
      icon: 'groups',
    },
    {
      id: 'assignments',
      label: 'Assignments',
      icon: 'assignment',
      badge: pendingSubmissionsCount > 0 ? pendingSubmissionsCount : undefined,
      badgeColor: 'bg-amber-500 text-white',
    },
    {
      id: 'assessments',
      label: 'Assessments',
      icon: 'quiz',
      badge: liveAssessmentsCount > 0 ? 'Live' : undefined,
      badgeColor: 'bg-rose-500 text-white animate-pulse',
    },
    {
      id: 'learning-materials',
      label: 'Learning Materials',
      icon: 'auto_stories',
      badge: pendingRecsCount > 0 ? pendingRecsCount : undefined,
      badgeColor: 'bg-purple-500 text-white',
    },
    {
      id: 'question-bank',
      label: 'Question Bank',
      icon: 'fact_check',
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: 'bar_chart',
    },
  ];

  const ADMIN_ITEMS: NavItem[] = [
    {
      id: 'admin-settings',
      label: 'Staff & Settings',
      icon: 'admin_panel_settings',
      adminOnly: true,
    },
  ];

  const renderDesktopNavButton = (item: NavItem) => {
    const isActive = institutionTab === item.id;

    return (
      <div key={item.id} className="relative group flex items-center justify-center w-full my-0.5">
        <button
          onClick={() => setInstitutionTab(item.id)}
          aria-label={item.label}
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

          {/* Badge dot / counter indicator on icon */}
          {item.badge != null && (
            <span
              className={`absolute -top-1 -right-1 text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                item.badgeColor || 'bg-purple-600 text-white'
              } shadow-xs pointer-events-none`}
            >
              {item.badge}
            </span>
          )}
        </button>

        {/* Floating frosted liquid-glass pill emerging beside icon */}
        <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
          <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center gap-2">
            <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
              {item.label}
            </span>
            {item.badge != null && (
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                {item.badge}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderMobileNavButton = (item: NavItem) => {
    const isActive = institutionTab === item.id;

    return (
      <button
        key={item.id}
        onClick={() => {
          setInstitutionTab(item.id);
          setIsMobileMenuOpen(false);
        }}
        className={`w-full flex items-center justify-between p-3 rounded-xl text-left transition-colors cursor-pointer ${
          isActive
            ? 'bg-purple-600 text-white font-bold shadow-md shadow-purple-600/25'
            : 'hover:bg-surface-container text-on-surface'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
          <span className="text-xs font-medium truncate">{item.label}</span>
        </div>
        {item.badge != null && (
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase tracking-wider shrink-0 ${
              item.badgeColor || 'bg-purple-100 text-purple-700'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      {/* DESKTOP FLOATING LIQUID GLASS SIDEBAR (lg+) */}
      <aside
        aria-label="Institution navigation"
        className="hidden lg:flex fixed left-3.5 top-3.5 bottom-3.5 w-[66px] z-50 flex-col items-center justify-between py-4 rounded-[34px] liquid-glass-sidebar overflow-visible select-none"
      >
        {/* Top: Brand Sparkle / Logo */}
        <div className="flex flex-col items-center w-full shrink-0">
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={() => setInstitutionTab('overview')}
              className="w-10 h-10 rounded-2xl flex items-center justify-center cursor-pointer transition-all duration-200 hover:bg-white/40 dark:hover:bg-white/10"
              title="CELTM Staff Portal"
              aria-label="CELTM Staff Portal"
            >
              <CeltmLogo compact className="h-7 w-7 transition-transform duration-200 group-hover:scale-110" imageClassName="h-6 w-auto" />
            </button>

            {/* Floating frosted liquid-glass pill emerging beside icon */}
            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  CELTM Staff Workspace
                </span>
              </div>
            </div>
          </div>

          <div className="w-6 h-[1px] bg-slate-400/20 dark:bg-white/10 my-2 shrink-0" />
        </div>

        {/* Center: Main 8 Staff Sections + Admin Section */}
        <div className="flex-1 flex flex-col items-center justify-center w-full gap-1 my-1">
          {NAV_ITEMS.map((item) => renderDesktopNavButton(item))}

          {/* Admin Settings Button */}
          {ADMIN_ITEMS.map((item) => renderDesktopNavButton(item))}
        </div>

        {/* Bottom: Exit and Staff Avatar */}
        <div className="flex flex-col items-center w-full shrink-0 gap-1">
          <div className="w-6 h-[1px] bg-slate-400/20 dark:bg-white/10 my-1 shrink-0" />

          {/* Exit to Landing */}
          <div className="relative group flex items-center justify-center w-full">
            <button
              onClick={() => void logout().then(navigateToLanding)}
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

          {/* Staff User Avatar */}
          <div className="relative group flex items-center justify-center shrink-0 mt-1">
            <div
              className="w-9 h-9 rounded-full ring-2 ring-purple-500/30 hover:ring-purple-500/70 overflow-hidden cursor-pointer transition-all duration-200 hover:scale-105 shadow-xs"
              onClick={() => setInstitutionTab('admin-settings')}
              title={staffUser.name}
            >
              <img
                src={staffUser.avatar || '/avatars/avatar-1.png'}
                alt={staffUser.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 liquid-glass-floating-pill z-[70] flex items-center gap-1.5 whitespace-nowrap pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-[#8b5cf6] shadow-[0_0_8px_rgba(139,92,246,0.9)] shrink-0" />
              <div className="liquid-glass-pill-container px-3.5 py-1.5 rounded-2xl flex items-center">
                <span className="text-[12.5px] font-sans font-semibold tracking-tight text-slate-900 dark:text-white">
                  {staffUser.name} ({staffUser.role === 'admin' ? 'Admin' : 'Teacher'})
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* MOBILE DRAWER (< lg) */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-start animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full bg-surface-container-lowest dark:bg-[#121215] border-r border-outline-variant/30 flex flex-col p-4 shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-outline-variant/20">
              <div className="flex items-center gap-2.5">
                <CeltmLogo compact className="h-8 w-8" />
                <div className="flex flex-col">
                  <span className="font-bold text-sm text-on-surface">CELTM Staff</span>
                  <span className="text-[10px] text-on-surface-variant font-mono">
                    {staffUser.role === 'admin' ? 'Institution Admin' : 'Teacher Portal'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Links */}
            <div className="flex-1 overflow-y-auto py-4 space-y-1">
              <div className="px-2 pb-1.5 text-[10px] font-mono uppercase font-bold text-on-surface-variant/70">
                Staff Workspace
              </div>
              {NAV_ITEMS.map((item) => renderMobileNavButton(item))}

              <div className="pt-3 mt-3 border-t border-outline-variant/20">
                <div className="px-2 pb-1.5 text-[10px] font-mono uppercase font-bold text-on-surface-variant/70">
                  Administration
                </div>
                {ADMIN_ITEMS.map((item) => renderMobileNavButton(item))}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-3 border-t border-outline-variant/20 space-y-2">
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  void logout().then(navigateToLanding);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface-container-high text-xs font-semibold text-red-500 hover:bg-surface-container-highest transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">logout</span>
                <span>Exit Platform</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
