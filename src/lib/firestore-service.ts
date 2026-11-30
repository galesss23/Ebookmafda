import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import QRCode from 'qrcode';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  clampNonEmpty,
  clampString,
  isBootstrappedAdminEmail,
  sanitizeHexColor,
} from './blueprint-validators';
import { getSeedBundle } from './seed-data';
import {
  deserializeBlocksFromFirestore,
  sanitizeForFirestore,
  serializeBlocksForFirestore,
} from './firestore-serializers';
import {
  buildCertificateNumber,
  gradeQuizAttempt,
  sanitizeExternalUrl,
} from '../utils/scoring';
import type {
  AnnouncementItem,
  CertificateRecord,
  ChapterItem,
  ClassItem,
  EbookDetailResponse,
  EbookItem,
  MediaItem,
  PageItem,
  QuestionItem,
  QuizItem,
  SubjectItem,
  UserProfile,
  UserRole,
  WebsiteSettings,
} from '../types/ebook';

let currentUserCache: UserProfile | null = null;
const syncInFlight = new Map<string, Promise<UserProfile>>();
let seedInFlight: Promise<void> | null = null;
let pendingStudentIdentity: {
  fullName?: string | null;
  nisnOrNip?: string | null;
  classId?: number | null;
} | null = null;
let idCounter = 0;

export function setPendingStudentIdentity(
  identity: { fullName?: string | null; nisnOrNip?: string | null; classId?: number | null } | null
) {
  pendingStudentIdentity = identity;
}

function nextNumericId(): number {
  idCounter = (idCounter + 1) % 100;
  return Date.now() * 100 + idCounter;
}

function randomVerifyCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function serializeTimestamp(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as any)?.toDate === 'function') {
    return (val as any).toDate().toISOString();
  }
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function isStaffRole(role?: UserRole | null): boolean {
  return role === 'super_admin' || role === 'guru';
}

function mapDocData<T>(snapData: Record<string, any>): T {
  const out: Record<string, any> = { ...snapData };
  for (const key of ['createdAt', 'updatedAt', 'lastAccessedAt', 'completedAt', 'issuedAt']) {
    if (key in out && out[key] !== undefined && out[key] !== null) {
      out[key] = serializeTimestamp(out[key]);
    }
  }
  return out as T;
}

