import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  ClipboardCheck,
  MessageSquareHeart,
  Award,
  UserCog,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  PlayCircle,
  Search,
  Save,
  Star,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  computeStudentDashboardMetrics,
  filterAnnouncementsForRole,
  type StudentProgressRecord,
  type StudentQuizAttemptRecord,
  type StudentReflectionRecord,
} from '../utils/dashboard-stats';
import type {
  AnnouncementItem,
  CertificateRecord,
  ClassItem,
  EbookItem,
  SubjectItem,
  UserProfile,
  WebsiteSettings,
} from '../types/ebook';
import { MadrasahLogo } from './BrandOrnament';

type StudentMenuId = 'overview' | 'ebooks' | 'scores' | 'reflections' | 'certificates' | 'profile';

const STUDENT_NAV: Array<{
  id: StudentMenuId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Ringkasan Belajar', icon: LayoutDashboard },
  { id: 'ebooks', label: 'Katalog & Progres', icon: BookOpen },
  { id: 'scores', label: 'Riwayat Evaluasi', icon: ClipboardCheck },
  { id: 'reflections', label: 'Refleksi Belajar', icon: MessageSquareHeart },
  { id: 'certificates', label: 'Sertifikat Digital', icon: Award },
  { id: 'profile', label: 'Profil & Kelas', icon: UserCog },
];

interface StudentDashboardProps {
  currentUser: UserProfile;
  settings: WebsiteSettings | null;
  ebooks: EbookItem[];
  subjects: SubjectItem[];
  classes: ClassItem[];
  announcements: AnnouncementItem[];
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackToPortal: () => void;
  onOpenAdmin?: () => void;
  onOpenEbook: (ebookId: number) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onLogout: () => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  currentUser,
  settings,
  ebooks,
  subjects,
  classes,
  announcements,
  darkMode,
  onToggleDarkMode,
  onBackToPortal,
  onOpenAdmin,
  onOpenEbook,
  onProfileUpdated,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<StudentMenuId>('overview');
  const [collapsed, setCollapsed] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [progressList, setProgressList] = useState<StudentProgressRecord[]>([]);
  const [attempts, setAttempts] = useState<StudentQuizAttemptRecord[]>([]);
  const [reflections, setReflections] = useState<StudentReflectionRecord[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);

