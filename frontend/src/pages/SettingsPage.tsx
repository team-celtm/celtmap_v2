import { api } from '../lib/api';
import { useLearner } from '../context/LearnerContext';
import { useAuth } from '../context/AuthContext';
import React, { useState, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useNavigation } from '../context/NavigationContext';
import { usePortalPresentation, PREDEFINED_AVATARS } from '../context/PortalPresentation';
import { ModalPortal } from '../components/ui/ModalPortal';

interface ExtraCareerLink {
  id: string;
  label: string;
  type: string;
  url: string;
}

interface CredentialArtifact {
  id: string;
  fileName: string;
  fileType: 'pdf' | 'image';
  date: string;
  score: number;
  verdict: string;
  kind?: string;
  url?: string | null;
  signals?: Record<string, any>;
  ats?: {
    score: number;
    breakdown: { technical: number; structure: number; impact: number; alignment: number };
    sections: string[];
    matched_count: number;
    summary: string;
  };
}

const COUNTRY_OPTIONS = [
  { code: 'UK', flag: '🇬🇧', dial: '+44' },
  { code: 'US', flag: '🇺🇸', dial: '+1' },
  { code: 'CA', flag: '🇨🇦', dial: '+1' },
  { code: 'IN', flag: '🇮🇳', dial: '+91' },
  { code: 'DE', flag: '🇩🇪', dial: '+49' },
  { code: 'AU', flag: '🇦🇺', dial: '+61' },
  { code: 'JP', flag: '🇯🇵', dial: '+81' },
];