async function getSafeDocs<T>(
  path: string,
  constraints: any[] = []
): Promise<Array<{ docId: string; data: T }>> {
  try {
    const ref = collection(db, path);
    const q = constraints.length > 0 ? query(ref, ...constraints) : ref;
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, data: mapDocData<T>(d.data()) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function getSafeDoc<T>(path: string, docId: string): Promise<T | null> {
  try {
    const snap = await getDoc(doc(db, path, docId));
    return snap.exists() ? mapDocData<T>(snap.data()) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${path}/${docId}`);
  }
}

function getGuestStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function setGuestStore(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

async function recordActivityLog(
  actor: UserProfile,
  action: string,
  entityType: string,
  entityId?: string | number | null,
  details?: string
) {
  if (!auth.currentUser || !isStaffRole(actor.roleName)) return;
  const id = nextNumericId();
  const docId = String(id);
  try {
    await setDoc(doc(db, 'activity_logs', docId), {
      id,
      actorUid: auth.currentUser.uid,
      userId: actor.id,
      userName: clampNonEmpty(actor.fullName, 'Staff Madrasah', 'ActivityLog', 'userName', 200),
      userRole: actor.roleName === 'super_admin' ? 'super_admin' : 'guru',
      action: clampNonEmpty(action, 'ACTION', 'ActivityLog', 'action', 80),
      entityType: clampNonEmpty(entityType, 'system', 'ActivityLog', 'entityType', 60),
      entityId: clampString(entityId ?? '', 'ActivityLog', 'entityId', 128),
      details: clampString(details ?? '', 'ActivityLog', 'details', 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log write skipped:', err);
  }
}

export async function syncCurrentUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
  const uid = fbUser.uid;
  const inflight = syncInFlight.get(uid);
  if (inflight) return inflight;

  const task = runSyncCurrentUserProfile(fbUser).finally(() => {
    syncInFlight.delete(uid);
  });
  syncInFlight.set(uid, task);
  return task;
}

async function runSyncCurrentUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
  const email = (fbUser.email || '').trim().toLowerCase();
  const uid = fbUser.uid;
  const bootstrapped = Boolean(fbUser.emailVerified && isBootstrappedAdminEmail(email));

  let resolvedRole: UserRole = bootstrapped ? 'super_admin' : 'siswa';
  if (!bootstrapped) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (adminSnap.exists()) {
        const adminRole = adminSnap.data().role;
        if (adminRole === 'super_admin' || adminRole === 'guru') {
          resolvedRole = adminRole;
        }
      }
    } catch {
      // Non-admin user reading own admins/{uid} when absent returns permission-denied if not superadmin/owner
    }
  }

  let existingUser: UserProfile | null = null;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      existingUser = mapDocData<UserProfile>(userSnap.data());
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const pending = pendingStudentIdentity;
  pendingStudentIdentity = null;

  if (existingUser) {
    if (bootstrapped && existingUser.roleName !== 'super_admin') {
      try {
        await updateDoc(doc(db, 'users', uid), {
          roleName: 'super_admin',
          updatedAt: serverTimestamp(),
        });
        existingUser.roleName = 'super_admin';
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
    if (pending && existingUser.roleName === 'siswa') {
      const nextFullName = pending.fullName
        ? clampNonEmpty(pending.fullName, existingUser.fullName, 'UserProfile', 'fullName', 200)
        : existingUser.fullName;
      const nextNisn = pending.nisnOrNip
        ? clampString(pending.nisnOrNip, 'UserProfile', 'nisnOrNip', 50)
        : existingUser.nisnOrNip;
      const nextClassId =
        pending.classId !== undefined && pending.classId !== null
          ? pending.classId
          : (existingUser.classId ?? null);

      if (
        nextFullName !== existingUser.fullName ||
        nextNisn !== existingUser.nisnOrNip ||
        nextClassId !== (existingUser.classId ?? null)
      ) {
        try {
          await updateDoc(doc(db, 'users', uid), {
            fullName: nextFullName,
            nisnOrNip: nextNisn,
            classId: nextClassId,
            updatedAt: serverTimestamp(),
          });
          existingUser = {
            ...existingUser,
            fullName: nextFullName,
            nisnOrNip: nextNisn,
            classId: nextClassId,
          };
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        }
      }
    }
    if (bootstrapped) {
      await ensureAdminDocAndSeed(fbUser, existingUser);
    }
    currentUserCache = existingUser;
    return existingUser;
  }

  const initialFullName =
    pending && resolvedRole === 'siswa' && pending.fullName
      ? pending.fullName
      : fbUser.displayName || email.split('@')[0];
  const initialNisn =
    pending && resolvedRole === 'siswa' && pending.nisnOrNip
      ? clampString(pending.nisnOrNip, 'UserProfile', 'nisnOrNip', 50)
      : '';
  const initialClassId =
    pending && resolvedRole === 'siswa' && pending.classId !== undefined && pending.classId !== null
      ? pending.classId
      : null;

  const newProfile: UserProfile = {
    id: nextNumericId(),
    uid,
    email,
    fullName: clampNonEmpty(
      initialFullName,
      'Pengguna Madrasah',
      'UserProfile',
      'fullName',
      200
    ),
    roleName: resolvedRole,
    classId: initialClassId,
    nisnOrNip: initialNisn,
    avatarUrl: clampString(fbUser.photoURL || '', 'UserProfile', 'avatarUrl', 2000),
    bio: '',
    phone: '',
    assignedSubjects: [],
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(doc(db, 'users', uid), {
      id: newProfile.id,
      uid: newProfile.uid,
      email: newProfile.email,
      fullName: newProfile.fullName,
      roleName: newProfile.roleName,
      classId: newProfile.classId,
      nisnOrNip: newProfile.nisnOrNip,
      avatarUrl: newProfile.avatarUrl,
      bio: '',
      phone: '',
      assignedSubjects: [],
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  if (bootstrapped) {
    await ensureAdminDocAndSeed(fbUser, newProfile);
  }

  currentUserCache = newProfile;
  return newProfile;
}

async function ensureAdminDocAndSeed(fbUser: FirebaseUser, profile: UserProfile) {
  const uid = fbUser.uid;
  try {
    const adminRef = doc(db, 'admins', uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      await setDoc(adminRef, {
        uid,
        email: profile.email,
        role: 'super_admin',
        fullName: profile.fullName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }

  await seedFirestoreIfEmpty(fbUser);
}

export async function seedFirestoreIfEmpty(fbUser: FirebaseUser): Promise<void> {
  if (seedInFlight) return seedInFlight;
  seedInFlight = runSeedFirestoreIfEmpty(fbUser).finally(() => {
    seedInFlight = null;
  });
  return seedInFlight;
}

async function runSeedFirestoreIfEmpty(fbUser: FirebaseUser): Promise<void> {
  const settingsSnap = await getDoc(doc(db, 'website_settings', 'main'));
  if (settingsSnap.exists()) return;

  const seed = getSeedBundle();
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'website_settings', 'main'), sanitizeForFirestore({
    ...seed.settings,
    isPublic: true,
    updatedAt: ts,
  }));

  for (const s of seed.subjects) {
    batch.set(doc(db, 'subjects', String(s.id)), sanitizeForFirestore({
      ...s,
      isPublic: true,
      createdAt: ts,
    }));
  }

  for (const c of seed.classes) {
    batch.set(doc(db, 'classes', String(c.id)), sanitizeForFirestore({
      ...c,
      isPublic: true,
      createdAt: ts,
    }));
  }

  for (const u of seed.users) {
    batch.set(doc(db, 'users', u.uid), sanitizeForFirestore({
      ...u,
      createdAt: ts,
      updatedAt: ts,
    }));
  }

  for (const m of seed.media) {
    batch.set(doc(db, 'media', String(m.id)), sanitizeForFirestore({
      ...m,
      uploadedById: 1,
      uploadedByUid: fbUser.uid,
      isPublic: true,
      createdAt: ts,
    }));
  }

  for (const e of seed.ebooks) {
    batch.set(doc(db, 'ebooks', String(e.id)), sanitizeForFirestore({
      ...e,
      authorUid: fbUser.uid,
      createdAt: ts,
      updatedAt: ts,
    }));
  }

  for (const ch of seed.chapters) {
    batch.set(doc(db, 'chapters', String(ch.id)), sanitizeForFirestore({
      ...ch,
      ebookDocId: String(ch.ebookId),
      isPublic: true,
      createdAt: ts,
    }));
  }

  for (const pg of seed.pages) {
    batch.set(doc(db, 'pages', String(pg.id)), sanitizeForFirestore({
      ...pg,
      blocks: serializeBlocksForFirestore(pg.blocks),
      chapterDocId: String(pg.chapterId),
      ebookDocId: String(pg.ebookId),
      isPublic: true,
      createdAt: ts,
      updatedAt: ts,
    }));
  }

  for (const qz of seed.quizzes) {
    batch.set(doc(db, 'quizzes', String(qz.id)), sanitizeForFirestore({
      ...qz,
      ebookDocId: String(qz.ebookId),
      createdAt: ts,
    }));
  }

  for (const q of seed.questions) {
    batch.set(doc(db, 'questions', String(q.id)), sanitizeForFirestore({
      ...q,
      ebookDocId: q.ebookId ? String(q.ebookId) : '',
      isPublic: true,
      createdAt: ts,
    }));
  }

  for (const a of seed.announcements) {
    batch.set(doc(db, 'announcements', String(a.id)), sanitizeForFirestore({
      ...a,
      isPublic: true,
      createdAt: ts,
    }));
  }

  for (const att of seed.quizAttempts) {
    batch.set(doc(db, 'quiz_attempts', String(att.id)), sanitizeForFirestore({
      ...att,
      ownerUid: fbUser.uid,
      quizDocId: String(att.quizId),
      ebookDocId: String(att.ebookId),
      completedAt: ts,
    }));
  }

  for (const log of seed.activityLogs) {
    batch.set(doc(db, 'activity_logs', String(log.id)), sanitizeForFirestore({
      ...log,
      actorUid: fbUser.uid,
      createdAt: ts,
    }));
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_batch');
  }
}

export function clearUserCache() {
  currentUserCache = null;
}

async function requireStaffUser(): Promise<UserProfile> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Sesi tidak valid. Silakan masuk terlebih dahulu.');
  const user = currentUserCache ?? (await syncCurrentUserProfile(fbUser));
  if (!isStaffRole(user.roleName)) {
    throw new Error('Anda tidak memiliki izin akses untuk halaman ini.');
  }
  return user;
}

async function requireSuperAdminUser(): Promise<UserProfile> {
  const user = await requireStaffUser();
  if (user.roleName !== 'super_admin') {
    throw new Error('Hanya Super Admin yang memiliki izin untuk tindakan ini.');
  }
  return user;
}

async function getCurrentProfileIfSignedIn(): Promise<UserProfile | null> {
  const fbUser = auth.currentUser;
  if (!fbUser) return null;
  if (currentUserCache && currentUserCache.uid === fbUser.uid) return currentUserCache;
  return syncCurrentUserProfile(fbUser);
}

// --- PUBLIC & STUDENT OPERATIONS ---

async function handlePublicBootstrap() {
  const user = await getCurrentProfileIfSignedIn();
  const staff = isStaffRole(user?.roleName);

  const settings = await getSafeDoc<WebsiteSettings>('website_settings', 'main');
  if (!settings) {
    const seed = getSeedBundle();
    return {
      settings: seed.settings,
      subjects: [...seed.subjects].sort((a, b) => a.name.localeCompare(b.name)),
      classes: [...seed.classes].sort((a, b) => a.gradeLevel.localeCompare(b.gradeLevel) || a.name.localeCompare(b.name)),
      announcements: seed.announcements,
      ebooks: seed.ebooks,
    };
  }

  const [subjRows, clsRows, annRows, ebRows] = await Promise.all([
    getSafeDocs<SubjectItem>('subjects', staff ? [] : [where('isPublic', '==', true)]),
    getSafeDocs<ClassItem>('classes', staff ? [] : [where('isPublic', '==', true)]),
    getSafeDocs<AnnouncementItem>('announcements', staff ? [] : [where('isPublic', '==', true)]),
    getSafeDocs<EbookItem>('ebooks', staff ? [] : [where('status', '==', 'published')]),
  ]);

  return {
    settings,
    subjects: subjRows.map((r) => r.data).sort((a, b) => a.name.localeCompare(b.name)),
    classes: clsRows.map((r) => r.data).sort((a, b) => a.gradeLevel.localeCompare(b.gradeLevel) || a.name.localeCompare(b.name)),
    announcements: annRows.map((r) => r.data).sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.createdAt.localeCompare(a.createdAt)),
    ebooks: ebRows.map((r) => r.data).sort((a, b) => a.id - b.id),
  };
}

async function handlePublicEbookDetail(ebookId: number): Promise<EbookDetailResponse> {
  const user = await getCurrentProfileIfSignedIn();
  const staff = isStaffRole(user?.roleName);

  const settings = await getSafeDoc<WebsiteSettings>('website_settings', 'main');
  if (!settings) {
    const seed = getSeedBundle();
    const ebook = seed.ebooks.find((e) => e.id === ebookId);
    if (!ebook) throw new Error('E-book tidak ditemukan.');
    return {
      ebook,
      chapters: seed.chapters.filter((c) => c.ebookId === ebookId).sort((a, b) => a.orderIndex - b.orderIndex),
      pages: seed.pages.filter((p) => p.ebookId === ebookId).sort((a, b) => a.orderIndex - b.orderIndex),
      quizzes: seed.quizzes.filter((q) => q.ebookId === ebookId).sort((a, b) => a.id - b.id),
      questions: seed.questions.filter((q) => q.ebookId === ebookId).sort((a, b) => a.orderIndex - b.orderIndex),
    };
  }

  const ebook = await getSafeDoc<EbookItem>('ebooks', String(ebookId));
  if (!ebook) throw new Error('E-book tidak ditemukan.');
  if (ebook.status !== 'published' && !staff) {
    throw new Error('E-book ini belum dipublikasikan.');
  }

  const [chRows, pgRows, qzRows, qsRows] = await Promise.all([
    getSafeDocs<ChapterItem>('chapters', staff ? [where('ebookId', '==', ebookId)] : [where('ebookId', '==', ebookId), where('isPublic', '==', true)]),
    getSafeDocs<PageItem>('pages', staff ? [where('ebookId', '==', ebookId)] : [where('ebookId', '==', ebookId), where('isPublic', '==', true)]),
    getSafeDocs<QuizItem>('quizzes', staff ? [where('ebookId', '==', ebookId)] : [where('ebookId', '==', ebookId), where('isPublished', '==', true)]),
    getSafeDocs<QuestionItem>('questions', staff ? [where('ebookId', '==', ebookId)] : [where('ebookId', '==', ebookId), where('isPublic', '==', true)]),
  ]);

  return {
    ebook,
    chapters: chRows.map((r) => r.data).sort((a, b) => a.orderIndex - b.orderIndex),
    pages: pgRows
      .map((r) => ({ ...r.data, blocks: deserializeBlocksFromFirestore(r.data.blocks) }))
      .sort((a, b) => a.orderIndex - b.orderIndex),
    quizzes: qzRows.map((r) => r.data).sort((a, b) => a.id - b.id),
    questions: qsRows.map((r) => r.data).sort((a, b) => a.orderIndex - b.orderIndex),
  };
}

async function handleGetSettings(): Promise<WebsiteSettings | null> {
  const settings = await getSafeDoc<WebsiteSettings>('website_settings', 'main');
  return settings ?? getSeedBundle().settings;
}

async function handleUpdateSettings(body: Record<string, any>): Promise<WebsiteSettings> {
  const actor = await requireSuperAdminUser();
  const current = (await getSafeDoc<WebsiteSettings>('website_settings', 'main')) ?? getSeedBundle().settings;
  const s = body ?? {};

  let nextLogoUrl = current.logoUrl ?? '';
  if (s.logoUrl !== undefined) {
    const rawLogo = String(s.logoUrl ?? '').trim();
    if (rawLogo === '') {
      nextLogoUrl = '';
    } else {
      if (rawLogo.length > 2_500_000) {
        throw new Error('Ukuran gambar logo terlalu besar (maksimal 2 MB).');
      }
      const sanitized = sanitizeExternalUrl(rawLogo);
      if (!sanitized) {
        throw new Error('Format URL atau gambar logo tidak valid. Gunakan PNG, JPG, WEBP, GIF, atau tautan HTTPS.');
      }
      nextLogoUrl = sanitized;
    }
  }

  const patchData = {
    id: current.id || 1,
    schoolName: clampNonEmpty(s.schoolName ?? current.schoolName, 'MA Mafatihul Huda Cipari, Cilacap', 'WebsiteSettings', 'schoolName', 200),
    slogan: clampString(s.slogan ?? current.slogan, 'WebsiteSettings', 'slogan', 400),
    logoUrl: clampString(nextLogoUrl, 'WebsiteSettings', 'logoUrl', 2500000),
    faviconUrl: clampString(s.faviconUrl !== undefined ? sanitizeExternalUrl(s.faviconUrl) : current.faviconUrl, 'WebsiteSettings', 'faviconUrl', 500000),
    primaryColor: sanitizeHexColor(s.primaryColor ?? current.primaryColor, '#047857'),
    themeMode: (s.themeMode ?? current.themeMode) === 'dark' ? 'dark' as const : 'light' as const,
    bannerUrl: clampString(
      s.bannerUrl !== undefined
        ? sanitizeExternalUrl(s.bannerUrl) || '/src/assets/images/hero_madrasah_campus_1795961153542.jpg'
        : current.bannerUrl || '/src/assets/images/hero_madrasah_campus_1795961153542.jpg',
      'WebsiteSettings',
      'bannerUrl',
      2000
    ),
    contactEmail: clampString(s.contactEmail ?? current.contactEmail, 'WebsiteSettings', 'contactEmail', 200),
    contactPhone: clampString(s.contactPhone ?? current.contactPhone, 'WebsiteSettings', 'contactPhone', 60),
    address: clampString(s.address ?? current.address, 'WebsiteSettings', 'address', 500),
    activeAcademicYear: clampString(s.activeAcademicYear ?? current.activeAcademicYear ?? '2026/2027', 'WebsiteSettings', 'activeAcademicYear', 40),
    activeSemester: (s.activeSemester ?? current.activeSemester) === 'Genap' ? 'Genap' as const : 'Ganjil' as const,
    principalName: clampString(s.principalName ?? current.principalName ?? 'H. Ahmad Fauzi, M.Pd.I', 'WebsiteSettings', 'principalName', 200),
    principalSignatureUrl: clampString(
      s.principalSignatureUrl !== undefined ? sanitizeExternalUrl(s.principalSignatureUrl) : current.principalSignatureUrl,
      'WebsiteSettings',
      'principalSignatureUrl',
      500000
    ),
    certificatePrefix: clampString(s.certificatePrefix ?? current.certificatePrefix ?? 'MA-MH/EBOOK', 'WebsiteSettings', 'certificatePrefix', 60),
    certificateMinScore: Math.min(100, Math.max(0, Math.round(Number(s.certificateMinScore ?? current.certificateMinScore ?? 70)))),
    footerText: clampString(s.footerText ?? current.footerText, 'WebsiteSettings', 'footerText', 400),
    developerInfo: clampString(s.developerInfo ?? current.developerInfo, 'WebsiteSettings', 'developerInfo', 300),
    maintenanceMode: Boolean(s.maintenanceMode ?? current.maintenanceMode),
    isPublic: true,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'website_settings', 'main'), patchData);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'website_settings/main');
  }

  const actionDetail =
    s.logoUrl !== undefined && Object.keys(s).length === 1
      ? nextLogoUrl
        ? 'Mengganti logo website madrasah'
        : 'Mengembalikan logo website ke bawaan madrasah'
      : 'Memperbarui identitas & pengaturan website';

  await recordActivityLog(actor, 'UPDATE_SETTINGS', 'website_settings', 1, actionDetail);
  return { ...patchData, updatedAt: new Date().toISOString() } as unknown as WebsiteSettings;
}

async function handleGetStudentProgress(ebookId: number, guestKey: string) {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    return getGuestStore(`mh_guest_progress_${guestKey || 'guest'}_${ebookId}`, null);
  }
  const progressDocId = `${fbUser.uid}_${ebookId}`;
  return getSafeDoc('student_progress', progressDocId);
}

async function handleSaveStudentProgress(body: Record<string, any>) {
  const ebookId = Number(body.ebookId);
  if (!Number.isFinite(ebookId)) throw new Error('ID e-book tidak valid.');
  const completedSections = Array.isArray(body.completedSections) ? body.completedSections.slice(0, 100).map(String) : [];
  const currentPageIndex = Math.max(0, Math.round(Number(body.currentPageIndex ?? 0)));
  const percentComplete = Math.min(100, Math.max(0, Math.round(Number(body.percentComplete ?? 0))));
  const timeSpentSeconds = Math.max(0, Math.round(Number(body.timeSpentSeconds ?? 0)));
  const starsEarned = Math.min(5, Math.max(0, Math.round(Number(body.starsEarned ?? 0))));
  const badges = Array.isArray(body.badges) ? body.badges.slice(0, 30).map(String) : [];

  const fbUser = auth.currentUser;
  const liveSettings = fbUser ? await getSafeDoc<WebsiteSettings>('website_settings', 'main') : null;
  if (!fbUser || !liveSettings) {
    const guestKey = String(body.guestKey || 'guest');
    const localRecord = {
      id: ebookId,
      ebookId,
      guestKey,
      completedSections,
      currentPageIndex,
      percentComplete,
      timeSpentSeconds,
      starsEarned,
      badges,
      lastAccessedAt: new Date().toISOString(),
    };
    setGuestStore(`mh_guest_progress_${guestKey}_${ebookId}`, localRecord);
    return localRecord;
  }

  const user = await getCurrentProfileIfSignedIn();
  const progressDocId = `${fbUser.uid}_${ebookId}`;
  const existing = await getSafeDoc<any>('student_progress', progressDocId);

  try {
    if (existing) {
      await updateDoc(doc(db, 'student_progress', progressDocId), {
        completedSections,
        currentPageIndex,
        percentComplete,
        timeSpentSeconds,
        starsEarned,
        badges,
        lastAccessedAt: serverTimestamp(),
      });
      return { ...existing, completedSections, currentPageIndex, percentComplete, timeSpentSeconds, starsEarned, badges, lastAccessedAt: new Date().toISOString() };
    } else {
      const id = nextNumericId();
      const record = {
        id,
        ownerUid: fbUser.uid,
        userId: user?.id ?? null,
        ebookId,
        ebookDocId: String(ebookId),
        completedSections,
        currentPageIndex,
        percentComplete,
        timeSpentSeconds,
        starsEarned,
        badges,
        lastAccessedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'student_progress', progressDocId), record);
      return { ...record, lastAccessedAt: new Date().toISOString() };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `student_progress/${progressDocId}`);
  }
}

async function handleSubmitQuiz(quizId: number, body: Record<string, any>) {
  const seed = getSeedBundle();
  const settings = await getSafeDoc<WebsiteSettings>('website_settings', 'main');
  const quiz = settings
    ? await getSafeDoc<QuizItem>('quizzes', String(quizId))
    : seed.quizzes.find((q) => q.id === quizId) ?? null;
  if (!quiz) throw new Error('Kuis tidak ditemukan.');

  const qList = settings
    ? (await getSafeDocs<QuestionItem>('questions', [where('quizId', '==', quizId), where('isPublic', '==', true)])).map((r) => r.data).sort((a, b) => a.orderIndex - b.orderIndex)
    : seed.questions.filter((q) => q.quizId === quizId).sort((a, b) => a.orderIndex - b.orderIndex);

  const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
  const summary = gradeQuizAttempt(
    qList.map((q) => ({
      id: q.id,
      questionType: q.questionType,
      correctAnswer: q.correctAnswer,
      weight: q.weight,
    })),
    answers,
    quiz.passingScore
  );

  const fbUser = auth.currentUser;
  const profile = await getCurrentProfileIfSignedIn();
  const studentName = clampNonEmpty(
    body.studentName || profile?.fullName,
    'Siswa MA Mafatihul Huda',
    'QuizAttempt',
    'studentName',
    200
  );
  const className = clampString(body.className || '', 'QuizAttempt', 'className', 100);
  const durationSeconds = Math.max(0, Math.round(Number(body.durationSeconds || 0)));
  const attemptId = nextNumericId();

  if (!fbUser || !settings) {
    const attempt = {
      id: attemptId,
      quizId: quiz.id,
      ebookId: quiz.ebookId,
      userId: profile?.id ?? null,
      studentName,
      className,
      score: summary.objectiveScore,
      maxScore: summary.objectiveMaxScore,
      percentage: summary.percentage,
      passed: summary.passed,
      starsEarned: summary.starsEarned,
      badges: summary.badges,
      durationSeconds,
      completedAt: new Date().toISOString(),
    };
    const prev = getGuestStore<any[]>('mh_guest_attempts', []);
    setGuestStore('mh_guest_attempts', [attempt, ...prev].slice(0, 30));
    return { attempt, summary };
  }

  const attemptDocId = String(attemptId);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const attemptPayload = {
    id: attemptId,
    ownerUid: fbUser.uid,
    quizId: quiz.id,
    quizDocId: String(quiz.id),
    ebookId: quiz.ebookId,
    ebookDocId: String(quiz.ebookId),
    userId: profile?.id ?? null,
    studentName,
    className,
    score: Math.round(summary.objectiveScore),
    maxScore: Math.round(summary.objectiveMaxScore),
    percentage: Math.round(summary.percentage),
    passed: summary.passed,
    starsEarned: summary.starsEarned,
    badges: summary.badges.slice(0, 20),
    durationSeconds,
    completedAt: ts,
  };
  batch.set(doc(db, 'quiz_attempts', attemptDocId), attemptPayload);

  for (const r of summary.results) {
    const ansId = nextNumericId();
    const rawAns = answers[r.questionId] ?? answers[String(r.questionId)] ?? null;
    batch.set(doc(db, 'student_answers', String(ansId)), {
      id: ansId,
      ownerUid: fbUser.uid,
      attemptId,
      attemptDocId,
      questionId: r.questionId,
      answer: sanitizeForFirestore(typeof rawAns === 'string' ? rawAns.slice(0, 4000) : rawAns),
      isCorrect: r.isCorrect,
      scoreAwarded: Math.round(r.scoreAwarded),
      teacherFeedback: '',
      createdAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `quiz_attempts/${attemptDocId}`);
  }

  return {
    attempt: { ...attemptPayload, completedAt: new Date().toISOString() },
    summary,
  };
}

async function handleSaveReflection(body: Record<string, any>) {
  const ebookId = Number(body.ebookId);
  const learnedToday = clampString(body.learnedToday, 'Reflection', 'learnedToday', 3000);
  const understoodMaterial = clampString(body.understoodMaterial, 'Reflection', 'understoodMaterial', 3000);
  if (!ebookId || !learnedToday || !understoodMaterial) {
    throw new Error('Mohon lengkapi jawaban refleksi pembelajaran terlebih dahulu.');
  }

  const fbUser = auth.currentUser;
  const profile = await getCurrentProfileIfSignedIn();
  const settings = await getSafeDoc<WebsiteSettings>('website_settings', 'main');
  const id = nextNumericId();

  const base = {
    id,
    userId: profile?.id ?? null,
    ebookId,
    studentName: clampNonEmpty(body.studentName || profile?.fullName, 'Siswa MA Mafatihul Huda', 'Reflection', 'studentName', 200),
    className: clampString(body.className || '', 'Reflection', 'className', 100),
    learnedToday,
    understoodMaterial,
    difficultMaterial: clampString(body.difficultMaterial || '-', 'Reflection', 'difficultMaterial', 3000),
    dailyApplication: clampString(body.dailyApplication || '-', 'Reflection', 'dailyApplication', 3000),
    moodEmoji: clampNonEmpty(body.moodEmoji, '😊', 'Reflection', 'moodEmoji', 20),
  };

  if (!fbUser || !settings) {
    const localRec = { ...base, createdAt: new Date().toISOString() };
    const prev = getGuestStore<any[]>('mh_guest_reflections', []);
    setGuestStore('mh_guest_reflections', [localRec, ...prev].slice(0, 30));
    return localRec;
  }

  try {
    await setDoc(doc(db, 'reflections', String(id)), {
      ...base,
      ownerUid: fbUser.uid,
      ebookDocId: String(ebookId),
      createdAt: serverTimestamp(),
    });
    return { ...base, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reflections/${id}`);
  }
}

async function handleIssueCertificate(body: Record<string, any>) {
  const eid = Number(body.ebookId);
  const studentName = clampString(body.studentName, 'Certificate', 'studentName', 200);
  if (!eid || !studentName) {
    throw new Error('Nama siswa dan e-book wajib diisi untuk menerbitkan sertifikat.');
  }

  const seed = getSeedBundle();
  const liveSettings = await getSafeDoc<WebsiteSettings>('website_settings', 'main');
  const settings = liveSettings ?? seed.settings;
  const ebook = liveSettings
    ? await getSafeDoc<EbookItem>('ebooks', String(eid))
    : seed.ebooks.find((e) => e.id === eid) ?? null;

  if (!ebook) throw new Error('E-book tidak ditemukan.');

  const fbUser = auth.currentUser;
  const profile = await getCurrentProfileIfSignedIn();
  const certId = nextNumericId();
  const seq = (certId % 9000) + 1;
  const certNum = clampString(
    buildCertificateNumber(settings.certificatePrefix || 'MA-MH/EBOOK', seq, new Date().getFullYear()),
    'Certificate',
    'certificateNumber',
    100
  );
  const verifyCode = randomVerifyCode();

  const certRecord: CertificateRecord = {
    id: certId,
    certificateNumber: certNum,
    ebookId: eid,
    studentName,
    className: clampString(body.className || '', 'Certificate', 'className', 100),
    schoolName: clampNonEmpty(settings.schoolName, 'MA Mafatihul Huda Cipari, Cilacap', 'Certificate', 'schoolName', 200),
    subjectTitle: clampNonEmpty(ebook.title, 'E-Book Pembelajaran', 'Certificate', 'subjectTitle', 250),
    objectiveScore: Math.min(100, Math.max(0, Math.round(Number(body.objectiveScore ?? 0)))),
    teacherName: clampString(ebook.authorName, 'Certificate', 'teacherName', 200),
    principalName: clampString(settings.principalName || 'H. Ahmad Fauzi, M.Pd.I', 'Certificate', 'principalName', 200),
    verificationCode: verifyCode,
    status: 'active',
    issuedAt: new Date().toISOString(),
  };

  if (fbUser && liveSettings) {
    try {
      await setDoc(doc(db, 'certificates', verifyCode), {
        ...certRecord,
        ownerUid: fbUser.uid,
        userId: profile?.id ?? null,
        ebookDocId: String(eid),
        issuedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `certificates/${verifyCode}`);
    }
  } else {
    const prev = getGuestStore<Record<string, CertificateRecord>>('mh_guest_certs', {});
    prev[verifyCode] = certRecord;
    setGuestStore('mh_guest_certs', prev);
  }

  const verifyPayload = `VERIFIKASI SERTIFIKAT MA MAFATIHUL HUDA CIPARI | NO: ${certRecord.certificateNumber} | NAMA: ${certRecord.studentName} | NILAI: ${certRecord.objectiveScore} | KODE: ${certRecord.verificationCode}`;
  const qrDataUrl = await QRCode.toDataURL(verifyPayload, { width: 160, margin: 1 });
  return { certificate: certRecord, qrDataUrl };
}

async function handleVerifyCertificate(code: string) {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode || !/^[a-zA-Z0-9_-]+$/.test(cleanCode)) {
    throw new Error('Kode sertifikat tidak ditemukan.');
  }

  const guestCerts = getGuestStore<Record<string, CertificateRecord>>('mh_guest_certs', {});
  if (guestCerts[cleanCode]) {
    const cert = guestCerts[cleanCode];
    return { valid: cert.status === 'active', certificate: cert };
  }

  const found = await getSafeDoc<CertificateRecord>('certificates', cleanCode);
  if (!found) throw new Error('Kode sertifikat tidak ditemukan.');
  return { valid: found.status === 'active', certificate: found };
}

async function handleStudentDashboard() {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Silakan masuk terlebih dahulu untuk membuka Dashboard Siswa.');

  const uid = fbUser.uid;
  const [progRows, attRows, refRows, certRows] = await Promise.all([
    getSafeDocs<any>('student_progress', [where('ownerUid', '==', uid)]),
    getSafeDocs<any>('quiz_attempts', [where('ownerUid', '==', uid)]),
    getSafeDocs<any>('reflections', [where('ownerUid', '==', uid)]),
    getSafeDocs<CertificateRecord>('certificates', [where('ownerUid', '==', uid)]),
  ]);

  return {
    progress: progRows.map((r) => r.data).sort((a, b) => (b.lastAccessedAt || '').localeCompare(a.lastAccessedAt || '')),
    attempts: attRows.map((r) => r.data).sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || '')),
    reflections: refRows.map((r) => r.data).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    certificates: certRows.map((r) => r.data).sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || '')),
  };
}

