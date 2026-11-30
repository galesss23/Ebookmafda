import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStudentDashboardMetrics,
  filterAnnouncementsForRole,
  getPostLoginView,
  getVisibleAdminNavIds,
  parseStudentLoginIdentity,
  resolveStartLearningAction,
} from './dashboard-stats';
import type { AnnouncementItem, CertificateRecord, EbookItem } from '../types/ebook';

const sampleEbooks: EbookItem[] = [
  {
    id: 1,
    slug: 'biologi-1',
    title: 'Biologi Sel',
    subtitle: '',
    description: 'Biologi',
    coverUrl: '',
    subjectId: 1,
    gradeLevel: 'XI',
    semester: 'Ganjil',
    curriculum: 'KMA',
    authorId: 1,
    authorName: 'Siti Rahmawati',
    authorTitle: 'Guru',
    authorBio: '',
    status: 'published',
    metadata: {},
    createdAt: '2026-07-01T00:00:00Z',
    updatedAt: '2026-07-01T00:00:00Z',
  },
  {
    id: 2,
    slug: 'fiqih-2',
    title: 'Fiqih Muamalah',
    subtitle: '',
    description: 'Fiqih',
    coverUrl: '',
    subjectId: 2,
    gradeLevel: 'X',
    semester: 'Ganjil',
    curriculum: 'KMA',
    authorId: 2,
    authorName: 'H. Luthfi',
    authorTitle: 'Guru',
    authorBio: '',
    status: 'draft',
    metadata: {},
    createdAt: '2026-07-01T00:00:00Z',
    updatedAt: '2026-07-01T00:00:00Z',
  },
];

test('getPostLoginView and getVisibleAdminNavIds enforce role separation for siswa, guru, and super_admin', () => {
  assert.equal(getPostLoginView('siswa'), 'student');
  assert.equal(getPostLoginView('guru'), 'admin');
  assert.equal(getPostLoginView('super_admin'), 'admin');
  assert.equal(getPostLoginView('super_admin', 'siswa'), 'student');
  assert.equal(getPostLoginView('guru', 'siswa'), 'student');

  const siswaMenus = getVisibleAdminNavIds('siswa');
  assert.equal(siswaMenus.length, 0);

  const guruMenus = getVisibleAdminNavIds('guru');
  assert.ok(guruMenus.includes('ebooks'));
  assert.ok(guruMenus.includes('editor'));
  assert.ok(guruMenus.includes('results'));
  assert.equal(guruMenus.includes('settings'), false);
  assert.equal(guruMenus.includes('backup'), false);
  assert.equal(guruMenus.includes('teachers'), false);
  assert.equal(guruMenus.includes('logs'), false);

  const adminMenus = getVisibleAdminNavIds('super_admin');
  assert.ok(adminMenus.includes('settings'));
  assert.ok(adminMenus.includes('backup'));
  assert.ok(adminMenus.includes('teachers'));
  assert.ok(adminMenus.includes('logs'));
});

test('filterAnnouncementsForRole filters by targetRole correctly', () => {
  const list: AnnouncementItem[] = [
    { id: 1, title: 'Untuk Semua', content: 'A', category: 'umum', targetRole: 'semua', authorName: 'Admin', isPinned: false, createdAt: '2026-07-01' },
    { id: 2, title: 'Khusus Siswa', content: 'B', category: 'ujian', targetRole: 'siswa', authorName: 'Admin', isPinned: false, createdAt: '2026-07-01' },
    { id: 3, title: 'Rapat Guru', content: 'C', category: 'tugas', targetRole: 'guru', authorName: 'Admin', isPinned: false, createdAt: '2026-07-01' },
  ];

  assert.deepEqual(
    filterAnnouncementsForRole(list, 'siswa').map((a) => a.id),
    [1, 2]
  );
  assert.deepEqual(
    filterAnnouncementsForRole(list, 'guru').map((a) => a.id),
    [1, 3]
  );
});

