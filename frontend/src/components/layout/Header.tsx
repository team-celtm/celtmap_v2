import {useAuth} from '../../context/AuthContext';
import React, { useState } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { useNavigation } from '../../context/NavigationContext';
import {useStaff} from '../../context/StaffContext';
import CeltmLogo from '../CeltmLogo';
import { useEscapeKey } from '../../hooks/useEscapeKey';

const TAB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard Overview',
  'evidence-intake': 'Evidence Intake',
  'career-fit': 'Career Fit',
  assessment: 'Assessment',
  assessments: 'Assessment',
  'capability-reading': 'Capability Reading',
  roadmap: 'Roadmap',
  'skills-passport': 'Skills Passport',
  profile: 'Skills Passport',
  opportunities: 'Opportunities',
  freshness: 'Freshness',
  'weekly-briefing': 'Weekly Briefing',
  practice: 'Practice',
  settings: 'Settings',
  'my-learning': 'Roadmap & Learning',
  courses: 'Curriculum & Courses',
  schedule: 'Assessment Schedule',
  resources: 'Resource Vault',
};

export const Header: React.FC = () => {
  const {user}=useAuth();
  const {assignments,recommendations}=useStaff();
  const { theme, toggleTheme } = useTheme();
  const { activeTab, searchQuery, setSearchQuery, setActiveTab, isSidebarExpanded, toggleMobileMenu, userAvatar } = useNavigation();
  const [showNotifications, setShowNotifications] = useState(false);

  useEscapeKey(() => setShowNotifications(false), showNotifications);

  const currentTitle = TAB_TITLES[activeTab] || 'Overview';

  return (
    <header
      className="fixed top-0 left-0 right-0 h-20 bg-surface/95 dark:bg-[#000000]/95 backdrop-blur-md z-40 lg:pl-24 px-4 sm:px-6 lg:pr-6 flex items-center justify-between shadow-xs transition-[padding-left] duration-150 ease-out"
    >
      {/* Continuous edge-to-edge border line */}
      <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-outline-variant/60 dark:bg-white/10 z-[60] pointer-events-none" />
      {/* Mobile brand indicator & drawer trigger */}
      <div className="lg:hidden flex items-center gap-2 mr-3">
        <button
          onClick={toggleMobileMenu}
          aria-label="Open navigation menu"
          className="w-9 h-9 rounded-full flex items-center justify-center bg-surface-container-high text-on-surface hover:bg-surface-container-highest cursor-pointer"
        >
          <span className="material-symbols-outlined text-[20px]">menu</span>
        </button>
        <button
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center focus:outline-none"
        >
          <CeltmLogo compact className="h-7 w-auto" />
        </button>
      </div>

      {/* Omnibar Search */}
      <div className="flex-1 max-w-xl hidden md:block">
        <div className="relative w-full flex items-center">
          <span className="material-symbols-outlined absolute left-space-md text-on-surface-variant text-[20px] pointer-events-none">
            search
          </span>
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-11 pl-11 pr-14 rounded-full bg-surface-container-low dark:bg-[#121214] border border-transparent hover:border-outline-variant/40 dark:hover:border-white/10 focus:border-on-surface focus:bg-surface-container-lowest dark:focus:bg-[#0a0a0a] font-body-sm text-body-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none transition-all shadow-inner"
            placeholder="Search your portal..."
            type="text"
          />
          <div className="absolute right-space-sm px-space-xs py-0.5 rounded-full bg-surface-container-highest dark:bg-white/10 border border-outline-variant/30 dark:border-white/5 flex items-center justify-center pointer-events-none">
            <span className="font-label-caps text-[10px] text-on-surface-variant font-bold leading-none tracking-normal">
              ⌘K
            </span>
          </div>
        </div>
      </div>

      {/* Right Controls: Theme Toggle, Notifications, Profile */}
      <div className="flex items-center gap-2 sm:gap-space-md">
        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high dark:hover:bg-white/10 hover:text-on-surface transition-all"
          type="button"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
        >
          <span className="material-symbols-outlined text-[20px]">
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
        </button>

        {/* Notifications Button */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            aria-label="Notifications"
            className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high dark:hover:bg-white/10 hover:text-on-surface transition-all"
            type="button"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
          </button>
          {/* Notifications Dropdown */}
          {showNotifications && (
            <div className="absolute right-0 top-12 w-80 rounded-2xl bg-surface-container-lowest dark:bg-[#121214] border border-outline-variant/30 dark:border-white/10 shadow-2xl p-4 flex flex-col gap-3 z-50">
              <div className="flex items-center justify-between pb-2 border-b border-outline-variant/20 dark:border-white/10">
                <span className="font-label-lg font-bold text-on-surface">Notifications</span>

              </div>
              <p className="text-sm">{assignments.length} class assignments available.</p>
              <p className="text-sm">{recommendations.length} teacher-approved recommendations.</p>
              <button className="text-purple-600 text-sm" onClick={()=>{setActiveTab('practice');setShowNotifications(false);}}>Open classroom</button>
            </div>
          )}
        </div>

        <div className="h-6 w-[1px] bg-outline-variant/40 dark:bg-white/10 mx-space-xs hidden sm:block" />

        {/* User Profile Chip */}
        <button
          onClick={() => setActiveTab('profile')}
          className="flex items-center gap-space-sm pl-space-xs p-1 rounded-full hover:bg-surface-container-high dark:hover:bg-white/10 transition-colors cursor-pointer group"
        >
          <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 shadow-sm ring-2 ring-primary/40 bg-gradient-to-tr from-primary to-secondary group-hover:scale-105 transition-transform duration-300">
            <img src={user?.avatar || userAvatar} alt="Profile" className="w-full h-full object-cover" />
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="font-headline text-body-sm font-semibold text-on-surface leading-tight">
              {user?.name.split(' ')[0] || 'Student'}
            </span>
            <span className="font-label-caps text-[11px] text-on-surface-variant tracking-wider uppercase leading-none mt-0.5">
              Student
            </span>
          </div>
        </button>
      </div>
    </header>
  );
};
