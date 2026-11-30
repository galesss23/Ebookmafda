import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

// 1. Roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // 'super_admin' | 'guru' | 'siswa'
  label: text('label').notNull(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Classes (Manajemen Kelas X, XI, XII)
export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(), // e.g., 'XI IPA 1'
  gradeLevel: text('grade_level').notNull(), // 'X' | 'XI' | 'XII'
  rombel: text('rombel').notNull(), // e.g., 'IPA 1', 'IPS 1', 'Keagamaan 1'
  semester: text('semester').notNull().default('Ganjil'), // 'Ganjil' | 'Genap'
  academicYear: text('academic_year').notNull().default('2026/2027'),
  homeroomTeacher: text('homeroom_teacher').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Profiles / Users
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase UID or local UUID
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'), // scrypt hash for email/password accounts
  fullName: text('full_name').notNull(),
  roleName: text('role_name').notNull().default('siswa'), // 'super_admin' | 'guru' | 'siswa'
  classId: integer('class_id').references(() => classes.id, { onDelete: 'set null' }),
  nisnOrNip: text('nisn_or_nip').default(''),
  avatarUrl: text('avatar_url').default(''),
  bio: text('bio').default(''),
  phone: text('phone').default(''),
  assignedSubjects: jsonb('assigned_subjects').$type<number[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Subjects (Mata Pelajaran)
export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Umum'), // 'PAI & Bahasa Arab' | 'MIPA' | 'IPS & Bahasa' | 'Umum'
  curriculum: text('curriculum').notNull().default('Kurikulum Merdeka Madrasah (KMA 450/2024)'),
  description: text('description').default(''),
  teacherName: text('teacher_name').default(''),
  iconName: text('icon_name').default('BookOpen'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. E-Books
export const ebooks = pgTable('ebooks', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle').default(''),
  description: text('description').notNull(),
  coverUrl: text('cover_url').default(''),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  gradeLevel: text('grade_level').notNull().default('XI'), // 'X' | 'XI' | 'XII' | 'Semua'
  semester: text('semester').notNull().default('Ganjil'), // 'Ganjil' | 'Genap'
  curriculum: text('curriculum').notNull().default('Kurikulum Merdeka Madrasah'),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  authorTitle: text('author_title').default('Guru MA Mafatihul Huda Cipari'),
  authorBio: text('author_bio').default(''),
  status: text('status').notNull().default('published'), // 'draft' | 'published' | 'archived'
  scheduledAt: timestamp('scheduled_at'),
  pdfUrl: text('pdf_url').default(''),
  metadata: jsonb('metadata').$type<{
    learningOutcomes?: string[];
    conceptMap?: { center: string; branches: { title: string; items: string[] }[] };
    videos?: { title: string; youtubeId: string; duration: string; description: string }[];
    simulationType?: 'fotosintesis' | 'zakat' | 'optik' | 'geometri';
    flashcards?: { id: string; front: string; back: string; category: string }[];
    dragDropActivity?: {
      instruction: string;
      categories: string[];
      items: { id: string; text: string; category: string }[];
    };
    glossary?: { term: string; definition: string }[];
    bibliography?: string[];
    islamicQuote?: { arabic: string; translation: string; source: string };
    teacherProfile?: {
      education: string;
      experience: string;
      motto: string;
      email: string;
    };
  }>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. Chapters (Bab E-Book)
export const chapters = pgTable('chapters', {
  id: serial('id').primaryKey(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  title: text('title').notNull(),
  subtitle: text('subtitle').default(''),
  learningObjectives: jsonb('learning_objectives').$type<string[]>().notNull().default([]),
  triggerQuestion: text('trigger_question').default(''),
  apperception: text('apperception').default(''),
  summary: text('summary').default(''),
  islamicValues: jsonb('islamic_values').$type<{
    valueTitle: string;
    arabic?: string;
    translation: string;
    source: string;
    characterNote: string;
  }>(),
  didYouKnow: text('did_you_know').default(''),
  realLifeExample: text('real_life_example').default(''),
  workedExample: jsonb('worked_example').$type<{
    problem: string;
    steps: string[];
    answer: string;
  }>(),
  selfActivity: text('self_activity').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Pages (Halaman & Blok WYSIWYG)
export const pages = pgTable('pages', {
  id: serial('id').primaryKey(),
  chapterId: integer('chapter_id')
    .references(() => chapters.id, { onDelete: 'cascade' })
    .notNull(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  title: text('title').notNull(),
  layoutType: text('layout_type').notNull().default('single'), // 'single' | 'two-column' | 'highlight'
  blocks: jsonb('blocks').$type<
    Array<{
      id: string;
      type:
        | 'heading'
        | 'paragraph'
        | 'image'
        | 'table'
        | 'formula'
        | 'chart'
        | 'youtube'
        | 'video'
        | 'audio'
        | 'quran_hadith'
        | 'button'
        | 'link'
        | 'flashcard'
        | 'quiz_inline'
        | 'animation_callout'
        | 'simulation_embed'
        | 'drag_drop'
        | 'attachment';
      content: Record<string, any>;
      style?: { color?: string; fontSize?: string; align?: string };
    }>
  >().notNull().default([]),
  audioNarrationText: text('audio_narration_text').default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 8. Media Library
export const media = pgTable('media', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  fileType: text('file_type').notNull().default('image'), // 'image' | 'pdf' | 'audio' | 'video' | 'document'
  mimeType: text('mime_type').notNull().default('image/jpeg'),
  url: text('url').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  uploadedById: integer('uploaded_by_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Quizzes (Latihan, Kuis, Evaluasi Akhir)
export const quizzes = pgTable('quizzes', {
  id: serial('id').primaryKey(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').default(''),
  quizType: text('quiz_type').notNull().default('evaluasi'), // 'latihan' | 'kuis' | 'evaluasi'
  durationMinutes: integer('duration_minutes').notNull().default(45),
  maxAttempts: integer('max_attempts').notNull().default(5),
  shuffleQuestions: boolean('shuffle_questions').notNull().default(false),
  passingScore: integer('passing_score').notNull().default(75),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Questions (Bank Soal)
export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  quizId: integer('quiz_id').references(() => quizzes.id, { onDelete: 'cascade' }),
  ebookId: integer('ebook_id').references(() => ebooks.id, { onDelete: 'cascade' }),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  questionType: text('question_type').notNull(), // 'pg' | 'pg_kompleks' | 'benar_salah' | 'menjodohkan' | 'isian' | 'uraian' | 'hots'
  prompt: text('prompt').notNull(),
  imageUrl: text('image_url').default(''),
  options: jsonb('options').$type<any>().notNull().default([]),
  correctAnswer: jsonb('correct_answer').$type<any>().notNull(),
  explanation: text('explanation').notNull().default(''),
  rubric: text('rubric').default(''),
  weight: integer('weight').notNull().default(1),
  difficulty: text('difficulty').notNull().default('sedang'), // 'mudah' | 'sedang' | 'sulit' | 'hots'
  orderIndex: integer('order_index').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. Quiz Attempts
export const quizAttempts = pgTable('quiz_attempts', {
  id: serial('id').primaryKey(),
  quizId: integer('quiz_id')
    .references(() => quizzes.id, { onDelete: 'cascade' })
    .notNull(),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  studentName: text('student_name').notNull(),
  className: text('class_name').default(''),
  score: integer('score').notNull().default(0),
  maxScore: integer('max_score').notNull().default(100),
  percentage: integer('percentage').notNull().default(0),
  passed: boolean('passed').notNull().default(false),
  starsEarned: integer('stars_earned').notNull().default(0),
  badges: jsonb('badges').$type<string[]>().notNull().default([]),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

// 12. Student Answers
export const studentAnswers = pgTable('student_answers', {
  id: serial('id').primaryKey(),
  attemptId: integer('attempt_id')
    .references(() => quizAttempts.id, { onDelete: 'cascade' })
    .notNull(),
  questionId: integer('question_id')
    .references(() => questions.id, { onDelete: 'cascade' })
    .notNull(),
  answer: jsonb('answer').$type<any>(),
  isCorrect: boolean('is_correct').default(false),
  scoreAwarded: integer('score_awarded').notNull().default(0),
  teacherFeedback: text('teacher_feedback').default(''),
});

// 13. Student Progress
export const studentProgress = pgTable('student_progress', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  guestKey: text('guest_key').default(''),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  completedSections: jsonb('completed_sections').$type<string[]>().notNull().default([]),
  currentPageIndex: integer('current_page_index').notNull().default(0),
  percentComplete: integer('percent_complete').notNull().default(0),
  timeSpentSeconds: integer('time_spent_seconds').notNull().default(0),
  starsEarned: integer('stars_earned').notNull().default(0),
  badges: jsonb('badges').$type<string[]>().notNull().default([]),
  lastAccessedAt: timestamp('last_accessed_at').defaultNow().notNull(),
});

// 14. Reflections (Refleksi Pembelajaran Siswa)
export const reflections = pgTable('reflections', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  studentName: text('student_name').notNull(),
  className: text('class_name').default(''),
  learnedToday: text('learned_today').notNull(),
  understoodMaterial: text('understood_material').notNull(),
  difficultMaterial: text('difficult_material').notNull(),
  dailyApplication: text('daily_application').notNull(),
  moodEmoji: text('mood_emoji').notNull().default('😊'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Certificates (Sertifikat Penyelesaian)
export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  certificateNumber: text('certificate_number').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  ebookId: integer('ebook_id')
    .references(() => ebooks.id, { onDelete: 'cascade' })
    .notNull(),
  studentName: text('student_name').notNull(),
  className: text('class_name').default(''),
  schoolName: text('school_name').notNull().default('MA Mafatihul Huda Cipari, Cilacap'),
  subjectTitle: text('subject_title').notNull(),
  objectiveScore: integer('objective_score').notNull().default(0),
  teacherName: text('teacher_name').notNull(),
  principalName: text('principal_name').notNull().default('H. Ahmad Fauzi, M.Pd.I'),
  verificationCode: text('verification_code').notNull().unique(),
  status: text('status').notNull().default('active'), // 'active' | 'revoked'
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
});

// 16. Announcements (Pengumuman)
export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('umum'), // 'umum' | 'ujian' | 'tugas' | 'ebook'
  targetRole: text('target_role').notNull().default('semua'), // 'semua' | 'siswa' | 'guru'
  imageUrl: text('image_url').default(''),
  attachmentName: text('attachment_name').default(''),
  attachmentUrl: text('attachment_url').default(''),
  authorName: text('author_name').notNull().default('Administrator Madrasah'),
  isPinned: boolean('is_pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Website Settings (Pengaturan Website)
export const websiteSettings = pgTable('website_settings', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name').notNull().default('MA Mafatihul Huda Cipari, Cilacap'),
  slogan: text('slogan').notNull().default('Belajar Interaktif, Berprestasi, Berkarakter Islami.'),
  logoUrl: text('logo_url').default(''),
  faviconUrl: text('favicon_url').default(''),
  primaryColor: text('primary_color').notNull().default('#047857'),
  themeMode: text('theme_mode').notNull().default('light'),
  bannerUrl: text('banner_url').default('/src/assets/images/hero_madrasah_campus_1795961153542.jpg'),
  contactEmail: text('contact_email').notNull().default('info@mamafatihulhudacipari.sch.id'),
  contactPhone: text('contact_phone').notNull().default('(0280) 6261-104'),
  address: text('address').notNull().default('Jl. Raya Cipari No. 45, Kec. Cipari, Kab. Cilacap, Jawa Tengah 53262'),
  activeAcademicYear: text('active_academic_year').notNull().default('2026/2027'),
  activeSemester: text('active_semester').notNull().default('Ganjil'),
  principalName: text('principal_name').notNull().default('H. Ahmad Fauzi, M.Pd.I'),
  principalSignatureUrl: text('principal_signature_url').default(''),
  certificatePrefix: text('certificate_prefix').notNull().default('MA-MH/EBOOK/2026'),
  certificateMinScore: integer('certificate_min_score').notNull().default(70),
  footerText: text('footer_text').notNull().default('© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.'),
  developerInfo: text('developer_info').notNull().default('Tim Pengembangan Media Digital MA Mafatihul Huda Cipari'),
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 18. Activity Logs (Audit Log Aktivitas Administrator & Guru)
export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  userName: text('user_name').notNull(),
  userRole: text('user_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').default(''),
  details: text('details').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
