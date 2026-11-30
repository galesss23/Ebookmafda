import type {
  AnnouncementItem,
  CertificateRecord,
  EbookItem,
  UserRole,
} from '../types/ebook';

export type AdminMenuId =
  | 'dashboard'
  | 'ebooks'
  | 'editor'
  | 'subjects'
  | 'classes'
  | 'teachers'
  | 'students'
  | 'questions'
  | 'quizzes'
  | 'results'
  | 'certificates'
  | 'announcements'
  | 'media'
  | 'reports'
  | 'settings'
  | 'backup'
  | 'logs';

export interface StudentProgressRecord {
  id: number;
  ebookId: number;
  completedSections: string[];
  currentPageIndex: number;
  percentComplete: number;
  timeSpentSeconds: number;
  starsEarned: number;
  badges: string[];
  lastAccessedAt: string;
}

export interface StudentQuizAttemptRecord {
  id: number;
  quizId: number;
  ebookId: number;
  studentName: string;
  className?: string;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  starsEarned: number;
  badges: string[];
  durationSeconds: number;
  completedAt: string;
}

export interface StudentReflectionRecord {
  id: number;
  ebookId: number;
  studentName: string;
  className?: string;
  learnedToday: string;
  understoodMaterial: string;
  difficultMaterial?: string;
  dailyApplication?: string;
  moodEmoji: string;
  createdAt: string;
}

export interface EbookProgressSummary {
  ebook: EbookItem;
  percentComplete: number;
  starsEarned: number;
  timeSpentMinutes: number;
  lastAccessedAt: string | null;
}

export interface StudentDashboardMetrics {
  studiedEbooksCount: number;
  completedEbooksCount: number;
  averageScore: number;
  passedQuizzesCount: number;
  activeCertificatesCount: number;
  totalStars: number;
  ebookProgressRows: EbookProgressSummary[];
}

const GURU_MENU_IDS: readonly AdminMenuId[] = [
  'dashboard',
  'ebooks',
  'editor',
  'subjects',
  'classes',
  'students',
  'questions',
  'quizzes',
  'results',
  'certificates',
  'announcements',
  'media',
  'reports',
];

const SUPER_ADMIN_MENU_IDS: readonly AdminMenuId[] = [
  'dashboard',
  'ebooks',
  'editor',
  'subjects',
  'classes',
  'teachers',
  'students',
  'questions',
  'quizzes',
  'results',
  'certificates',
  'announcements',
  'media',
  'reports',
  'settings',
  'backup',
  'logs',
];

export function getVisibleAdminNavIds(role: UserRole): readonly AdminMenuId[] {
  if (role === 'super_admin') return SUPER_ADMIN_MENU_IDS;
  if (role === 'guru') return GURU_MENU_IDS;
  return [];
}

export function getPostLoginView(
  role: UserRole,
  selectedPortal?: 'siswa' | 'guru'
): 'student' | 'admin' {
  if (selectedPortal === 'siswa') return 'student';
  return role === 'siswa' ? 'student' : 'admin';
}

export type StartLearningAction =
  | { type: 'auth'; role: 'siswa' }
  | { type: 'ebook'; ebookId: number }
  | { type: 'student_dashboard' }
  | { type: 'admin_dashboard' };

export function resolveStartLearningAction(
  currentUser: { roleName: UserRole } | null,
  firstPublishedEbookId?: number | null
): StartLearningAction {
  if (!currentUser) {
    return { type: 'auth', role: 'siswa' };
  }
  if (currentUser.roleName === 'siswa') {
    return { type: 'student_dashboard' };
  }
  if (typeof firstPublishedEbookId === 'number') {
    return { type: 'ebook', ebookId: firstPublishedEbookId };
  }
  return { type: 'admin_dashboard' };
}

export type StudentLoginIdentityResult =
  | {
      valid: true;
      mode: 'nisn' | 'name';
      fullName: string | null;
      nisnOrNip: string | null;
      classId: number | null;
    }
  | {
      valid: false;
      error: string;
    };