  // Search/filter in Ebook Catalog tab
  const [ebookQuery, setEbookQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'Semua' | 'X' | 'XI' | 'XII'>('Semua');

  // Editable Profile form
  const [fullName, setFullName] = useState(currentUser.fullName || '');
  const [nisn, setNisn] = useState(currentUser.nisnOrNip || '');
  const [classId, setClassId] = useState<string>(currentUser.classId ? String(currentUser.classId) : '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  useEffect(() => {
    setFullName(currentUser.fullName || '');
    setNisn(currentUser.nisnOrNip || '');
    setClassId(currentUser.classId ? String(currentUser.classId) : '');
    setPhone(currentUser.phone || '');
    setBio(currentUser.bio || '');
  }, [currentUser]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiFetch<{
        progress: StudentProgressRecord[];
        attempts: StudentQuizAttemptRecord[];
        reflections: StudentReflectionRecord[];
        certificates: CertificateRecord[];
      }>('/api/student/dashboard');
      setProgressList(data.progress || []);
      setAttempts(data.attempts || []);
      setReflections(data.reflections || []);
      setCertificates(data.certificates || []);
    } catch (err: any) {
      setLoadError(err?.message || 'Gagal memuat data pembelajaran Anda.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const metrics = useMemo(
    () =>
      computeStudentDashboardMetrics({
        ebooks,
        progressList,
        attempts,
        certificates,
      }),
    [ebooks, progressList, attempts, certificates]
  );

  const studentAnnouncements = useMemo(
    () => filterAnnouncementsForRole(announcements, 'siswa'),
    [announcements]
  );

  const filteredCatalogRows = useMemo(() => {
    return metrics.ebookProgressRows.filter(({ ebook }) => {
      if (gradeFilter !== 'Semua' && ebook.gradeLevel !== gradeFilter) return false;
      if (ebookQuery.trim()) {
        const q = ebookQuery.toLowerCase();
        return (
          ebook.title.toLowerCase().includes(q) ||
          ebook.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [metrics.ebookProgressRows, gradeFilter, ebookQuery]);

  const studentClassName =
    classes.find((c) => c.id === currentUser.classId)?.name || 'Belum pilih kelas';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    if (!fullName.trim()) {
      setProfileErr('Nama lengkap wajib diisi.');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await apiFetch<UserProfile>('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          nisnOrNip: nisn.trim(),
          classId: classId ? Number(classId) : null,
          phone: phone.trim(),
          bio: bio.trim(),
        }),
      });
      onProfileUpdated(updated);
      setProfileMsg('Profil dan kelas siswa berhasil disimpan ke database.');
    } catch (err: any) {
      setProfileErr(err?.message || 'Gagal menyimpan profil siswa.');
    } finally {
      setSavingProfile(false);
    }
  };

  const activeNavLabel = STUDENT_NAV.find((n) => n.id === activeTab)?.label || 'Dashboard Siswa';

  return (
    <div className="min-h-screen flex bg-[#F7F6F2] dark:bg-[#0B1412] text-slate-900 dark:text-stone-100">
      {/* Left Sidebar Navigation */}
      <aside
        className={`sticky top-0 h-screen bg-[#064E3B] text-stone-100 border-r border-amber-500/25 flex flex-col transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-emerald-800/80">
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <MadrasahLogo logoUrl={settings?.logoUrl} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-display font-bold truncate text-white">Portal Siswa</p>
                <p className="text-[11px] text-amber-300 truncate">MA Mafatihul Huda</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Perbesar sidebar' : 'Perkecil sidebar'}
            className="p-1.5 rounded-lg hover:bg-emerald-800/70 text-emerald-100 mx-auto"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav aria-label="Menu Dashboard Siswa" className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {STUDENT_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                    : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-2 border-t border-emerald-800/80">
          <button
            type="button"
            onClick={onLogout}
            title="Keluar Akun"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-rose-200 hover:bg-rose-950/50 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Keluar Akun</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-6 bg-white/95 dark:bg-[#121F1C]/95 backdrop-blur-xs border-b border-stone-200 dark:border-emerald-900/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-base sm:text-lg font-display font-bold truncate">{activeNavLabel}</h1>
            <span className="hidden sm:inline text-xs text-slate-400" aria-hidden="true">·</span>
            <span className="hidden sm:inline text-xs text-slate-600 dark:text-stone-300 truncate">
              {currentUser.fullName} · {studentClassName}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenAdmin && (currentUser.roleName === 'super_admin' || currentUser.roleName === 'guru') && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>{currentUser.roleName === 'super_admin' ? 'Dashboard CMS' : 'Dashboard Guru'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-emerald-950 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Perpustakaan
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="p-2 rounded-lg border border-stone-200 dark:border-emerald-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
          {loadError && (
            <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loadError}</span>
              </div>
              <button
                type="button"
                onClick={loadDashboard}
                className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-semibold shrink-0"
              >
                Muat Ulang
              </button>
            </div>
          )}

          {/* TAB 1: RINGKASAN BELAJAR */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Student Greeting Banner */}
              <section className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-stone-400">
                    Assalamu&apos;alaikum · Tahun Ajaran {settings?.activeAcademicYear || '2026/2027'} ({settings?.activeSemester || 'Ganjil'})
                  </p>
                  <h2 className="text-xl font-display font-bold text-slate-900 dark:text-stone-100">
                    Selamat Belajar, {currentUser.fullName}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-stone-400">
                    NISN: <span className="font-mono tabular-nums">{currentUser.nisnOrNip || 'Belum diisi'}</span> · Kelas: {studentClassName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-emerald-950 whitespace-nowrap"
                  >
                    Lengkapi Profil
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ebooks')}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Lihat Semua Modul
                  </button>
                </div>
              </section>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'E-Book Dipelajari', val: metrics.studiedEbooksCount, unit: `dari ${metrics.ebookProgressRows.length} modul` },
                  { label: 'Rata-Rata Nilai Kuis', val: `${metrics.averageScore}%`, unit: `${metrics.passedQuizzesCount} kali lulus KKM` },
                  { label: 'Bintang Terkumpul', val: metrics.totalStars, unit: `${reflections.length} jurnal refleksi` },
                  { label: 'Sertifikat Aktif', val: metrics.activeCertificatesCount, unit: 'terverifikasi QR' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4"
                  >
                    <p className="text-xs text-slate-500 dark:text-stone-400">{kpi.label}</p>
                    <p className="text-2xl font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300 mt-1">
                      {loading ? '—' : kpi.val}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-stone-400 mt-1">{kpi.unit}</p>
                  </div>
                ))}
              </div>

              {/* Continue Learning & Announcements Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">Progres E-Book Pembelajaran</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ebooks')}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Lihat Katalog
                    </button>
                  </div>

                  {loading ? (
                    <div className="space-y-3 py-4 text-xs text-slate-500">Memuat progres belajar...</div>
                  ) : metrics.ebookProgressRows.length === 0 ? (
                    <div className="py-6 text-center space-y-3 text-xs text-slate-500">
                      <p>Belum ada modul e-book yang tersedia saat ini.</p>
                      <button
                        type="button"
                        onClick={onBackToPortal}
                        className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold"
                      >
                        Buka Perpustakaan
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-stone-200 dark:divide-emerald-900/40">
                      {metrics.ebookProgressRows.slice(0, 4).map(({ ebook, percentComplete, starsEarned }) => {
                        const subj = subjects.find((s) => s.id === ebook.subjectId);
                        return (
                          <div key={ebook.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="text-[11px] text-slate-500 dark:text-stone-400">
                                {subj?.name || 'Umum'} · Kelas {ebook.gradeLevel} · {ebook.semester}
                              </div>
                              <p className="text-sm font-semibold truncate">{ebook.title}</p>
                              <div className="flex items-center gap-3">
                                <div className="flex-1 max-w-xs h-1.5 rounded-full bg-stone-200 dark:bg-emerald-950 overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-700 dark:bg-emerald-500 rounded-full"
                                    style={{ width: `${percentComplete}%` }}
                                  />
                                </div>
                                <span className="text-xs font-mono tabular-nums text-emerald-800 dark:text-emerald-300 font-semibold">
                                  {percentComplete}%
                                </span>
                                {starsEarned > 0 && (
                                  <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-amber-700 dark:text-amber-400">
                                    <Star className="w-3.5 h-3.5 fill-current" /> {starsEarned}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenEbook(ebook.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>{percentComplete > 0 ? 'Lanjutkan' : 'Mulai'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-4">
                  <h3 className="text-sm font-semibold">Pengumuman Untuk Siswa</h3>
                  {studentAnnouncements.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">Belum ada pengumuman terbaru.</p>
                  ) : (
                    <div className="divide-y divide-stone-200 dark:divide-emerald-900/40">
                      {studentAnnouncements.slice(0, 4).map((ann) => (
                        <div key={ann.id} className="py-3 space-y-1">
                          <div className="text-[11px] text-slate-500 dark:text-stone-400">
                            {ann.category} · {new Date(ann.createdAt).toLocaleDateString('id-ID')}
                          </div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-stone-100">{ann.title}</p>
                          <p className="text-xs text-slate-600 dark:text-stone-400 line-clamp-2">{ann.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: KATALOG & PROGRES E-BOOK */}
          {activeTab === 'ebooks' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={ebookQuery}
                    onChange={(e) => setEbookQuery(e.target.value)}
                    placeholder="Cari judul e-book atau nama guru..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#0B1412] rounded-lg">
                  {(['Semua', 'X', 'XI', 'XII'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGradeFilter(g)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                        gradeFilter === g
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 dark:text-stone-300 hover:text-slate-900'
                      }`}
                    >
                      {g === 'Semua' ? 'Semua Kelas' : `Kelas ${g}`}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCatalogRows.length === 0 ? (
                <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-8 text-center text-xs text-slate-500">
                  Tidak ada modul e-book yang sesuai dengan filter pencarian.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCatalogRows.map(({ ebook, percentComplete, timeSpentMinutes, starsEarned }) => {
                    const subj = subjects.find((s) => s.id === ebook.subjectId);
                    return (
                      <article
                        key={ebook.id}
                        className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="text-xs text-slate-500 dark:text-stone-400">
                            {subj?.name || 'Umum'} · Kelas {ebook.gradeLevel} · {ebook.semester}
                          </div>
                          <h3 className="text-base font-display font-bold text-slate-900 dark:text-stone-100">
                            {ebook.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-stone-400 line-clamp-2">
                            {ebook.description}
                          </p>
                        </div>

                        <div className="space-y-3 pt-2 border-t border-stone-100 dark:border-emerald-900/40">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500 dark:text-stone-400">
                              Progres <span className="font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-300">{percentComplete}%</span>
                              {' · '}
                              Durasi <span className="font-mono tabular-nums">{timeSpentMinutes} mnt</span>
                            </span>
                            <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                              ★ {starsEarned}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-stone-200 dark:bg-emerald-950 overflow-hidden">
                            <div
                              className="h-full bg-emerald-700 dark:bg-emerald-500 rounded-full"
                              style={{ width: `${percentComplete}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-500 truncate">{ebook.authorName}</span>
                            <button
                              type="button"
                              onClick={() => onOpenEbook(ebook.id)}
                              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                            >
                              {percentComplete > 0 ? 'Lanjutkan Belajar' : 'Buka E-Book'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: RIWAYAT EVALUASI */}
          {activeTab === 'scores' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-hidden">
              {attempts.length === 0 ? (
                <div className="p-8 text-center space-y-3 text-xs text-slate-500">
                  <p>Anda belum memiliki riwayat pengerjaan kuis atau evaluasi akhir.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ebooks')}
                    className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold"
                  >
                    Pilih E-Book untuk Mulai Evaluasi
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 dark:bg-[#0B1412] border-b border-stone-200 dark:border-emerald-900/50">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Modul E-Book</th>
                        <th className="px-4 py-3 font-semibold text-right">Skor</th>
                        <th className="px-4 py-3 font-semibold text-right">Persentase</th>
                        <th className="px-4 py-3 font-semibold">Status Ketuntasan</th>
                        <th className="px-4 py-3 font-semibold text-right">Durasi</th>
                        <th className="px-4 py-3 font-semibold text-right">Tanggal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 dark:divide-emerald-900/40">
                      {attempts.map((att) => {
                        const eb = ebooks.find((e) => e.id === att.ebookId);
                        return (
                          <tr key={att.id} className="hover:bg-stone-50/70 dark:hover:bg-emerald-950/30">
                            <td className="px-4 py-3 font-semibold">{eb?.title || `E-Book #${att.ebookId}`}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {att.score}/{att.maxScore}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-bold">
                              {att.percentage}%
                            </td>
                            <td className="px-4 py-3">
                              {att.passed ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Lulus KKM
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold">
                                  <AlertCircle className="w-3.5 h-3.5" /> Perlu Penguatan
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                              {Math.max(1, Math.round((att.durationSeconds || 0) / 60))} mnt
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                              {new Date(att.completedAt).toLocaleDateString('id-ID')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: REFLEKSI PEMBELAJARAN */}
          {activeTab === 'reflections' && (
            <div className="space-y-4">
              {reflections.length === 0 ? (
                <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-8 text-center space-y-3 text-xs text-slate-500">
                  <p>Belum ada catatan refleksi pembelajaran yang dikirimkan. Isi refleksi di akhir tiap modul e-book.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ebooks')}
                    className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold"
                  >
                    Buka Modul E-Book
                  </button>
                </div>
              ) : (
                reflections.map((ref) => {
                  const eb = ebooks.find((e) => e.id === ref.ebookId);
                  return (
                    <article
                      key={ref.id}
                      className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-stone-400">
                        <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                          {ref.moodEmoji} {eb?.title || `E-Book #${ref.ebookId}`}
                        </span>
                        <span className="font-mono tabular-nums">
                          {new Date(ref.createdAt).toLocaleDateString('id-ID')}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-stone-200">Hal yang Dipelajari</p>
                          <p className="text-slate-600 dark:text-stone-400 mt-0.5">{ref.learnedToday}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-700 dark:text-stone-200">Pemahaman & Penerapan</p>
                          <p className="text-slate-600 dark:text-stone-400 mt-0.5">{ref.understoodMaterial}</p>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 5: SERTIFIKAT DIGITAL */}
          {activeTab === 'certificates' && (
            <div className="space-y-4">
              {certificates.length === 0 ? (
                <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-8 text-center space-y-3 text-xs text-slate-500">
                  <p>Belum ada sertifikat digital yang diterbitkan untuk akun Anda. Selesaikan evaluasi akhir e-book untuk mencetak sertifikat.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ebooks')}
                    className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold"
                  >
                    Buka Daftar E-Book
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {certificates.map((cert) => (
                    <div
                      key={cert.id}
                      className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-mono text-slate-500">{cert.certificateNumber}</p>
                          <h3 className="text-sm font-display font-bold mt-0.5">{cert.subjectTitle}</h3>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            cert.status === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600'
                          }`}
                        >
                          {cert.status === 'active' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3.5 h-3.5" /> Dicabut
                            </>
                          )}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-stone-400 space-y-1">
                        <p>
                          Nilai Objektif: <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-stone-100">{cert.objectiveScore}</span>
                        </p>
                        <p>
                          Kode Verifikasi: <span className="font-mono font-semibold">{cert.verificationCode}</span>
                        </p>
                        <p>
                          Terbit: <span className="font-mono tabular-nums">{new Date(cert.issuedAt).toLocaleDateString('id-ID')}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenEbook(cert.ebookId)}
                        className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-emerald-950"
                      >
                        Buka Modul E-Book
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: PROFIL & KELAS SISWA */}
          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="max-w-2xl rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-4"
            >
              <div>
                <h2 className="text-base font-display font-bold">Identitas & Kelas Siswa</h2>
                <p className="text-xs text-slate-500 dark:text-stone-400">
                  Data nama, NISN, dan kelas digunakan otomatis saat mengisi daftar hadir evaluasi dan menerbitkan sertifikat digital.
                </p>
              </div>

              {profileMsg && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{profileMsg}</span>
                </div>
              )}
              {profileErr && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{profileErr}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="st-fullname" className="block text-xs font-medium mb-1">
                    Nama Lengkap Siswa
                  </label>
                  <input
                    id="st-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="st-nisn" className="block text-xs font-medium mb-1">
                    NISN
                  </label>
                  <input
                    id="st-nisn"
                    type="text"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value)}
                    placeholder="Contoh: 0094512831"
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="st-class" className="block text-xs font-medium mb-1">
                    Kelas / Rombel
                  </label>
                  <select
                    id="st-class"
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                  >
                    <option value="">-- Pilih Kelas --</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Jenjang {c.gradeLevel})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="st-phone" className="block text-xs font-medium mb-1">
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    id="st-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="st-bio" className="block text-xs font-medium mb-1">
                  Target & Minat Belajar
                </label>
                <textarea
                  id="st-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tuliskan mata pelajaran favorit atau target belajar semester ini..."
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">Email Google: {currentUser.email}</span>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingProfile ? 'Menyimpan...' : 'Simpan Profil Siswa'}</span>
                </button>
              </div>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
