import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  Target,
  Network,
  PlayCircle,
  FlaskConical,
  ClipboardList,
  Zap,
  Award,
  MessageSquareHeart,
  BookMarked,
  Library,
  UserCheck,
  Home,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Printer,
  Info,
  X,
  CheckCircle2,
  Menu,
  Sparkles,
  Download,
} from 'lucide-react';
import { apiFetch, getGuestReaderKey } from '../lib/api';
import { calculateProgressPercent, extractYoutubeId, sanitizeExternalUrl } from '../utils/scoring';
import type {
  EbookDetailResponse,
  PageBlock,
  UserProfile,
  WebsiteSettings,
} from '../types/ebook';
import { MadrasahLogo, IslamicDivider } from './BrandOrnament';
import { InteractiveSimulations } from './InteractiveSimulations';
import { FlashcardDeck, DragDropActivity } from './InteractiveActivities';
import { QuizEngine } from './QuizEngine';
import { CertificateView } from './CertificateView';

type ReaderSectionId =
  | 'beranda'
  | 'petunjuk'
  | 'tujuan'
  | 'peta_konsep'
  | 'materi'
  | 'video'
  | 'simulasi'
  | 'latihan'
  | 'kuis'
  | 'evaluasi'
  | 'refleksi'
  | 'glosarium'
  | 'pustaka'
  | 'profil_guru'
  | 'sertifikat';

const MENU_ITEMS: Array<{ id: ReaderSectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'petunjuk', label: 'Petunjuk Penggunaan', icon: Compass },
  { id: 'tujuan', label: 'Tujuan Pembelajaran', icon: Target },
  { id: 'peta_konsep', label: 'Peta Konsep', icon: Network },
  { id: 'materi', label: 'Materi Pembelajaran', icon: BookOpen },
  { id: 'video', label: 'Video Pembelajaran', icon: PlayCircle },
  { id: 'simulasi', label: 'Simulasi Interaktif', icon: FlaskConical },
  { id: 'latihan', label: 'Latihan Soal', icon: ClipboardList },
  { id: 'kuis', label: 'Kuis Interaktif', icon: Zap },
  { id: 'evaluasi', label: 'Evaluasi Akhir', icon: Award },
  { id: 'refleksi', label: 'Refleksi Siswa', icon: MessageSquareHeart },
  { id: 'glosarium', label: 'Glosarium', icon: BookMarked },
  { id: 'pustaka', label: 'Daftar Pustaka', icon: Library },
  { id: 'profil_guru', label: 'Profil Guru', icon: UserCheck },
  { id: 'sertifikat', label: 'Sertifikat Penyelesaian', icon: Sparkles },
];

interface EbookReaderProps {
  ebookId: number;
  settings: WebsiteSettings | null;
  currentUser: UserProfile | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackToLibrary: () => void;
}