test('computeStudentDashboardMetrics aggregates progress, scores, stars, and active certificates accurately', () => {
  const certs: CertificateRecord[] = [
    {
      id: 1,
      certificateNumber: 'CERT-1',
      ebookId: 1,
      studentName: 'Aisyah',
      className: 'XI IPA 1',
      schoolName: 'MA Mafatihul Huda',
      subjectTitle: 'Biologi Sel',
      objectiveScore: 90,
      teacherName: 'Siti',
      principalName: 'H. Ahmad',
      verificationCode: 'ABC12345',
      status: 'active',
      issuedAt: '2026-07-15',
    },
    {
      id: 2,
      certificateNumber: 'CERT-2',
      ebookId: 1,
      studentName: 'Aisyah',
      className: 'XI IPA 1',
      schoolName: 'MA Mafatihul Huda',
      subjectTitle: 'Biologi Sel',
      objectiveScore: 60,
      teacherName: 'Siti',
      principalName: 'H. Ahmad',
      verificationCode: 'XYZ98765',
      status: 'revoked',
      issuedAt: '2026-07-15',
    },
  ];

  const metrics = computeStudentDashboardMetrics({
    ebooks: sampleEbooks,
    progressList: [
      {
        id: 10,
        ebookId: 1,
        completedSections: ['peta', 'materi'],
        currentPageIndex: 1,
        percentComplete: 85,
        timeSpentSeconds: 720,
        starsEarned: 4,
        badges: ['Pembaca Tekun'],
        lastAccessedAt: '2026-07-15T00:00:00Z',
      },
    ],
    attempts: [
      {
        id: 20,
        quizId: 1,
        ebookId: 1,
        studentName: 'Aisyah',
        score: 80,
        maxScore: 100,
        percentage: 80,
        passed: true,
        starsEarned: 4,
        badges: ['Tuntas'],
        durationSeconds: 300,
        completedAt: '2026-07-15T00:00:00Z',
      },
      {
        id: 21,
        quizId: 1,
        ebookId: 1,
        studentName: 'Aisyah',
        score: 60,
        maxScore: 100,
        percentage: 60,
        passed: false,
        starsEarned: 2,
        badges: [],
        durationSeconds: 200,
        completedAt: '2026-07-14T00:00:00Z',
      },
    ],
    certificates: certs,
  });

  assert.equal(metrics.studiedEbooksCount, 1);
  assert.equal(metrics.completedEbooksCount, 1);
  assert.equal(metrics.averageScore, 70);
  assert.equal(metrics.passedQuizzesCount, 1);
  assert.equal(metrics.activeCertificatesCount, 1);
  assert.equal(metrics.totalStars, 10);
  assert.equal(metrics.ebookProgressRows.length, 1); // Only published ebooks shown to students
  assert.equal(metrics.ebookProgressRows[0].timeSpentMinutes, 12);
});

test('resolveStartLearningAction directs unauthenticated users to student login and authenticated students to student dashboard', () => {
  assert.deepEqual(resolveStartLearningAction(null, 1), { type: 'auth', role: 'siswa' });
  assert.deepEqual(resolveStartLearningAction(null, null), { type: 'auth', role: 'siswa' });
  assert.deepEqual(resolveStartLearningAction({ roleName: 'siswa' }, 1), { type: 'student_dashboard' });
  assert.deepEqual(resolveStartLearningAction({ roleName: 'siswa' }, null), { type: 'student_dashboard' });
  assert.deepEqual(resolveStartLearningAction({ roleName: 'guru' }, 2), { type: 'ebook', ebookId: 2 });
  assert.deepEqual(resolveStartLearningAction({ roleName: 'super_admin' }, null), { type: 'admin_dashboard' });
});

test('parseStudentLoginIdentity validates and distinguishes NISN vs student name cleanly', () => {
  assert.deepEqual(parseStudentLoginIdentity('0081234567', '2'), {
    valid: true,
    mode: 'nisn',
    fullName: null,
    nisnOrNip: '0081234567',
    classId: 2,
  });

  assert.deepEqual(parseStudentLoginIdentity('  Siti   Aisyah  ', ''), {
    valid: true,
    mode: 'name',
    fullName: 'Siti Aisyah',
    nisnOrNip: null,
    classId: null,
  });

  const emptyRes = parseStudentLoginIdentity('   ');
  assert.equal(emptyRes.valid, false);

  const shortDigits = parseStudentLoginIdentity('12');
  assert.equal(shortDigits.valid, false);

  const singleChar = parseStudentLoginIdentity('A');
  assert.equal(singleChar.valid, false);
});
