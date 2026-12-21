import React, { useState } from 'react';
import { Staff } from '../types';
import { 
  Building2, 
  Lock, 
  Mail, 
  Eye, 
  EyeOff, 
  Shield, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  UserCheck,
  KeyRound,
  Check
} from 'lucide-react';
import { getStoredStaffList, updateStoredStaff } from '../data';
import { isStaffDeleted } from '../utils/deletedRecords';
import { fetchCloudStaffNow } from '../firebaseSync';
import { 
  verifyStaffCredentials, 
  forceChangeStaffPassword, 
  migrateStaffMember,
  mergeStaffPreservingNewerPassword
} from '../auth/passwordService';

interface LoginPageProps {
  allStaff: Staff[];
  onLoginSuccess: (user: Staff) => void;
}

export default function LoginPage({ allStaff, onLoginSuccess }: LoginPageProps) {
  // Combine allStaff with stored staff directory so newly recruited employees can log in
  const combinedStaffList = React.useMemo(() => {
    const storedStaff = getStoredStaffList();
    const activeProps = (allStaff || []).filter(s => s && !isStaffDeleted(s));
    const existing = new Set(activeProps.map(s => s.id));
    const missing = storedStaff.filter(s => s && !existing.has(s.id) && !isStaffDeleted(s));
    return [...activeProps, ...missing];
  }, [allStaff]);

  // Check if current URL is /admin or hash/search contains admin
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const search = window.location.search.toLowerCase();
      return path.includes('/admin') || hash.includes('admin') || search.includes('admin=true');
    }
    return false;
  });

  React.useEffect(() => {
    const checkAdminRoute = () => {
      if (typeof window !== 'undefined') {
        const path = window.location.pathname.toLowerCase();
        const hash = window.location.hash.toLowerCase();
        const search = window.location.search.toLowerCase();
        setIsAdminRoute(path.includes('/admin') || hash.includes('admin') || search.includes('admin=true'));
      }
    };
    window.addEventListener('popstate', checkAdminRoute);
    window.addEventListener('hashchange', checkAdminRoute);
    return () => {
      window.removeEventListener('popstate', checkAdminRoute);
      window.removeEventListener('hashchange', checkAdminRoute);
    };
  }, []);

  const [email, setEmail] = useState(isAdminRoute ? 'sandeep.sharma@growmore.com' : '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('emp_1');

  // Forced Password Change State (triggered when mustChangePassword === true)
  const [forceChangeUser, setForceChangeUser] = useState<Staff | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forceChangeError, setForceChangeError] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const handleQuickSelectStaff = (staffMember: Staff) => {
    setSelectedStaffId(staffMember.id);
    setEmail(staffMember.email);
    setPassword('');
    setErrorMessage('');
  };

  const handleAdminDirectLogin = (staffMember: Staff) => {
    if (!isAdminRoute) return;
    const migrated = migrateStaffMember(staffMember);
    if (migrated.mustChangePassword) {
      setForceChangeUser(migrated);
    } else {
      onLoginSuccess(migrated);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const storedFallback = getStoredStaffList();

      // Pull latest cloud staff records (with short timeout) so Admin password changes apply immediately on any browser/device
      let cloudStaff: Staff[] = [];
      try {
        cloudStaff = await Promise.race([
          fetchCloudStaffNow().catch(() => [] as Staff[]),
          new Promise<Staff[]>(resolve => setTimeout(() => resolve([]), 2500))
        ]);
      } catch {}

      const mergedById = new Map<string, Staff>();
      for (const list of [combinedStaffList, storedFallback, cloudStaff]) {
        for (const member of list || []) {
          if (!member?.id || isStaffDeleted(member)) continue;
          mergedById.set(member.id, mergeStaffPreservingNewerPassword(mergedById.get(member.id), member));
        }
      }
      const authoritativeList = Array.from(mergedById.values());

      const targetUserRaw = normalizedEmail
        ? authoritativeList.find(s => (s.email || '').trim().toLowerCase() === normalizedEmail)
        : authoritativeList.find(s => s.id === selectedStaffId);

      if (!targetUserRaw) {
        setErrorMessage('Invalid Email Address. Please enter your valid registered staff email.');
        setIsLoading(false);
        return;
      }

      const targetUser = migrateStaffMember(targetUserRaw);

      if (!password.trim()) {
        setErrorMessage(`Please enter your password for ${targetUser.name}`);
        setIsLoading(false);
        return;
      }

      // Verify credentials using bcrypt (old passwords never accepted after change)
      const verification = verifyStaffCredentials(targetUser, password);
      if (!verification.isValid) {
        setErrorMessage(`Incorrect password for ${targetUser.name}.`);
        setIsLoading(false);
        return;
      }

      const authenticatedUser = verification.updatedStaff || targetUser;
      if (verification.updatedStaff) {
        updateStoredStaff(verification.updatedStaff);
      }

      // Check if user must set a new password
      if (authenticatedUser.mustChangePassword) {
        setForceChangeUser(authenticatedUser);
        setIsLoading(false);
        return;
      }

      setIsLoading(false);
      onLoginSuccess(authenticatedUser);
    } catch {
      setErrorMessage('Unable to verify login credentials right now. Please try again.');
      setIsLoading(false);
    }
  };

  const handleForceChangeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forceChangeUser) return;
    setForceChangeError('');

    if (!newPassword || newPassword.trim().length < 6) {
      setForceChangeError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setForceChangeError('New passwords do not match. Please verify and re-enter.');
      return;
    }

    setIsUpdatingPassword(true);
    setTimeout(() => {
      try {
        const updated = forceChangeStaffPassword(forceChangeUser, newPassword);
        updateStoredStaff(updated);
        setIsUpdatingPassword(false);
        setForceChangeUser(null);
        alert(`Password successfully updated for ${updated.name}! Welcome to Growmore CRM.`);
        onLoginSuccess(updated);
      } catch (err: any) {
        setForceChangeError(err?.message || 'Failed to update password');
        setIsUpdatingPassword(false);
      }
    }, 400);
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden">
      {/* Dynamic Background Glow Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-[#00AFD1]/15 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-purple-600/15 rounded-full blur-[140px] pointer-events-none" />
      
      {/* Forced Password Change Modal Overlay */}
      {forceChangeUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-6 text-white animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3.5 pb-4 border-b border-slate-800">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white">Password Change Required</h3>
                <p className="text-xs text-slate-400 font-medium">Temporary password active for <strong>{forceChangeUser.name}</strong></p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 space-y-1">
              <p className="font-bold">🔐 Security Policy Notice:</p>
              <p className="text-[11.5px] text-amber-200/90 leading-relaxed">
                You logged in with a temporary administrator password. You must set a new secure permanent password to proceed into Growmore CRM.
              </p>
            </div>

            {forceChangeError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{forceChangeError}</span>
              </div>
            )}

            <form onSubmit={handleForceChangeSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                  NEW PERMANENT PASSWORD (MIN 6 CHARACTERS)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-3 pl-10 pr-10 text-xs font-bold text-white placeholder-slate-500 focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1] focus:outline-none transition-colors font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(v => !v)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">
                  CONFIRM NEW PASSWORD
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl py-3 pl-10 pr-4 text-xs font-bold text-white placeholder-slate-500 focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1] focus:outline-none transition-colors font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setForceChangeUser(null)}
                  className="px-4 py-3 rounded-xl border border-slate-700 text-slate-400 text-xs font-bold hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingPassword || !newPassword || !confirmPassword}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#00AFD1] hover:bg-[#0099b8] disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-[#00AFD1]/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {isUpdatingPassword ? (
                    <span>Hashing & Saving...</span>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Save & Enter CRM</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="w-full max-w-4xl bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 z-10">
        
        {/* Left Column: Brand Showcase & Enterprise Notice (5 Cols) */}
        <div className="lg:col-span-5 bg-gradient-to-br from-slate-900 via-slate-900 to-[#00AFD1]/20 p-8 lg:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800/80 relative">
          <div>
            {/* Logo */}
            <div className="flex items-center gap-3.5 mb-8">
              <div className="w-12 h-12 rounded-2xl bg-white border border-white/80 p-1 flex items-center justify-center shadow-md overflow-hidden shrink-0">
                <img src="/gm-logo.png" alt="Growmore CRM Logo" className="w-full h-full object-contain" />
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight uppercase" style={{ color: '#ffffff' }}>
                  Growmore <span className="text-[#00AFD1]" style={{ color: '#00AFD1' }}>CRM</span>
                </h1>
                <p className="text-[11px] font-bold tracking-wider" style={{ color: '#94a3b8' }}>
                  REAL ESTATE SALES ENGINE
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00AFD1]/10 text-[#00AFD1] text-xs font-bold border border-[#00AFD1]/30">
                <Shield className="w-3.5 h-3.5" />
                {isAdminRoute ? 'Admin Portal Access (/admin)' : 'Enterprise Portal v3.2'}
              </span>
              <h2 className="text-2xl font-black leading-tight" style={{ color: '#ffffff' }}>
                {isAdminRoute ? 'Admin Staff Account Switcher' : 'Staff Authentication & Secure Access'}
              </h2>
              <p className="text-xs leading-relaxed font-normal" style={{ color: '#94a3b8' }}>
                {isAdminRoute 
                  ? 'Admin access mode enabled. Click any staff profile to test 1-click sign in as any employee.'
                  : 'Enter your assigned email address and password to sign in to your CRM workspace. Passwords are stored exclusively as bcrypt hashes.'
                }
              </p>
            </div>

            {/* Admin-only Staff Team Roster Showcase */}
            {isAdminRoute && (
              <div className="mt-6 pt-5 border-t border-slate-800/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5" style={{ color: '#94a3b8' }}>
                    <Sparkles className="w-3 h-3 text-[#00AFD1]" />
                    ALL STAFF ACCOUNTS ({combinedStaffList.length})
                  </span>
                  <span className="text-[9.5px] font-bold text-[#00AFD1] bg-[#00AFD1]/10 px-2 py-0.5 rounded-full border border-[#00AFD1]/30">
                    Admin 1-Click
                  </span>
                </div>
                
                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-700">
                  {combinedStaffList.map(s => (
                    <button
                      key={`roster-${s.id}`}
                      type="button"
                      onClick={() => handleAdminDirectLogin(s)}
                      className="flex flex-col items-center shrink-0 group focus:outline-none cursor-pointer"
                      title={`Click to 1-click login as ${s.name} (${s.role})`}
                    >
                      <div className="relative">
                        <img 
                          src={s.avatar} 
                          alt={s.name} 
                          className="w-10 h-10 rounded-xl object-cover object-top border-2 border-slate-700 group-hover:border-[#00AFD1] group-hover:scale-105 transition-all shadow-md"
                        />
                        {s.location && (
                          <span className="absolute -bottom-1 -right-1 text-[8px] font-extrabold bg-slate-950 text-[#00AFD1] px-1 rounded border border-slate-800">
                            {s.location.substring(0, 3)}
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] font-bold mt-1 max-w-[60px] truncate text-center group-hover:text-white" style={{ color: '#cbd5e1' }}>
                        {s.name.split(' ')[0]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Form & Optional Admin Account Selector (7 Cols) */}
        <div className="lg:col-span-7 p-8 lg:p-10 flex flex-col justify-between space-y-6 bg-slate-900/50">
          
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-bold tracking-tight" style={{ color: '#ffffff' }}>
                {isAdminRoute ? 'Admin Staff Sign In' : 'Employee Sign In'}
              </h3>
              <p className="text-xs mt-1" style={{ color: '#94a3b8' }}>
                {isAdminRoute 
                  ? 'Click any staff profile below to sign in, or enter credentials.' 
                  : 'Please enter your registered staff email and password.'
                }
              </p>
            </div>

            {/* Error Notification Banner */}
            {errorMessage && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2.5 animate-in fade-in duration-150">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Main Login Form */}
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              
              {/* Email Input */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black uppercase tracking-widest login-label" style={{ color: '#94a3b8' }}>
                  STAFF EMAIL ADDRESS
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@growmore.com"
                    style={{ color: '#ffffff', WebkitTextFillColor: '#ffffff', backgroundColor: '#090d16', caretColor: '#00AFD1' }}
                    className="login-input w-full bg-[#090d16] border border-slate-700 rounded-xl py-3 pl-10 pr-4 text-xs font-bold text-white placeholder-slate-500 focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Password Input */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label className="block text-[10px] font-black uppercase tracking-widest login-label" style={{ color: '#94a3b8' }}>
                    PASSWORD
                  </label>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    style={{ color: '#ffffff', WebkitTextFillColor: '#ffffff', backgroundColor: '#090d16', caretColor: '#00AFD1' }}
                    className="login-input w-full bg-[#090d16] border border-slate-700 rounded-xl py-3 pl-10 pr-10 text-xs font-bold text-white placeholder-slate-500 focus:border-[#00AFD1] focus:ring-1 focus:ring-[#00AFD1] focus:outline-none transition-colors font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Sign In Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                style={{ backgroundColor: '#00AFD1', color: '#090d16' }}
                className="w-full py-3.5 px-6 rounded-xl bg-[#00AFD1] hover:bg-[#0099b8] text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-[#00AFD1]/20 transition-all cursor-pointer flex items-center justify-center gap-2 group disabled:opacity-50 mt-2"
              >
                {isLoading ? (
                  <span>Authenticating...</span>
                ) : (
                  <>
                    <span>Sign In to CRM</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Quick Staff Account Selector Grid - ONLY Visible on /admin Route */}
          {isAdminRoute && (
            <div className="space-y-3 pt-4 border-t border-slate-800/80">
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <UserCheck className="w-3 h-3 text-[#00AFD1]" />
                  ADMIN 1-CLICK STAFF SELECTOR ({combinedStaffList.length} ACCOUNTS)
                </span>
                <span className="text-[10px] text-slate-500 font-mono">1-Click Sign In</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                {combinedStaffList.map(s => {
                  const isSelected = email.toLowerCase() === s.email.toLowerCase();
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleAdminDirectLogin(s)}
                      className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#00AFD1]/20 border-[#00AFD1] text-white shadow-md ring-1 ring-[#00AFD1]'
                          : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <img
                        src={s.avatar}
                        alt={s.name}
                        className="w-8 h-8 rounded-lg object-cover object-top shrink-0 border border-slate-700 shadow-sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold text-white truncate leading-tight">{s.name}</p>
                        <p className="text-[9.5px] font-medium text-slate-400 truncate flex items-center gap-1">
                          <span>{s.role}</span>
                          {s.location && (
                            <span className="text-[8px] bg-slate-800 text-[#00AFD1] px-1 rounded font-mono">
                              {s.location.substring(0, 3)}
                            </span>
                          )}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
