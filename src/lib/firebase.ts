import { initializeApp } from 'firebase/app';
import {
  applyActionCode,
  browserLocalPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  TrackItem,
  UserPlaylist,
  UserProfileData,
} from '../types/music';

export type AuthUser = User;

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

if (typeof window !== 'undefined') {
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to Firebase default persistence if storage is restricted
  });
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export function formatFirebaseAuthError(error: unknown): string | null {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';

  if (code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in window was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Sign-in popup was blocked by your browser. Please allow popups for Meloori and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized in Firebase Authentication yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & password sign-in is not enabled in Firebase Authentication yet. Use Continue with Google, or enable Email/Password in Firebase Console → Authentication → Sign-in method.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Please choose at least 6 characters with a mix of letters and numbers.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled. Please contact support.';
  }
  if (code === 'auth/expired-action-code') {
    return 'This verification or reset link has expired. Please request a new one.';
  }
  if (code === 'auth/invalid-action-code') {
    return 'This verification or reset link is invalid or has already been used.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'For your security, please verify your current password or sign in again before updating security settings.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error during authentication. Please check your connection and try again.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Authentication failed. Please try again.';
}

function getActionUrl(path = '/auth'): { url: string } | undefined {
  if (typeof window === 'undefined') return undefined;
  const origin = window.location.origin;
  if (!origin.startsWith('http://') && !origin.startsWith('https://')) {
    return undefined;
  }
  return { url: `${origin}${path}` };
}

function isContinueUriError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : '';
  return (
    code === 'auth/unauthorized-continue-uri' ||
    code === 'auth/invalid-continue-uri' ||
    code === 'auth/missing-continue-uri'
  );
}

async function sendVerificationWithFallback(user: User): Promise<void> {
  const actionCfg = getActionUrl('/auth');
  try {
    await sendEmailVerification(user, actionCfg);
  } catch (error) {
    if (actionCfg && isContinueUriError(error)) {
      await sendEmailVerification(user);
      return;
    }
    throw error;
  }
}

export async function signUpWithEmail(
  displayName: string,
  email: string,
  password: string
): Promise<{ user: User; verificationSent: boolean }> {
  const cleanName = displayName.trim().slice(0, 120);
  const cleanEmail = email.trim();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (cleanName) {
    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch {
      // Non-fatal profile name update
    }
  }
  let verificationSent = false;
  try {
    await sendVerificationWithFallback(cred.user);
    verificationSent = true;
  } catch {
    // Account creation succeeded; user can resend verification later without losing account
  }
  return { user: cred.user, verificationSent };
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

function isEmbeddedInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|WhatsApp|Snapchat|Twitter|;\s*wv\b/i.test(ua);
}

export async function signInWithGoogle(preferRedirect = false): Promise<User | null> {
  if (preferRedirect || isEmbeddedInAppBrowser()) {
    await signInWithRedirect(auth, googleProvider);
    return null;
  }
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: string }).code || '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw error;
  }
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function checkGoogleRedirectResult(): Promise<User | null> {
  const res = await getRedirectResult(auth);
  return res?.user ?? null;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  const actionCfg = getActionUrl('/auth');
  try {
    await sendPasswordResetEmail(auth, cleanEmail, actionCfg);
  } catch (error) {
    if (actionCfg && isContinueUriError(error)) {
      await sendPasswordResetEmail(auth, cleanEmail);
      return;
    }
    throw error;
  }
}

export async function checkPasswordResetCode(oobCode: string): Promise<string> {
  return verifyPasswordResetCode(auth, oobCode);
}

export async function completePasswordReset(oobCode: string, newPassword: string): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function applyEmailVerificationCode(oobCode: string): Promise<User | null> {
  await applyActionCode(auth, oobCode);
  if (auth.currentUser) {
    await auth.currentUser.reload();
    return auth.currentUser;
  }
  return null;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Please sign in first to resend a verification email.');
  }
  await sendVerificationWithFallback(auth.currentUser);
}