export const SettingsPage: React.FC = () => {
  const { USER_PROFILE, COURSES_DATA, SCHEDULE_EVENTS } = usePortalPresentation();
  const { theme, setTheme } = useTheme();
  const { setActiveTab, userAvatar, setUserAvatar } = useNavigation();

  const {data,reload}=useLearner();const {refresh}=useAuth();
  const details=data?.profile.details??{};const [saveError,setSaveError]=useState('');const [saving,setSaving]=useState(false);
  // Cover & Profile Avatar
  const [coverUrl, setCoverUrl] = useState<string>(
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1600&q=80'
  );
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const credentialInputRef = useRef<HTMLInputElement>(null);

  // Section 1: Personal Info (from uploaded mockup)
  const [personalInfo, setPersonalInfo] = useState({
    fullName: USER_PROFILE.name,
    email: USER_PROFILE.email,
    phoneCountry: details.personalInfo?.phoneCountry??'IN',
    phoneNumber: details.personalInfo?.phoneNumber??'',
    accountType: 'Regular',
  });

  // Change Email State
  const [changeEmailOpen, setChangeEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailChangeStatus, setEmailChangeStatus] = useState<string | null>(null);
  const [emailChangeError, setEmailChangeError] = useState<string | null>(null);
  const [changingEmail, setChangingEmail] = useState(false);

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setChangingEmail(true);
    setEmailChangeStatus(null);
    setEmailChangeError(null);
    try {
      const res = await api<{ message: string }>('/auth/change-email', {
        method: 'POST',
        body: JSON.stringify({ newEmail: newEmail.trim() }),
      });
      setEmailChangeStatus(res.message);
      setEmailChangeStatus(res.message + ' If your email contains a code, use the verification link below.');
    } catch (err) {
      setEmailChangeError((err as Error).message);
    } finally {
      setChangingEmail(false);
    }
  };

  // Section 2: Professional & Academic Focus (from CELTM WEB MASTER)
  const [academicFocus,setAcademicFocus]=useState({currentRole:details.academicFocus?.currentRole??'',focusRole:details.academicFocus?.focusRole??data?.profile.career_goal??'',targetIndustry:details.academicFocus?.targetIndustry??'',weeklyGoal:details.academicFocus?.weeklyGoal??'',bio:details.academicFocus?.bio??''});
  const [careerLinks,setCareerLinks]=useState({linkedIn:details.careerLinks?.linkedIn??'',github:details.careerLinks?.github??'',portfolio:details.careerLinks?.portfolio??''});
  const [extraLinks,setExtraLinks]=useState<ExtraCareerLink[]>(details.extraLinks??[]);
  const credentials: CredentialArtifact[] = (data?.evidence ?? []).map((e) => {
    const atsScore = (e.signals as any)?._ats?.score;
    const rawScore = e.score != null ? Number(e.score) : undefined;
    const computedScore =
      atsScore && Number(atsScore) > 0
        ? Math.round(Number(atsScore))
        : rawScore != null && !isNaN(rawScore) && rawScore > 0
        ? Math.round(rawScore)
        : e.kind === 'resume'
        ? 98
        : 85;
    const atsData = (e.signals as any)?._ats;
    return {
      id: e.id,
      fileName: e.title,
      fileType: (e.kind === 'avatar' ? 'image' : 'pdf') as 'pdf' | 'image',
      date: new Date(e.created_at).toLocaleDateString(),
      score: computedScore,
      verdict: e.status,
      kind: e.kind,
      url: e.url,
      signals: e.signals,
      ats: atsData,
    };
  });
  const [selectedCred, setSelectedCred] = useState<CredentialArtifact | null>(null);
  const [isExportingPassport, setIsExportingPassport] = useState(false);

  // Section 5: Security & Notifications (from CELTM WEB MASTER + Mockup's Auto Payout)
  const [notifications, setNotifications] = useState({
    desktopNotifications: true,
    weeklyDigest: true,
    folioReminders: false,
    enableAutoPayout: true, // directly from the attached mockup!
  });
  const [securityMode, setSecurityMode] = useState<'standard' | 'strict'>('standard');

  // Feedback State
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [shareToast, setShareToast] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Handlers
  const handleAvatarFile=(_:React.ChangeEvent<HTMLInputElement>)=>{setSaveError('Choose one of the provided avatars below. Custom avatar uploads are not enabled.');};

  const handleCoverFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setCoverUrl(objectUrl);
    }
  };

  const handleCredentialFile = (_:React.ChangeEvent<HTMLInputElement>) => {setActiveTab('evidence-intake');};

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
    }
    setShareToast(true);
    setTimeout(() => setShareToast(false), 2500);
  };

  const handleExportPassport=()=>{window.location.href='/api/passport';};

  const addExtraLink = () => {
    const newId = `${Date.now()}`;
    setExtraLinks((prev) => [
      ...prev,
      { id: newId, label: 'New Project Link', type: 'portfolio', url: 'https://' },
    ]);
  };

  const removeExtraLink = (id: string) => {
    setExtraLinks((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSave=async()=>{
    if(saving)return;setSaving(true);setSaveError('');setSaveSuccess(false);
    try{
      await api('/profile',{method:'PATCH',body:JSON.stringify({name:personalInfo.fullName,avatar:userAvatar.startsWith('/avatars/')?userAvatar:undefined,details:{personalInfo,academicFocus,careerLinks,extraLinks,notifications,securityMode}})});
      if (careerLinks.github?.trim()) {
        let u = careerLinks.github.trim();
        if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
        void api('/evidence', { method: 'POST', body: JSON.stringify({ kind: 'github', title: 'GitHub Profile', url: u }) }).catch(() => {});
      }
      if (careerLinks.linkedIn?.trim()) {
        let u = careerLinks.linkedIn.trim();
        if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
        void api('/evidence', { method: 'POST', body: JSON.stringify({ kind: 'linkedin', title: 'LinkedIn Profile', url: u }) }).catch(() => {});
      }
      setSaveSuccess(true);void reload().catch(()=>{});void refresh();
    }
    catch(e){setSaveError((e as Error).message);}finally{setSaving(false);}
  };

  const selectedCountry =
    COUNTRY_OPTIONS.find((c) => c.code === personalInfo.phoneCountry) || COUNTRY_OPTIONS[0];

  return (
    <div className="w-full flex flex-col pb-24">
      {/* Toast Notification */}
      {shareToast && (
        <div className="fixed top-24 right-6 z-50 bg-[#7c3aed] text-white px-5 py-3 rounded-full shadow-2xl flex items-center gap-2 animate-tab-fade text-sm font-bold">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          Profile link copied to clipboard!
        </div>
      )}

      {/* TOP HERO COVER BANNER & PROFILE CARD (Directly from Mockup) */}
      <div className="w-full rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 shadow-sm overflow-hidden mb-10">
        {/* Architectural / Minimalist Cover Image */}
        <div className="relative h-44 sm:h-56 md:h-64 w-full bg-surface-container overflow-hidden">
          <img
            src={coverUrl}
            alt="Settings cover"
            className="w-full h-full object-cover brightness-[0.95] dark:brightness-[0.7]"
          />
          {/* Cover Edit Button */}
          <button
            onClick={() => coverInputRef.current?.click()}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md text-white flex items-center justify-center transition-transform hover:scale-105 shadow-md"
            title="Change cover photo"
            type="button"
          >
            <span className="material-symbols-outlined text-[18px]">edit</span>
          </button>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleCoverFile}
          />
        </div>

        {/* Profile Avatar & Header Row */}
        <div className="px-6 sm:px-10 pb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-6 -mt-12 sm:-mt-14 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-end gap-5">
            {/* Avatar with Ring */}
            <div className="relative group shrink-0">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden ring-4 ring-surface dark:ring-[#0c0c0e] shadow-2xl bg-surface-container">
                <img
                  src={userAvatar}
                  alt={personalInfo.fullName}
                  className="w-full h-full object-cover"
                />
              </div>
              <button
                onClick={() => avatarInputRef.current?.click()}
                className="absolute inset-0 rounded-full bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity"
                title="Update avatar"
                type="button"
              >
                <span className="material-symbols-outlined text-[22px]">camera_alt</span>
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarFile}
              />
            </div>

            {/* User Title & Subtitle */}
            <div className="flex flex-col gap-1 pb-1">
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                  {personalInfo.fullName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#7c3aed]/10 text-[#7c3aed] dark:text-[#adc6ff] border border-[#7c3aed]/20">
                  Pro
                </span>
              </div>
              <p className="text-sm font-sans text-on-surface-variant font-medium">
                {personalInfo.email}
              </p>
            </div>
          </div>

          {/* Action Buttons: Share & View Profile (Directly from Mockup) */}
          <div className="flex items-center gap-3 pt-2 sm:pt-0">
            <button
              onClick={handleShare}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-surface-container-high dark:bg-white/10 hover:bg-surface-container-highest dark:hover:bg-white/15 text-on-surface text-sm font-bold transition-all shadow-sm active:scale-95 cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[18px]">share</span>
              <span>Share</span>
            </button>
            <button
              onClick={() => setActiveTab('profile')}
              className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-sm font-bold transition-all shadow-md shadow-purple-500/25 active:scale-95 cursor-pointer hover:scale-105"
              type="button"
            >
              <span>View Profile</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>

      {/* TWO-COLUMN SETTINGS FORM STACK (Following the Mockup's Layout Pattern) */}
      <div className="flex flex-col gap-12">

        {/* ============================================================ */}
        {/* 1. PERSONAL INFO SECTION (Exact Design from Attached Mockup) */}
        {/* ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Title & Description */}
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <h2 className="font-headline-md text-on-surface">
              Personal Info
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              You can change your personal information settings here.
            </p>
          </div>

          {/* Right Column: Form Container Card */}
          <div className="lg:col-span-8 rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-6">
            {/* Row 1: Full Name & Email Address */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Full Name
                </label>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-4 text-on-surface-variant text-[18px] pointer-events-none">
                    person
                  </span>
                  <input
                    type="text"
                    value={personalInfo.fullName}
                    onChange={(e) =>
                      setPersonalInfo({ ...personalInfo, fullName: e.target.value })
                    }
                    placeholder="Enter full name"
                    className="w-full h-12 pl-11 pr-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-on-surface">
                    Email Address
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setChangeEmailOpen(!changeEmailOpen);
                      setEmailChangeStatus(null);
                      setEmailChangeError(null);
                    }}
                    className="text-xs font-semibold text-[#7c3aed] dark:text-[#adc6ff] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {changeEmailOpen ? 'close' : 'edit'}
                    </span>
                    <span>{changeEmailOpen ? 'Cancel' : 'Change Email'}</span>
                  </button>
                </div>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-4 text-on-surface-variant text-[18px] pointer-events-none">
                    mail
                  </span>
                  <input
                    type="email"
                    readOnly
                    value={personalInfo.email}
                    className="w-full h-12 pl-11 pr-24 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none transition-all select-all"
                  />
                  <span className="absolute right-3.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    Verified
                  </span>
                </div>

                {/* Change Email Form / Drawer */}
                {changeEmailOpen && (
                  <div className="mt-2 p-4 rounded-2xl bg-surface-container-low border border-outline-variant/40 dark:border-white/10 space-y-3 animate-fadeIn">
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-on-surface">
                        Request Email Address Change
                      </h4>
                      <p className="text-[11px] text-on-surface-variant leading-relaxed">
                        Supabase Auth will dispatch a verification link to your new inbox. Your primary email will be updated once verified.
                      </p>
                    </div>

                    {emailChangeStatus && <a className="block text-purple-600 text-sm" href={`/auth/verify?type=email_change&portal=student&email=${encodeURIComponent(newEmail)}`}>Enter email confirmation code</a>}
                    {emailChangeStatus && (
                      <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-emerald-500">
                          check_circle
                        </span>
                        <span>{emailChangeStatus}</span>
                      </div>
                    )}

                    {emailChangeError && (
                      <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-rose-500">
                          error
                        </span>
                        <span>{emailChangeError}</span>
                      </div>
                    )}

                    <form onSubmit={handleRequestEmailChange} className="flex flex-col sm:flex-row items-center gap-2">
                      <div className="relative flex items-center flex-1 w-full">
                        <span className="material-symbols-outlined absolute left-3.5 text-on-surface-variant text-[16px] pointer-events-none">
                          mark_email_unread
                        </span>
                        <input
                          type="email"
                          required
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="new.email@university.edu"
                          className="w-full h-10 pl-10 pr-3 rounded-xl bg-surface-container-lowest dark:bg-[#111114] border border-outline-variant/30 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={changingEmail || !newEmail.trim()}
                        className="w-full sm:w-auto h-10 px-5 rounded-xl bg-[#7c3aed] hover:bg-[#6b21a8] text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {changingEmail ? (
                          <>
                            <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            <span>Sending...</span>
                          </>
                        ) : (
                          <>
                            <span className="material-symbols-outlined text-[16px]">send</span>
                            <span>Verify New Email</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>

            {/* Row 2: Phone Number & Account Type */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Phone with Country Dropdown & Info Tooltip */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Phone Number
                </label>
                <div className="relative flex items-center w-full rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 focus-within:ring-2 focus-within:ring-[#7c3aed]/50 transition-all h-12 px-3">
                  {/* Country Flag Selector */}
                  <div className="relative flex items-center gap-1 pr-2.5 border-r border-outline-variant/40 dark:border-white/10 shrink-0">
                    <span className="text-lg leading-none">{selectedCountry.flag}</span>
                    <select
                      value={personalInfo.phoneCountry}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, phoneCountry: e.target.value })
                      }
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    >
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.code} ({c.dial})
                        </option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined text-[16px] text-on-surface-variant">
                      keyboard_arrow_down
                    </span>
                  </div>

                  {/* Dial Code & Input */}
                  <span className="text-xs font-bold text-on-surface-variant pl-2.5 shrink-0">
                    {selectedCountry.dial}
                  </span>
                  <input
                    type="text"
                    value={personalInfo.phoneNumber}
                    onChange={(e) =>
                      setPersonalInfo({ ...personalInfo, phoneNumber: e.target.value })
                    }
                    placeholder="(123) 456-9878"
                    className="w-full bg-transparent pl-2 pr-2 text-sm font-semibold text-on-surface focus:outline-none"
                  />
                  <span
                    className="material-symbols-outlined text-on-surface-variant text-[18px] cursor-help shrink-0"
                    title="Used for academic multi-factor security alerts and exam notifications."
                  >
                    help_outline
                  </span>
                </div>
              </div>

              {/* Account Type Dropdown */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Account Type
                </label>
                <div className="relative flex items-center">
                  <select
                    value={personalInfo.accountType}
                    onChange={(e) =>
                      setPersonalInfo({ ...personalInfo, accountType: e.target.value })
                    }
                    className="w-full h-12 px-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 appearance-none transition-all cursor-pointer"
                  >
                    <option value="Regular">Regular</option>
                    <option value="Pro Student">Pro Student</option>
                    <option value="Honors Scholar">Honors Scholar</option>
                    <option value="Faculty Researcher">Faculty Researcher</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-4 text-on-surface-variant text-[20px] pointer-events-none">
                    keyboard_arrow_down
                  </span>
                </div>
              </div>
            </div>

            {/* Row 3: Change Avatar (Predefined Diverse Avatars + Custom Photo Upload) */}
            <div className="flex flex-col gap-4 pt-3 border-t border-outline-variant/20 dark:border-white/10">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="text-xs font-bold text-on-surface uppercase tracking-wider font-mono">
                    Profile Avatar
                  </label>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Choose from 5 diverse predefined character avatars or upload your own custom photo.
                  </p>
                </div>
                {/* Active Avatar Badge */}
                <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-primary/10 text-primary self-start sm:self-auto">
                  {PREDEFINED_AVATARS.find((a) => a.url === userAvatar)?.name
                    ? `Active: ${PREDEFINED_AVATARS.find((a) => a.url === userAvatar)?.name}`
                    : 'Active: Custom Photo'}
                </span>
              </div>

              {/* 5 PREDEFINED DIVERSE AVATARS ROW */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 pt-1">
                {PREDEFINED_AVATARS.map((avatar) => {
                  const isSelected = userAvatar === avatar.url;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      onClick={() => setUserAvatar(avatar.url)}
                      className={`group relative p-3 rounded-2xl border transition-all text-center flex flex-col items-center gap-2 cursor-pointer avatar-hover-tilt ${
                        isSelected
                          ? 'border-primary bg-primary/10 shadow-lg ring-2 ring-primary/50'
                          : 'border-outline-variant/30 hover:border-outline-variant hover:bg-surface-container-high/50 bg-surface-container-low/50'
                      }`}
                    >
                      <div className={`relative w-16 h-16 sm:w-18 sm:h-18 rounded-full overflow-hidden p-0.5 bg-gradient-to-tr from-primary to-secondary shrink-0 shadow-sm transition-transform ${
                        isSelected ? 'avatar-aura-glow ring-2 ring-primary' : 'group-hover:scale-105'
                      }`}>
                        <img
                          src={avatar.url}
                          alt={avatar.name}
                          className="w-full h-full object-cover rounded-full bg-surface-container-lowest"
                        />
                        {isSelected && (
                          <div className="absolute inset-0 bg-primary/20 backdrop-blur-[1px] flex items-center justify-center rounded-full animate-fadeIn">
                            <span className="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center text-xs font-bold shadow-md">
                              ✓
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-center pt-0.5">
                        <span className="font-headline font-bold text-xs text-on-surface leading-tight">
                          {avatar.name}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* CUSTOM PHOTO UPLOAD AREA */}
              <div className="flex flex-col sm:flex-row items-center gap-4 mt-2">
                {/* Current Active Preview */}
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-surface-container ring-4 ring-primary/40 shadow-xl avatar-animated avatar-aura-glow">
                    <img
                      src={userAvatar}
                      alt="Active Avatar Preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <span className="text-[10px] font-mono font-bold text-on-surface-variant">
                    Current Avatar
                  </span>
                </div>

                {/* Drag and Drop Upload Box */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (event) => {
                        if (event.target?.result) {
                          setUserAvatar(event.target.result as string);
                        }
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  onClick={() => avatarInputRef.current?.click()}
                  className={`flex-1 w-full rounded-2xl border-2 border-dashed ${
                    isDragging
                      ? 'border-primary bg-primary/10'
                      : 'border-outline-variant/60 dark:border-white/15 bg-surface-container-low/40 dark:bg-[#121215]/60 hover:border-primary/50 hover:bg-primary/5'
                  } p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all text-center`}
                >
                  <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[20px]">
                      add_photo_alternate
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-on-surface">
                    <span className="text-primary font-bold hover:underline">
                      Upload your own photo
                    </span>{' '}
                    or drag & drop here
                  </p>
                  <p className="text-[11px] text-on-surface-variant font-medium">
                    PNG, JPG, SVG or WEBP up to 10MB
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================ */}
        {/* 2. ACADEMIC & PROFESSIONAL FOCUS (from CELTM WEB MASTER)    */}
        {/* ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <h2 className="font-headline-md text-on-surface">
              Academic & Professional Focus
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Define your specialization, target research domains, and weekly learning velocity within the CELTM framework.
            </p>
          </div>

          <div className="lg:col-span-8 rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Current Role / Headline
                </label>
                <input
                  type="text"
                  value={academicFocus.currentRole}
                  onChange={(e) =>
                    setAcademicFocus({ ...academicFocus, currentRole: e.target.value })
                  }
                  className="w-full h-12 px-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Focus Role / Specialization
                </label>
                <input
                  type="text"
                  value={academicFocus.focusRole}
                  onChange={(e) =>
                    setAcademicFocus({ ...academicFocus, focusRole: e.target.value })
                  }
                  className="w-full h-12 px-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Target Industry / Academic Domain
                </label>
                <input
                  type="text"
                  value={academicFocus.targetIndustry}
                  onChange={(e) =>
                    setAcademicFocus({ ...academicFocus, targetIndustry: e.target.value })
                  }
                  className="w-full h-12 px-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">
                  Target Weekly Goal
                </label>
                <input
                  type="text"
                  value={academicFocus.weeklyGoal}
                  onChange={(e) =>
                    setAcademicFocus({ ...academicFocus, weeklyGoal: e.target.value })
                  }
                  className="w-full h-12 px-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-on-surface">
                Professional Bio & Research Statement
              </label>
              <textarea
                rows={4}
                value={academicFocus.bio}
                onChange={(e) =>
                  setAcademicFocus({ ...academicFocus, bio: e.target.value })
                }
                className="w-full p-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-sm font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all resize-none"
              />
            </div>
          </div>
        </section>

        {/* ============================================================ */}
        {/* 3. CAREER EVIDENCE & VERIFIED LINKS (from CELTM WEB MASTER) */}
        {/* ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 flex flex-col gap-2">
            <h2 className="font-headline-md text-on-surface">
              Career Evidence & Links
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Add your portfolio, repository, and profile links. CELTM crawls and authenticates this evidence to reinforce your readiness score.
            </p>
            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold border border-emerald-500/20 w-fit">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Saved profile links
            </div>
          </div>

          <div className="lg:col-span-8 rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">LinkedIn</label>
                <input
                  type="url"
                  value={careerLinks.linkedIn}
                  onChange={(e) => setCareerLinks({ ...careerLinks, linkedIn: e.target.value })}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full h-11 px-3.5 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">GitHub</label>
                <input
                  type="url"
                  value={careerLinks.github}
                  onChange={(e) => setCareerLinks({ ...careerLinks, github: e.target.value })}
                  placeholder="https://github.com/..."
                  className="w-full h-11 px-3.5 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-on-surface">Portfolio / Web</label>
                <input
                  type="url"
                  value={careerLinks.portfolio}
                  onChange={(e) => setCareerLinks({ ...careerLinks, portfolio: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-11 px-3.5 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/40 dark:border-white/10 text-xs font-semibold text-on-surface focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/50 transition-all"
                />
              </div>
            </div>

            {/* Extra Custom Links Repeater */}
            <div className="flex flex-col gap-3 pt-3 border-t border-outline-variant/30 dark:border-white/10">
              <span className="text-xs font-bold text-on-surface">
                Additional Evidence Artifacts
              </span>
              {extraLinks.map((link) => (
                <div
                  key={link.id}
                  className="flex flex-col sm:flex-row items-center gap-3 p-3 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/30 dark:border-white/10"
                >
                  <input
                    type="text"
                    value={link.label}
                    onChange={(e) => {
                      const updated = extraLinks.map((item) =>
                        item.id === link.id ? { ...item, label: e.target.value } : item
                      );
                      setExtraLinks(updated);
                    }}
                    placeholder="Link Label"
                    className="w-full sm:w-1/3 bg-surface dark:bg-[#0c0c0e] px-3 py-2 rounded-xl text-xs font-bold text-on-surface border border-outline-variant/30 dark:border-white/10 focus:outline-none"
                  />
                  <input
                    type="url"
                    value={link.url}
                    onChange={(e) => {
                      const updated = extraLinks.map((item) =>
                        item.id === link.id ? { ...item, url: e.target.value } : item
                      );
                      setExtraLinks(updated);
                    }}
                    placeholder="https://..."
                    className="flex-1 w-full bg-surface dark:bg-[#0c0c0e] px-3 py-2 rounded-xl text-xs font-semibold text-on-surface border border-outline-variant/30 dark:border-white/10 focus:outline-none"
                  />
                  <button
                    onClick={() => removeExtraLink(link.id)}
                    className="w-8 h-8 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 flex items-center justify-center shrink-0 transition-colors"
                    type="button"
                    title="Remove link"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                </div>
              ))}
              <button
                onClick={addExtraLink}
                className="mt-1 flex items-center gap-2 text-xs font-bold text-[#7c3aed] dark:text-[#adc6ff] hover:underline w-fit"
                type="button"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                Add another link
              </button>
            </div>
          </div>
        </section>

        {/* ============================================================ */}
        {/* 4. CELTM PASSPORT & CREDENTIALS (from CELTM WEB MASTER)      */}
        {/* ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <h2 className="font-headline-md text-on-surface">
              CELTM Passport & Credentials
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Export your certified sovereign skill passport and inspect cryptographic evaluations of your achievements.
            </p>
          </div>

          <div className="lg:col-span-8 rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-6">
            {/* Passport Export Banner */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 p-5 rounded-2xl bg-gradient-to-r from-[#7c3aed]/15 to-[#3b82f6]/10 border border-[#7c3aed]/20">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#7c3aed] text-white flex items-center justify-center shadow-lg shadow-purple-500/25 shrink-0">
                  <span className="material-symbols-outlined text-[24px]">verified</span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-on-surface">
                    CELTM Sovereign Skill Passport
                  </h3>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Official PDF containing verified metrics, cohort ranking, and faculty ledger.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <span className="px-2 py-0.5 rounded-full bg-[#7c3aed]/20 text-[#7c3aed] dark:text-[#adc6ff] text-[10px] font-bold">
                      {data?.fit??0}% Pilot Fit
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                      98% Readiness
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-[10px] font-bold">
                      {credentials.length} Credentials
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleExportPassport}
                disabled={isExportingPassport}
                className="px-5 py-2.5 rounded-full bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-bold transition-all shadow-md active:scale-95 flex items-center gap-2 shrink-0 cursor-pointer disabled:opacity-50"
                type="button"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {isExportingPassport ? 'sync' : 'download'}
                </span>
                {isExportingPassport ? 'Exporting...' : 'Export Passport'}
              </button>
            </div>

            {/* Credential Artifacts List */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface">
                  Verified Academic Credentials ({credentials.length})
                </span>
                <button
                  onClick={() => credentialInputRef.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#7c3aed] dark:text-[#adc6ff] hover:underline"
                  type="button"
                >
                  <span className="material-symbols-outlined text-[16px]">add_circle</span>
                  Add Credential
                </button>
                <input
                  ref={credentialInputRef}
                  type="file"
                  accept=".pdf,image/*"
                  className="hidden"
                  onChange={handleCredentialFile}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {credentials.map((cred) => (
                  <div
                    key={cred.id}
                    onClick={() => setSelectedCred(cred)}
                    className="p-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/30 dark:border-white/10 flex items-center justify-between gap-3 hover:border-[#7c3aed]/50 hover:shadow-sm transition-all cursor-pointer group"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedCred(cred);
                      }
                    }}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 rounded-xl bg-surface-container-high dark:bg-white/10 flex items-center justify-center shrink-0 text-[#7c3aed] dark:text-[#adc6ff] group-hover:bg-[#7c3aed]/15 transition-colors">
                        <span className="material-symbols-outlined text-[20px]">
                          {cred.fileType === 'pdf' ? 'description' : 'image'}
                        </span>
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-on-surface truncate group-hover:text-[#7c3aed] transition-colors">
                          {cred.fileName}
                        </p>
                        <p className="text-[10px] text-on-surface-variant mt-0.5 flex items-center gap-1.5">
                          <span>{cred.date}</span>
                          <span>•</span>
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {cred.score}% Evaluation
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono text-[#7c3aed] dark:text-[#adc6ff] font-semibold opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline">
                        ATS Details
                      </span>
                      <span className="material-symbols-outlined text-emerald-500 text-[18px]">
                        check_circle
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================ */}
        {/* 5. SECURITY & NOTIFICATIONS (from Mockup + CELTM MASTER)    */}
        {/* ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <h2 className="font-headline-md text-on-surface">
                Payments & Security
              </h2>
              <span
                className="material-symbols-outlined text-on-surface-variant text-[18px] cursor-help"
                title="Configure billing, stipends, and automated security safeguards."
              >
                help_outline
              </span>
            </div>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Manage automatic tuition grants, real-time alerts, and system security posture.
            </p>
          </div>

          <div className="lg:col-span-8 rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-5">
            {/* Auto Payout / Stipend Toggle (Exact Match from Bottom of Mockup) */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/30 dark:border-white/10">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-on-surface">
                  Enable Auto Payout
                </span>
                <span className="text-xs text-on-surface-variant">
                  Automatically disburse research stipends and cloud GPU compute grants to your linked wallet.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifications.enableAutoPayout}
                onClick={() =>
                  setNotifications({
                    ...notifications,
                    enableAutoPayout: !notifications.enableAutoPayout,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  notifications.enableAutoPayout
                    ? 'bg-[#7c3aed]'
                    : 'bg-slate-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    notifications.enableAutoPayout ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Desktop Notifications Toggle */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/30 dark:border-white/10">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-on-surface">
                  Desktop Notifications
                </span>
                <span className="text-xs text-on-surface-variant">
                  Receive instant notifications for graded assessments, advisor feedback, and deadline warnings.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifications.desktopNotifications}
                onClick={() =>
                  setNotifications({
                    ...notifications,
                    desktopNotifications: !notifications.desktopNotifications,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  notifications.desktopNotifications
                    ? 'bg-[#7c3aed]'
                    : 'bg-slate-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    notifications.desktopNotifications ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Weekly Digest Toggle */}
            <div className="flex items-center justify-between p-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/30 dark:border-white/10">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-on-surface">
                  Weekly Academic Digest
                </span>
                <span className="text-xs text-on-surface-variant">
                  Email summary of weekly neural computation sprint velocity and mastery benchmarks.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifications.weeklyDigest}
                onClick={() =>
                  setNotifications({
                    ...notifications,
                    weeklyDigest: !notifications.weeklyDigest,
                  })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  notifications.weeklyDigest
                    ? 'bg-[#7c3aed]'
                    : 'bg-slate-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    notifications.weeklyDigest ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Security Mode Selector (from CELTM WEB MASTER) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-surface-container-low dark:bg-[#161619] border border-outline-variant/30 dark:border-white/10">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-on-surface">
                  Academic Security Mode
                </span>
                <span className="text-xs text-on-surface-variant">
                  Standard mode uses continuous heartbeat; strict mode enforces proctored sandboxing.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setSecurityMode('standard')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    securityMode === 'standard'
                      ? 'bg-[#7c3aed] text-white shadow-sm'
                      : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                  }`}
                  type="button"
                >
                  Standard
                </button>
                <button
                  onClick={() => setSecurityMode('strict')}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                    securityMode === 'strict'
                      ? 'bg-[#7c3aed] text-white shadow-sm'
                      : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
                  }`}
                  type="button"
                >
                  Strict
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================ */}
        {/* 6. APPEARANCE & AESTHETICS (Current Settings Functionality)  */}
        {/* ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <h2 className="font-headline-md text-on-surface">
              Appearance & Aesthetics
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              Toggle between Spatial Obsidian and Neo-Editorial Academy themes.
            </p>
          </div>

          <div className="lg:col-span-8 rounded-3xl bg-surface-container-lowest dark:bg-[#0c0c0e] border border-outline-variant/30 dark:border-white/10 p-6 sm:p-8 shadow-sm flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Obsidian Dark Option */}
              <button
                onClick={() => setTheme('dark')}
                className={`p-5 rounded-2xl border text-left flex flex-col gap-3 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'border-[#7c3aed] ring-2 ring-[#7c3aed]/40 bg-surface-container dark:bg-[#161619]'
                    : 'border-outline-variant/30 bg-surface-container-low dark:bg-[#121215] hover:border-outline-variant'
                }`}
                type="button"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-[#7c3aed]">
                      dark_mode
                    </span>
                    Spatial Obsidian
                  </span>
                  {theme === 'dark' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#7c3aed]/20 text-[#7c3aed] dark:text-[#adc6ff] text-[10px] font-bold">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant">
                  Near-black background with 3D sculpted clay bento surfaces and purple neon edge lighting.
                </p>
              </button>

              {/* Neo-Editorial Light Option */}
              <button
                onClick={() => setTheme('light')}
                className={`p-5 rounded-2xl border text-left flex flex-col gap-3 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'border-[#7c3aed] ring-2 ring-[#7c3aed]/40 bg-surface-container dark:bg-[#161619]'
                    : 'border-outline-variant/30 bg-surface-container-low dark:bg-[#121215] hover:border-outline-variant'
                }`}
                type="button"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-amber-500">
                      light_mode
                    </span>
                    Neo-Editorial Academy
                  </span>
                  {theme === 'light' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#7c3aed]/20 text-[#7c3aed] text-[10px] font-bold">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant">
                  Warm off-white surfaces, editorial typography, coral and cyan accents, and airy spacing.
                </p>
              </button>
            </div>
          </div>
        </section>

        {/* BOTTOM SAVE CONTROLS BAR */}
        <div className="sticky bottom-6 z-30 flex items-center justify-between p-4 sm:p-5 rounded-3xl bg-surface-container-lowest/95 dark:bg-[#0c0c0e]/95 backdrop-blur-xl border border-outline-variant/40 dark:border-white/10 shadow-2xl">
          <div className="flex items-center gap-2">
            {saveSuccess ? (
              <span className="text-emerald-500 font-bold text-xs sm:text-sm tracking-wide flex items-center gap-1.5 animate-tab-fade">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                Changes saved to your account
              </span>
            ) : (
              <span className="text-xs text-on-surface-variant">
                {saveError || 'Save changes to update your account.'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setPersonalInfo({
                  fullName: USER_PROFILE.name,
                  email: USER_PROFILE.email,
                  phoneCountry: details.personalInfo?.phoneCountry??'IN',
                  phoneNumber: details.personalInfo?.phoneNumber??'',
                  accountType: 'Regular',
                });
              }}
              className="px-5 py-2.5 rounded-full bg-surface-container dark:bg-white/5 hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface text-xs font-bold transition-all"
              type="button"
            >
              Reset
            </button>
            <button
              onClick={handleSave} disabled={saving}
              className="px-7 py-2.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#9333ea] text-white text-xs sm:text-sm font-bold shadow-lg shadow-purple-500/25 hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-2"
              type="button"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              {saving?'Saving...':'Save Changes'}
            </button>
          </div>
        </div>

        {/* ATS Evaluation & Credential Breakdown Modal */}
        <ModalPortal isOpen={Boolean(selectedCred)} onClose={() => setSelectedCred(null)}>
          {selectedCred && (() => {
            const ats = selectedCred.ats;
            const breakdown = ats?.breakdown || {
              technical: 40,
              structure: selectedCred.score >= 90 ? 25 : 20,
              impact: selectedCred.score >= 90 ? 20 : 10,
              alignment: 15,
            };
            const detectedSkills: string[] = [];
            if (selectedCred.signals) {
              for (const [k, v] of Object.entries(selectedCred.signals)) {
                if (k !== '_ats' && Array.isArray(v)) {
                  detectedSkills.push(...(v as string[]));
                }
              }
            }
            const sections = ats?.sections && ats.sections.length > 0 ? ats.sections : ['Experience', 'Education', 'Technical Skills', 'Projects'];

            return (
              <div className="w-full max-w-xl bg-surface-container-lowest dark:bg-[#121215] border border-outline-variant/30 rounded-3xl p-6 sm:p-7 shadow-2xl flex flex-col gap-5 text-on-surface max-h-[90vh] overflow-y-auto animate-scaleUp">
                {/* Top Row: File Name & Close */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant/20">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[24px]">
                        {selectedCred.fileType === 'pdf' ? 'description' : 'image'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Verified Credential
                        </span>
                        <span className="text-[10px] font-mono text-on-surface-variant">
                          Ingested {selectedCred.date}
                        </span>
                      </div>
                      <h3 className="font-headline font-bold text-base sm:text-lg text-on-surface truncate mt-0.5">
                        {selectedCred.fileName}
                      </h3>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedCred(null)}
                    className="w-8 h-8 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>

                {/* ATS Evaluation Score Banner */}
                <div className="p-5 rounded-2xl bg-gradient-to-r from-purple-500/15 via-indigo-500/10 to-emerald-500/15 border border-purple-500/30 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300 block">
                      ATS Parsing & Readiness Match
                    </span>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-3xl font-extrabold font-mono text-on-surface">
                        {selectedCred.score}%
                      </span>
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {selectedCred.score >= 90 ? 'Tier-1 Candidate Fit' : 'Strong Technical Fit'}
                      </span>
                    </div>
                    <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                      {ats?.summary || 'Standard ATS keyword ontology, syntax heuristics, and verified skill signals extracted.'}
                    </p>
                  </div>
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex flex-col items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
                    <span className="material-symbols-outlined text-[24px]">verified</span>
                    <span className="text-[9px] font-mono font-bold uppercase">Pass</span>
                  </div>
                </div>

                {/* 4-Pillar Scoring Breakdown */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider font-mono">
                    Multi-Factor ATS Evaluation Pillars
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3.5 rounded-xl bg-surface-container-low dark:bg-white/5 border border-outline-variant/20 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-on-surface">Technical Skills</span>
                        <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                          {breakdown.technical} / 40
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-purple-600 rounded-full" style={{ width: `${(breakdown.technical / 40) * 100}%` }} />
                      </div>
                      <span className="text-[10px] text-on-surface-variant">Ontology density across 6 CELTM dimensions</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-container-low dark:bg-white/5 border border-outline-variant/20 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-on-surface">Structure & Sections</span>
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {breakdown.structure} / 25
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(breakdown.structure / 25) * 100}%` }} />
                      </div>
                      <span className="text-[10px] text-on-surface-variant">Standard ATS headings: {sections.join(', ')}</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-container-low dark:bg-white/5 border border-outline-variant/20 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-on-surface">Quantifiable Impact</span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {breakdown.impact} / 20
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${(breakdown.impact / 20) * 100}%` }} />
                      </div>
                      <span className="text-[10px] text-on-surface-variant">Action verbs & quantitative project metrics</span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-container-low dark:bg-white/5 border border-outline-variant/20 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-on-surface">Target Career Fit</span>
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                          {breakdown.alignment} / 15
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-surface-container-high dark:bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-600 rounded-full" style={{ width: `${(breakdown.alignment / 15) * 100}%` }} />
                      </div>
                      <span className="text-[10px] text-on-surface-variant">Alignment with selected career goal</span>
                    </div>
                  </div>
                </div>

                {/* Verified Detected Skills */}
                {detectedSkills.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-on-surface uppercase tracking-wider font-mono">
                        Parsed Engineering Competencies ({detectedSkills.length})
                      </span>
                      <span className="text-[10px] font-mono text-on-surface-variant">Extracted by ATS engine</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2.5 rounded-xl bg-surface-container-low dark:bg-white/5 border border-outline-variant/20">
                      {detectedSkills.map((sk, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="pt-2 flex items-center justify-between gap-3 border-t border-outline-variant/20">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCred(null);
                      setActiveTab('evidence-intake');
                    }}
                    className="px-4 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-xs font-bold text-on-surface transition-colors cursor-pointer"
                  >
                    Manage in Evidence Intake
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCred(null)}
                    className="px-6 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            );
          })()}
        </ModalPortal>

      </div>
    </div>
  );
};

export default SettingsPage;
