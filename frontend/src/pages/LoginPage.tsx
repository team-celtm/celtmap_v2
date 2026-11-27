import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import React, { useEffect, useMemo, useState } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import AuthBackdrop from "../components/auth/AuthBackdrop";
import AppIcon from "../components/AppIcon";
import CeltmLogo from "../components/CeltmLogo";
import ThemedSelect from "../components/ThemedSelect";
import { useNavigation } from "../context/NavigationContext";
import { useEscapeKey } from "../hooks/useEscapeKey";

interface Department {
  id: string;
  name: string;
}

interface Institution {
  id: string;
  name: string;
  domain: string;
  departments: Department[];
}

const fallbackInstitutions: Institution[] = [];

const initialStudentForm = {
  name: "",
  email: "",
  password: "",
  institutionId: "",
  departmentId: "",
};
const initialLoginForm = { email: "", password: "", mfaCode: "" };

export const LoginPage: React.FC = () => {
  const { navigateToLanding, navigateToDashboard, navigateToInstitution } =
    useNavigation();
  const { login, refresh } = useAuth();
  const [accountType, setAccountType] = useState<"student" | "institution">(
    location.pathname.startsWith("/staff") ? "institution" : "student",
  );
  const [studentMode, setStudentMode] = useState<"signIn" | "signUp">("signIn");
  const [studentAuthType, setStudentAuthType] = useState<"password" | "otp">("password");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [studentForm, setStudentForm] = useState(initialStudentForm);
  const [institutionForm, setInstitutionForm] = useState(initialLoginForm);
  const [institutions, setInstitutions] =
    useState<Institution[]>(fallbackInstitutions);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationPopupOpen, setConfirmationPopupOpen] = useState(false);
  const [resetPopupOpen, setResetPopupOpen] = useState(false);

  useEscapeKey(() => {
    if (confirmationPopupOpen) setConfirmationPopupOpen(false);
    if (resetPopupOpen) setResetPopupOpen(false);
  }, confirmationPopupOpen || resetPopupOpen);
  const [resetEmail, setResetEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // Try fetching live institutions if backend available
    let active = true;
    fetch("/api/institutions")
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (active && Array.isArray(payload) && payload.length > 0) {
          setInstitutions(payload);
        }
      })
      .catch(() => {
        // keep fallback institutions
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedInstitution = useMemo(
    () =>
      institutions.find((item) => item.id === studentForm.institutionId) ??
      institutions[0] ??
      null,
    [institutions, studentForm.institutionId],
  );

  const selectedDepartment = useMemo(
    () =>
      selectedInstitution?.departments.find(
        (item) => item.id === studentForm.departmentId,
      ) ??
      selectedInstitution?.departments[0] ??
      null,
    [selectedInstitution, studentForm.departmentId],
  );

  const enter = async (
    email: string,
    password: string,
    portal: "student" | "staff",
  ) => {
    const account = await login(email, password, portal);
    if (account.role === "student") navigateToDashboard();
    else navigateToInstitution("overview", account.role);
  };
  const submitStudent = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setIsSubmitting(true);
    try {
      if (studentMode === "signIn")
        await enter(studentForm.email, studentForm.password, "student");
      else {
        await api("/auth/signup", {
          method: "POST",
          body: JSON.stringify({
            email: studentForm.email,
            password: studentForm.password,
            name: studentForm.name,
            institutionId: studentForm.institutionId,
          }),
        });
        setMessage("Check your email to confirm your account, then sign in.");
        setStudentMode("signIn");
        setConfirmationPopupOpen(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestStudentOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!studentForm.email) {
      setError("Please enter your email address.");
      return;
    }
    setError("");
    setMessage("");
    setOtpLoading(true);
    try {
      const res = await api<{ message: string }>("/auth/otp", {
        method: "POST",
        body: JSON.stringify({ email: studentForm.email, portal: "student" }),
      });
      setMessage(res.message);
      setOtpSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP / Magic Link.");
    } finally {
      setOtpLoading(false);
    }
  };

  const verifyStudentOtp = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!otpCode.trim()) {
      setError("Please enter the verification code.");
      return;
    }
    setError("");
    setMessage("");
    setOtpLoading(true);
    try {
      const user = await api<{ role: string }>("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          email: studentForm.email,
          token: otpCode.trim(),
          portal: "student",
        }),
      });
      await refresh();
      if (user.role === "student") navigateToDashboard();
      else navigateToInstitution("overview", user.role === "admin" ? "admin" : "teacher");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired OTP code.");
    } finally {
      setOtpLoading(false);
    }
  };
  const submitPasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      await api("/auth/recover", {
        method: "POST",
        body: JSON.stringify({
          email: resetEmail,
          portal: accountType === "institution" ? "staff" : "student",
        }),
      });
      location.assign(`/auth/verify?type=recovery&portal=${accountType==='institution'?'staff':'student'}&email=${encodeURIComponent(resetEmail)}`);
      setResetPopupOpen(false);
      setMessage(
        "If the account exists, check your email for reset instructions.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reset request failed.");
    } finally {
      setIsSubmitting(false);
    }
  };
  const submitInstitution = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await enter(institutionForm.email, institutionForm.password, "staff");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Authentication failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="login-page-root relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
        <Motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[440px] rounded-[2.5rem] border border-white/80 bg-white/70 p-8 sm:p-10 shadow-[0_32px_90px_rgba(0,0,0,0.08)] backdrop-blur-3xl min-h-[600px] flex flex-col justify-center"
        >
          <div className="mb-7 flex items-center justify-between">
            <button
              type="button"
              onClick={navigateToLanding}
              className="text-xs font-sans font-bold uppercase tracking-[0.18em] text-slate-400 hover:text-blue-600 transition-colors flex items-center gap-1.5 focus:outline-none"
            >
              <AppIcon name="arrow_back" className="h-4 w-4" />
              Home
            </button>
            <CeltmLogo compact className="h-10 w-10 brightness-0" />
          </div>

          <div className="mb-8">
            <h1 className="text-4xl font-display font-bold tracking-tight text-[#0A1128]">
              Login
            </h1>
            <p className="mt-3 text-base font-sans font-normal leading-7 text-slate-500">
              {accountType === "institution"
                ? "Sign in with your institution-issued teacher or staff account."
                : "Sign in or create your student account to begin."}
            </p>
          </div>

          <div className="relative mb-6 grid grid-cols-2 rounded-2xl bg-slate-100/90 p-1.5 backdrop-blur-sm border border-slate-200/60">
            {/* Sliding background pill indicator */}
            <div
              className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-xl bg-white shadow-sm border border-slate-200/60 transition-all duration-300 ease-out pointer-events-none ${
                accountType === "student" ? "left-1.5" : "left-[calc(50%+3px)]"
              }`}
            />
            {[
              { key: "student", label: "Student" },
              { key: "institution", label: "Teacher" },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  const destination = item.key === "institution" ? "/staff" : "/";
                  window.history.replaceState(null, "", destination);
                  setAccountType(item.key as "student" | "institution");
                  setError("");
                  setMessage("");
                  setConfirmationPopupOpen(false);
                  setResetPopupOpen(false);
                }}
                className={`relative z-10 rounded-xl px-4 py-3 text-[11px] font-sans font-bold uppercase tracking-[0.16em] transition-colors duration-200 cursor-pointer text-center ${
                  accountType === item.key
                    ? "text-blue-700"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error ? (
            <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
              {error}
            </div>
          ) : null}
          {message ? (
            <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700">
              {message}
            </div>
          ) : null}

          <div className="relative">
            <AnimatePresence mode="wait">
              {accountType === "student" ? (
                <Motion.div
                  key="student-form"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <form
                    onSubmit={(e) => {
                      if (studentMode === "signIn" && studentAuthType === "otp") {
                        if (otpSent) void verifyStudentOtp(e);
                        else void requestStudentOtp(e);
                      } else {
                        void submitStudent(e);
                      }
                    }}
                    className="space-y-4"
                  >
                    <div className="flex justify-between items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setStudentMode((mode) =>
                            mode === "signIn" ? "signUp" : "signIn",
                          );
                          setStudentAuthType("password");
                          setOtpSent(false);
                          setError("");
                          setMessage("");
                          setConfirmationPopupOpen(false);
                          setResetPopupOpen(false);
                        }}
                        className="text-[11px] font-sans font-bold uppercase tracking-widest text-blue-600 hover:text-blue-800 transition cursor-pointer"
                      >
                        {studentMode === "signIn"
                          ? "Create account"
                          : "Back to sign in"}
                      </button>
                    </div>

                    {/* Toggle between Password and Magic Link / OTP for Sign In */}
                    {studentMode === "signIn" && (
                      <div className="flex items-center justify-between p-1 bg-slate-100/90 rounded-xl border border-slate-200/60 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setStudentAuthType("password");
                            setError("");
                            setMessage("");
                          }}
                          className={`flex-1 py-1.5 rounded-lg text-center font-bold text-[11px] transition-colors cursor-pointer ${
                            studentAuthType === "password"
                              ? "bg-white text-blue-700 shadow-xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Password
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStudentAuthType("otp");
                            setError("");
                            setMessage("");
                          }}
                          className={`flex-1 py-1.5 rounded-lg text-center font-bold text-[11px] transition-colors cursor-pointer ${
                            studentAuthType === "otp"
                              ? "bg-white text-blue-700 shadow-xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Magic Link / OTP
                        </button>
                      </div>
                    )}

                    <AnimatePresence mode="wait">
                      {studentMode === "signUp" ? (
                        <Motion.div
                          key="signup-fields"
                          initial={{ opacity: 0, height: 0, marginTop: 0 }}
                          animate={{
                            opacity: 1,
                            height: "auto",
                            marginTop: 16,
                          }}
                          exit={{ opacity: 0, height: 0, marginTop: 0 }}
                          transition={{
                            duration: 0.4,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="space-y-4 overflow-hidden"
                        >
                          <Field label="Full name">
                            <input
                              required
                              value={studentForm.name}
                              onChange={(e) =>
                                setStudentForm({
                                  ...studentForm,
                                  name: e.target.value,
                                })
                              }
                              className="auth-input"
                              placeholder="Your name"
                            />
                          </Field>
                          <Field label="Institution">
                            <select
                              required
                              aria-label="Institution"
                              className="auth-input"
                              value={studentForm.institutionId}
                              onChange={(e) =>
                                setStudentForm({
                                  ...studentForm,
                                  institutionId: e.target.value,
                                })
                              }
                            >
                              <option value="">Select your institution</option>
                              {institutions.map((i) => (
                                <option key={i.id} value={i.id}>
                                  {i.name}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <p className="text-xs text-slate-500">
                            Choose once during signup. Institutions are
                            provisioned by the platform administrator. Teachers
                            and classes are assigned separately.
                          </p>
                        </Motion.div>
                      ) : null}
                    </AnimatePresence>

                    <Field label="Email">
                      <input
                        required
                        type="email"
                        value={studentForm.email}
                        onChange={(e) =>
                          setStudentForm({
                            ...studentForm,
                            email: e.target.value,
                          })
                        }
                        className="auth-input"
                        placeholder="name@college.edu"
                      />
                    </Field>

                    {/* Password Mode Fields */}
                    {(studentMode === "signUp" || studentAuthType === "password") && (
                      <>
                        <Field label="Password">
                          <PasswordField
                            value={studentForm.password}
                            onChange={(v) =>
                              setStudentForm({ ...studentForm, password: v })
                            }
                            placeholder="Password"
                          />
                        </Field>
                        {studentMode === "signIn" ? (
                          <div className="-mt-2 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setResetEmail(studentForm.email);
                                setResetPopupOpen(true);
                                setError("");
                                setMessage("");
                              }}
                              className="text-[10px] font-sans font-semibold uppercase tracking-widest text-blue-600 transition hover:text-blue-800 cursor-pointer"
                            >
                              Forgot password?
                            </button>
                          </div>
                        ) : null}
                        <SubmitButton
                          loading={isSubmitting}
                          label={
                            studentMode === "signIn"
                              ? "Enter Dashboard"
                              : "Create account"
                          }
                        />
                      </>
                    )}

                    {/* Magic Link / OTP Mode Fields */}
                    {studentMode === "signIn" && studentAuthType === "otp" && (
                      <div className="space-y-3 pt-1">
                        {otpSent ? (
                          <>
                            <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200/80 text-xs text-blue-800 space-y-1">
                              <p className="font-semibold">
                                Magic link and OTP dispatched!
                              </p>
                              <p className="text-[11px] text-blue-600 leading-relaxed">
                                Click the link directly in your inbox, or enter the verification code below to enter:
                              </p>
                            </div>

                            <Field label="Verification code">
                              <input
                                type="text"
                                maxLength={10}
                                value={otpCode}
                                onChange={(e) => setOtpCode(e.target.value)}
                                placeholder="e.g. 123456"
                                className="auth-input tracking-widest font-mono text-center text-lg font-bold"
                              />
                            </Field>

                            <button
                              type="submit"
                              disabled={otpLoading}
                              className="mt-2 flex h-14 w-full items-center justify-center rounded-2xl bg-[#0A1128] text-[11px] font-sans font-bold uppercase tracking-[0.25em] text-white shadow-[0_20px_40px_rgba(10,17,40,0.2)] transition hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
                            >
                              {otpLoading ? "Verifying..." : "Verify & Enter Dashboard"}
                            </button>

                            <div className="text-center pt-1">
                              <button
                                type="button"
                                onClick={requestStudentOtp}
                                disabled={otpLoading}
                                className="text-[11px] font-sans font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                              >
                                Didn't get code? Resend Link / OTP
                              </button>
                            </div>
                          </>
                        ) : (
                          <button
                            type="submit"
                            disabled={otpLoading || !studentForm.email}
                            className="mt-2 flex h-14 w-full items-center justify-center rounded-2xl bg-[#0A1128] text-[11px] font-sans font-bold uppercase tracking-[0.25em] text-white shadow-[0_20px_40px_rgba(10,17,40,0.2)] transition hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
                          >
                            {otpLoading ? "Sending Link..." : "Send Magic Link / OTP"}
                          </button>
                        )}
                      </div>
                    )}
                  </form>
                </Motion.div>
              ) : (
                <Motion.div
                  key="institution-form"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  <form onSubmit={submitInstitution} className="space-y-4">
                    <Field label="Staff email">
                      <input
                        required
                        type="email"
                        value={institutionForm.email}
                        onChange={(e) =>
                          setInstitutionForm({
                            ...institutionForm,
                            email: e.target.value,
                          })
                        }
                        className="auth-input"
                        placeholder="hod@institute.edu"
                      />
                    </Field>
                    <Field label="Password">
                      <PasswordField
                        value={institutionForm.password}
                        onChange={(v) =>
                          setInstitutionForm({
                            ...institutionForm,
                            password: v,
                          })
                        }
                        placeholder="Staff password"
                      />
                    </Field>
                    <SubmitButton
                      loading={isSubmitting}
                      label="Enter Staff Workspace"
                    />
                    <button type="button" className="text-sm text-primary" onClick={()=>setResetPopupOpen(true)}>Forgot password?</button>
                    <p className="text-xs font-sans leading-5 text-slate-500">
                      Manage classes, assignments and learning materials. First time here? Request a private activation link from your institution administrator.
                    </p>
                  </form>
                </Motion.div>
              )}
            </AnimatePresence>
          </div>
        </Motion.div>
      </div>

      <AnimatePresence>
        {confirmationPopupOpen ? (
          <Motion.div
            onClick={(e) => {
              if (e.target === e.currentTarget) setConfirmationPopupOpen(false);
            }}
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm cursor-pointer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="presentation"
          >
            <Motion.div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="signup-confirmation-title"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-sm rounded-[2rem] border border-white/80 bg-white p-7 text-center shadow-[0_32px_90px_rgba(10,17,40,0.22)]"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <AppIcon name="mail" className="h-7 w-7" />
              </div>
              <h2
                id="signup-confirmation-title"
                className="mt-5 text-2xl font-display font-bold tracking-tight text-[#0A1128]"
              >
                Confirmation sent
              </h2>
              <p className="mt-3 text-sm font-sans font-medium leading-6 text-slate-500">
                Check your email for the confirmation link or code.
              </p>
              <a className="block mt-4 text-purple-700" href={`/auth/verify?type=signup&portal=student&email=${encodeURIComponent(studentForm.email)}`}>Enter confirmation code / resend email</a>
              <button
                type="button"
                onClick={() => {
                  setConfirmationPopupOpen(false);
                  setConfirmationPopupOpen(false);
                }}
                className="mt-6 flex h-12 w-full items-center justify-center rounded-2xl bg-[#0A1128] text-[11px] font-sans font-bold uppercase tracking-[0.22em] text-white transition hover:-translate-y-0.5 cursor-pointer"
              >
                Begin login
              </button>
            </Motion.div>
          </Motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {resetPopupOpen ? (
          <Motion.div
            onClick={(e) => {
              if (e.target === e.currentTarget) setResetPopupOpen(false);
            }}
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm cursor-pointer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="presentation"
          >
            <Motion.form
              onClick={(e) => e.stopPropagation()}
              onSubmit={submitPasswordReset}
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-password-title"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-sm rounded-[2rem] border border-white/80 bg-white p-7 shadow-[0_32px_90px_rgba(10,17,40,0.22)]"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <AppIcon name="mail" className="h-7 w-7" />
              </div>
              <h2
                id="reset-password-title"
                className="mt-5 text-center text-2xl font-display font-bold tracking-tight text-[#0A1128]"
              >
                Reset password
              </h2>
              <p className="mt-3 text-center text-sm font-sans font-medium leading-6 text-slate-500">
                Enter your account email and CELTM will send a secure password
                reset link or code.
              </p>
              <div className="mt-6">
                <Field label="Email">
                  <input
                    required
                    type="email"
                    value={resetEmail}
                    onChange={(event) => setResetEmail(event.target.value)}
                    className="auth-input"
                    placeholder="name@college.edu"
                  />
                </Field>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setResetPopupOpen(false)}
                  className="flex h-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-slate-500 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#0A1128] text-[10px] font-sans font-bold uppercase tracking-[0.18em] text-white transition hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white" />
                  ) : (
                    "Send link"
                  )}
                </button>
              </div>
            </Motion.form>
          </Motion.div>
        ) : null}
      </AnimatePresence>
    </AuthBackdrop>
  );
};

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="pl-1 text-xs font-sans font-bold uppercase tracking-widest text-slate-700">
        {label}
      </span>
      {children}
    </label>
  );
}

function PasswordField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        required
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="auth-input"
        placeholder={placeholder}
        style={{ paddingRight: "3.5rem" }}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 font-sans font-semibold text-[10px] uppercase tracking-widest transition-colors focus:outline-none cursor-pointer"
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

function SubmitButton({ loading, label }: { loading: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="mt-3 flex h-14 w-full items-center justify-center rounded-2xl bg-[#0A1128] text-[11px] font-sans font-bold uppercase tracking-[0.25em] text-white shadow-[0_20px_40px_rgba(10,17,40,0.2)] transition hover:-translate-y-0.5 disabled:opacity-60 cursor-pointer"
    >
      {loading ? (
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-white" />
      ) : (
        label
      )}
    </button>
  );
}

export default LoginPage;
