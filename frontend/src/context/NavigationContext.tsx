import React, { createContext, useContext, useState, useEffect } from 'react';
import { TabType } from '../types';

export type AppView = 'landing' | 'login' | 'dashboard' | 'institution';

export type InstitutionTab =
  | 'overview'
  | 'students'
  | 'classes'
  | 'assignments'
  | 'assessments'
  | 'learning-materials'
  | 'question-bank'
  | 'reports'
  | 'admin-settings';

interface NavigationContextType {
  currentView: AppView;
  setCurrentView: (view: AppView) => void;
  navigateToLanding: () => void;
  navigateToLogin: () => void;
  navigateToDashboard: (tab?: TabType) => void;
  navigateToInstitution: (tab?: InstitutionTab, role?: 'teacher' | 'admin') => void;
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  institutionTab: InstitutionTab;
  setInstitutionTab: (tab: InstitutionTab) => void;
  selectedCourseId: string | null;
  setSelectedCourseId: (id: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  isSidebarExpanded: boolean;
  setIsSidebarExpanded: (expanded: boolean | ((prev: boolean) => boolean)) => void;
  toggleSidebar: () => void;
  isSidebarHovered: boolean;
  setIsSidebarHovered: (hovered: boolean) => void;
  isNavExpanded: boolean;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  toggleMobileMenu: () => void;
  userAvatar: string;
  setUserAvatar: (avatar: string) => void;
}

const NavigationContext = createContext<NavigationContextType | undefined>(undefined);

export const NavigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentView, setCurrentView] = useState<AppView>(() => {
    const saved = localStorage.getItem('celtm_app_view') as AppView | null;
    return saved === 'login' || saved === 'dashboard' || saved === 'institution' ? saved : 'landing';
  });

  const [activeTab, setActiveTabState] = useState<TabType>(() => {
    return (localStorage.getItem('celtm_active_tab') as TabType) || 'dashboard';
  });
  const [institutionTab, setInstitutionTabState] = useState<InstitutionTab>(() => {
    return (localStorage.getItem('celtm_institution_tab') as InstitutionTab) || 'overview';
  });
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [userAvatar, setUserAvatarState] = useState<string>(() => {
    return localStorage.getItem('celtm_user_avatar') || '/avatars/avatar-1.png';
  });

  const setUserAvatar = (avatar: string) => {
    setUserAvatarState(avatar);
    localStorage.setItem('celtm_user_avatar', avatar);
  };

  const setInstitutionTab = (tab: InstitutionTab) => {
    setInstitutionTabState(tab);
    localStorage.setItem('celtm_institution_tab', tab);
    setCurrentView('institution');
    setIsMobileMenuOpen(false);
  };

  useEffect(() => {
    localStorage.setItem('celtm_app_view', currentView);
    setIsSidebarExpanded(false);
    setIsSidebarHovered(false);
    setIsMobileMenuOpen(false);
  }, [currentView]);

  const setActiveTab = (tab: TabType) => {
    setActiveTabState(tab);
    localStorage.setItem('celtm_active_tab', tab);
    setCurrentView('dashboard');
    setIsSidebarHovered(false);
    setIsMobileMenuOpen(false); // Close mobile drawer when navigating
  };

  const navigateToLanding = () => {
    setCurrentView('landing');
    setIsSidebarHovered(false);
    setIsSidebarExpanded(false);
    setIsMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const navigateToLogin = () => {
    setCurrentView('login');
    setIsSidebarHovered(false);
    setIsSidebarExpanded(false);
    setIsMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const navigateToDashboard = (tab?: TabType) => {
    setActiveTabState(tab || 'dashboard');
    setCurrentView('dashboard');
    setIsSidebarHovered(false);
    setIsSidebarExpanded(false);
    setIsMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const navigateToInstitution = (tab?: InstitutionTab, role?: 'teacher' | 'admin') => {
    if (tab) {
      setInstitutionTabState(tab);
      localStorage.setItem('celtm_institution_tab', tab);
    }

    setCurrentView('institution');
    setIsSidebarHovered(false);
    setIsSidebarExpanded(false);
    setIsMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const isNavExpanded = isSidebarHovered;
  const toggleMobileMenu = () => setIsMobileMenuOpen((prev) => !prev);

  const toggleSidebar = () => {
    setIsSidebarHovered((prev) => !prev);
  };

  return (
    <NavigationContext.Provider
      value={{
        currentView,
        setCurrentView,
        navigateToLanding,
        navigateToLogin,
        navigateToDashboard,
        navigateToInstitution,
        activeTab,
        setActiveTab,
        institutionTab,
        setInstitutionTab,
        selectedCourseId,
        setSelectedCourseId,
        searchQuery,
        setSearchQuery,
        isSearchOpen,
        setIsSearchOpen,
        isSidebarExpanded,
        setIsSidebarExpanded,
        toggleSidebar,
        isSidebarHovered,
        setIsSidebarHovered,
        isNavExpanded,
        isMobileMenuOpen,
        setIsMobileMenuOpen,
        toggleMobileMenu,
        userAvatar,
        setUserAvatar,
      }}
    >
      {children}
    </NavigationContext.Provider>
  );
};

export const useNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
};