export async function refreshAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function changeUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Please sign in with an email account before changing your password.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DEFAULT_PROFILE_LIMIT = 15;

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && VALID_ID_RE.test(id);
}

function getSafeTimezone(preferred?: string): string {
  const candidate = (preferred || '').trim();
  if (candidate.length >= 2 && candidate.length <= 64) {
    return candidate;
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.length >= 2 && tz.length <= 64 ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

function timestampToIso(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  return undefined;
}

export async function syncSignedInUserProfile(user: User): Promise<UserProfileData | null> {
  if (!user.email || !user.emailVerified || !isValidFirestoreId(user.uid)) {
    return null;
  }

  const fallbackName = (user.displayName?.trim() || user.email.split('@')[0] || 'Meloori Listener').slice(0, 120);
  const resolvedTz = getSafeTimezone();
  const providerIds = user.providerData.map((p) => p.providerId).filter(Boolean);

  const profilePath = `user_profiles/${user.uid}`;
  const profileRef = doc(db, 'user_profiles', user.uid);
  let loadedProfile: UserProfileData = {
    uid: user.uid,
    displayName: fallbackName,
    bio: '',
    favoriteGenre: '',
    timezone: resolvedTz,
    email: user.email,
    emailVerified: user.emailVerified,
    providerIds,
  };

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid: user.uid,
        displayName: fallbackName,
        bio: '',
        favoriteGenre: '',
        dailyLimit: DEFAULT_PROFILE_LIMIT,
        timezone: resolvedTz,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      const storedName =
        typeof existing.displayName === 'string' && existing.displayName.trim()
          ? existing.displayName.trim().slice(0, 120)
          : fallbackName;
      const storedBio = typeof existing.bio === 'string' ? existing.bio.slice(0, 300) : '';
      const storedGenre =
        typeof existing.favoriteGenre === 'string' ? existing.favoriteGenre.slice(0, 64) : '';
      const storedTz = getSafeTimezone(typeof existing.timezone === 'string' ? existing.timezone : resolvedTz);

      if (storedName !== existing.displayName || storedTz !== existing.timezone) {
        await updateDoc(profileRef, {
          displayName: storedName,
          timezone: storedTz,
          updatedAt: serverTimestamp(),
        });
      }

      loadedProfile = {
        uid: user.uid,
        displayName: storedName,
        bio: storedBio,
        favoriteGenre: storedGenre,
        timezone: storedTz,
        email: user.email,
        emailVerified: user.emailVerified,
        providerIds,
        createdAt: timestampToIso(existing.createdAt),
        updatedAt: timestampToIso(existing.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  const privatePath = `user_profiles/${user.uid}/private/account`;
  const privateRef = doc(db, 'user_profiles', user.uid, 'private', 'account');
  try {
    const privSnap = await getDoc(privateRef);
    const safeEmail = user.email.slice(0, 254);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: safeEmail,
        updatedAt: serverTimestamp(),
      });
    } else if (privSnap.data().email !== safeEmail) {
      await updateDoc(privateRef, {
        email: safeEmail,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return loadedProfile;
}

export async function updateUserAccountProfile(updates: {
  displayName: string;
  bio: string;
  favoriteGenre: string;
  timezone: string;
}): Promise<UserProfileData> {
  const user = auth.currentUser;
  if (!user || !user.email || !isValidFirestoreId(user.uid)) {
    throw new Error('Please sign in before updating your profile.');
  }

  const cleanName = updates.displayName.trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Display name is required.');
  }
  const cleanBio = updates.bio.trim().slice(0, 300);
  const cleanGenre = updates.favoriteGenre.trim().slice(0, 64);
  const cleanTz = getSafeTimezone(updates.timezone);

  if (user.displayName !== cleanName) {
    await updateProfile(user, { displayName: cleanName });
  }

  if (user.emailVerified) {
    const profilePath = `user_profiles/${user.uid}`;
    const profileRef = doc(db, 'user_profiles', user.uid);
    try {
      await updateDoc(profileRef, {
        displayName: cleanName,
        bio: cleanBio,
        favoriteGenre: cleanGenre,
        timezone: cleanTz,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, profilePath);
    }
  }

  return {
    uid: user.uid,
    displayName: cleanName,
    bio: cleanBio,
    favoriteGenre: cleanGenre,
    timezone: cleanTz,
    email: user.email,
    emailVerified: user.emailVerified,
    providerIds: user.providerData.map((p) => p.providerId).filter(Boolean),
    updatedAt: new Date().toISOString(),
  };
}

function toSavedTrackPayload(uid: string, track: TrackItem) {
  const artistNames = (track.artists || [])
    .map((a) => a?.name?.trim() || '')
    .filter(Boolean)
    .slice(0, 10)
    .map((name) => name.slice(0, 120));

  if (artistNames.length === 0) {
    artistNames.push('Meloori Artist');
  }

  const safeDurationSeconds =
    typeof track.durationSeconds === 'number' && Number.isFinite(track.durationSeconds)
      ? Math.max(0, Math.min(86400, Math.round(track.durationSeconds)))
      : 0;

  return {
    id: track.id,
    uid,
    title: (track.title?.trim() || 'Untitled Track').slice(0, 240),
    artistNames,
    artistId: (track.artists?.[0]?.id || '').slice(0, 128),
    albumName: (track.album?.name || '').slice(0, 200),
    albumId: (track.album?.id || '').slice(0, 128),
    duration: (track.duration || '').slice(0, 24),
    durationSeconds: safeDurationSeconds,
    thumbnail: (track.thumbnail || '').slice(0, 1024),
    itemType: track.itemType === 'video' ? ('video' as const) : ('song' as const),
    savedAt: serverTimestamp(),
  };
}

function fromSavedTrackDoc(raw: Record<string, unknown>): TrackItem | null {
  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = typeof raw.title === 'string' ? raw.title : '';
  if (!id || !title) return null;

  const artistNames = Array.isArray(raw.artistNames)
    ? raw.artistNames.filter((n): n is string => typeof n === 'string' && n.length > 0)
    : ['Meloori Artist'];
  const artistId = typeof raw.artistId === 'string' && raw.artistId ? raw.artistId : undefined;
  const albumName = typeof raw.albumName === 'string' ? raw.albumName : '';
  const albumId = typeof raw.albumId === 'string' && raw.albumId ? raw.albumId : undefined;
  const duration = typeof raw.duration === 'string' && raw.duration ? raw.duration : undefined;
  const durationSeconds =
    typeof raw.durationSeconds === 'number' && raw.durationSeconds > 0
      ? raw.durationSeconds
      : undefined;
  const thumbnail = typeof raw.thumbnail === 'string' ? raw.thumbnail : '';
  const itemType = raw.itemType === 'video' ? 'video' : 'song';

  return {
    id,
    title,
    artists: artistNames.map((name, idx) => ({
      name,
      ...(idx === 0 && artistId ? { id: artistId } : {}),
    })),
    ...(albumName ? { album: { name: albumName, ...(albumId ? { id: albumId } : {}) } } : {}),
    ...(duration ? { duration } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    thumbnail,
    itemType,
  };
}

export async function loadUserLibrary(uid: string): Promise<{
  likedTracks: TrackItem[];
  recentTracks: TrackItem[];
  userPlaylists: UserPlaylist[];
}> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified || !isValidFirestoreId(uid)) {
    return { likedTracks: [], recentTracks: [], userPlaylists: [] };
  }

  let likedTracks: TrackItem[] = [];
  const likedPath = `user_profiles/${uid}/liked_tracks`;
  try {
    const likedSnap = await getDocs(
      query(collection(db, 'user_profiles', uid, 'liked_tracks'), orderBy('savedAt', 'desc'), limit(100))
    );
    likedTracks = likedSnap.docs
      .map((d) => fromSavedTrackDoc(d.data()))
      .filter((t): t is TrackItem => t !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, likedPath);
  }

  let recentTracks: TrackItem[] = [];
  const recentPath = `user_profiles/${uid}/recent_tracks`;
  try {
    const recentSnap = await getDocs(
      query(collection(db, 'user_profiles', uid, 'recent_tracks'), orderBy('savedAt', 'desc'), limit(50))
    );
    recentTracks = recentSnap.docs
      .map((d) => fromSavedTrackDoc(d.data()))
      .filter((t): t is TrackItem => t !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, recentPath);
  }

  let userPlaylists: UserPlaylist[] = [];
  const playlistsPath = `user_profiles/${uid}/playlists`;
  try {
    const plSnap = await getDocs(
      query(collection(db, 'user_profiles', uid, 'playlists'), orderBy('updatedAt', 'desc'), limit(50))
    );

    userPlaylists = await Promise.all(
      plSnap.docs.map(async (plDoc) => {
        const data = plDoc.data();
        const plId = typeof data.id === 'string' ? data.id : plDoc.id;
        const tracksPath = `user_profiles/${uid}/playlists/${plId}/tracks`;
        let tracks: TrackItem[] = [];
        try {
          const tracksSnap = await getDocs(
            query(
              collection(db, 'user_profiles', uid, 'playlists', plId, 'tracks'),
              orderBy('savedAt', 'desc'),
              limit(100)
            )
          );
          tracks = tracksSnap.docs
            .map((d) => fromSavedTrackDoc(d.data()))
            .filter((t): t is TrackItem => t !== null);
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, tracksPath);
        }

        return {
          id: plId,
          name: typeof data.name === 'string' ? data.name : 'Untitled Playlist',
          description: typeof data.description === 'string' ? data.description : '',
          coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : '',
          createdAt: timestampToIso(data.createdAt) || new Date().toISOString(),
          tracks,
        };
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, playlistsPath);
  }

  return { likedTracks, recentTracks, userPlaylists };
}

export async function saveLikedTrackToFirestore(uid: string, track: TrackItem): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(track.id)) return;
  const path = `user_profiles/${uid}/liked_tracks/${track.id}`;
  try {
    await setDoc(doc(db, 'user_profiles', uid, 'liked_tracks', track.id), toSavedTrackPayload(uid, track));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeLikedTrackFromFirestore(uid: string, trackId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(trackId)) return;
  const path = `user_profiles/${uid}/liked_tracks/${trackId}`;
  try {
    await deleteDoc(doc(db, 'user_profiles', uid, 'liked_tracks', trackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordRecentTrackToFirestore(uid: string, track: TrackItem): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(track.id)) return;
  const path = `user_profiles/${uid}/recent_tracks/${track.id}`;
  try {
    await setDoc(doc(db, 'user_profiles', uid, 'recent_tracks', track.id), toSavedTrackPayload(uid, track));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createPlaylistInFirestore(uid: string, playlist: UserPlaylist): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(playlist.id)) return;

  const path = `user_profiles/${uid}/playlists/${playlist.id}`;
  try {
    await setDoc(doc(db, 'user_profiles', uid, 'playlists', playlist.id), {
      id: playlist.id,
      uid,
      name: playlist.name.trim().slice(0, 120),
      description: playlist.description.trim().slice(0, 300),
      coverUrl: playlist.coverUrl.slice(0, 1024),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  for (const track of playlist.tracks) {
    if (!isValidFirestoreId(track.id)) continue;
    const trackPath = `user_profiles/${uid}/playlists/${playlist.id}/tracks/${track.id}`;
    try {
      await setDoc(
        doc(db, 'user_profiles', uid, 'playlists', playlist.id, 'tracks', track.id),
        toSavedTrackPayload(uid, track)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, trackPath);
    }
  }
}

export async function addTrackToPlaylistInFirestore(
  uid: string,
  playlistId: string,
  track: TrackItem
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(playlistId) || !isValidFirestoreId(track.id)) return;

  const trackPath = `user_profiles/${uid}/playlists/${playlistId}/tracks/${track.id}`;
  try {
    await setDoc(
      doc(db, 'user_profiles', uid, 'playlists', playlistId, 'tracks', track.id),
      toSavedTrackPayload(uid, track)
    );
    await updateDoc(doc(db, 'user_profiles', uid, 'playlists', playlistId), {
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, trackPath);
  }
}

export async function removeTrackFromPlaylistInFirestore(
  uid: string,
  playlistId: string,
  trackId: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(playlistId) || !isValidFirestoreId(trackId)) return;

  const trackPath = `user_profiles/${uid}/playlists/${playlistId}/tracks/${trackId}`;
  try {
    await deleteDoc(doc(db, 'user_profiles', uid, 'playlists', playlistId, 'tracks', trackId));
    await updateDoc(doc(db, 'user_profiles', uid, 'playlists', playlistId), {
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, trackPath);
  }
}

export async function deletePlaylistInFirestore(uid: string, playlistId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(playlistId)) return;

  const plPath = `user_profiles/${uid}/playlists/${playlistId}`;
  try {
    const tracksSnap = await getDocs(
      query(collection(db, 'user_profiles', uid, 'playlists', playlistId, 'tracks'), limit(200))
    );
    if (!tracksSnap.empty) {
      const batch = writeBatch(db);
      for (const trackDoc of tracksSnap.docs) {
        batch.delete(trackDoc.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'user_profiles', uid, 'playlists', playlistId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, plPath);
  }
}

export async function mergeLocalLibraryToFirestore(
  uid: string,
  local: {
    likedTracks: TrackItem[];
    recentTracks: TrackItem[];
    userPlaylists: UserPlaylist[];
  },
  cloud: {
    likedTracks: TrackItem[];
    recentTracks: TrackItem[];
    userPlaylists: UserPlaylist[];
  }
): Promise<{
  likedTracks: TrackItem[];
  recentTracks: TrackItem[];
  userPlaylists: UserPlaylist[];
}> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return cloud;
  }

  const cloudLikedIds = new Set(cloud.likedTracks.map((t) => t.id));
  const missingLiked = local.likedTracks.filter((t) => t?.id && !cloudLikedIds.has(t.id) && isValidFirestoreId(t.id));
  for (const track of missingLiked.slice(0, 25)) {
    try {
      await saveLikedTrackToFirestore(uid, track);
    } catch {
      // Continue merging remaining tracks
    }
  }

  const cloudRecentIds = new Set(cloud.recentTracks.map((t) => t.id));
  const missingRecent = local.recentTracks.filter((t) => t?.id && !cloudRecentIds.has(t.id) && isValidFirestoreId(t.id));
  for (const track of missingRecent.slice(0, 15)) {
    try {
      await recordRecentTrackToFirestore(uid, track);
    } catch {
      // Continue merging
    }
  }

  const cloudPlaylistIds = new Set(cloud.userPlaylists.map((p) => p.id));
  const missingPlaylists = local.userPlaylists.filter((p) => p?.id && !cloudPlaylistIds.has(p.id) && isValidFirestoreId(p.id));
  for (const pl of missingPlaylists.slice(0, 10)) {
    try {
      await createPlaylistInFirestore(uid, pl);
    } catch {
      // Continue merging
    }
  }

  const mergeTrackLists = (primary: TrackItem[], secondary: TrackItem[], max: number) => {
    const seen = new Set<string>();
    const out: TrackItem[] = [];
    for (const item of [...primary, ...secondary]) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
      if (out.length >= max) break;
    }
    return out;
  };

  const mergedPlaylists = [...cloud.userPlaylists];
  for (const pl of missingPlaylists) {
    if (!mergedPlaylists.some((p) => p.id === pl.id)) {
      mergedPlaylists.push(pl);
    }
  }

  return {
    likedTracks: mergeTrackLists(cloud.likedTracks, local.likedTracks, 100),
    recentTracks: mergeTrackLists(cloud.recentTracks, local.recentTracks, 50),
    userPlaylists: mergedPlaylists,
  };
}
