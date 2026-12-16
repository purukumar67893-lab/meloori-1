import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Heart,
  History,
  KeyRound,
  ListMusic,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  changeUserPassword,
  formatFirebaseAuthError,
  refreshAuthUser,
  requestPasswordReset,
  resendVerificationEmail,
  updateUserAccountProfile,
  type AuthUser,
} from '../lib/firebase';
import type { UserProfileData, ViewRoute } from '../types/music';

interface AccountViewProps {
  authUser: AuthUser;
  profile: UserProfileData | null;
  likedCount: number;
  playlistsCount: number;
  recentCount: number;
  authBusy: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onProfileUpdated: (profile: UserProfileData) => void;
  onAccountVerified?: (user: AuthUser) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNavigate: (route: ViewRoute) => void;
}

const GENRE_OPTIONS = [
  'Pop Hits',
  'Lo-Fi & Chill',
  'Hip-Hop & Trap',
  'Bollywood & Desi',
  'Electronic & Dance',
  'Phonk & Drift',
  'R&B & Soul',
  'Rock & Alt',
  'Acoustic & Indie',
  'Workout & Gym',
];

const TIMEZONE_OPTIONS = [
  'UTC',
  'America/Los_Angeles',
  'America/New_York',
  'America/Chicago',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function AccountView({
  authUser,
  profile,
  likedCount,
  playlistsCount,
  recentCount,
  authBusy,
  syncError = null,
  onRetrySync,
  onProfileUpdated,
  onAccountVerified,
  onSignOut,
  onNavigate,
}: AccountViewProps) {
  const detectedTz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();

  const [displayName, setDisplayName] = useState(
    profile?.displayName || authUser.displayName || authUser.email?.split('@')[0] || ''
  );
  const [bio, setBio] = useState(profile?.bio || '');
  const [favoriteGenre, setFavoriteGenre] = useState(profile?.favoriteGenre || '');
  const [timezone, setTimezone] = useState(profile?.timezone || detectedTz);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSaved, setProfileSaved] = useState<string | null>(null);

  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || authUser.displayName || '');
    setBio(profile.bio || '');
    setFavoriteGenre(profile.favoriteGenre || '');
    setTimezone(profile.timezone || detectedTz);
  }, [profile, authUser.displayName, detectedTz]);

  const providerIds = authUser.providerData.map((p) => p.providerId).filter(Boolean);
  const hasPasswordProvider = providerIds.includes('password');
  const hasGoogleProvider = providerIds.includes('google.com');
  const userInitial = (displayName || authUser.email || 'M').trim().charAt(0).toUpperCase();

  const timezoneChoices = TIMEZONE_OPTIONS.includes(timezone)
    ? TIMEZONE_OPTIONS
    : [timezone, ...TIMEZONE_OPTIONS];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSaved(null);

    const cleanName = displayName.trim();
    if (cleanName.length < 1 || cleanName.length > 120) {
      setProfileError('Display name must be between 1 and 120 characters.');
      return;
    }
    if (bio.trim().length > 300) {
      setProfileError('Bio cannot exceed 300 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateUserAccountProfile({
        displayName: cleanName,
        bio: bio.trim(),
        favoriteGenre,
        timezone,
      });
      onProfileUpdated(updated);
      setProfileSaved('Your profile and preferences have been saved.');
    } catch (err) {
      setProfileError(formatFirebaseAuthError(err) || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(null);

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await changeUserPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordSaved('Your password has been updated.');
    } catch (err) {
      setPasswordError(formatFirebaseAuthError(err) || 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifyError(null);
    setVerifyMessage(null);
    setVerifyBusy(true);
    try {
      await resendVerificationEmail();
      setVerifyMessage(`Verification email sent to ${authUser.email}. Check your inbox and spam folder.`);
    } catch (err) {
      setVerifyError(formatFirebaseAuthError(err) || 'Could not send verification email right now.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    setVerifyError(null);
    setVerifyMessage(null);
    setVerifyBusy(true);
    try {
      const updated = await refreshAuthUser();
      if (updated?.emailVerified) {
        setVerifyMessage('Email verified! Cloud sync is now active across your devices.');
        await onAccountVerified?.(updated);
      } else {
        setVerifyError('Email is still unverified. Click the link in your inbox first, then tap this button.');
      }
    } catch (err) {
      setVerifyError(formatFirebaseAuthError(err) || 'Could not refresh verification status.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSendResetLink = async () => {
    if (!authUser.email) return;
    setPasswordError(null);
    setPasswordSaved(null);
    setSavingPassword(true);
    try {
      await requestPasswordReset(authUser.email);
      setPasswordSaved(`Password reset email sent to ${authUser.email}.`);
    } catch (err) {
      setPasswordError(formatFirebaseAuthError(err) || 'Unable to send reset email.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Profile Header */}
      <section
        aria-labelledby="account-dashboard-title"
        className="rounded-2xl bg-[#141418] border border-white/[0.08] p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
      >
        <div className="flex items-center gap-4 min-w-0">
          {authUser.photoURL ? (
            <img
              src={authUser.photoURL}
              alt={displayName || 'Profile avatar'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover ring-2 ring-white/15 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#D81B43]/25 text-[#FF4D6D] text-2xl font-bold flex items-center justify-center ring-2 ring-[#FF4D6D]/30 shrink-0">
              {userInitial}
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                id="account-dashboard-title"
                className="font-display text-2xl font-bold text-white truncate"
              >
                {displayName || 'Meloori Member'}
              </h1>
              {authUser.emailVerified ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-medium text-emerald-300">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  Verified · Cloud Sync Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[11px] font-medium text-amber-200">
                  <AlertCircle className="w-3 h-3" aria-hidden="true" />
                  Email Verification Pending
                </span>
              )}
            </div>
            <p className="text-sm text-zinc-400 truncate">{authUser.email}</p>
            <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
              <span>
                Sign-in:{' '}
                {[hasGoogleProvider && 'Google', hasPasswordProvider && 'Email & Password']
                  .filter(Boolean)
                  .join(' + ') || 'Meloori Account'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-zinc-400">
                ID: {authUser.uid.slice(0, 8)}...
              </span>
              {profile?.createdAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Joined {new Date(profile.createdAt).toLocaleDateString()}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={authBusy}
          onClick={() => void onSignOut()}
          className="h-10 px-4 rounded-lg bg-white/[0.06] hover:bg-red-500/20 border border-white/[0.08] hover:border-red-500/30 text-sm font-medium text-zinc-200 hover:text-red-200 inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>{authBusy ? 'Signing out...' : 'Sign Out'}</span>
        </button>
      </section>

      {!authUser.emailVerified && (
        <section
          aria-label="Email verification notice"
          className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-semibold text-amber-100">
                Verify {authUser.email} to enable cross-device cloud sync
              </div>
              <p className="text-xs text-amber-200/80">
                Your liked songs, playlists, and listening history are saved on this device now and will automatically sync to your cloud account once verified.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleCheckVerified}
                className="h-9 px-3.5 rounded-lg bg-[#1ED760] hover:bg-[#1FDF64] text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${verifyBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>I&apos;ve Verified</span>
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleResendVerification}
                className="h-9 px-3.5 rounded-lg bg-white/[0.1] hover:bg-white/[0.16] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                Resend Email
              </button>
            </div>
          </div>
          {verifyMessage && (
            <div className="text-xs text-emerald-200">{verifyMessage}</div>
          )}
          {verifyError && (
            <div className="text-xs text-red-200">{verifyError}</div>
          )}
        </section>
      )}

      {syncError && (
        <div
          role="alert"
          className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
          {onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Sync</span>
            </button>
          )}
        </div>
      )}

      {/* Quick Library Stats */}
      <section aria-label="Account library summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'library', tab: 'liked' })}
          className="rounded-xl bg-[#141418] hover:bg-[#1B1B22] border border-white/[0.08] p-4 flex items-center justify-between text-left transition-colors cursor-pointer"
        >
          <div>
            <div className="text-xs font-medium text-zinc-400">Liked Songs</div>
            <div className="font-display text-2xl font-bold text-white mt-1 tabular-nums">{likedCount}</div>
          </div>
          <Heart className="w-5 h-5 text-[#FF4D6D]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'library', tab: 'playlists' })}
          className="rounded-xl bg-[#141418] hover:bg-[#1B1B22] border border-white/[0.08] p-4 flex items-center justify-between text-left transition-colors cursor-pointer"
        >
          <div>
            <div className="text-xs font-medium text-zinc-400">Custom Playlists</div>
            <div className="font-display text-2xl font-bold text-white mt-1 tabular-nums">{playlistsCount}</div>
          </div>
          <ListMusic className="w-5 h-5 text-zinc-300" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ view: 'library', tab: 'recent' })}
          className="rounded-xl bg-[#141418] hover:bg-[#1B1B22] border border-white/[0.08] p-4 flex items-center justify-between text-left transition-colors cursor-pointer"
        >
          <div>
            <div className="text-xs font-medium text-zinc-400">Recently Played</div>
            <div className="font-display text-2xl font-bold text-white mt-1 tabular-nums">{recentCount}</div>
          </div>
          <History className="w-5 h-5 text-zinc-300" aria-hidden="true" />
        </button>
      </section>

      {/* Profile Settings + Security Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Edit Profile Form */}
        <section
          aria-labelledby="account-profile-heading"
          className="rounded-2xl bg-[#141418] border border-white/[0.08] p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <UserIcon className="w-5 h-5 text-[#FF4D6D]" aria-hidden="true" />
            <div>
              <h2 id="account-profile-heading" className="font-display text-lg font-semibold text-white">
                Profile &amp; Preferences
              </h2>
              <p className="text-xs text-zinc-400">Update your display name, mood preference, and bio.</p>
            </div>
          </div>

          {profileError && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 flex items-start gap-2 text-xs text-red-100"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{profileError}</span>
            </div>
          )}

          {profileSaved && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-start gap-2 text-xs text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{profileSaved}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="profile-display-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#FF4D6D]"
              />
            </div>

            <div>
              <label htmlFor="profile-email-readonly" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Account Email
              </label>
              <input
                id="profile-email-readonly"
                type="email"
                readOnly
                value={authUser.email || ''}
                className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12]/60 border border-white/[0.06] text-sm text-zinc-400 cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-genre" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Favorite Mood / Genre
                </label>
                <select
                  id="profile-genre"
                  value={favoriteGenre}
                  onChange={(e) => setFavoriteGenre(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#FF4D6D]"
                >
                  <option value="">Select a genre</option>
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="profile-timezone" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Timezone
                </label>
                <select
                  id="profile-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white focus:outline-none focus:border-[#FF4D6D]"
                >
                  {timezoneChoices.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="profile-bio" className="text-xs font-medium text-zinc-300">
                  Listener Bio
                </label>
                <span className="text-[11px] text-zinc-500 font-mono tabular-nums">{bio.length}/300</span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell fellow listeners what moods or playlists move you..."
                className="w-full p-3 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D] resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="h-10 px-5 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{savingProfile ? 'Saving changes...' : 'Save Profile'}</span>
            </button>
          </form>
        </section>

        {/* Security & Password Settings */}
        <section
          aria-labelledby="account-security-heading"
          className="rounded-2xl bg-[#141418] border border-white/[0.08] p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#FF4D6D]" aria-hidden="true" />
            <div>
              <h2 id="account-security-heading" className="font-display text-lg font-semibold text-white">
                Account Security
              </h2>
              <p className="text-xs text-zinc-400">Manage authentication methods and password security.</p>
            </div>
          </div>

          {passwordError && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 flex items-start gap-2 text-xs text-red-100"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordSaved && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-start gap-2 text-xs text-emerald-100"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{passwordSaved}</span>
            </div>
          )}

          {hasPasswordProvider ? (
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label htmlFor="security-current-pass" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    id="security-current-pass"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full h-10 pl-3.5 pr-10 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((s) => !s)}
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="security-new-pass" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  New Password (minimum 8 characters)
                </label>
                <input
                  id="security-new-pass"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Choose a new password"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                />
              </div>

              <div>
                <label htmlFor="security-confirm-pass" className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  id="security-confirm-pass"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#0E0E12] border border-white/[0.1] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF4D6D]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="h-10 px-5 rounded-lg bg-[#D81B43] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {savingPassword && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
                </button>

                <button
                  type="button"
                  disabled={savingPassword}
                  onClick={handleSendResetLink}
                  className="h-10 px-4 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-zinc-200 transition-colors cursor-pointer"
                >
                  Send Reset Email
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl bg-[#0E0E12] border border-white/[0.08] p-4 space-y-2 text-xs text-zinc-300">
              <div className="font-semibold text-white">Signed in with Google</div>
              <p className="text-zinc-400 leading-relaxed">
                Your authentication and password security are managed by your Google account ({authUser.email}).
                Your library and profile are isolated to your verified account.
              </p>
            </div>
          )}

          <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between gap-3 text-xs text-zinc-400">
            <span>Session stays active across refreshes until you sign out.</span>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void onSignOut()}
              className="text-red-300 hover:text-red-200 font-semibold shrink-0 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
