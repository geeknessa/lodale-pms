import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  errorMessage,
  Input,
  PreviewTag,
  SkeletonCard,
  Stepper,
  Switch,
  Tabs,
} from "../components/ui";
import AuthShowcase from "../components/AuthShowcase";
import { authService } from "../services/authService";
import {
  getRemainingNinLookups,
  identityService,
  isIdentityServiceDownSimulated,
  setIdentityServiceDownSimulated,
} from "../services/identityService";
import { submitVerificationRequest } from "../services/mock/verificationStore";
import { safeSetItem, safeSetJSON } from "../utils/safeStorage";
import { triggerToast } from "../context/ToastContext";

const PROGRESS_KEY = "lodale_signup_progress_v1";

function splitName(fullName = "") {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "",
    lastName: parts.length > 1 ? parts.slice(1).join(" ") : "",
  };
}

export default function SignUp({ inviteContext = null }) {
  const navigate = useNavigate();
  const isInvited = Boolean(inviteContext);

  const steps = useMemo(
    () =>
      isInvited
        ? ["NIN", "Lookup", "Contact", "Details", "Welcome"]
        : ["Role", "NIN", "Lookup", "Contact", "Details", "Welcome"],
    [isInvited]
  );

  const [step, setStep] = useState(0);
  const [role, setRole] = useState(inviteContext?.role || "tenant"); // "landlord" | "tenant" | "manager"

  // Step 2: NIN
  const [nin, setNin] = useState("");
  const [consentChecked, setConsentChecked] = useState(false);
  const [ageChecked, setAgeChecked] = useState(false);
  const [noNinMode, setNoNinMode] = useState(false);
  const [altIdType, setAltIdType] = useState("passport");
  const [altIdFileName, setAltIdFileName] = useState("");
  const [altFullName, setAltFullName] = useState("");

  // Step 3: Lookup states
  const [lookupStatus, setLookupStatus] = useState("idle"); // "idle" | "loading" | "found" | "not_found" | "too_many" | "down" | "already_registered" | "correction"
  const [lockedName, setLockedName] = useState("");
  const [identityToken, setIdentityToken] = useState("");
  const [lookupErrorMsg, setLookupErrorMsg] = useState("");
  const [notifyEmail, setNotifyEmail] = useState("");
  const [downSim, setDownSim] = useState(isIdentityServiceDownSimulated);

  // Step 4: Contact & OTP & Password
  const [email, setEmail] = useState(inviteContext?.email || "");
  const [phone, setPhone] = useState(inviteContext?.phone || "");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 5: Role details
  const [propertyCount, setPropertyCount] = useState("");
  const [managerAccepted, setManagerAccepted] = useState(Boolean(inviteContext?.role === "manager"));

  // Step 6: Welcome
  const [guidedTour, setGuidedTour] = useState(true);
  const [isPendingReview, setIsPendingReview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitErr, setSubmitErr] = useState("");

  useEffect(() => {
    if (inviteContext?.role) setRole(inviteContext.role);
    if (inviteContext?.email) setEmail(inviteContext.email);
    if (inviteContext?.phone) setPhone(inviteContext.phone);
    if (inviteContext?.role === "manager") setManagerAccepted(true);
  }, [inviteContext]);

  // Helper to map logical step name
  const currentStepName = steps[step];

  const passwordRules = useMemo(
    () => [
      { label: "At least 8 characters", ok: password.length >= 8 },
      { label: "One uppercase letter", ok: /[A-Z]/.test(password) },
      { label: "One number", ok: /\d/.test(password) },
    ],
    [password]
  );
  const passwordValid = passwordRules.every((r) => r.ok);
  const ninValid = /^\d{11}$/.test(nin);

  const startLookup = async () => {
    if (!ninValid || !consentChecked || !ageChecked) return;
    const lookupStepIdx = steps.indexOf("Lookup");
    setStep(lookupStepIdx);
    setLookupStatus("loading");
    setLookupErrorMsg("");

    try {
      const res = await identityService.lookupNin(nin);
      setLockedName(res.fullName);
      if (res.identityToken) setIdentityToken(res.identityToken);
      setLookupStatus("found");
    } catch (err) {
      const code = err?.code || "";
      if (code === "TOO_MANY_ATTEMPTS") {
        setLookupStatus("too_many");
      } else if (code === "SERVICE_UNAVAILABLE") {
        try {
          localStorage.setItem(PROGRESS_KEY, JSON.stringify({ role, nin, at: new Date().toISOString() }));
        } catch {
          // ignore
        }
        setLookupStatus("down");
      } else if (code === "ALREADY_REGISTERED") {
        setLookupStatus("already_registered");
      } else {
        setLookupStatus("not_found");
      }
      setLookupErrorMsg(errorMessage(err, "Unable to verify NIN."));
    }
  };

  const handleAlternativeIdSubmit = async (e) => {
    e.preventDefault();
    if (!altFullName.trim() || !altIdFileName) {
      triggerToast("Enter your full name and attach your passport or residence permit.", "error");
      return;
    }
    await submitVerificationRequest({
      type: "alternative_id",
      role,
      fullName: altFullName.trim(),
      documentType: altIdType,
      fileName: altIdFileName,
    });
    setLockedName(altFullName.trim());
    setIsPendingReview(true);
    setNoNinMode(false);
    setStep(steps.indexOf("Contact"));
    triggerToast("Alternative ID submitted for manual review.", "info");
  };

  const handleFinishAccount = async () => {
    setSubmitting(true);
    setSubmitErr("");
    try {
      const { firstName, lastName } = splitName(lockedName);
      const data = await authService.signUp({
        email: email.trim(),
        phone: phone.trim(),
        password,
        firstName,
        lastName,
        role,
        primary_role: role,
        identityToken: identityToken || undefined,
        inviteToken: inviteContext?.token || undefined,
        nin: noNinMode ? undefined : nin,
        propertyCount: propertyCount ? Number(propertyCount) : undefined,
        id_verification_status: isPendingReview ? "pending" : "verified",
      });
      const userObj = data?.user || {
        email: email.trim(),
        first_name: firstName,
        last_name: lastName,
        primary_role: role,
        id_verification_status: isPendingReview ? "pending" : "verified",
      };
      safeSetItem("session", "isAuthenticated", "true");
      safeSetItem("session", "userRole", role);
      safeSetItem("session", "primary_role", role);
      if (userObj.id) safeSetItem("session", "db_user_id", String(userObj.id));
      safeSetItem("session", "id_verification_status", userObj.id_verification_status || (isPendingReview ? "pending" : "verified"));
      safeSetJSON("session", "lodale_user", userObj);
      if (role === "landlord") {
        safeSetItem("session", "lodale_fee_ack_required", "true");
      }
      if (guidedTour) safeSetItem("local", "lodale_start_tour", "true");
      setStep(steps.indexOf("Welcome"));
    } catch (err) {
      const msg = errorMessage(err, "Unable to create your account.");
      if (msg.toLowerCase().includes("already") || err?.status === 409) {
        setLookupStatus("already_registered");
        setStep(steps.indexOf("Lookup"));
      } else {
        setSubmitErr(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const dashboardPath =
    role === "manager"
      ? "/dashboard/manager"
      : role === "landlord"
        ? "/fee-disclosure"
        : "/dashboard/tenant/home";

  return (
    <div className="min-h-screen bg-[var(--lodale-bg)] text-[var(--lodale-ink)] grid grid-cols-1 lg:grid-cols-12">
      <AuthShowcase
        headline="Verified people. Trusted Nigerian rentals."
        subtitle="Every landlord, manager, and tenant on Lodale starts with a one-time identity check so leases, payments, and inspections stay transparent."
      />

      {/* Right Form Panel */}
      <main className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-xl mx-auto space-y-6">
          <div className="flex items-center justify-end">
            <Link to="/login" className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline">
              Already have an account? Sign in
            </Link>
          </div>

          {inviteContext && (
            <Card className="bg-[var(--lodale-surface-muted)]" padding="p-4">
              <p className="text-xs font-semibold text-[var(--lodale-ink)]">
                Invited by <strong>{inviteContext.landlordName}</strong> as{" "}
                <Badge variant="info" className="ml-1 capitalize">{inviteContext.role}</Badge>
              </p>
            </Card>
          )}

          <Stepper steps={steps} current={step} />

          {/* STEP: ROLE */}
          {currentStepName === "Role" && (
            <Card>
              <CardContent className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold">Choose how you use Lodale</h1>
                  <p className="text-sm text-[var(--lodale-ink-muted)] mt-1">Select your primary account role.</p>
                </div>
                <Tabs
                  value={role}
                  onChange={setRole}
                  tabs={[
                    { id: "tenant", label: "Tenant" },
                    { id: "landlord", label: "Landlord" },
                  ]}
                />
                <p className="text-xs text-[var(--lodale-ink-muted)]">
                  {role === "landlord"
                    ? "List properties, screen applicants, collect rent, and issue QR-verified receipts."
                    : "Search verified homes, apply online, sign leases, and pay rent securely."}
                </p>
                <div className="flex justify-end">
                  <Button onClick={() => setStep(step + 1)}>Continue</Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP: NIN */}
          {currentStepName === "NIN" && !noNinMode && (
            <Card>
              <CardContent className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold">Confirm your identity with NIN</h1>
                  <p className="text-xs text-[var(--lodale-ink-muted)] mt-1">
                    Lodale uses your NIN only to confirm your name. We keep nothing else from it.
                  </p>
                </div>

                <Input
                  id="su-nin"
                  label="11-digit National Identification Number (NIN)"
                  value={nin}
                  maxLength={11}
                  inputMode="numeric"
                  onChange={(e) => setNin(e.target.value.replace(/\D/g, "").slice(0, 11))}
                  placeholder="e.g. 12345678901"
                  hint={`${nin.length}/11 digits · ${getRemainingNinLookups()} lookups remaining today`}
                />

                <div className="space-y-3">
                  <Checkbox
                    checked={consentChecked}
                    onChange={() => setConsentChecked((c) => !c)}
                    label="I consent to Lodale confirming my legal name from NIMC."
                  />
                  <Checkbox
                    checked={ageChecked}
                    onChange={() => setAgeChecked((c) => !c)}
                    label="I am 18 or older"
                  />
                </div>

                {import.meta.env.DEV && (
                  <div className="flex items-center justify-between rounded-[12px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] px-3 py-2 text-xs">
                    <span>Dev: Simulate NIN service unavailable</span>
                    <Switch
                      checked={downSim}
                      onChange={(val) => {
                        setDownSim(val);
                        setIdentityServiceDownSimulated(val);
                      }}
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex items-center gap-3">
                    {step > 0 && (
                      <Button variant="ghost" onClick={() => setStep(step - 1)}>
                        <ArrowLeft className="h-4 w-4" /> Back
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => setNoNinMode(true)}
                      className="text-xs font-semibold text-[var(--lodale-primary)] hover:underline cursor-pointer"
                    >
                      No NIN (foreign resident)
                    </button>
                  </div>
                  <Button disabled={!ninValid || !consentChecked || !ageChecked} onClick={startLookup}>
                    Confirm NIN
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* NO NIN (FOREIGN RESIDENT) */}
          {currentStepName === "NIN" && noNinMode && (
            <Card>
              <CardContent>
                <form onSubmit={handleAlternativeIdSubmit} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl font-bold">Alternative ID Upload</h2>
                    <PreviewTag />
                  </div>
                  <p className="text-xs text-[var(--lodale-ink-muted)]">
                    Foreign residents without a NIN can upload an international passport or CERPAC residence permit for manual review.
                  </p>
                  <Input id="alt-name" label="Full Legal Name" value={altFullName} onChange={(e) => setAltFullName(e.target.value)} />
                  <Tabs
                    value={altIdType}
                    onChange={setAltIdType}
                    tabs={[
                      { id: "passport", label: "International Passport" },
                      { id: "residence_permit", label: "Residence Permit" },
                    ]}
                  />
                  <Input
                    id="alt-file"
                    label="ID Photo / Scan"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setAltIdFileName(e.target.files?.[0]?.name || "")}
                  />
                  <div className="flex justify-between pt-2">
                    <Button type="button" variant="ghost" onClick={() => setNoNinMode(false)}>Back to NIN</Button>
                    <Button type="submit"><Upload className="h-4 w-4" /> Submit for Manual Review</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {/* STEP: LOOKUP */}
          {currentStepName === "Lookup" && (
            <Card>
              <CardContent className="space-y-5">
                {lookupStatus === "loading" && <SkeletonCard />}

                {lookupStatus === "found" && (
                  <>
                    <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-5 text-center space-y-2">
                      <p className="text-xs uppercase tracking-wider text-[var(--lodale-ink-muted)]">Name returned</p>
                      <p className="font-display text-2xl font-bold text-[var(--lodale-ink)]">{lockedName}</p>
                      <p className="text-sm font-medium text-[var(--lodale-ink)]">Is this you?</p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 justify-end">
                      <Button variant="secondary" onClick={() => setLookupStatus("correction")}>This is not me</Button>
                      <Button onClick={() => setStep(steps.indexOf("Contact"))}>Yes, this is me</Button>
                    </div>
                  </>
                )}

                {lookupStatus === "correction" && (
                  <div className="space-y-4">
                    <h2 className="font-display text-xl font-bold">Name returned by NIMC does not match?</h2>
                    <p className="text-sm text-[var(--lodale-ink-muted)]">
                      Lodale cannot edit or override legal names returned by NIMC. Please double-check your 11-digit NIN or visit a NIMC enrolment centre to update your record.
                    </p>
                    <div className="flex justify-between items-center pt-2">
                      <Button type="button" variant="secondary" onClick={() => setStep(steps.indexOf("NIN"))}>
                        Re-enter NIN
                      </Button>
                      <a
                        href="mailto:support@lodale.com?subject=NIN%20Name%20Help"
                        className="text-sm font-semibold text-[var(--lodale-primary)] hover:underline"
                      >
                        Contact Support
                      </a>
                    </div>
                  </div>
                )}

                {lookupStatus === "not_found" && (
                  <div className="space-y-4 text-center py-4">
                    <AlertTriangle className="h-10 w-10 text-[var(--lodale-warning)] mx-auto" />
                    <h2 className="font-display text-xl font-bold">NIN not found</h2>
                    <p className="text-sm text-[var(--lodale-ink-muted)]">{lookupErrorMsg || "Check the 11 digits and try again."}</p>
                    <Button onClick={() => setStep(steps.indexOf("NIN"))}>Retry NIN</Button>
                  </div>
                )}

                {lookupStatus === "too_many" && (
                  <div className="space-y-4 text-center py-4">
                    <AlertTriangle className="h-10 w-10 text-[var(--lodale-danger)] mx-auto" />
                    <h2 className="font-display text-xl font-bold">Too many attempts</h2>
                    <p className="text-sm text-[var(--lodale-ink-muted)]">{lookupErrorMsg}</p>
                    <div className="flex justify-center gap-3">
                      <Button variant="secondary" onClick={() => setStep(steps.indexOf("NIN"))}>Back</Button>
                      <a href="mailto:support@lodale.com" className="inline-flex items-center text-sm font-semibold text-[var(--lodale-primary)] hover:underline">
                        Contact Support
                      </a>
                    </div>
                  </div>
                )}

                {lookupStatus === "down" && (
                  <div className="space-y-4 py-2">
                    <AlertTriangle className="h-10 w-10 text-[var(--lodale-warning)]" />
                    <h2 className="font-display text-xl font-bold">Verification service unavailable</h2>
                    <p className="text-sm text-[var(--lodale-ink-muted)]">
                      This is on our side — we saved your progress. Leave your email and we will notify you as soon as NIN lookup is back.
                    </p>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <Input id="down-notify" placeholder="you@example.com" value={notifyEmail} onChange={(e) => setNotifyEmail(e.target.value)} />
                      </div>
                      <Button
                        onClick={() => {
                          triggerToast("We saved your progress and will notify you.", "success");
                          setStep(steps.indexOf("NIN"));
                        }}
                      >
                        Notify me
                      </Button>
                    </div>
                  </div>
                )}

                {lookupStatus === "already_registered" && (
                  <div className="space-y-4 text-center py-4">
                    <ShieldCheck className="h-10 w-10 text-[var(--lodale-info)] mx-auto" />
                    <h2 className="font-display text-xl font-bold">NIN already registered for this role</h2>
                    <p className="text-sm text-[var(--lodale-ink-muted)]">Sign in to your existing account or reset your password.</p>
                    <div className="flex justify-center gap-3">
                      <Button onClick={() => navigate("/login")}>Sign in</Button>
                      <Button variant="secondary" onClick={() => navigate("/forgot-password")}>Recover password</Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* STEP: CONTACT */}
          {currentStepName === "Contact" && (
            <Card>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <h1 className="font-display text-2xl font-bold">Contact & Password</h1>
                  <Badge variant="verified"><Lock className="h-3 w-3" /> {lockedName}</Badge>
                </div>

                <Input
                  id="su-email"
                  label="Email"
                  type="email"
                  value={email}
                  disabled={Boolean(inviteContext?.email)}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <Input
                      id="su-phone"
                      label="Phone Number"
                      value={phone}
                      disabled={Boolean(inviteContext?.phone)}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+234 803 000 0000"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setOtpSent(true);
                      triggerToast("Mock OTP sent: use 123456", "info");
                    }}
                  >
                    {otpSent ? "Resend code" : "Send code"}
                  </Button>
                </div>

                {otpSent && !otpVerified && (
                  <div className="flex items-end gap-2 rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3">
                    <div className="flex-1">
                      <Input id="su-otp" label="One-time code (mock: 123456)" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} maxLength={6} />
                    </div>
                    <Button
                      type="button"
                      onClick={() => {
                        if (otpCode.trim().length >= 4) {
                          setOtpVerified(true);
                          triggerToast("Phone confirmed.", "success");
                        } else {
                          triggerToast("Enter the 6-digit code.", "error");
                        }
                      }}
                    >
                      Confirm
                    </Button>
                    <PreviewTag />
                  </div>
                )}
                {otpVerified && <Badge variant="verified"><Check className="h-3 w-3" /> Phone confirmed</Badge>}

                <div className="relative">
                  <Input
                    id="su-pw"
                    label="Password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-8 text-[var(--lodale-ink-muted)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                <ul className="space-y-1 text-xs">
                  {passwordRules.map((r) => (
                    <li key={r.label} className={`flex items-center gap-1.5 ${r.ok ? "text-[var(--lodale-success)]" : "text-[var(--lodale-ink-muted)]"}`}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> {r.label}
                    </li>
                  ))}
                </ul>

                <div className="flex justify-end pt-2">
                  <Button
                    disabled={!email.trim() || !phone.trim() || !passwordValid}
                    onClick={() => setStep(steps.indexOf("Details"))}
                  >
                    Continue
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP: DETAILS */}
          {currentStepName === "Details" && (
            <Card>
              <CardContent className="space-y-5">
                <h1 className="font-display text-2xl font-bold capitalize">{role} Details</h1>

                {role === "landlord" && (
                  <div className="space-y-4">
                    <Input
                      id="su-propcount"
                      label="Approximate number of properties (optional)"
                      type="number"
                      min="1"
                      value={propertyCount}
                      onChange={(e) => setPropertyCount(e.target.value)}
                      placeholder="e.g. 3"
                    />
                    <div className="rounded-[14px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--lodale-ink)]">Platform Fee &amp; Payment Policy</span>
                        <Badge variant="warning">Pending legal review</Badge>
                      </div>
                      <p className="text-[var(--lodale-ink-muted)]">
                        Lodale deducts a 3% platform fee from every rent payment collected through Lodale before payout to your bank account. All rent and tenancy fees must be paid through Lodale.
                      </p>
                    </div>
                  </div>
                )}

                {role === "manager" && (
                  <div className="rounded-[16px] border border-[var(--lodale-border)] bg-[var(--lodale-surface-muted)] p-4 space-y-2 text-sm">
                    <p><strong>Inviting Landlord:</strong> {inviteContext?.landlordName || "Landlord"}</p>
                    <p><strong>Assigned Properties:</strong> {(inviteContext?.properties || []).join(", ") || "All assigned properties"}</p>
                    <Checkbox
                      checked={managerAccepted}
                      onChange={() => setManagerAccepted((a) => !a)}
                      label="I accept this manager invitation and its permission scope."
                    />
                  </div>
                )}

                {role === "tenant" && (
                  <p className="text-sm text-[var(--lodale-ink-muted)]">
                    Your identity and contact details are ready. Finish creating your tenant account to start searching and applying.
                  </p>
                )}

                {submitErr && (
                  <p className="text-sm text-[var(--lodale-danger)]">{submitErr}</p>
                )}

                <div className="flex justify-between">
                  <Button variant="ghost" onClick={() => setStep(steps.indexOf("Contact"))}>Back</Button>
                  <Button
                    loading={submitting}
                    disabled={role === "manager" && !managerAccepted}
                    onClick={handleFinishAccount}
                  >
                    Create Account
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* STEP: WELCOME */}
          {currentStepName === "Welcome" && (
            <Card>
              <CardContent className="space-y-5 text-center py-6">
                <div className="mx-auto h-14 w-14 rounded-full bg-[var(--lodale-success-soft)] text-[var(--lodale-success)] flex items-center justify-center">
                  <Sparkles className="h-7 w-7" />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-center">
                    <Badge variant={isPendingReview ? "pending" : "verified"}>
                      {isPendingReview ? "Pending Manual Review" : "ID Verified"}
                    </Badge>
                  </div>
                  <h1 className="font-display text-2xl font-bold">Welcome to Lodale, {splitName(lockedName).firstName || "Friend"}!</h1>
                  <p className="text-sm text-[var(--lodale-ink-muted)]">
                    {isPendingReview
                      ? "Your alternative ID is under review. You can explore your dashboard while we verify it."
                      : "Your identity is confirmed and your account is ready."}
                  </p>
                </div>

                <div className="flex justify-center">
                  <Switch checked={guidedTour} onChange={setGuidedTour} label="Show me a quick guided tour" />
                </div>

                <Button onClick={() => navigate(dashboardPath)}>Go to Dashboard</Button>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