export const EbookReader: React.FC<EbookReaderProps> = ({
  ebookId,
  settings,
  currentUser,
  darkMode,
  onToggleDarkMode,
  onBackToLibrary,
}) => {
  const [data, setData] = useState<EbookDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCover, setShowCover] = useState(true);
  const [activeSection, setActiveSection] = useState<ReaderSectionId>('beranda');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Page-flip state inside Materi Pembelajaran
  const [pageIdx, setPageIdx] = useState(0);
  const [flipDirection, setFlipDirection] = useState<1 | -1>(1);
  const [textSize, setTextSize] = useState<'sm' | 'base' | 'lg'>(() => {
    try {
      const saved = localStorage.getItem('mh_reader_text_size');
      return saved === 'sm' || saved === 'lg' ? saved : 'base';
    } catch {
      return 'base';
    }
  });
  const [completedSections, setCompletedSections] = useState<string[]>(['beranda']);
  const [latestScore, setLatestScore] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [infoPopup, setInfoPopup] = useState<{ title: string; body: string } | null>(null);
  const [glossaryQuery, setGlossaryQuery] = useState('');

  // Reflection Form State
  const [refStudentName, setRefStudentName] = useState(currentUser?.fullName || '');
  const [learnedToday, setLearnedToday] = useState('');
  const [understoodMaterial, setUnderstoodMaterial] = useState('');
  const [difficultMaterial, setDifficultMaterial] = useState('');
  const [dailyApplication, setDailyApplication] = useState('');
  const [moodEmoji, setMoodEmoji] = useState('😊');
  const [refSaved, setRefSaved] = useState(false);
  const [refSaving, setRefSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<EbookDetailResponse>(`/api/public/ebooks/${ebookId}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Gagal membuka e-book.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const guestKey = getGuestReaderKey();
    apiFetch<any>(`/api/student/progress/${ebookId}?guestKey=${encodeURIComponent(guestKey)}`)
      .then((prog) => {
        if (active && prog && Array.isArray(prog.completedSections) && prog.completedSections.length > 0) {
          setCompletedSections(prog.completedSections);
          if (typeof prog.currentPageIndex === 'number') setPageIdx(prog.currentPageIndex);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ebookId]);

  const progressPercent = useMemo(
    () => calculateProgressPercent(completedSections, MENU_ITEMS.length),
    [completedSections]
  );

  const persistProgress = (sections: string[], currentPg: number) => {
    const pct = calculateProgressPercent(sections, MENU_ITEMS.length);
    apiFetch('/api/student/progress', {
      method: 'POST',
      body: JSON.stringify({
        ebookId,
        completedSections: sections,
        currentPageIndex: currentPg,
        percentComplete: pct,
        guestKey: getGuestReaderKey(),
      }),
    }).catch(() => {});
  };

  const navigateToSection = (section: ReaderSectionId) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    setCompletedSections((prev) => {
      if (prev.includes(section)) return prev;
      const next = [...prev, section];
      persistProgress(next, pageIdx);
      return next;
    });
  };

  const handleTextSizeChange = (size: 'sm' | 'base' | 'lg') => {
    setTextSize(size);
    try {
      localStorage.setItem('mh_reader_text_size', size);
    } catch {}
  };

  const toggleSpeech = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'id-ID';
    utter.rate = 0.98;
    utter.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleSaveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    setRefSaving(true);
    try {
      await apiFetch('/api/student/reflections', {
        method: 'POST',
        body: JSON.stringify({
          ebookId,
          studentName: refStudentName.trim() || currentUser?.fullName || 'Siswa MA Mafatihul Huda',
          learnedToday,
          understoodMaterial,
          difficultMaterial,
          dailyApplication,
          moodEmoji,
        }),
      });
      setRefSaved(true);
    } catch {
      // handled silently
    } finally {
      setRefSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5] dark:bg-[#0B1412]">
        <div className="text-center space-y-3">
          <MadrasahLogo logoUrl={settings?.logoUrl} size="lg" className="mx-auto animate-pulse" />
          <p className="text-sm text-slate-600 dark:text-stone-400">Membuka halaman E-Book Interaktif...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAF9F5] dark:bg-[#0B1412]">
        <div className="max-w-md text-center space-y-4">
          <p className="text-base font-semibold text-red-700 dark:text-red-400">{error || 'E-Book tidak ditemukan.'}</p>
          <button
            type="button"
            onClick={onBackToLibrary}
            className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium"
          >
            Kembali ke Perpustakaan
          </button>
        </div>
      </div>
    );
  }

  const { ebook, chapters, pages, quizzes, questions } = data;
  const primaryQuiz = quizzes[0] ?? null;
  const proseClass =
    textSize === 'sm' ? 'text-sm' : textSize === 'lg' ? 'text-lg leading-8' : 'text-base leading-7';

  // --- HALAMAN SAMPUL (COVER PAGE) ---
  if (showCover) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0B1412] islamic-lattice-bg flex flex-col">
        <header className="no-print max-w-6xl w-full mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-300 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ke Perpustakaan
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className="p-2 rounded-lg border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] text-slate-700 dark:text-stone-200"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 flex items-center">
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch bg-white dark:bg-[#121F1C] border border-stone-200 dark:border-emerald-900/60 rounded-2xl overflow-hidden shadow-xl">
            {/* Cover Illustration Side */}
            <div className="lg:col-span-5 relative bg-[#064E3B] min-h-[340px]">
              <img
                src={sanitizeExternalUrl(ebook.coverUrl) || '/src/assets/images/cover_biologi_sel_1795961153623.jpg'}
                alt={`Ilustrasi sampul ${ebook.title}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#064E3B]/80 via-transparent to-transparent flex items-end p-6">
                <p className="text-xs text-stone-100 font-medium">
                  Kelas {ebook.gradeLevel} · Semester {ebook.semester} · {ebook.curriculum}
                </p>
              </div>
            </div>

            {/* Cover Editorial Details */}
            <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between space-y-6">
              <div className="space-y-5">
                <div className="flex items-center gap-3.5">
                  <MadrasahLogo logoUrl={settings?.logoUrl} size="md" />
                  <div>
                    <p className="text-xs font-semibold tracking-wider uppercase text-emerald-800 dark:text-emerald-300">
                      {settings?.schoolName || 'MA Mafatihul Huda Cipari, Cilacap'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-stone-400">
                      E-Book Pembelajaran Digital Interaktif · Tahun Ajaran {settings?.activeAcademicYear || '2026/2027'}
                    </p>
                  </div>
                </div>

                <IslamicDivider />

                <div className="space-y-3">
                  <h1 className="text-3xl sm:text-4xl font-display font-bold text-slate-900 dark:text-stone-50 leading-tight">
                    {ebook.title}
                  </h1>
                  {ebook.subtitle && (
                    <p className="text-base text-emerald-800 dark:text-emerald-300 font-medium">
                      {ebook.subtitle}
                    </p>
                  )}
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-stone-300">
                    {ebook.description}
                  </p>
                </div>

                {ebook.metadata?.islamicQuote && (
                  <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-amber-500/30 space-y-1.5">
                    <p className="font-arabic text-xl text-right text-emerald-900 dark:text-emerald-200">
                      {ebook.metadata.islamicQuote.arabic}
                    </p>
                    <p className="text-xs italic text-slate-700 dark:text-stone-300">
                      “{ebook.metadata.islamicQuote.translation}” ({ebook.metadata.islamicQuote.source})
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-stone-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-stone-400">Guru Penyusun</p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-stone-100">{ebook.authorName}</p>
                  <p className="text-xs text-slate-500 dark:text-stone-400">{ebook.authorTitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowCover(false);
                    navigateToSection('beranda');
                  }}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  <span>Mulai Belajar</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </main>

        <footer className="py-5 text-center text-xs text-slate-500 dark:text-stone-400">
          <p className="font-medium text-amber-800 dark:text-amber-400 mb-1">
            “{settings?.slogan || 'Belajar Interaktif, Berprestasi, Berkarakter Islami.'}”
          </p>
          <p>{settings?.footerText || '© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.'}</p>
        </footer>
      </div>
    );
  }

  const currentSectionIdx = MENU_ITEMS.findIndex((m) => m.id === activeSection);
  const prevSection = currentSectionIdx > 0 ? MENU_ITEMS[currentSectionIdx - 1] : null;
  const nextSection = currentSectionIdx < MENU_ITEMS.length - 1 ? MENU_ITEMS[currentSectionIdx + 1] : null;

  const activePage = pages[pageIdx] ?? pages[0] ?? null;
  const activeChapter = chapters.find((c) => c.id === activePage?.chapterId) ?? chapters[0] ?? null;

  const flipPage = (delta: 1 | -1) => {
    const nextIdx = pageIdx + delta;
    if (nextIdx >= 0 && nextIdx < pages.length) {
      setFlipDirection(delta);
      setPageIdx(nextIdx);
      persistProgress(completedSections, nextIdx);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] dark:bg-[#0B1412] flex flex-col">
      {/* Top Reader Utility Bar */}
      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-[#121F1C]/95 backdrop-blur-xs border-b border-stone-200 dark:border-emerald-900/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Buka daftar menu e-book"
              className="lg:hidden p-2 rounded-lg border border-stone-200 dark:border-emerald-900/60 text-slate-700 dark:text-stone-200"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-stone-300 hover:text-emerald-700 dark:hover:text-emerald-300 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" /> Perpustakaan
            </button>
            <span className="text-stone-300 dark:text-emerald-900 hidden sm:inline">/</span>
            <span className="text-sm font-semibold text-slate-900 dark:text-stone-100 truncate hidden sm:inline">
              {ebook.title}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Progress indicator */}
            <div className="hidden md:flex items-center gap-2">
              <div className="w-24 h-2 rounded-full bg-stone-200 dark:bg-emerald-950 overflow-hidden">
                <div
                  className="h-full bg-emerald-700 dark:bg-emerald-400 transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-stone-300">
                {progressPercent}%
              </span>
            </div>

            {/* Text Size Switcher */}
            <div className="flex items-center border border-stone-200 dark:border-emerald-900/60 rounded-lg overflow-hidden" role="group" aria-label="Ukuran teks">
              {(['sm', 'base', 'lg'] as const).map((sz, i) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => handleTextSizeChange(sz)}
                  className={`px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    textSize === sz
                      ? 'bg-emerald-700 text-white'
                      : 'bg-white dark:bg-[#0B1412] text-slate-600 dark:text-stone-300'
                  }`}
                >
                  {i === 0 ? 'A-' : i === 1 ? 'A' : 'A+'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="p-2 rounded-lg border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#0B1412] text-slate-700 dark:text-stone-200"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Cetak modul pembelajaran"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-medium text-slate-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-emerald-950/60 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak Modul
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Navigation Sidebar (14 Interactive Sections + Sertifikat) */}
        <aside
          className={`no-print lg:col-span-3 ${
            mobileMenuOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="sticky top-22 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-3 space-y-1">
            <div className="px-3 py-2 border-b border-stone-200 dark:border-emerald-900/50 mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Menu E-Book Interaktif
              </span>
              <button
                type="button"
                onClick={() => setShowCover(true)}
                className="text-xs text-slate-500 hover:text-emerald-700 dark:text-stone-400 underline"
              >
                Sampul
              </button>
            </div>
            <nav aria-label="Menu utama e-book" className="space-y-0.5">
              {MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const done = completedSections.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToSection(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-emerald-950/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {done && !active && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Learning Content Viewport */}
        <main className="lg:col-span-9 space-y-6 min-w-0">
          {/* 1. BERANDA */}
          {activeSection === 'beranda' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-stone-400">
                      Kelas {ebook.gradeLevel} · Semester {ebook.semester} · {ebook.curriculum}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-stone-50 mt-1">
                      {ebook.title}
                    </h2>
                  </div>
                  {ebook.pdfUrl && (
                    <a
                      href={sanitizeExternalUrl(ebook.pdfUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" /> Unduh PDF
                    </a>
                  )}
                </div>

                <p className={`${proseClass} text-slate-700 dark:text-stone-300`}>
                  {ebook.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 rounded-lg bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50">
                    <p className="text-xs text-slate-500 dark:text-stone-400">Struktur Materi</p>
                    <p className="text-lg font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300 mt-0.5">
                      {chapters.length} Bab · {pages.length} Halaman
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50">
                    <p className="text-xs text-slate-500 dark:text-stone-400">Bank Evaluasi</p>
                    <p className="text-lg font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300 mt-0.5">
                      {questions.length} Butir Soal
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50">
                    <p className="text-xs text-slate-500 dark:text-stone-400">Progres Belajar Anda</p>
                    <p className="text-lg font-mono font-bold tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                      {progressPercent}% Selesai
                    </p>
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => navigateToSection('materi')}
                    className="px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                  >
                    Buka Materi Pembelajaran
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToSection('simulasi')}
                    className="px-5 py-2.5 rounded-lg border border-stone-300 dark:border-emerald-800 text-slate-800 dark:text-stone-100 text-sm font-semibold hover:bg-stone-50 dark:hover:bg-emerald-950/60"
                  >
                    Coba Simulasi Interaktif
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToSection('evaluasi')}
                    className="px-5 py-2.5 rounded-lg border border-amber-600/60 text-amber-900 dark:text-amber-300 text-sm font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  >
                    Kerjakan Evaluasi Akhir
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. PETUNJUK PENGGUNAAN */}
          {activeSection === 'petunjuk' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-5">
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                Petunjuk Penggunaan E-Book Interaktif
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { num: '01', title: 'Awali dengan Niat & Basmalah', desc: 'Baca Tujuan Pembelajaran dan Peta Konsep terlebih dahulu agar memahami alur besar materi.' },
                  { num: '02', title: 'Pelajari Materi & Audio Narasi', desc: 'Gunakan tombol Kembali/Selanjutnya untuk membalik halaman buku, aktifkan audio narasi, serta coba Flashcard dan Drag & Drop.' },
                  { num: '03', title: 'Eksplorasi Simulasi & Video', desc: 'Ubah parameter pada Simulasi Interaktif untuk mengamati fenomena nyata secara langsung.' },
                  { num: '04', title: 'Evaluasi, Refleksi & Sertifikat', desc: 'Selesaikan Latihan, Kuis, Evaluasi Akhir (PG, Benar/Salah, Menjodohkan, HOTS, Uraian), isi Refleksi Siswa, lalu cetak Sertifikat Digital.' },
                ].map((step) => (
                  <div key={step.num} className="p-4 rounded-lg bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 space-y-1.5">
                    <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400">{step.num}.</span>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-stone-100">{step.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-stone-400 leading-relaxed">{step.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. TUJUAN PEMBELAJARAN */}
          {activeSection === 'tujuan' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-5">
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                Capaian & Tujuan Pembelajaran
              </h2>
              <p className="text-sm text-slate-600 dark:text-stone-400">
                Setelah menuntaskan e-book ini sesuai {ebook.curriculum}, peserta didik MA Mafatihul Huda Cipari diharapkan mampu:
              </p>
              <ol className="space-y-3">
                {(ebook.metadata?.learningOutcomes || []).map((goal, idx) => (
                  <li key={idx} className="flex items-start gap-3 p-4 rounded-lg bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50">
                    <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span className={`${proseClass} text-slate-800 dark:text-stone-200`}>{goal}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* 4. PETA KONSEP */}
          {activeSection === 'peta_konsep' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                  Peta Konsep Pembelajaran
                </h2>
                <p className="text-sm text-slate-600 dark:text-stone-400 mt-1">
                  Hubungan sistematis antar topik dari konsep dasar hingga integrasi nilai Islam.
                </p>
              </div>

              <div className="flex flex-col items-center space-y-6">
                <div className="px-6 py-4 rounded-xl bg-emerald-800 text-white font-display font-semibold text-lg text-center border border-amber-400/50">
                  {ebook.metadata?.conceptMap?.center || ebook.title}
                </div>
                <div className="w-px h-6 bg-amber-500/60" aria-hidden="true" />
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(ebook.metadata?.conceptMap?.branches || []).map((branch, idx) => (
                    <div key={idx} className="p-5 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/60 space-y-2.5">
                      <h3 className="text-base font-semibold text-emerald-900 dark:text-emerald-300">
                        {idx + 1}. {branch.title}
                      </h3>
                      <ul className="space-y-1.5 text-sm text-slate-700 dark:text-stone-300">
                        {branch.items.map((it, j) => (
                          <li key={j} className="flex items-start gap-2">
                            <span className="text-amber-600 mt-0.5">◆</span>
                            <span>{it}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. MATERI PEMBELAJARAN (Flipbook + Structured Chapter + Flashcard + Drag&Drop) */}
          {activeSection === 'materi' && (
            <div className="space-y-6">
              {/* Clickable Table of Contents */}
              <div className="no-print rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-500 dark:text-stone-400 mr-1">Daftar Halaman:</span>
                  {pages.map((pg, idx) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => {
                        setFlipDirection(idx >= pageIdx ? 1 : -1);
                        setPageIdx(idx);
                        persistProgress(completedSections, idx);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        idx === pageIdx
                          ? 'bg-emerald-700 text-white'
                          : 'bg-stone-100 dark:bg-[#0B1412] text-slate-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-emerald-950'
                      }`}
                    >
                      Hal. {idx + 1}
                    </button>
                  ))}
                </div>

                {activePage?.audioNarrationText && (
                  <button
                    type="button"
                    onClick={() => toggleSpeech(activePage.audioNarrationText)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-600/60 text-amber-900 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  >
                    {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{speaking ? 'Hentikan Audio' : 'Dengarkan Penjelasan'}</span>
                  </button>
                )}
              </div>

              {/* Book Page Flip Stage */}
              <div className="book-stage">
                <AnimatePresence mode="wait">
                  <motion.article
                    key={activePage?.id ?? 'empty'}
                    initial={{ opacity: 0, rotateY: flipDirection * 14, x: flipDirection * 24 }}
                    animate={{ opacity: 1, rotateY: 0, x: 0 }}
                    exit={{ opacity: 0, rotateY: flipDirection * -14, x: flipDirection * -24 }}
                    transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-2xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-10 shadow-sm space-y-6"
                  >
                    {activeChapter && (
                      <div className="space-y-4 border-b border-stone-200 dark:border-emerald-900/50 pb-5">
                        <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                          {activeChapter.title} · Halaman {pageIdx + 1} dari {Math.max(1, pages.length)}
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-stone-50">
                          {activePage?.title || activeChapter.title}
                        </h2>

                        {/* Pertanyaan Pemantik & Apersepsi */}
                        {activeChapter.triggerQuestion && (
                          <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-amber-500/30 space-y-1">
                            <p className="text-xs font-semibold text-amber-800 dark:text-amber-400">
                              Pertanyaan Pemantik
                            </p>
                            <p className="text-sm text-slate-800 dark:text-stone-200 italic">
                              “{activeChapter.triggerQuestion}”
                            </p>
                          </div>
                        )}
                        {activeChapter.apperception && (
                          <p className="text-sm text-slate-600 dark:text-stone-400 leading-relaxed">
                            <strong className="text-slate-800 dark:text-stone-200">Apersepsi: </strong>
                            {activeChapter.apperception}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Dynamic WYSIWYG Blocks */}
                    <div className={`space-y-5 ${proseClass} text-slate-800 dark:text-stone-200`}>
                      {(activePage?.blocks || []).map((block) => (
                        <BlockRenderer key={block.id} block={block} />
                      ))}
                    </div>

                    {/* Structured Chapter Sections: Real Life, Worked Example, Did You Know Popup, Islamic Values, Summary */}
                    {activeChapter && (
                      <div className="space-y-5 pt-4 border-t border-stone-200 dark:border-emerald-900/50">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {activeChapter.realLifeExample && (
                            <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 space-y-1.5">
                              <h3 className="text-sm font-semibold text-emerald-900 dark:text-emerald-300">
                                Contoh dalam Kehidupan Sehari-hari
                              </h3>
                              <p className="text-sm text-slate-700 dark:text-stone-300 leading-relaxed">
                                {activeChapter.realLifeExample}
                              </p>
                            </div>
                          )}

                          {activeChapter.didYouKnow && (
                            <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-amber-500/30 flex flex-col justify-between gap-2">
                              <div>
                                <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                                  Tahukah Kamu?
                                </h3>
                                <p className="text-sm text-slate-700 dark:text-stone-300 mt-1 line-clamp-3">
                                  {activeChapter.didYouKnow}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setInfoPopup({
                                    title: 'Fakta Menarik — Tahukah Kamu?',
                                    body: activeChapter.didYouKnow,
                                  })
                                }
                                className="self-start inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                              >
                                <Info className="w-3.5 h-3.5" /> Buka Info Tambahan
                              </button>
                            </div>
                          )}
                        </div>

                        {activeChapter.workedExample && (
                          <div className="p-5 rounded-xl bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 space-y-3">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-stone-100">
                              Contoh Soal & Pembahasan
                            </h3>
                            <p className="text-sm font-medium text-slate-800 dark:text-stone-200">
                              {activeChapter.workedExample.problem}
                            </p>
                            <ol className="space-y-1.5 text-sm text-slate-700 dark:text-stone-300 list-decimal list-inside">
                              {activeChapter.workedExample.steps.map((st, idx) => (
                                <li key={idx}>{st}</li>
                              ))}
                            </ol>
                            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                              Jawaban: {activeChapter.workedExample.answer}
                            </p>
                          </div>
                        )}

                        {activeChapter.islamicValues && (
                          <div className="p-5 rounded-xl bg-emerald-950 text-stone-100 border border-amber-500/40 space-y-2.5">
                            <p className="text-xs font-semibold text-amber-400">
                              Integrasi Nilai Keislaman · {activeChapter.islamicValues.valueTitle}
                            </p>
                            {activeChapter.islamicValues.arabic && (
                              <p className="font-arabic text-2xl text-right text-amber-100">
                                {activeChapter.islamicValues.arabic}
                              </p>
                            )}
                            <p className="text-sm italic text-stone-200">
                              “{activeChapter.islamicValues.translation}” ({activeChapter.islamicValues.source})
                            </p>
                            <p className="text-xs text-emerald-100/90 leading-relaxed pt-1 border-t border-emerald-800">
                              {activeChapter.islamicValues.characterNote}
                            </p>
                          </div>
                        )}

                        {activeChapter.selfActivity && (
                          <div className="p-4 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#0B1412] space-y-1">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-stone-100">
                              Aktivitas Belajar Mandiri
                            </h3>
                            <p className="text-sm text-slate-700 dark:text-stone-300 leading-relaxed">
                              {activeChapter.selfActivity}
                            </p>
                          </div>
                        )}

                        {activeChapter.summary && (
                          <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 space-y-1">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-stone-100">
                              Rangkuman Materi
                            </h3>
                            <p className="text-sm text-slate-700 dark:text-stone-300 leading-relaxed">
                              {activeChapter.summary}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Book Flip Navigation */}
                    <div className="no-print pt-4 border-t border-stone-200 dark:border-emerald-900/50 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={pageIdx <= 0}
                        onClick={() => flipPage(-1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold disabled:opacity-40 hover:bg-stone-100 dark:hover:bg-emerald-950/60"
                      >
                        <ArrowLeft className="w-4 h-4" /> Halaman Sebelumnya
                      </button>
                      <span className="text-xs font-mono tabular-nums text-slate-500">
                        {pageIdx + 1} / {Math.max(1, pages.length)}
                      </span>
                      <button
                        type="button"
                        disabled={pageIdx >= pages.length - 1}
                        onClick={() => flipPage(1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-40"
                      >
                        Balik Halaman <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </motion.article>
                </AnimatePresence>
              </div>

              {/* Flashcards & Drag-Drop Embedded under Materi */}
              {ebook.metadata?.flashcards && ebook.metadata.flashcards.length > 0 && (
                <div className="no-print rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-4">
                  <h3 className="text-lg font-display font-semibold text-slate-900 dark:text-stone-100">
                    Flashcard Interaktif
                  </h3>
                  <FlashcardDeck cards={ebook.metadata.flashcards} />
                </div>
              )}

              {ebook.metadata?.dragDropActivity && (
                <div className="no-print rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-4">
                  <h3 className="text-lg font-display font-semibold text-slate-900 dark:text-stone-100">
                    Aktivitas Drag & Drop — Klasifikasi Konsep
                  </h3>
                  <DragDropActivity {...ebook.metadata.dragDropActivity} />
                </div>
              )}
            </div>
          )}

          {/* 6. VIDEO PEMBELAJARAN */}
          {activeSection === 'video' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-2">
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                  Video Pembelajaran Terkurasi
                </h2>
                <p className="text-sm text-slate-600 dark:text-stone-400">
                  Simak penjelasan visual untuk memperdalam konsep sebelum mengerjakan simulasi dan evaluasi.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6">
                {(ebook.metadata?.videos || []).map((vid, idx) => {
                  const ytId = extractYoutubeId(vid.youtubeId);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-hidden"
                    >
                      {ytId && (
                        <div className="aspect-video bg-slate-950">
                          <iframe
                            src={`https://www.youtube.com/embed/${ytId}`}
                            title={vid.title}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      )}
                      <div className="p-5 space-y-1">
                        <p className="text-xs font-mono text-slate-500">Durasi {vid.duration}</p>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-stone-100">{vid.title}</h3>
                        <p className="text-sm text-slate-600 dark:text-stone-400">{vid.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. SIMULASI INTERAKTIF */}
          {activeSection === 'simulasi' && (
            <InteractiveSimulations type={ebook.metadata?.simulationType || 'fotosintesis'} />
          )}

          {/* 8, 9, 10. LATIHAN, KUIS, EVALUASI AKHIR */}
          {(activeSection === 'latihan' || activeSection === 'kuis' || activeSection === 'evaluasi') && (
            <QuizEngine
              quiz={primaryQuiz}
              questions={questions}
              mode={activeSection}
              currentUser={currentUser}
              onScoreRecorded={(pct) => setLatestScore(pct)}
            />
          )}

          {/* 11. REFLEKSI SISWA */}
          {activeSection === 'refleksi' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                  Refleksi Pembelajaran Siswa
                </h2>
                <p className="text-sm text-slate-600 dark:text-stone-400 mt-1">
                  Tuliskan pengalaman belajarmu secara jujur agar guru dapat membimbing pemahamanmu lebih baik.
                </p>
              </div>

              {refSaved ? (
                <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-600/50 space-y-3 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700 dark:text-emerald-400 mx-auto" />
                  <h3 className="text-lg font-semibold text-emerald-900 dark:text-emerald-200">
                    Alhamdulillah, Refleksi Tersimpan!
                  </h3>
                  <p className="text-sm text-emerald-800 dark:text-emerald-300">
                    Jawaban refleksimu telah tercatat pada database pembelajaran MA Mafatihul Huda Cipari.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateToSection('sertifikat')}
                    className="px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                  >
                    Lanjut ke Sertifikat Penyelesaian
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSaveReflection} className="space-y-4">
                  {/* Emoji Selector */}
                  <div>
                    <p className="text-xs font-medium text-slate-700 dark:text-stone-300 mb-2">
                      Bagaimana perasaan belajarmu hari ini?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { emoji: '🤩', label: 'Sangat Antusias' },
                        { emoji: '😊', label: 'Senang & Paham' },
                        { emoji: '🤔', label: 'Masih Penasaran' },
                        { emoji: '😅', label: 'Cukup Menantang' },
                        { emoji: '🙏', label: 'Perlu Bimbingan' },
                      ].map((item) => (
                        <button
                          key={item.emoji}
                          type="button"
                          onClick={() => setMoodEmoji(item.emoji)}
                          className={`px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                            moodEmoji === item.emoji
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'border-stone-300 dark:border-emerald-800 text-slate-700 dark:text-stone-200'
                          }`}
                        >
                          <span className="text-base">{item.emoji}</span>
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {!currentUser && (
                    <div>
                      <label htmlFor="ref-name" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
                        Nama Lengkap Siswa
                      </label>
                      <input
                        id="ref-name"
                        type="text"
                        required
                        value={refStudentName}
                        onChange={(e) => setRefStudentName(e.target.value)}
                        placeholder="Masukkan nama lengkap Anda"
                        className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="ref-q1" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
                      1. Apa yang saya pelajari hari ini?
                    </label>
                    <textarea
                      id="ref-q1"
                      rows={2}
                      required
                      value={learnedToday}
                      onChange={(e) => setLearnedToday(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="ref-q2" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
                      2. Materi apa yang sudah saya pahami dengan baik?
                    </label>
                    <textarea
                      id="ref-q2"
                      rows={2}
                      required
                      value={understoodMaterial}
                      onChange={(e) => setUnderstoodMaterial(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="ref-q3" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
                      3. Materi apa yang masih terasa sulit?
                    </label>
                    <textarea
                      id="ref-q3"
                      rows={2}
                      value={difficultMaterial}
                      onChange={(e) => setDifficultMaterial(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="ref-q4" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
                      4. Bagaimana penerapan materi ini dalam kehidupan sehari-hari?
                    </label>
                    <textarea
                      id="ref-q4"
                      rows={2}
                      required
                      value={dailyApplication}
                      onChange={(e) => setDailyApplication(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={refSaving}
                    className="px-6 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {refSaving ? 'Menyimpan Refleksi...' : 'Simpan Refleksi Pembelajaran'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* 12. GLOSARIUM */}
          {activeSection === 'glosarium' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">Glosarium Istilah</h2>
                <input
                  type="search"
                  aria-label="Cari istilah glosarium"
                  value={glossaryQuery}
                  onChange={(e) => setGlossaryQuery(e.target.value)}
                  placeholder="Cari istilah..."
                  className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs w-56"
                />
              </div>
              <dl className="divide-y divide-stone-200 dark:divide-emerald-900/50">
                {(ebook.metadata?.glossary || [])
                  .filter(
                    (g) =>
                      !glossaryQuery.trim() ||
                      g.term.toLowerCase().includes(glossaryQuery.toLowerCase()) ||
                      g.definition.toLowerCase().includes(glossaryQuery.toLowerCase())
                  )
                  .map((g, idx) => (
                    <div key={idx} className="py-3.5">
                      <dt className="text-sm font-semibold text-emerald-900 dark:text-emerald-300">{g.term}</dt>
                      <dd className="text-sm text-slate-600 dark:text-stone-300 mt-1 leading-relaxed">{g.definition}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          )}

          {/* 13. DAFTAR PUSTAKA */}
          {activeSection === 'pustaka' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-4">
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">Daftar Pustaka</h2>
              <ul className="space-y-3 text-sm text-slate-700 dark:text-stone-300 leading-relaxed">
                {(ebook.metadata?.bibliography || []).map((ref, idx) => (
                  <li key={idx} className="pl-4 -indent-4">
                    {ref}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 14. PROFIL GURU */}
          {activeSection === 'profil_guru' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center gap-5">
                <div className="w-16 h-16 rounded-full bg-emerald-800 text-amber-300 flex items-center justify-center font-display text-2xl font-bold shrink-0">
                  {ebook.authorName.charAt(0)}
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-stone-400">Guru Penyusun E-Book</p>
                  <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">{ebook.authorName}</h2>
                  <p className="text-sm text-emerald-800 dark:text-emerald-300">{ebook.authorTitle}</p>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-stone-300">{ebook.authorBio}</p>
              {ebook.metadata?.teacherProfile && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-stone-200 dark:border-emerald-900/50 text-sm">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-stone-400">Pendidikan</p>
                    <p className="font-medium text-slate-900 dark:text-stone-100">{ebook.metadata.teacherProfile.education}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 dark:text-stone-400">Pengalaman Mengajar</p>
                    <p className="font-medium text-slate-900 dark:text-stone-100">{ebook.metadata.teacherProfile.experience}</p>
                  </div>
                  <div className="md:col-span-2">
                    <p className="text-xs text-slate-500 dark:text-stone-400">Motto Pendidikan</p>
                    <p className="italic text-emerald-800 dark:text-emerald-300">“{ebook.metadata.teacherProfile.motto}”</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 15. SERTIFIKAT PENYELESAIAN */}
          {activeSection === 'sertifikat' && (
            <CertificateView
              ebook={ebook}
              settings={settings}
              currentUser={currentUser}
              latestScore={latestScore}
            />
          )}

          {/* Bottom Section Prev / Next Controls */}
          <div className="no-print flex items-center justify-between gap-4 pt-4 border-t border-stone-200 dark:border-emerald-900/50">
            {prevSection ? (
              <button
                type="button"
                onClick={() => navigateToSection(prevSection.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold text-slate-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-emerald-950/60"
              >
                <ArrowLeft className="w-4 h-4" /> Kembali: {prevSection.label}
              </button>
            ) : (
              <div />
            )}

            {nextSection && (
              <button
                type="button"
                onClick={() => navigateToSection(nextSection.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                Selanjutnya: {nextSection.label} <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </main>
      </div>

      {/* Info Pop-up Modal */}
      {infoPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#121F1C] border border-stone-200 dark:border-emerald-800 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-emerald-900 dark:text-emerald-300">{infoPopup.title}</h3>
              <button
                type="button"
                onClick={() => setInfoPopup(null)}
                aria-label="Tutup informasi tambahan"
                className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-emerald-950"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-stone-200">{infoPopup.body}</p>
            <button
              type="button"
              onClick={() => setInfoPopup(null)}
              className="w-full py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <footer className="no-print border-t border-stone-200 dark:border-emerald-900/50 py-5 text-center text-xs text-slate-500 dark:text-stone-400">
        {settings?.footerText || '© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.'}
      </footer>
    </div>
  );
};

// Renderer for all WYSIWYG E-Book blocks safely without dangerouslySetInnerHTML
export const BlockRenderer: React.FC<{ block: PageBlock }> = ({ block }) => {
  const c = block.content || {};
  switch (block.type) {
    case 'heading':
      return (
        <h3 className="text-xl font-display font-bold text-emerald-900 dark:text-emerald-200 pt-2">
          {c.text}
        </h3>
      );
    case 'paragraph':
      return <p className="leading-relaxed">{c.text}</p>;
    case 'image':
      return (
        <figure className="space-y-1.5">
          <img
            src={sanitizeExternalUrl(c.url)}
            alt={c.caption || 'Ilustrasi materi pembelajaran'}
            referrerPolicy="no-referrer"
            className="w-full max-h-96 object-cover rounded-xl border border-stone-200 dark:border-emerald-900/50"
          />
          {c.caption && <figcaption className="text-xs text-slate-500 text-center">{c.caption}</figcaption>}
        </figure>
      );
    case 'table':
      return (
        <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-emerald-900/60">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-100 dark:bg-[#0B1412] text-slate-800 dark:text-stone-200">
              <tr>
                {(c.headers || []).map((h: string, i: number) => (
                  <th key={i} className="px-4 py-2.5 font-semibold border-b border-stone-200 dark:border-emerald-900/50">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-emerald-900/40">
              {(c.rows || []).map((row: any, rIdx: number) => {
                const cells: string[] = Array.isArray(row)
                  ? row
                  : Array.isArray(row?.cells)
                    ? row.cells
                    : [];
                return (
                  <tr key={rIdx}>
                    {cells.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-slate-700 dark:text-stone-300">
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    case 'formula':
      return (
        <div className="p-4 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/60 text-center space-y-1.5">
          <p className="font-mono text-base sm:text-lg font-semibold text-emerald-900 dark:text-emerald-200">
            {c.expression}
          </p>
          {c.caption && <p className="text-xs text-slate-500 dark:text-stone-400">{c.caption}</p>}
        </div>
      );
    case 'quran_hadith':
      return (
        <div className="p-5 rounded-xl bg-[#FAF9F5] dark:bg-[#0B1412] border border-amber-500/40 space-y-2">
          {c.arabic && (
            <p className="font-arabic text-2xl text-right text-emerald-900 dark:text-emerald-200">
              {c.arabic}
            </p>
          )}
          <p className="text-sm italic text-slate-700 dark:text-stone-300">“{c.translation}”</p>
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-400">{c.source}</p>
        </div>
      );
    case 'youtube': {
      const ytId = extractYoutubeId(c.url || c.youtubeId || '');
      if (!ytId) return null;
      return (
        <div className="aspect-video rounded-xl overflow-hidden border border-stone-200 dark:border-emerald-900/60">
          <iframe
            src={`https://www.youtube.com/embed/${ytId}`}
            title={c.title || 'Video pembelajaran'}
            className="w-full h-full"
            allowFullScreen
          />
        </div>
      );
    }
    case 'audio':
      return (
        <div className="p-4 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-stone-50 dark:bg-[#0B1412] space-y-2">
          <p className="text-xs font-semibold">{c.title || 'Audio Pembelajaran'}</p>
          {sanitizeExternalUrl(c.url) && <audio controls src={sanitizeExternalUrl(c.url)} className="w-full" />}
        </div>
      );
    case 'link':
    case 'button':
    case 'attachment': {
      const href = sanitizeExternalUrl(c.url);
      if (!href) return null;
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
        >
          {c.label || c.title || 'Buka Tautan / Lampiran'}
        </a>
      );
    }
    case 'animation_callout':
      return (
        <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-400/50 text-sm text-amber-950 dark:text-amber-200">
          <strong>{c.title || 'Sorotan Penting'}: </strong>
          {c.text}
        </div>
      );
    case 'flashcard':
      return (
        <FlashcardDeck
          cards={[
            {
              id: block.id,
              front: c.front || 'Konsep',
              back: c.back || 'Penjelasan',
              category: 'Sisipan Materi',
            },
          ]}
        />
      );
    default:
      return c.text ? <p>{c.text}</p> : null;
  }
};
