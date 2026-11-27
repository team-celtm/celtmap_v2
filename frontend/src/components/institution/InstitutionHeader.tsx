import { useAuth } from "../../context/AuthContext";
import { useNavigation } from "../../context/NavigationContext";
import { useTheme } from "../../context/ThemeContext";
export function InstitutionHeader() {
  const { user, logout } = useAuth();
  const { institutionTab, toggleMobileMenu, navigateToLanding } =
    useNavigation();
  const { theme, toggleTheme } = useTheme();
  const titles: Record<string, string> = {
    overview: "Overview",
    students: "Students",
    classes: "Classes",
    assignments: "Assignments",
    assessments: "Assessments",
    "learning-materials": "Learning Materials",
    "question-bank": "Question Bank",
    reports: "Reports",
    "admin-settings": "Staff & Settings",
  };
  return (
    <header className="fixed top-0 left-0 right-0 h-20 bg-surface/95 dark:bg-[#000000]/95 backdrop-blur-md z-40 lg:pl-24 px-4 sm:px-6 flex items-center justify-between">
      {/* Continuous edge-to-edge border line */}
      <div className="absolute bottom-0 left-0 right-0 h-[1px] bg-outline-variant/60 dark:bg-white/10 z-[60] pointer-events-none" />
      <div className="flex gap-3 items-center">
        <button
          className="lg:hidden"
          aria-label="Open staff navigation"
          onClick={toggleMobileMenu}
        >
          <span className="material-symbols-outlined">menu</span>
        </button>
        <h1 className="font-bold">{titles[institutionTab] || "Institution"}</h1>
      </div>
      <div className="flex items-center gap-4">
        <button onClick={toggleTheme} aria-label="Toggle theme">
          <span className="material-symbols-outlined">
            {theme === "dark" ? "light_mode" : "dark_mode"}
          </span>
        </button>
        <img
          src={user?.avatar || "/avatars/avatar-1.png"}
          alt="Your avatar"
          className="w-9 h-9 rounded-full"
        />
        <div className="hidden sm:block text-sm">
          <strong>{user?.name}</strong>
          <p className="text-xs capitalize">{user?.role}</p>
        </div>
        <button
          className="text-sm text-purple-600"
          onClick={() => void logout().then(navigateToLanding)}
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