export function parseStudentLoginIdentity(
  rawInput: string,
  classIdRaw?: string | number | null
): StudentLoginIdentityResult {
  const cleaned = String(rawInput || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { valid: false, error: 'Masukkan NISN atau Nama Lengkap Siswa terlebih dahulu.' };
  }

  const parsedClassId =
    classIdRaw !== undefined && classIdRaw !== null && String(classIdRaw).trim() !== ''
      ? Number(classIdRaw)
      : null;
  const classId = parsedClassId && Number.isFinite(parsedClassId) && parsedClassId > 0 ? parsedClassId : null;

  if (/^\d+$/.test(cleaned)) {
    if (cleaned.length < 4 || cleaned.length > 20) {
      return { valid: false, error: 'NISN harus terdiri dari 4 hingga 20 digit angka.' };
    }
    return {
      valid: true,
      mode: 'nisn',
      fullName: null,
      nisnOrNip: cleaned,
      classId,
    };
  }

  if (cleaned.length < 2) {
    return { valid: false, error: 'Nama siswa minimal terdiri dari 2 karakter.' };
  }

  return {
    valid: true,
    mode: 'name',
    fullName: cleaned.slice(0, 200),
    nisnOrNip: null,
    classId,
  };
}

export function filterAnnouncementsForRole(
  announcements: AnnouncementItem[],
  role: UserRole
): AnnouncementItem[] {
  const target: 'siswa' | 'guru' = role === 'siswa' ? 'siswa' : 'guru';
  return announcements.filter((a) => a.targetRole === 'semua' || a.targetRole === target);
}

export function computeStudentDashboardMetrics(input: {
  ebooks: EbookItem[];
  progressList: StudentProgressRecord[];
  attempts: StudentQuizAttemptRecord[];
  certificates: CertificateRecord[];
}): StudentDashboardMetrics {
  const published = input.ebooks.filter((e) => e.status === 'published');
  const progressByEbook = new Map<number, StudentProgressRecord>();
  for (const p of input.progressList) {
    progressByEbook.set(p.ebookId, p);
  }

  const ebookProgressRows: EbookProgressSummary[] = published
    .map((ebook) => {
      const prog = progressByEbook.get(ebook.id);
      return {
        ebook,
        percentComplete: prog ? Math.min(100, Math.max(0, prog.percentComplete)) : 0,
        starsEarned: prog ? prog.starsEarned : 0,
        timeSpentMinutes: prog ? Math.round((prog.timeSpentSeconds || 0) / 60) : 0,
        lastAccessedAt: prog?.lastAccessedAt || null,
      };
    })
    .sort((a, b) => {
      if (a.percentComplete !== b.percentComplete) return b.percentComplete - a.percentComplete;
      return a.ebook.id - b.ebook.id;
    });

  const studied = input.progressList.filter((p) => p.percentComplete > 0 || p.timeSpentSeconds > 0);
  const completed = input.progressList.filter((p) => p.percentComplete >= 80);

  const attemptCount = input.attempts.length;
  const averageScore =
    attemptCount > 0
      ? Math.round(input.attempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / attemptCount)
      : 0;
  const passedQuizzesCount = input.attempts.filter((a) => a.passed).length;
  const activeCertificatesCount = input.certificates.filter((c) => c.status === 'active').length;

  const progressStars = input.progressList.reduce((sum, p) => sum + (p.starsEarned || 0), 0);
  const attemptStars = input.attempts.reduce((sum, a) => sum + (a.starsEarned || 0), 0);

  return {
    studiedEbooksCount: studied.length,
    completedEbooksCount: completed.length,
    averageScore,
    passedQuizzesCount,
    activeCertificatesCount,
    totalStars: progressStars + attemptStars,
    ebookProgressRows,
  };
}