async function handleUpdateOwnProfile(body: Record<string, any>): Promise<UserProfile> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Sesi tidak valid. Silakan masuk terlebih dahulu.');
  const existing = currentUserCache ?? (await syncCurrentUserProfile(fbUser));

  const patch: Record<string, any> = {
    fullName: clampNonEmpty(body.fullName ?? existing.fullName, existing.fullName, 'UserProfile', 'fullName', 200),
    nisnOrNip: clampString(body.nisnOrNip ?? existing.nisnOrNip ?? '', 'UserProfile', 'nisnOrNip', 50),
    classId: body.classId !== undefined ? (body.classId ? Number(body.classId) : null) : (existing.classId ?? null),
    phone: clampString(body.phone ?? existing.phone ?? '', 'UserProfile', 'phone', 40),
    bio: clampString(body.bio ?? existing.bio ?? '', 'UserProfile', 'bio', 1000),
    updatedAt: serverTimestamp(),
  };

  if (body.avatarUrl !== undefined) {
    patch.avatarUrl = clampString(sanitizeExternalUrl(body.avatarUrl), 'UserProfile', 'avatarUrl', 2000);
  }

  try {
    await updateDoc(doc(db, 'users', fbUser.uid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${fbUser.uid}`);
  }

  const updated: UserProfile = {
    ...existing,
    fullName: patch.fullName,
    nisnOrNip: patch.nisnOrNip,
    classId: patch.classId,
    phone: patch.phone,
    bio: patch.bio,
    avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : existing.avatarUrl,
  };
  currentUserCache = updated;
  return updated;
}

// --- ADMIN / STAFF CMS ROUTES ---

async function handleAdminDashboard() {
  await requireStaffUser();
  const [userRows, ebRows, subjRows, clsRows, qzRows, attRows, progRows, certRows, logRows] = await Promise.all([
    getSafeDocs<UserProfile>('users'),
    getSafeDocs<EbookItem>('ebooks'),
    getSafeDocs<SubjectItem>('subjects'),
    getSafeDocs<ClassItem>('classes'),
    getSafeDocs<QuizItem>('quizzes'),
    getSafeDocs<any>('quiz_attempts'),
    getSafeDocs<any>('student_progress'),
    getSafeDocs<CertificateRecord>('certificates'),
    getSafeDocs<any>('activity_logs'),
  ]);

  const allUsers = userRows.map((r) => r.data);
  const allEbooks = ebRows.map((r) => r.data);
  const allSubjects = subjRows.map((r) => r.data);
  const allClasses = clsRows.map((r) => r.data);
  const allQuizzes = qzRows.map((r) => r.data);
  const allAttempts = attRows.map((r) => r.data).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const allProgress = progRows.map((r) => r.data);
  const allCerts = certRows.map((r) => r.data);
  const recentLogs = logRows.map((r) => r.data).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);

  const studentCount = allUsers.filter((u) => u.roleName === 'siswa').length;
  const teacherCount = allUsers.filter((u) => u.roleName === 'guru').length;
  const completedStudentsSet = new Set([
    ...allAttempts.filter((a) => a.passed).map((a) => a.studentName),
    ...allProgress.filter((p) => p.percentComplete >= 80).map((p) => String(p.userId ?? p.ownerUid)),
  ]);

  const subjectScoreMap = new Map<string, { total: number; count: number }>();
  for (const att of allAttempts) {
    const eb = allEbooks.find((e) => e.id === att.ebookId);
    const subj = allSubjects.find((s) => s.id === eb?.subjectId);
    const name = subj?.name ?? eb?.title.slice(0, 18) ?? 'Umum';
    const prev = subjectScoreMap.get(name) ?? { total: 0, count: 0 };
    prev.total += att.percentage;
    prev.count += 1;
    subjectScoreMap.set(name, prev);
  }

  const avgScoreBySubject = allSubjects.slice(0, 6).map((s) => {
    const rec = subjectScoreMap.get(s.name);
    return {
      subject: s.name,
      rataRata: rec ? Math.round(rec.total / rec.count) : 0,
      peserta: rec ? rec.count : 0,
    };
  });

  const dayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Ahad'];
  const activityTrend = dayLabels.map((hari, idx) => {
    const attemptsOnSlot = allAttempts.filter((a) => new Date(a.completedAt).getDay() === (idx + 1) % 7).length;
    const progressOnSlot = allProgress.filter((p) => new Date(p.lastAccessedAt).getDay() === (idx + 1) % 7).length;
    return {
      hari,
      aktivitas: attemptsOnSlot + progressOnSlot + (idx === 6 ? allEbooks.length : 0),
      evaluasi: attemptsOnSlot,
    };
  });

  return {
    stats: {
      totalSiswa: studentCount,
      totalGuru: teacherCount,
      totalEbook: allEbooks.length,
      publishedEbook: allEbooks.filter((e) => e.status === 'published').length,
      totalMapel: allSubjects.length,
      totalKelas: allClasses.length,
      totalKuis: allQuizzes.length,
      siswaTuntas: completedStudentsSet.size,
      totalSertifikat: allCerts.filter((c) => c.status === 'active').length,
    },
    avgScoreBySubject,
    activityTrend,
    recentLogs,
  };
}

// --- MAIN DISPATCHER ---

export async function dispatchApiRequest<T = any>(
  rawPath: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, queryString] = rawPath.split('?');
  const searchParams = new URLSearchParams(queryString || '');
  const body =
    typeof options.body === 'string' && options.body
      ? JSON.parse(options.body)
      : (options.body as any) ?? {};

  // Auth status & me
  if (pathname === '/api/auth/status' && method === 'GET') {
    const user = await getCurrentProfileIfSignedIn();
    return {
      canClaimFirstAdmin: false,
      requiresSetupPasscode: false,
      user,
    } as T;
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Sesi tidak valid. Silakan masuk terlebih dahulu.');
    const user = await syncCurrentUserProfile(fbUser);
    return { user } as T;
  }

  // Public & Settings
  if (pathname === '/api/public/bootstrap' && method === 'GET') {
    return (await handlePublicBootstrap()) as T;
  }

  if (pathname === '/api/settings' && method === 'GET') {
    return (await handleGetSettings()) as T;
  }

  if (pathname === '/api/settings' && (method === 'PUT' || method === 'PATCH')) {
    return (await handleUpdateSettings(body)) as T;
  }

  const publicEbookMatch = pathname.match(/^\/api\/public\/ebooks\/(\d+)$/);
  if (publicEbookMatch && method === 'GET') {
    return (await handlePublicEbookDetail(Number(publicEbookMatch[1]))) as T;
  }

  // Student Progress, Quiz, Reflection, Certificate
  const progressMatch = pathname.match(/^\/api\/student\/progress\/(\d+)$/);
  if (progressMatch && method === 'GET') {
    return (await handleGetStudentProgress(
      Number(progressMatch[1]),
      searchParams.get('guestKey') || ''
    )) as T;
  }

  if (pathname === '/api/student/progress' && method === 'POST') {
    return (await handleSaveStudentProgress(body)) as T;
  }

  const quizSubmitMatch = pathname.match(/^\/api\/student\/quizzes\/(\d+)\/submit$/);
  if (quizSubmitMatch && method === 'POST') {
    return (await handleSubmitQuiz(Number(quizSubmitMatch[1]), body)) as T;
  }

  if (pathname === '/api/student/reflections' && method === 'POST') {
    return (await handleSaveReflection(body)) as T;
  }

  if (pathname === '/api/student/certificates' && method === 'POST') {
    return (await handleIssueCertificate(body)) as T;
  }

  const certVerifyMatch = pathname.match(/^\/api\/public\/certificates\/verify\/([^/]+)$/);
  if (certVerifyMatch && method === 'GET') {
    return (await handleVerifyCertificate(decodeURIComponent(certVerifyMatch[1]))) as T;
  }

  if (pathname === '/api/student/dashboard' && method === 'GET') {
    return (await handleStudentDashboard()) as T;
  }

  if ((pathname === '/api/student/profile' || pathname === '/api/auth/profile') && (method === 'PUT' || method === 'PATCH')) {
    return (await handleUpdateOwnProfile(body)) as T;
  }

  // Admin Dashboard
  if (pathname === '/api/admin/dashboard' && method === 'GET') {
    return (await handleAdminDashboard()) as T;
  }

  // Admin E-Books
  if (pathname === '/api/admin/ebooks' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<EbookItem>('ebooks');
    return rows.map((r) => r.data).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) as T;
  }

  if (pathname === '/api/admin/ebooks' && method === 'POST') {
    const actor = await requireStaffUser();
    const title = clampString(body.title, 'Ebook', 'title', 250);
    const description = clampString(body.description, 'Ebook', 'description', 3000);
    if (!title || !description) throw new Error('Judul dan deskripsi e-book wajib diisi.');

    const baseSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
    const slug = clampString(`${baseSlug || 'ebook'}-${Date.now().toString(36)}`, 'Ebook', 'slug', 150);
    const ebookId = nextNumericId();
    const chId = nextNumericId();
    const pgId = nextNumericId();
    const qzId = nextNumericId();
    const ts = serverTimestamp();
    const nowIso = new Date().toISOString();

    const metadata =
      body.metadata && typeof body.metadata === 'object'
        ? body.metadata
        : {
            learningOutcomes: ['Memahami konsep dasar materi secara sistematis.', 'Menerapkan nilai akhlakul karimah terkait materi.'],
            conceptMap: { center: title, branches: [{ title: 'Konsep Dasar', items: ['Pengertian', 'Ruang Lingkup'] }] },
            simulationType: 'fotosintesis',
            flashcards: [],
            glossary: [],
            bibliography: ['Kementerian Agama RI. (2024). Panduan Kurikulum Merdeka Madrasah.'],
          };

    const ebookPayload = {
      id: ebookId,
      slug,
      title,
      subtitle: clampString(body.subtitle ?? '', 'Ebook', 'subtitle', 400),
      description,
      coverUrl: clampString(sanitizeExternalUrl(body.coverUrl) || '/src/assets/images/cover_biologi_sel_1795961153623.jpg', 'Ebook', 'coverUrl', 2000000),
      subjectId: body.subjectId ? Number(body.subjectId) : null,
      gradeLevel: clampNonEmpty(body.gradeLevel, 'XI', 'Ebook', 'gradeLevel', 20),
      semester: clampNonEmpty(body.semester, 'Ganjil', 'Ebook', 'semester', 20),
      curriculum: clampString(body.curriculum || 'Kurikulum Merdeka Madrasah', 'Ebook', 'curriculum', 200),
      authorId: actor.id,
      authorUid: actor.uid,
      authorName: clampNonEmpty(body.authorName || actor.fullName, 'Guru Madrasah', 'Ebook', 'authorName', 200),
      authorTitle: clampString(body.authorTitle || 'Guru MA Mafatihul Huda Cipari', 'Ebook', 'authorTitle', 200),
      authorBio: clampString(body.authorBio || '', 'Ebook', 'authorBio', 1500),
      status: ['draft', 'published', 'archived'].includes(body.status) ? body.status : 'draft',
      scheduledAt: body.scheduledAt ? String(body.scheduledAt).slice(0, 60) : null,
      pdfUrl: clampString(sanitizeExternalUrl(body.pdfUrl), 'Ebook', 'pdfUrl', 2000),
      metadata: sanitizeForFirestore(metadata),
      createdAt: ts,
      updatedAt: ts,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'ebooks', String(ebookId)), ebookPayload);
    batch.set(doc(db, 'chapters', String(chId)), {
      id: chId,
      ebookId,
      ebookDocId: String(ebookId),
      orderIndex: 0,
      title: 'Bab 1: Pendahuluan & Konsep Inti',
      subtitle: 'Pengantar materi pembelajaran',
      learningObjectives: ['Memahami konsep utama bab ini.'],
      triggerQuestion: 'Apa manfaat mempelajari materi ini dalam kehidupan sehari-hari?',
      apperception: 'Mari memulai pembelajaran dengan membaca basmalah dan niat menuntut ilmu karena Allah SWT.',
      summary: 'Rangkuman inti materi Bab 1.',
      isPublic: true,
      createdAt: ts,
    });
    batch.set(doc(db, 'pages', String(pgId)), {
      id: pgId,
      chapterId: chId,
      chapterDocId: String(chId),
      ebookId,
      ebookDocId: String(ebookId),
      orderIndex: 0,
      title: 'Halaman 1: Pengantar Materi',
      layoutType: 'single',
      blocks: serializeBlocksForFirestore([
        { id: 'init-h', type: 'heading', content: { level: 2, text: title } },
        { id: 'init-p', type: 'paragraph', content: { text: description } },
      ]),
      audioNarrationText: '',
      isPublic: true,
      createdAt: ts,
      updatedAt: ts,
    });
    batch.set(doc(db, 'quizzes', String(qzId)), {
      id: qzId,
      ebookId,
      ebookDocId: String(ebookId),
      title: clampString(`Evaluasi Akhir: ${title}`, 'Quiz', 'title', 250),
      description: 'Evaluasi pembelajaran siswa.',
      quizType: 'evaluasi',
      durationMinutes: 45,
      maxAttempts: 5,
      shuffleQuestions: false,
      passingScore: 75,
      isPublished: true,
      createdAt: ts,
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ebooks/${ebookId}`);
    }

    await recordActivityLog(actor, 'CREATE_EBOOK', 'ebook', ebookId, `Membuat e-book "${title}" (${ebookPayload.status})`);
    return { ...ebookPayload, createdAt: nowIso, updatedAt: nowIso } as T;
  }

  const ebookPutDelMatch = pathname.match(/^\/api\/admin\/ebooks\/(\d+)$/);
  if (ebookPutDelMatch && method === 'PUT') {
    const actor = await requireStaffUser();
    const id = Number(ebookPutDelMatch[1]);
    const existing = await getSafeDoc<EbookItem>('ebooks', String(id));
    if (!existing) throw new Error('E-book tidak ditemukan.');

    const patch: Record<string, any> = { updatedAt: serverTimestamp() };
    if (body.title !== undefined) patch.title = clampNonEmpty(body.title, existing.title, 'Ebook', 'title', 250);
    if (body.subtitle !== undefined) patch.subtitle = clampString(body.subtitle, 'Ebook', 'subtitle', 400);
    if (body.description !== undefined) patch.description = clampNonEmpty(body.description, existing.description, 'Ebook', 'description', 3000);
    if (body.coverUrl !== undefined) patch.coverUrl = clampString(sanitizeExternalUrl(body.coverUrl), 'Ebook', 'coverUrl', 2000000);
    if (body.subjectId !== undefined) patch.subjectId = body.subjectId ? Number(body.subjectId) : null;
    if (body.gradeLevel !== undefined) patch.gradeLevel = clampNonEmpty(body.gradeLevel, existing.gradeLevel, 'Ebook', 'gradeLevel', 20);
    if (body.semester !== undefined) patch.semester = clampNonEmpty(body.semester, existing.semester, 'Ebook', 'semester', 20);
    if (body.curriculum !== undefined) patch.curriculum = clampString(body.curriculum, 'Ebook', 'curriculum', 200);
    if (body.authorName !== undefined) patch.authorName = clampNonEmpty(body.authorName, existing.authorName, 'Ebook', 'authorName', 200);
    if (body.authorTitle !== undefined) patch.authorTitle = clampString(body.authorTitle, 'Ebook', 'authorTitle', 200);
    if (body.authorBio !== undefined) patch.authorBio = clampString(body.authorBio, 'Ebook', 'authorBio', 1500);
    if (body.status !== undefined && ['draft', 'published', 'archived'].includes(body.status)) patch.status = body.status;
    if (body.scheduledAt !== undefined) patch.scheduledAt = body.scheduledAt ? String(body.scheduledAt).slice(0, 60) : null;
    if (body.pdfUrl !== undefined) patch.pdfUrl = clampString(sanitizeExternalUrl(body.pdfUrl), 'Ebook', 'pdfUrl', 2000);
    if (body.metadata !== undefined) patch.metadata = sanitizeForFirestore(body.metadata);

    try {
      await updateDoc(doc(db, 'ebooks', String(id)), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ebooks/${id}`);
    }

    const updated = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    await recordActivityLog(actor, 'UPDATE_EBOOK', 'ebook', id, `Memperbarui e-book "${updated.title}"`);
    return updated as T;
  }

  if (ebookPutDelMatch && method === 'DELETE') {
    const actor = await requireStaffUser();
    const id = Number(ebookPutDelMatch[1]);
    const existing = await getSafeDoc<EbookItem>('ebooks', String(id));
    if (!existing) throw new Error('E-book tidak ditemukan.');
    try {
      await deleteDoc(doc(db, 'ebooks', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ebooks/${id}`);
    }
    await recordActivityLog(actor, 'DELETE_EBOOK', 'ebook', id, `Menghapus e-book "${existing.title}"`);
    return { success: true } as T;
  }

  const ebookDupMatch = pathname.match(/^\/api\/admin\/ebooks\/(\d+)\/duplicate$/);
  if (ebookDupMatch && method === 'POST') {
    const actor = await requireStaffUser();
    const origId = Number(ebookDupMatch[1]);
    const orig = await getSafeDoc<EbookItem>('ebooks', String(origId));
    if (!orig) throw new Error('E-book tidak ditemukan.');

    const copyId = nextNumericId();
    const ts = serverTimestamp();
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);

    const copyPayload = {
      id: copyId,
      slug: clampString(`${orig.slug}-salinan-${Date.now().toString(36)}`, 'Ebook', 'slug', 150),
      title: clampString(`${orig.title} (Salinan)`, 'Ebook', 'title', 250),
      subtitle: orig.subtitle || '',
      description: orig.description,
      coverUrl: orig.coverUrl || '',
      subjectId: orig.subjectId,
      gradeLevel: orig.gradeLevel,
      semester: orig.semester,
      curriculum: orig.curriculum || '',
      authorId: actor.id,
      authorUid: actor.uid,
      authorName: orig.authorName,
      authorTitle: orig.authorTitle || '',
      authorBio: orig.authorBio || '',
      status: 'draft',
      pdfUrl: orig.pdfUrl || '',
      metadata: sanitizeForFirestore(orig.metadata || {}),
      createdAt: ts,
      updatedAt: ts,
    };
    batch.set(doc(db, 'ebooks', String(copyId)), copyPayload);

    const origChapters = (await getSafeDocs<ChapterItem>('chapters', [where('ebookId', '==', origId)]))
      .map((r) => r.data)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const origPages = (await getSafeDocs<PageItem>('pages', [where('ebookId', '==', origId)]))
      .map((r) => r.data)
      .sort((a, b) => a.orderIndex - b.orderIndex);

    for (const ch of origChapters) {
      const newChId = nextNumericId();
      batch.set(doc(db, 'chapters', String(newChId)), sanitizeForFirestore({
        ...ch,
        id: newChId,
        ebookId: copyId,
        ebookDocId: String(copyId),
        isPublic: true,
        createdAt: ts,
      }));
      for (const pg of origPages.filter((p) => p.chapterId === ch.id)) {
        const newPgId = nextNumericId();
        batch.set(doc(db, 'pages', String(newPgId)), sanitizeForFirestore({
          ...pg,
          id: newPgId,
          chapterId: newChId,
          chapterDocId: String(newChId),
          ebookId: copyId,
          ebookDocId: String(copyId),
          blocks: serializeBlocksForFirestore(pg.blocks),
          isPublic: true,
          createdAt: ts,
          updatedAt: ts,
        }));
      }
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ebooks/${copyId}`);
    }
    await recordActivityLog(actor, 'DUPLICATE_EBOOK', 'ebook', copyId, `Menduplikasi e-book "${orig.title}"`);
    return { ...copyPayload, createdAt: nowIso, updatedAt: nowIso } as T;
  }

  // Chapters & Pages
  const createChapterMatch = pathname.match(/^\/api\/admin\/ebooks\/(\d+)\/chapters$/);
  if (createChapterMatch && method === 'POST') {
    const actor = await requireStaffUser();
    const ebookId = Number(createChapterMatch[1]);
    const existingChs = await getSafeDocs<ChapterItem>('chapters', [where('ebookId', '==', ebookId)]);
    const chId = nextNumericId();
    const pgId = nextNumericId();
    const ts = serverTimestamp();

    const chTitle = clampNonEmpty(body.title, `Bab ${existingChs.length + 1}`, 'Chapter', 'title', 250);
    const chPayload = {
      id: chId,
      ebookId,
      ebookDocId: String(ebookId),
      orderIndex: existingChs.length,
      title: chTitle,
      subtitle: clampString(body.subtitle ?? '', 'Chapter', 'subtitle', 400),
      learningObjectives: Array.isArray(body.learningObjectives) ? body.learningObjectives.slice(0, 30).map(String) : [],
      triggerQuestion: clampString(body.triggerQuestion ?? '', 'Chapter', 'triggerQuestion', 2000),
      apperception: clampString(body.apperception ?? '', 'Chapter', 'apperception', 2500),
      summary: clampString(body.summary ?? '', 'Chapter', 'summary', 3000),
      didYouKnow: clampString(body.didYouKnow ?? '', 'Chapter', 'didYouKnow', 2000),
      realLifeExample: clampString(body.realLifeExample ?? '', 'Chapter', 'realLifeExample', 2000),
      selfActivity: clampString(body.selfActivity ?? '', 'Chapter', 'selfActivity', 2000),
      islamicValues: sanitizeForFirestore(body.islamicValues ?? null),
      isPublic: true,
      createdAt: ts,
    };

    const pgPayload = {
      id: pgId,
      chapterId: chId,
      chapterDocId: String(chId),
      ebookId,
      ebookDocId: String(ebookId),
      orderIndex: 0,
      title: clampString(`Halaman 1 — ${chTitle}`, 'EbookPage', 'title', 250),
      layoutType: 'single',
      blocks: serializeBlocksForFirestore([
        { id: `h-${Date.now()}`, type: 'heading', content: { level: 2, text: chTitle } },
        { id: `p-${Date.now()}`, type: 'paragraph', content: { text: 'Tulis penjelasan materi pembelajaran di sini...' } },
      ]),
      audioNarrationText: '',
      isPublic: true,
      createdAt: ts,
      updatedAt: ts,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'chapters', String(chId)), chPayload);
    batch.set(doc(db, 'pages', String(pgId)), pgPayload);
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `chapters/${chId}`);
    }
    await recordActivityLog(actor, 'CREATE_CHAPTER', 'chapter', chId, `Menambah bab "${chTitle}"`);
    return { chapter: chPayload, page: pgPayload } as T;
  }

  const chapterMatch = pathname.match(/^\/api\/admin\/chapters\/(\d+)$/);
  if (chapterMatch && method === 'PUT') {
    await requireStaffUser();
    const id = Number(chapterMatch[1]);
    const existing = await getSafeDoc<ChapterItem>('chapters', String(id));
    if (!existing) throw new Error('Bab tidak ditemukan.');

    const patch: Record<string, any> = {};
    if (body.title !== undefined) patch.title = clampNonEmpty(body.title, existing.title, 'Chapter', 'title', 250);
    if (body.subtitle !== undefined) patch.subtitle = clampString(body.subtitle, 'Chapter', 'subtitle', 400);
    if (body.learningObjectives !== undefined) patch.learningObjectives = Array.isArray(body.learningObjectives) ? body.learningObjectives.slice(0, 30).map(String) : [];
    if (body.triggerQuestion !== undefined) patch.triggerQuestion = clampString(body.triggerQuestion, 'Chapter', 'triggerQuestion', 2000);
    if (body.apperception !== undefined) patch.apperception = clampString(body.apperception, 'Chapter', 'apperception', 2500);
    if (body.summary !== undefined) patch.summary = clampString(body.summary, 'Chapter', 'summary', 3000);
    if (body.didYouKnow !== undefined) patch.didYouKnow = clampString(body.didYouKnow, 'Chapter', 'didYouKnow', 2000);
    if (body.realLifeExample !== undefined) patch.realLifeExample = clampString(body.realLifeExample, 'Chapter', 'realLifeExample', 2000);
    if (body.selfActivity !== undefined) patch.selfActivity = clampString(body.selfActivity, 'Chapter', 'selfActivity', 2000);
    if (body.islamicValues !== undefined) patch.islamicValues = sanitizeForFirestore(body.islamicValues);
    if (body.workedExample !== undefined) patch.workedExample = sanitizeForFirestore(body.workedExample);

    try {
      await updateDoc(doc(db, 'chapters', String(id)), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chapters/${id}`);
    }
    return { ...existing, ...patch } as T;
  }

  if (chapterMatch && method === 'DELETE') {
    await requireStaffUser();
    const id = Number(chapterMatch[1]);
    try {
      await deleteDoc(doc(db, 'chapters', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chapters/${id}`);
    }
    return { success: true } as T;
  }

  const createPageMatch = pathname.match(/^\/api\/admin\/chapters\/(\d+)\/pages$/);
  if (createPageMatch && method === 'POST') {
    await requireStaffUser();
    const chapterId = Number(createPageMatch[1]);
    const ch = await getSafeDoc<ChapterItem>('chapters', String(chapterId));
    if (!ch) throw new Error('Bab tidak ditemukan.');

    const existingPages = await getSafeDocs<PageItem>('pages', [where('chapterId', '==', chapterId)]);
    const pgId = nextNumericId();
    const ts = serverTimestamp();
    const payload = {
      id: pgId,
      chapterId,
      chapterDocId: String(chapterId),
      ebookId: ch.ebookId,
      ebookDocId: String(ch.ebookId),
      orderIndex: existingPages.length,
      title: clampNonEmpty(body.title, `Halaman ${existingPages.length + 1}`, 'EbookPage', 'title', 250),
      layoutType: clampNonEmpty(body.layoutType, 'single', 'EbookPage', 'layoutType', 40),
      blocks: serializeBlocksForFirestore(
        Array.isArray(body.blocks)
          ? body.blocks.slice(0, 100)
          : [{ id: `p-${Date.now()}`, type: 'paragraph', content: { text: 'Mulai menyusun konten halaman ini...' } }]
      ),
      audioNarrationText: clampString(body.audioNarrationText ?? '', 'EbookPage', 'audioNarrationText', 5000),
      isPublic: true,
      createdAt: ts,
      updatedAt: ts,
    };

    try {
      await setDoc(doc(db, 'pages', String(pgId)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `pages/${pgId}`);
    }
    return { ...payload, blocks: deserializeBlocksFromFirestore(payload.blocks) } as T;
  }

  const pageMatch = pathname.match(/^\/api\/admin\/pages\/(\d+)$/);
  if (pageMatch && method === 'PUT') {
    await requireStaffUser();
    const id = Number(pageMatch[1]);
    const existing = await getSafeDoc<PageItem>('pages', String(id));
    if (!existing) throw new Error('Halaman tidak ditemukan.');

    const patch: Record<string, any> = { updatedAt: serverTimestamp() };
    if (body.title !== undefined) patch.title = clampNonEmpty(body.title, existing.title, 'EbookPage', 'title', 250);
    if (body.layoutType !== undefined) patch.layoutType = clampNonEmpty(body.layoutType, existing.layoutType, 'EbookPage', 'layoutType', 40);
    if (body.blocks !== undefined && Array.isArray(body.blocks)) patch.blocks = serializeBlocksForFirestore(body.blocks.slice(0, 100));
    if (body.audioNarrationText !== undefined) patch.audioNarrationText = clampString(body.audioNarrationText, 'EbookPage', 'audioNarrationText', 5000);
    if (body.orderIndex !== undefined) patch.orderIndex = Math.max(0, Math.round(Number(body.orderIndex)));

    try {
      await updateDoc(doc(db, 'pages', String(id)), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `pages/${id}`);
    }
    return {
      ...existing,
      ...patch,
      blocks: deserializeBlocksFromFirestore(patch.blocks ?? existing.blocks),
      updatedAt: new Date().toISOString(),
    } as T;
  }

  if (pageMatch && method === 'DELETE') {
    await requireStaffUser();
    const id = Number(pageMatch[1]);
    try {
      await deleteDoc(doc(db, 'pages', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `pages/${id}`);
    }
    return { success: true } as T;
  }

  const reorderMatch = pathname.match(/^\/api\/admin\/ebooks\/(\d+)\/pages\/reorder$/);
  if (reorderMatch && method === 'PUT') {
    await requireStaffUser();
    const orderedPageIds = body.orderedPageIds;
    if (!Array.isArray(orderedPageIds)) throw new Error('Daftar urutan halaman tidak valid.');
    const batch = writeBatch(db);
    orderedPageIds.forEach((rawId: unknown, idx: number) => {
      const pageId = Number(rawId);
      if (Number.isFinite(pageId)) {
        batch.update(doc(db, 'pages', String(pageId)), {
          orderIndex: idx,
          updatedAt: serverTimestamp(),
        });
      }
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'pages/reorder');
    }
    return { success: true } as T;
  }

  // Subjects
  if (pathname === '/api/admin/subjects' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<SubjectItem>('subjects');
    return rows.map((r) => r.data).sort((a, b) => a.name.localeCompare(b.name)) as T;
  }

  if (pathname === '/api/admin/subjects' && method === 'POST') {
    const actor = await requireStaffUser();
    const code = clampString(body.code, 'Subject', 'code', 30).toUpperCase();
    const name = clampString(body.name, 'Subject', 'name', 150);
    if (!code || !name) throw new Error('Kode dan nama mata pelajaran wajib diisi.');
    const id = nextNumericId();
    const payload = {
      id,
      code,
      name,
      category: clampNonEmpty(body.category, 'Umum', 'Subject', 'category', 100),
      curriculum: clampString(body.curriculum || 'Kurikulum Merdeka Madrasah (KMA 450/2024)', 'Subject', 'curriculum', 200),
      description: clampString(body.description || '', 'Subject', 'description', 1000),
      teacherName: clampString(body.teacherName || '', 'Subject', 'teacherName', 200),
      isPublic: true,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'subjects', String(id)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `subjects/${id}`);
    }
    await recordActivityLog(actor, 'CREATE_SUBJECT', 'subject', id, `Menambah mapel "${name}"`);
    return payload as T;
  }

  const subjectMatch = pathname.match(/^\/api\/admin\/subjects\/(\d+)$/);
  if (subjectMatch && method === 'PUT') {
    await requireStaffUser();
    const id = Number(subjectMatch[1]);
    const existing = await getSafeDoc<SubjectItem>('subjects', String(id));
    if (!existing) throw new Error('Mata pelajaran tidak ditemukan.');
    const patch: Record<string, any> = {};
    if (body.code) patch.code = clampString(body.code, 'Subject', 'code', 30).toUpperCase();
    if (body.name) patch.name = clampString(body.name, 'Subject', 'name', 150);
    if (body.category) patch.category = clampString(body.category, 'Subject', 'category', 100);
    if (body.curriculum) patch.curriculum = clampString(body.curriculum, 'Subject', 'curriculum', 200);
    if (body.description !== undefined) patch.description = clampString(body.description, 'Subject', 'description', 1000);
    if (body.teacherName !== undefined) patch.teacherName = clampString(body.teacherName, 'Subject', 'teacherName', 200);
    try {
      await updateDoc(doc(db, 'subjects', String(id)), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `subjects/${id}`);
    }
    return { ...existing, ...patch } as T;
  }

  if (subjectMatch && method === 'DELETE') {
    const actor = await requireStaffUser();
    const id = Number(subjectMatch[1]);
    try {
      await deleteDoc(doc(db, 'subjects', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subjects/${id}`);
    }
    await recordActivityLog(actor, 'DELETE_SUBJECT', 'subject', id, 'Menghapus mata pelajaran');
    return { success: true } as T;
  }

  // Classes
  if (pathname === '/api/admin/classes' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<ClassItem>('classes');
    return rows.map((r) => r.data).sort((a, b) => a.gradeLevel.localeCompare(b.gradeLevel) || a.name.localeCompare(b.name)) as T;
  }

  if (pathname === '/api/admin/classes' && method === 'POST') {
    const actor = await requireStaffUser();
    const name = clampString(body.name, 'ClassRoom', 'name', 100);
    const gradeLevel = clampString(body.gradeLevel, 'ClassRoom', 'gradeLevel', 20);
    if (!name || !gradeLevel) throw new Error('Nama kelas dan jenjang wajib diisi.');
    const id = nextNumericId();
    const payload = {
      id,
      name,
      gradeLevel,
      rombel: clampString(body.rombel || name, 'ClassRoom', 'rombel', 50),
      semester: clampNonEmpty(body.semester, 'Ganjil', 'ClassRoom', 'semester', 20),
      academicYear: clampNonEmpty(body.academicYear, '2026/2027', 'ClassRoom', 'academicYear', 30),
      homeroomTeacher: clampString(body.homeroomTeacher || '', 'ClassRoom', 'homeroomTeacher', 200),
      isPublic: true,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'classes', String(id)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `classes/${id}`);
    }
    await recordActivityLog(actor, 'CREATE_CLASS', 'class', id, `Menambah kelas "${name}"`);
    return payload as T;
  }

  const classMatch = pathname.match(/^\/api\/admin\/classes\/(\d+)$/);
  if (classMatch && method === 'DELETE') {
    await requireStaffUser();
    const id = Number(classMatch[1]);
    try {
      await deleteDoc(doc(db, 'classes', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `classes/${id}`);
    }
    return { success: true } as T;
  }

  // Users Management
  if (pathname === '/api/admin/users' && method === 'GET') {
    await requireStaffUser();
    const roleFilter = searchParams.get('role');
    const rows = await getSafeDocs<UserProfile>('users');
    const list = rows.map((r) => r.data).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return (roleFilter ? list.filter((u) => u.roleName === roleFilter) : list) as T;
  }

  if (pathname === '/api/admin/users' && method === 'POST') {
    const actor = await requireSuperAdminUser();
    const email = clampString(body.email, 'UserProfile', 'email', 200).toLowerCase();
    const fullName = clampString(body.fullName, 'UserProfile', 'fullName', 200);
    if (!email || !fullName) throw new Error('Email dan nama lengkap wajib diisi.');
    const roleName: UserRole = ['super_admin', 'guru', 'siswa'].includes(body.roleName) ? body.roleName : 'siswa';
    const id = nextNumericId();
    const uid = `local-${id}`;
    const payload = {
      id,
      uid,
      email,
      fullName,
      roleName,
      classId: body.classId ? Number(body.classId) : null,
      nisnOrNip: clampString(body.nisnOrNip || '', 'UserProfile', 'nisnOrNip', 50),
      avatarUrl: '',
      bio: '',
      phone: clampString(body.phone || '', 'UserProfile', 'phone', 40),
      assignedSubjects: Array.isArray(body.assignedSubjects) ? body.assignedSubjects.slice(0, 50).map(Number) : [],
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', uid), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }
    await recordActivityLog(actor, 'CREATE_USER', 'user', id, `Menambah akun ${roleName}: ${fullName}`);
    return { ...payload, createdAt: new Date().toISOString() } as T;
  }

  if (pathname === '/api/admin/users/import' && method === 'POST') {
    const actor = await requireSuperAdminUser();
    const rows = body.rows;
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('Data CSV kosong.');
    const role: UserRole = ['guru', 'siswa'].includes(body.defaultRole) ? body.defaultRole : 'siswa';
    const batch = writeBatch(db);
    let importedCount = 0;
    const ts = serverTimestamp();

    for (const row of rows.slice(0, 200)) {
      const email = clampString(row.email || '', 'UserProfile', 'email', 200).toLowerCase();
      const fullName = clampString(row.fullName || row.nama || '', 'UserProfile', 'fullName', 200);
      if (!email || !fullName || !email.includes('@')) continue;
      const id = nextNumericId();
      const uid = `csv-${id}`;
      batch.set(doc(db, 'users', uid), {
        id,
        uid,
        email,
        fullName,
        roleName: role,
        classId: null,
        nisnOrNip: clampString(row.nisnOrNip || row.nisn || row.nip || '', 'UserProfile', 'nisnOrNip', 50),
        avatarUrl: '',
        bio: '',
        phone: '',
        assignedSubjects: [],
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      });
      importedCount += 1;
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'users/import');
    }
    await recordActivityLog(actor, 'IMPORT_USERS', 'user', null, `Impor CSV ${importedCount} akun ${role}`);
    return { importedCount } as T;
  }

  const userMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
  if (userMatch && method === 'PUT') {
    const actor = await requireSuperAdminUser();
    const id = Number(userMatch[1]);
    const matches = await getSafeDocs<UserProfile>('users', [where('id', '==', id)]);
    const target = matches[0];
    if (!target) throw new Error('Pengguna tidak ditemukan.');

    const patch: Record<string, any> = { updatedAt: serverTimestamp() };
    if (body.fullName !== undefined) patch.fullName = clampNonEmpty(body.fullName, target.data.fullName, 'UserProfile', 'fullName', 200);
    if (body.roleName && ['super_admin', 'guru', 'siswa'].includes(body.roleName)) patch.roleName = body.roleName;
    if (body.classId !== undefined) patch.classId = body.classId ? Number(body.classId) : null;
    if (body.nisnOrNip !== undefined) patch.nisnOrNip = clampString(body.nisnOrNip, 'UserProfile', 'nisnOrNip', 50);
    if (body.phone !== undefined) patch.phone = clampString(body.phone, 'UserProfile', 'phone', 40);
    if (typeof body.isActive === 'boolean') patch.isActive = body.isActive;
    if (Array.isArray(body.assignedSubjects)) patch.assignedSubjects = body.assignedSubjects.slice(0, 50).map(Number);

    try {
      await updateDoc(doc(db, 'users', target.docId), patch);
      if (patch.roleName === 'super_admin' || patch.roleName === 'guru') {
        await setDoc(doc(db, 'admins', target.data.uid), {
          uid: target.data.uid,
          email: target.data.email,
          role: patch.roleName,
          fullName: patch.fullName ?? target.data.fullName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (patch.roleName === 'siswa' && target.data.uid !== actor.uid) {
        try {
          await deleteDoc(doc(db, 'admins', target.data.uid));
        } catch {
          // Ignore if admin record did not exist
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${target.docId}`);
    }

    const updated = { ...target.data, ...patch, updatedAt: new Date().toISOString() };
    await recordActivityLog(actor, 'UPDATE_USER', 'user', id, `Memperbarui profil/akses "${updated.fullName}"`);
    return updated as T;
  }

  if (userMatch && method === 'DELETE') {
    const actor = await requireSuperAdminUser();
    const id = Number(userMatch[1]);
    if (id === actor.id) throw new Error('Tidak dapat menghapus akun sendiri.');
    const matches = await getSafeDocs<UserProfile>('users', [where('id', '==', id)]);
    const target = matches[0];
    if (!target) throw new Error('Pengguna tidak ditemukan.');
    try {
      await deleteDoc(doc(db, 'users', target.docId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${target.docId}`);
    }
    await recordActivityLog(actor, 'DELETE_USER', 'user', id, 'Menghapus akun pengguna');
    return { success: true } as T;
  }

  // Quizzes & Questions
  if (pathname === '/api/admin/quizzes' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<QuizItem>('quizzes');
    return rows.map((r) => r.data).sort((a, b) => b.id - a.id) as T;
  }

  if (pathname === '/api/admin/quizzes' && method === 'POST') {
    const actor = await requireStaffUser();
    const ebookId = Number(body.ebookId);
    const title = clampString(body.title, 'Quiz', 'title', 250);
    if (!ebookId || !title) throw new Error('E-book dan judul kuis wajib diisi.');
    const id = nextNumericId();
    const payload = {
      id,
      ebookId,
      ebookDocId: String(ebookId),
      title,
      description: clampString(body.description || '', 'Quiz', 'description', 1500),
      quizType: ['latihan', 'kuis', 'evaluasi'].includes(body.quizType) ? body.quizType : 'evaluasi',
      durationMinutes: Math.min(300, Math.max(5, Math.round(Number(body.durationMinutes || 45)))),
      maxAttempts: Math.min(100, Math.max(1, Math.round(Number(body.maxAttempts || 5)))),
      shuffleQuestions: Boolean(body.shuffleQuestions),
      passingScore: Math.min(100, Math.max(10, Math.round(Number(body.passingScore || 75)))),
      isPublished: true,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'quizzes', String(id)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `quizzes/${id}`);
    }
    await recordActivityLog(actor, 'CREATE_QUIZ', 'quiz', id, `Membuat kuis "${title}"`);
    return payload as T;
  }

  const quizMatch = pathname.match(/^\/api\/admin\/quizzes\/(\d+)$/);
  if (quizMatch && method === 'PUT') {
    await requireStaffUser();
    const id = Number(quizMatch[1]);
    const existing = await getSafeDoc<QuizItem>('quizzes', String(id));
    if (!existing) throw new Error('Kuis tidak ditemukan.');
    const patch: Record<string, any> = {};
    if (body.title) patch.title = clampString(body.title, 'Quiz', 'title', 250);
    if (body.durationMinutes !== undefined) patch.durationMinutes = Math.min(300, Math.max(1, Math.round(Number(body.durationMinutes))));
    if (body.maxAttempts !== undefined) patch.maxAttempts = Math.min(100, Math.max(1, Math.round(Number(body.maxAttempts))));
    if (typeof body.shuffleQuestions === 'boolean') patch.shuffleQuestions = body.shuffleQuestions;
    if (body.passingScore !== undefined) patch.passingScore = Math.min(100, Math.max(0, Math.round(Number(body.passingScore))));
    if (typeof body.isPublished === 'boolean') patch.isPublished = body.isPublished;
    try {
      await updateDoc(doc(db, 'quizzes', String(id)), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `quizzes/${id}`);
    }
    return { ...existing, ...patch } as T;
  }

  if (pathname === '/api/admin/questions' && method === 'GET') {
    await requireStaffUser();
    const ebookId = searchParams.get('ebookId') ? Number(searchParams.get('ebookId')) : null;
    const rows = await getSafeDocs<QuestionItem>(
      'questions',
      ebookId ? [where('ebookId', '==', ebookId)] : []
    );
    const list = rows.map((r) => r.data);
    return (ebookId ? list.sort((a, b) => a.orderIndex - b.orderIndex) : list.sort((a, b) => b.id - a.id).slice(0, 200)) as T;
  }

  if (pathname === '/api/admin/questions' && method === 'POST') {
    const actor = await requireStaffUser();
    const prompt = clampString(body.prompt, 'Question', 'prompt', 3000);
    const questionType = String(body.questionType || '');
    if (!prompt || !questionType) throw new Error('Pertanyaan dan tipe soal wajib diisi.');
    const id = nextNumericId();
    const payload = {
      id,
      quizId: body.quizId ? Number(body.quizId) : null,
      ebookId: body.ebookId ? Number(body.ebookId) : null,
      ebookDocId: body.ebookId ? String(Number(body.ebookId)) : '',
      subjectId: body.subjectId ? Number(body.subjectId) : null,
      questionType: ['pg', 'pg_kompleks', 'benar_salah', 'menjodohkan', 'isian', 'uraian', 'hots'].includes(questionType)
        ? questionType
        : 'pg',
      prompt,
      imageUrl: clampString(sanitizeExternalUrl(body.imageUrl), 'Question', 'imageUrl', 2000),
      options: sanitizeForFirestore(body.options ?? []),
      correctAnswer: sanitizeForFirestore(body.correctAnswer ?? ''),
      explanation: clampString(body.explanation || '', 'Question', 'explanation', 3000),
      rubric: clampString(body.rubric || '', 'Question', 'rubric', 2000),
      weight: Math.min(100, Math.max(1, Math.round(Number(body.weight || 5)))),
      difficulty: clampNonEmpty(body.difficulty, 'sedang', 'Question', 'difficulty', 20),
      orderIndex: Math.max(0, Math.round(Number(body.orderIndex ?? 0))),
      isPublic: true,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'questions', String(id)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `questions/${id}`);
    }
    await recordActivityLog(actor, 'CREATE_QUESTION', 'question', id, `Menambah soal (${payload.questionType})`);
    return payload as T;
  }

  const questionMatch = pathname.match(/^\/api\/admin\/questions\/(\d+)$/);
  if (questionMatch && method === 'DELETE') {
    await requireStaffUser();
    const id = Number(questionMatch[1]);
    try {
      await deleteDoc(doc(db, 'questions', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `questions/${id}`);
    }
    return { success: true } as T;
  }

  // Results & Student Answers
  if (pathname === '/api/admin/results' && method === 'GET') {
    await requireStaffUser();
    const [attRows, refRows, progRows, ansRows] = await Promise.all([
      getSafeDocs<any>('quiz_attempts'),
      getSafeDocs<any>('reflections'),
      getSafeDocs<any>('student_progress'),
      getSafeDocs<any>('student_answers'),
    ]);
    return {
      attempts: attRows.map((r) => r.data).sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
      reflections: refRows.map((r) => r.data).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      progress: progRows.map((r) => r.data).sort((a, b) => b.lastAccessedAt.localeCompare(a.lastAccessedAt)),
      answers: ansRows.map((r) => r.data).sort((a, b) => b.id - a.id).slice(0, 300),
    } as T;
  }

  const studentAnswerMatch = pathname.match(/^\/api\/admin\/student-answers\/(\d+)$/);
  if (studentAnswerMatch && method === 'PUT') {
    await requireStaffUser();
    const id = Number(studentAnswerMatch[1]);
    const existing = await getSafeDoc<any>('student_answers', String(id));
    if (!existing) throw new Error('Jawaban siswa tidak ditemukan.');
    const scoreAwarded = Math.max(0, Math.round(Number(body.scoreAwarded ?? 0)));
    const patch = {
      scoreAwarded,
      teacherFeedback: clampString(body.teacherFeedback ?? '', 'StudentAnswer', 'teacherFeedback', 1500),
      isCorrect: scoreAwarded > 0,
    };
    try {
      await updateDoc(doc(db, 'student_answers', String(id)), patch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `student_answers/${id}`);
    }
    return { ...existing, ...patch } as T;
  }

  // Certificates
  if (pathname === '/api/admin/certificates' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<CertificateRecord>('certificates');
    return rows.map((r) => r.data).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)) as T;
  }

  const certStatusMatch = pathname.match(/^\/api\/admin\/certificates\/(\d+)\/status$/);
  if (certStatusMatch && method === 'PUT') {
    const actor = await requireStaffUser();
    const id = Number(certStatusMatch[1]);
    const matches = await getSafeDocs<CertificateRecord>('certificates', [where('id', '==', id)]);
    const target = matches[0];
    if (!target) throw new Error('Sertifikat tidak ditemukan.');
    const status = body.status === 'revoked' ? 'revoked' : 'active';
    try {
      await updateDoc(doc(db, 'certificates', target.docId), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `certificates/${target.docId}`);
    }
    await recordActivityLog(actor, 'UPDATE_CERTIFICATE', 'certificate', id, `Mengubah status sertifikat menjadi ${status}`);
    return { ...target.data, status } as T;
  }

  // Announcements
  if (pathname === '/api/admin/announcements' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<AnnouncementItem>('announcements');
    return rows.map((r) => r.data).sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.createdAt.localeCompare(a.createdAt)) as T;
  }

  if (pathname === '/api/admin/announcements' && method === 'POST') {
    const actor = await requireStaffUser();
    const title = clampString(body.title, 'Announcement', 'title', 250);
    const content = clampString(body.content, 'Announcement', 'content', 4000);
    if (!title || !content) throw new Error('Judul dan isi pengumuman wajib diisi.');
    const id = nextNumericId();
    const payload = {
      id,
      title,
      content,
      category: ['umum', 'ujian', 'tugas', 'ebook'].includes(body.category) ? body.category : 'umum',
      targetRole: ['semua', 'siswa', 'guru'].includes(body.targetRole) ? body.targetRole : 'semua',
      imageUrl: clampString(sanitizeExternalUrl(body.imageUrl), 'Announcement', 'imageUrl', 2000),
      attachmentName: clampString(body.attachmentName || '', 'Announcement', 'attachmentName', 200),
      attachmentUrl: clampString(sanitizeExternalUrl(body.attachmentUrl), 'Announcement', 'attachmentUrl', 2000),
      authorName: clampNonEmpty(actor.fullName, 'Staff Madrasah', 'Announcement', 'authorName', 200),
      isPinned: Boolean(body.isPinned),
      isPublic: true,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'announcements', String(id)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
    }
    await recordActivityLog(actor, 'CREATE_ANNOUNCEMENT', 'announcement', id, `Menerbitkan pengumuman "${title}"`);
    return { ...payload, createdAt: new Date().toISOString() } as T;
  }

  const annMatch = pathname.match(/^\/api\/admin\/announcements\/(\d+)$/);
  if (annMatch && method === 'DELETE') {
    const actor = await requireStaffUser();
    const id = Number(annMatch[1]);
    try {
      await deleteDoc(doc(db, 'announcements', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
    await recordActivityLog(actor, 'DELETE_ANNOUNCEMENT', 'announcement', id, 'Menghapus pengumuman');
    return { success: true } as T;
  }

  // Media Library
  if (pathname === '/api/admin/media' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<MediaItem>('media');
    return rows.map((r) => r.data).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) as T;
  }

  if (pathname === '/api/admin/media' && method === 'POST') {
    const actor = await requireStaffUser();
    const title = clampString(body.title, 'MediaAsset', 'title', 250);
    const safeUrl = sanitizeExternalUrl(body.url);
    if (!title || !safeUrl) throw new Error('Judul dan URL/data file valid wajib disediakan.');
    const id = nextNumericId();
    const payload = {
      id,
      title,
      fileType: ['image', 'pdf', 'audio', 'video', 'document'].includes(body.fileType) ? body.fileType : 'image',
      mimeType: clampString(body.mimeType || 'image/jpeg', 'MediaAsset', 'mimeType', 100),
      url: clampString(safeUrl, 'MediaAsset', 'url', 2000000),
      sizeBytes: Math.max(0, Math.round(Number(body.sizeBytes || 0))),
      uploadedById: actor.id,
      uploadedByUid: actor.uid,
      isPublic: true,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'media', String(id)), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `media/${id}`);
    }
    await recordActivityLog(actor, 'UPLOAD_MEDIA', 'media', id, `Mengunggah media "${title}"`);
    return { ...payload, createdAt: new Date().toISOString() } as T;
  }

  const mediaMatch = pathname.match(/^\/api\/admin\/media\/(\d+)$/);
  if (mediaMatch && method === 'DELETE') {
    await requireStaffUser();
    const id = Number(mediaMatch[1]);
    try {
      await deleteDoc(doc(db, 'media', String(id)));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `media/${id}`);
    }
    return { success: true } as T;
  }

  // Backup & Restore
  if (pathname === '/api/admin/backup' && method === 'GET') {
    const actor = await requireSuperAdminUser();
    const [allSettings, allSubjects, allClasses, allEbooks, allAnnouncements, allQuizzes, allCertificates] = await Promise.all([
      getSafeDocs<WebsiteSettings>('website_settings'),
      getSafeDocs<SubjectItem>('subjects'),
      getSafeDocs<ClassItem>('classes'),
      getSafeDocs<EbookItem>('ebooks'),
      getSafeDocs<AnnouncementItem>('announcements'),
      getSafeDocs<QuizItem>('quizzes'),
      getSafeDocs<CertificateRecord>('certificates'),
    ]);
    await recordActivityLog(actor, 'BACKUP_DATABASE', 'system', null, 'Mengunduh arsip backup JSON Cloud Firestore');
    return {
      exportedAt: new Date().toISOString(),
      school: 'MA Mafatihul Huda Cipari, Cilacap',
      counts: {
        subjects: allSubjects.length,
        classes: allClasses.length,
        ebooks: allEbooks.length,
        announcements: allAnnouncements.length,
        quizzes: allQuizzes.length,
        certificates: allCertificates.length,
      },
      data: {
        websiteSettings: allSettings.map((r) => r.data),
        subjects: allSubjects.map((r) => r.data),
        classes: allClasses.map((r) => r.data),
        announcements: allAnnouncements.map((r) => r.data),
      },
    } as T;
  }

  if (pathname === '/api/admin/restore' && method === 'POST') {
    const actor = await requireSuperAdminUser();
    const payload = body?.data;
    if (!payload || typeof payload !== 'object') throw new Error('Format file backup JSON tidak valid.');

    let restoredItems = 0;
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    if (Array.isArray(payload.subjects)) {
      const existingSubjects = await getSafeDocs<SubjectItem>('subjects');
      const existingCodes = new Set(existingSubjects.map((s) => s.data.code.toUpperCase()));
      for (const s of payload.subjects) {
        if (!s.code || !s.name) continue;
        const code = clampString(s.code, 'Subject', 'code', 30).toUpperCase();
        if (existingCodes.has(code)) continue;
        existingCodes.add(code);
        const id = nextNumericId();
        batch.set(doc(db, 'subjects', String(id)), {
          id,
          code,
          name: clampString(s.name, 'Subject', 'name', 150),
          category: clampNonEmpty(s.category, 'Umum', 'Subject', 'category', 100),
          curriculum: clampString(s.curriculum || 'Kurikulum Merdeka Madrasah', 'Subject', 'curriculum', 200),
          description: clampString(s.description || '', 'Subject', 'description', 1000),
          teacherName: clampString(s.teacherName || '', 'Subject', 'teacherName', 200),
          isPublic: true,
          createdAt: ts,
        });
        restoredItems += 1;
      }
    }

    if (Array.isArray(payload.announcements)) {
      const existingAnns = await getSafeDocs<AnnouncementItem>('announcements');
      const existingTitles = new Set(existingAnns.map((a) => a.data.title.toLowerCase()));
      for (const a of payload.announcements) {
        if (!a.title || !a.content) continue;
        const title = clampString(a.title, 'Announcement', 'title', 250);
        if (existingTitles.has(title.toLowerCase())) continue;
        existingTitles.add(title.toLowerCase());
        const id = nextNumericId();
        batch.set(doc(db, 'announcements', String(id)), {
          id,
          title,
          content: clampString(a.content, 'Announcement', 'content', 4000),
          category: ['umum', 'ujian', 'tugas', 'ebook'].includes(a.category) ? a.category : 'umum',
          targetRole: ['semua', 'siswa', 'guru'].includes(a.targetRole) ? a.targetRole : 'semua',
          authorName: clampNonEmpty(a.authorName || actor.fullName, 'Staff Madrasah', 'Announcement', 'authorName', 200),
          isPinned: Boolean(a.isPinned),
          isPublic: true,
          createdAt: ts,
        });
        restoredItems += 1;
      }
    }

    if (restoredItems > 0) {
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'admin/restore');
      }
    }
    await recordActivityLog(actor, 'RESTORE_DATABASE', 'system', null, `Memulihkan ${restoredItems} entri dari arsip backup`);
    return { success: true, restoredItems } as T;
  }

  // Activity Logs
  if (pathname === '/api/admin/activity-logs' && method === 'GET') {
    await requireStaffUser();
    const rows = await getSafeDocs<any>('activity_logs');
    return rows.map((r) => r.data).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100) as T;
  }

  throw new Error(`Endpoint tidak dikenali: ${method} ${pathname}`);
}
