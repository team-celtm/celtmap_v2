import { RecoveryForm } from "./components/auth/RecoveryForm";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { useStaff } from "./context/StaffContext";
import React from "react";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./context/ToastContext";
import { NavigationProvider, useNavigation } from "./context/NavigationContext";
import { LearnerProvider, useLearner } from "./context/LearnerContext";
import { EvidenceGate } from "./components/auth/EvidenceGate";
import { StaffProvider } from "./context/StaffContext";
import { Sidebar } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { InstitutionSidebar } from "./components/institution/InstitutionSidebar";
import { InstitutionHeader } from "./components/institution/InstitutionHeader";

// Pages
import { EmailActionPage } from "./components/auth/EmailActionPage";
import { SuperAdminPage } from "./pages/SuperAdminPage";
import { StaffActivationPage } from "./pages/StaffActivationPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EvidenceIntakePage } from "./pages/EvidenceIntakePage";
import { CareerFitPage } from "./pages/CareerFitPage";
import { AssessmentsPage } from "./pages/AssessmentsPage";
import { CapabilityReadingPage } from "./pages/CapabilityReadingPage";
import { RoadmapPage } from "./pages/RoadmapPage";
import { SkillsPassportPage } from "./pages/SkillsPassportPage";
import { OpportunitiesPage } from "./pages/OpportunitiesPage";
import { FreshnessPage } from "./pages/FreshnessPage";
import { WeeklyBriefingPage } from "./pages/WeeklyBriefingPage";
import { PracticePage } from "./pages/PracticePage";
import { SettingsPage } from "./pages/SettingsPage";
import { InstitutionOverviewPage } from "./pages/institution/InstitutionOverviewPage";
import { InstitutionStudentsPage } from "./pages/institution/InstitutionStudentsPage";
import { InstitutionClassesPage } from "./pages/institution/InstitutionClassesPage";
import { InstitutionAssignmentsPage } from "./pages/institution/InstitutionAssignmentsPage";
import { InstitutionAssessmentsPage } from "./pages/institution/InstitutionAssessmentsPage";
import { InstitutionMaterialsPage } from "./pages/institution/InstitutionMaterialsPage";
import { InstitutionQuestionBankPage } from "./pages/institution/InstitutionQuestionBankPage";
import { InstitutionReportsPage } from "./pages/institution/InstitutionReportsPage";
import { InstitutionSettingsPage } from "./pages/institution/InstitutionSettingsPage";
import { SebExamView } from "./components/assessments/SebExamView";

