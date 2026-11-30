export type UserRole = 'super_admin' | 'guru' | 'siswa';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  roleName: UserRole;
  classId: number | null;
  nisnOrNip: string;
  avatarUrl: string;
  bio?: string;
  phone?: string;
  assignedSubjects: number[];
  isActive: boolean;
  createdAt?: string;
}

export interface WebsiteSettings {
  id: number;
  schoolName: string;
  slogan: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  themeMode: 'light' | 'dark';
  bannerUrl: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  activeAcademicYear: string;
  activeSemester: 'Ganjil' | 'Genap';
  principalName: string;
  principalSignatureUrl: string;
  certificatePrefix: string;
  certificateMinScore: number;
  footerText: string;
  developerInfo: string;
  maintenanceMode: boolean;
}

export interface SubjectItem {
  id: number;
  code: string;
  name: string;
  category: string;
  curriculum: string;
  description: string;
  teacherName: string;
  iconName?: string;
}

export interface ClassItem {
  id: number;
  name: string;
  gradeLevel: string;
  rombel: string;
  semester: string;
  academicYear: string;
  homeroomTeacher: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  content: string;
  category: 'umum' | 'ujian' | 'tugas' | 'ebook';
  targetRole: 'semua' | 'siswa' | 'guru';
  imageUrl?: string;
  attachmentName?: string;
  attachmentUrl?: string;
  authorName: string;
  isPinned: boolean;
  createdAt: string;
}

export interface EbookMetadata {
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
}

export interface EbookItem {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  coverUrl: string;
  subjectId: number | null;
  gradeLevel: string;
  semester: string;
  curriculum: string;
  authorId: number | null;
  authorName: string;
  authorTitle: string;
  authorBio: string;
  status: 'draft' | 'published' | 'archived';
  scheduledAt?: string | null;
  pdfUrl?: string;
  metadata: EbookMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface ChapterItem {
  id: number;
  ebookId: number;
  orderIndex: number;
  title: string;
  subtitle: string;
  learningObjectives: string[];
  triggerQuestion: string;
  apperception: string;
  summary: string;
  islamicValues?: {
    valueTitle: string;
    arabic?: string;
    translation: string;
    source: string;
    characterNote: string;
  } | null;
  didYouKnow: string;
  realLifeExample: string;
  workedExample?: {
    problem: string;
    steps: string[];
    answer: string;
  } | null;
  selfActivity: string;
}

export type BlockType =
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

export interface PageBlock {
  id: string;
  type: BlockType;
  content: Record<string, any>;
  style?: { color?: string; fontSize?: string; align?: string };
}

export interface PageItem {
  id: number;
  chapterId: number;
  ebookId: number;
  orderIndex: number;
  title: string;
  layoutType: string;
  blocks: PageBlock[];
  audioNarrationText: string;
}

export interface QuizItem {
  id: number;
  ebookId: number;
  title: string;
  description: string;
  quizType: string;
  durationMinutes: number;
  maxAttempts: number;
  shuffleQuestions: boolean;
  passingScore: number;
  isPublished: boolean;
}

export interface QuestionItem {
  id: number;
  quizId: number | null;
  ebookId: number | null;
  subjectId: number | null;
  questionType: 'pg' | 'pg_kompleks' | 'benar_salah' | 'menjodohkan' | 'isian' | 'uraian' | 'hots';
  prompt: string;
  imageUrl?: string;
  options: any;
  correctAnswer: any;
  explanation: string;
  rubric?: string;
  weight: number;
  difficulty: string;
  orderIndex: number;
}

export interface EbookDetailResponse {
  ebook: EbookItem;
  chapters: ChapterItem[];
  pages: PageItem[];
  quizzes: QuizItem[];
  questions: QuestionItem[];
}

export interface CertificateRecord {
  id: number;
  certificateNumber: string;
  ebookId: number;
  studentName: string;
  className: string;
  schoolName: string;
  subjectTitle: string;
  objectiveScore: number;
  teacherName: string;
  principalName: string;
  verificationCode: string;
  status: 'active' | 'revoked';
  issuedAt: string;
}

export interface MediaItem {
  id: number;
  title: string;
  fileType: string;
  mimeType: string;
  url: string;
  sizeBytes: number;
  createdAt: string;
}