const AppContent: React.FC = () => {
  const {
    currentView,
    activeTab,
    institutionTab,
    isSidebarExpanded,
    navigateToLogin,
    navigateToDashboard,
    navigateToInstitution,
  } = useNavigation();
  const [callback] = React.useState(
    () => new URLSearchParams(window.location.hash.slice(1)),
  );
  const [recovery, setRecovery] = React.useState(() =>
    callback.get("type") === "recovery" ? callback.get("access_token") : null,
  );
  React.useEffect(() => {
    if (callback.has("access_token") || callback.has("error")) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
      if (!recovery) navigateToLogin();
    }
  }, []);
  const { user, loading: authLoading } = useAuth();
  React.useEffect(() => {
    if (user && user.role !== "student" && !location.pathname.startsWith("/staff")) {
      window.history.replaceState(null, "", "/staff");
      navigateToInstitution("overview");
      return;
    }
    if (user && location.pathname === "/staff" && user.role !== "student" && currentView !== "institution") navigateToInstitution("overview");
    if (user && currentView === "institution" && user.role === "student")
      navigateToDashboard();
    if (user && currentView === "dashboard" && user.role !== "student")
      navigateToInstitution("overview");
  }, [user?.id, user?.role, currentView]);
  const { error: workspaceError } = useStaff();
  const learner = useLearner();
  const locked =
    user?.role === "student" &&
    !!learner.data &&
    !learner.data.unlocked &&
    activeTab !== "evidence-intake";

  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [currentView, activeTab, institutionTab]);

  if (recovery)
    return (
      <RecoveryForm
        token={recovery}
        onDone={() => {
          setRecovery(null);
          navigateToLogin();
        }}
      />
    );

  // Check if running inside Safe Exam Browser
  const searchParams = new URLSearchParams(window.location.search);
  const isSebParam =
    searchParams.has("seb") ||
    searchParams.get("seb") === "true" ||
    searchParams.get("seb") === "1";
  const isSebUa =
    typeof navigator !== "undefined" &&
    (navigator.userAgent.toLowerCase().includes("safeexambrowser") ||
      navigator.userAgent.toLowerCase().includes("seb"));
  const isSebMode = isSebParam || isSebUa;

  // Handle SEB session quit confirmation
  if (searchParams.get("seb_quit") === "true") {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center">
          <span className="material-symbols-outlined text-[36px]">verified</span>
        </div>
        <h2 className="font-headline font-bold text-2xl">Exam Session Concluded</h2>
        <p className="text-slate-300 text-sm max-w-md">
          Your answers have been securely evaluated and recorded in your Skills Passport. You may now close Safe Exam Browser.
        </p>
        <button
          onClick={() => {
            window.location.href = '/assessments';
          }}
          className="mt-4 px-6 py-2.5 rounded-full bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition-colors cursor-pointer"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  // When inside Safe Exam Browser, present questions directly with 0 landing friction
  if (isSebMode) {
    if (authLoading && !user) {
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
        </div>
      );
    }
    if (!user) {
      return <LoginPage />;
    }
    return <SebExamView />;
  }

  if (currentView === "landing") {
    return <LandingPage />;
  }

  if (currentView === "login") {
    return <LoginPage />;
  }

  if (authLoading && !user) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
      </div>
    );
  }
  if (location.pathname === "/staff" && (!user || user.role === "student")) return <LoginPage />;
  if (!user) return <LoginPage />;

  // Institution Staff Portal View
  if (currentView === "institution") {
    const renderInstitutionPage = () => {
      switch (institutionTab) {
        case "overview":
          return <InstitutionOverviewPage />;
        case "students":
          return <InstitutionStudentsPage />;
        case "classes":
          return <InstitutionClassesPage />;
        case "assignments":
          return <InstitutionAssignmentsPage />;
        case "assessments":
          return <InstitutionAssessmentsPage />;
        case "learning-materials":
          return <InstitutionMaterialsPage />;
        case "question-bank":
          return <InstitutionQuestionBankPage />;
        case "reports":
          return <InstitutionReportsPage />;
        case "admin-settings":
          return <InstitutionSettingsPage />;
        default:
          return <InstitutionOverviewPage />;
      }
    };

    return (
      <div className="min-h-screen bg-background text-on-surface flex flex-col font-sans transition-colors duration-200">
        <InstitutionSidebar />
        <InstitutionHeader />
        {workspaceError && (
          <div
            role="alert"
            className="fixed top-20 right-4 z-[100] bg-red-950 text-white p-3 rounded-xl"
          >
            {workspaceError}
          </div>
        )}
        <main className="w-full lg:pl-24 pt-24 px-3 sm:px-4 lg:pr-6 flex-1 pb-20 lg:pb-8 transition-[padding-left] duration-200 ease-out">
          <div
            key={institutionTab}
            className="animate-tab-fade w-full max-w-[1550px] mx-auto"
          >
            {renderInstitutionPage()}
          </div>
        </main>
      </div>
    );
  }

  // Student 10-Section Navigation View
  const renderActivePage = () => {
    switch (activeTab) {
      case "dashboard":
        return <DashboardPage />;
      case "evidence-intake":
        return <EvidenceIntakePage />;
      case "career-fit":
        return <CareerFitPage />;
      case "assessment":
      case "assessments":
        return <AssessmentsPage />;
      case "capability-reading":
        return <CapabilityReadingPage />;
      case "roadmap":
      case "my-learning":
      case "courses":
        return <RoadmapPage />;
      case "skills-passport":
      case "profile":
        return <SkillsPassportPage />;
      case "opportunities":
        return <OpportunitiesPage />;
      case "freshness":
        return <FreshnessPage />;
      case "weekly-briefing":
        return <WeeklyBriefingPage />;
      case "practice":
      case "resources":
        return <PracticePage />;
      case "settings":
        return <SettingsPage />;
      case "schedule":
        return <AssessmentsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-surface flex flex-col font-sans transition-colors duration-200">
      <Sidebar />
      <Header />
      {workspaceError && (
        <div
          role="alert"
          className="fixed top-20 right-4 z-[100] bg-red-950 text-white p-3 rounded-xl"
        >
          {workspaceError}
        </div>
      )}
      <main className="w-full lg:pl-24 pt-24 px-3 sm:px-4 lg:pr-6 flex-1 pb-20 lg:pb-8 transition-[padding-left] duration-200 ease-out">
        <div key={activeTab} className="animate-tab-fade w-full">
          <div
            {...(locked ? { inert: true } : {})}
            aria-hidden={locked || undefined}
            className={
              locked ? "blur-md pointer-events-none select-none" : ""
            }
          >
            {locked ? <DashboardPage /> : renderActivePage()}
          </div>
          {locked && <EvidenceGate />}
        </div>
      </main>
    </div>
  );
};

export const App: React.FC = () => {
  const emailParams = new URLSearchParams(location.hash.slice(1));
  if(location.pathname==='/auth/verify' || emailParams.has('access_token') || emailParams.has('error') || new URLSearchParams(location.search).has('token_hash')) return <ThemeProvider><ToastProvider><EmailActionPage/></ToastProvider></ThemeProvider>;
  if (location.pathname === "/super-admin") return <ThemeProvider><ToastProvider><SuperAdminPage /></ToastProvider></ThemeProvider>;
  if (location.pathname === "/staff/activate") return <ThemeProvider><ToastProvider><StaffActivationPage /></ToastProvider></ThemeProvider>;
  return (
    <ThemeProvider>
      <ToastProvider>
        <NavigationProvider>
          <AuthProvider>
            <StaffProvider>
              <LearnerProvider>
                <AppContent />
              </LearnerProvider>
            </StaffProvider>
          </AuthProvider>
        </NavigationProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
