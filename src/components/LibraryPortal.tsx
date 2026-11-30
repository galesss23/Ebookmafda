import React, { useState, useMemo } from 'react';
import {
  Search,
  BookOpen,
  Sun,
  Moon,
  LayoutDashboard,
  LogIn,
  ShieldCheck,
  Bell,
  ArrowRight,
  X,
  CheckCircle2,
  XCircle,
  GraduationCap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { sanitizeExternalUrl } from '../utils/scoring';
import { resolveStartLearningAction } from '../utils/dashboard-stats';
import type { LoginPortalRole } from './AuthModal';
import type {
  AnnouncementItem,
  CertificateRecord,
  EbookItem,
  SubjectItem,
  UserProfile,
  WebsiteSettings,
} from '../types/ebook';
import { MadrasahLogo, IslamicDivider } from './BrandOrnament';

interface LibraryPortalProps {
  settings: WebsiteSettings | null;
  ebooks: EbookItem[];
  subjects: SubjectItem[];
  announcements: AnnouncementItem[];
  currentUser: UserProfile | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenEbook: (ebookId: number) => void;
  onOpenAuth: (initialRole?: LoginPortalRole) => void;
  onOpenAdmin: () => void;
  onOpenStudentDashboard: () => void;
  onLogout: () => void;
}

export const LibraryPortal: React.FC<LibraryPortalProps> = ({
  settings,
  ebooks,
  subjects,
  announcements,
  currentUser,
  darkMode,
  onToggleDarkMode,
  onOpenEbook,
  onOpenAuth,
  onOpenAdmin,
  onOpenStudentDashboard,
  onLogout,
}) => {
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'Semua' | 'X' | 'XI' | 'XII'>('Semua');
  const [subjectFilter, setSubjectFilter] = useState<string>('Semua');
  const [semesterFilter, setSemesterFilter] = useState<'Semua' | 'Ganjil' | 'Genap'>('Semua');

  // Certificate verification modal
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<{ valid: boolean; certificate?: CertificateRecord; error?: string } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const publishedEbooks = useMemo(
    () => ebooks.filter((e) => e.status === 'published'),
    [ebooks]
  );

  const filteredEbooks = useMemo(() => {
    return publishedEbooks.filter((e) => {
      if (gradeFilter !== 'Semua' && e.gradeLevel !== gradeFilter) return false;
      if (semesterFilter !== 'Semua' && e.semester !== semesterFilter) return false;
      if (subjectFilter !== 'Semua' && String(e.subjectId) !== subjectFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          e.title.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.authorName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [publishedEbooks, gradeFilter, semesterFilter, subjectFilter, search]);

  const handleVerifyCert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await apiFetch<{ valid: boolean; certificate: CertificateRecord }>(
        `/api/public/certificates/verify/${encodeURIComponent(verifyCode.trim())}`
      );
      setVerifyResult(res);
    } catch (err: any) {
      setVerifyResult({ valid: false, error: err?.message || 'Sertifikat tidak ditemukan.' });
    } finally {
      setVerifying(false);
    }
  };

  const isStaff = currentUser?.roleName === 'super_admin' || currentUser?.roleName === 'guru';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F5] dark:bg-[#0B1412]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#121F1C]/95 backdrop-blur-xs border-b border-stone-200 dark:border-emerald-900/60">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Clean single-line Brand Wordmark */}
          <a
            href="#beranda"
            className="flex items-center gap-2 text-sm sm:text-lg font-display font-bold tracking-tight text-emerald-950 dark:text-stone-100 whitespace-nowrap shrink-0"
          >
            <MadrasahLogo logoUrl={settings?.logoUrl} size="sm" />
            <span>MA Mafatihul Huda</span>
          </a>

          {/* Zone 2: Concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-stone-300">
            <a href="#katalog" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              Perpustakaan
            </a>
            <a href="#pengumuman" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              Pengumuman
            </a>
            <button
              type="button"
              onClick={() => setVerifyOpen(true)}
              className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Verifikasi Sertifikat
            </button>
            <a href="#kontak" className="hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0">
              Profil Madrasah
            </a>
          </nav>

          {/* Zone 3: Theme Toggle + 1 Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="p-2 rounded-lg border border-stone-200 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-slate-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-emerald-950/60 transition-colors shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {currentUser ? (
              isStaff ? (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>{currentUser.roleName === 'guru' ? 'Dashboard Guru' : 'Dashboard CMS'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenStudentDashboard}
                  className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Dashboard Siswa</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('siswa')}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk Portal</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Maintenance Notice Banner if enabled */}
      {settings?.maintenanceMode && (
        <div className="bg-amber-600 text-white text-xs text-center py-2 px-4 font-medium">
          Mode Pemeliharaan sedang aktif. Hanya administrator dan guru yang dapat melakukan perubahan data.
        </div>
      )}

      {/* Hero Editorial Split */}
      <section id="beranda" className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-8 pb-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2 space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                {settings?.schoolName || 'MA Mafatihul Huda Cipari, Cilacap'} · Tahun Ajaran {settings?.activeAcademicYear || '2026/2027'} · Semester {settings?.activeSemester || 'Ganjil'}
              </p>
              <h1 className="text-4xl sm:text-5xl font-display font-bold tracking-tight text-slate-900 dark:text-stone-50 leading-[1.12]">
                Perpustakaan E-Book Pembelajaran Interaktif
              </h1>
              <p className="text-base text-slate-600 dark:text-stone-300 leading-relaxed max-w-xl">
                Media belajar digital terintegrasi untuk seluruh mata pelajaran Kelas X, XI, dan XII—dilengkapi simulasi eksperimen, flashcard, evaluasi HOTS otomatis, refleksi siswa, serta sertifikat penyelesaian terverifikasi.
              </p>
              <p className="text-sm font-medium italic text-amber-800 dark:text-amber-400">
                “{settings?.slogan || 'Belajar Interaktif, Berprestasi, Berkarakter Islami.'}”
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  const action = resolveStartLearningAction(currentUser, publishedEbooks[0]?.id ?? null);
                  if (action.type === 'auth') {
                    onOpenAuth(action.role);
                  } else if (action.type === 'ebook') {
                    onOpenEbook(action.ebookId);
                  } else if (action.type === 'student_dashboard') {
                    onOpenStudentDashboard();
                  } else {
                    onOpenAdmin();
                  }
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Mulai Belajar Sekarang</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              {!currentUser ? (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('siswa')}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-emerald-700/50 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                  >
                    <GraduationCap className="w-4 h-4" /> Login Siswa
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('guru')}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-amber-600/50 text-xs font-semibold text-amber-900 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" /> Login Guru &amp; Admin
                  </button>
                </>
              ) : (
                <>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-emerald-700/50 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                    >
                      <LayoutDashboard className="w-4 h-4" />
                      <span>
                        {currentUser.roleName === 'super_admin' ? 'Buka Dashboard CMS' : 'Buka Dashboard Guru'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenStudentDashboard}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-emerald-700/50 text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Dashboard Siswa</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-stone-300 dark:border-emerald-800 text-xs font-semibold text-slate-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-emerald-950 whitespace-nowrap"
                  >
                    <span>Keluar ({currentUser.fullName.split(' ')[0]})</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-stone-200 dark:border-emerald-900/60 min-h-[280px]">
            <img
              src={sanitizeExternalUrl(settings?.bannerUrl) || '/src/assets/images/hero_madrasah_campus_1795961153542.jpg'}
              alt="Perpustakaan dan lingkungan belajar MA Mafatihul Huda Cipari, Cilacap"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent flex items-end p-6">
              <div className="text-white space-y-1">
                <p className="text-xs font-medium text-amber-300">Kurikulum Merdeka Madrasah (KMA 450/2024)</p>
                <p className="text-sm sm:text-base font-display font-semibold">
                  {publishedEbooks.length} Modul E-Book Aktif · {subjects.length} Mata Pelajaran Terdaftar
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Catalog Section */}
      <section id="katalog" className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 dark:border-emerald-900/50 pb-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-stone-100">
              Katalog E-Book Pembelajaran
            </h2>
            <p className="text-sm text-slate-600 dark:text-stone-400 mt-1">
              Pilih mata pelajaran dan jenjang kelas untuk membuka sampul e-book interaktif.
            </p>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Cari judul e-book atau guru"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari e-book atau guru..."
                className="pl-9 pr-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs text-slate-900 dark:text-stone-100 w-52"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#121F1C] rounded-lg border border-stone-200 dark:border-emerald-900/50">
              {(['Semua', 'X', 'XI', 'XII'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    gradeFilter === g
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {g === 'Semua' ? 'Semua Kelas' : `Kelas ${g}`}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter mata pelajaran"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs text-slate-800 dark:text-stone-100"
            >
              <option value="Semua">Semua Mapel</option>
              {subjects.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter semester"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value as any)}
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs text-slate-800 dark:text-stone-100"
            >
              <option value="Semua">Semua Semester</option>
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          </div>
        </div>

        {filteredEbooks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 dark:border-emerald-900/60 p-12 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-stone-300">
              Tidak ada e-book yang sesuai filter pencarian Anda.
            </p>
            <button
              type="button"
              onClick={() => { setSearch(''); setGradeFilter('Semua'); setSubjectFilter('Semua'); setSemesterFilter('Semua'); }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Tampilkan Semua E-Book
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredEbooks.map((eb) => {
              const subj = subjects.find((s) => s.id === eb.subjectId);
              return (
                <article
                  key={eb.id}
                  className="group rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-hidden flex flex-col justify-between hover:border-emerald-700/60 transition-colors"
                >
                  <div>
                    <div className="aspect-[3/4] overflow-hidden bg-[#064E3B] relative">
                      <img
                        src={sanitizeExternalUrl(eb.coverUrl) || '/src/assets/images/cover_biologi_sel_1795961153623.jpg'}
                        alt={`Sampul E-Book ${eb.title}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4 space-y-2">
                      {/* Clean unboxed metadata (Zero-Pill Discipline) */}
                      <div className="text-xs text-slate-500 dark:text-stone-400 flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-emerald-800 dark:text-emerald-300">
                          {subj?.name || 'Umum'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Kelas {eb.gradeLevel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{eb.semester}</span>
                      </div>
                      <h3 className="text-base font-display font-bold text-slate-900 dark:text-stone-100 leading-snug">
                        {eb.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                        {eb.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-2 border-t border-stone-100 dark:border-emerald-900/40 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-stone-400 truncate">
                      {eb.authorName}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenEbook(eb.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Buka <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Announcements Section */}
      {announcements.length > 0 && (
        <section id="pengumuman" className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-600" />
              <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                Pengumuman & Informasi Madrasah
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {announcements.slice(0, 6).map((ann) => (
              <div
                key={ann.id}
                className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-2.5"
              >
                <div className="text-xs text-slate-500 dark:text-stone-400 flex items-center gap-1.5">
                  <span className="font-semibold text-amber-700 dark:text-amber-400 uppercase">{ann.category}</span>
                  <span>·</span>
                  <span>{new Date(ann.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-stone-100 leading-snug">
                  {ann.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-stone-400 leading-relaxed">
                  {ann.content}
                </p>
                <p className="text-xs text-slate-500 pt-1">Oleh {ann.authorName}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Institutional Contact & Footer */}
      <footer id="kontak" className="mt-auto border-t border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <MadrasahLogo logoUrl={settings?.logoUrl} size="sm" />
                <span className="font-display font-bold text-slate-900 dark:text-stone-100">
                  {settings?.schoolName || 'MA Mafatihul Huda Cipari, Cilacap'}
                </span>
              </div>
              <p className="text-xs italic text-amber-800 dark:text-amber-400">
                “{settings?.slogan || 'Belajar Interaktif, Berprestasi, Berkarakter Islami.'}”
              </p>
            </div>

            <div className="space-y-1 text-xs text-slate-600 dark:text-stone-400">
              <p className="font-semibold text-slate-900 dark:text-stone-200">Alamat Madrasah</p>
              <p>{settings?.address || 'Jl. Raya Cipari No. 45, Kec. Cipari, Kab. Cilacap, Jawa Tengah 53262'}</p>
              <p>Telp: {settings?.contactPhone || '(0280) 6261-104'} · {settings?.contactEmail || 'info@mamafatihulhudacipari.sch.id'}</p>
            </div>

            <div className="space-y-1 text-xs text-slate-600 dark:text-stone-400">
              <p className="font-semibold text-slate-900 dark:text-stone-200">Kepala Madrasah & Pengembang</p>
              <p>{settings?.principalName || 'H. Ahmad Fauzi, M.Pd.I'}</p>
              <p>{settings?.developerInfo || 'Tim Pengembangan Media Digital MA Mafatihul Huda Cipari'}</p>
            </div>
          </div>

          <IslamicDivider />

          <p className="text-center text-xs text-slate-500 dark:text-stone-400">
            {settings?.footerText || '© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.'}
          </p>
        </div>
      </footer>

      {/* Certificate Verification Modal */}
      {verifyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#121F1C] border border-stone-200 dark:border-emerald-800 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-stone-100">
                Verifikasi Keaslian Sertifikat Digital
              </h3>
              <button type="button" onClick={() => setVerifyOpen(false)} aria-label="Tutup verifikasi">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleVerifyCert} className="space-y-3">
              <label htmlFor="verify-code-input" className="block text-xs text-slate-600 dark:text-stone-400">
                Masukkan Kode Verifikasi (tertera di bawah QR Code sertifikat):
              </label>
              <input
                id="verify-code-input"
                type="text"
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="Contoh: A1B2C3D4E5F6"
                className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm font-mono uppercase"
              />
              <button
                type="submit"
                disabled={verifying}
                className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                {verifying ? 'Memeriksa Database...' : 'Verifikasi Sertifikat'}
              </button>
            </form>
            {verifyResult && (
              <div
                className={`p-4 rounded-lg border text-xs space-y-1 ${
                  verifyResult.valid
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-400 text-red-800 dark:text-red-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {verifyResult.valid ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                  <span>{verifyResult.valid ? 'Sertifikat Asli & Terverifikasi' : 'Tidak Valid / Dicabut'}</span>
                </div>
                {verifyResult.certificate ? (
                  <>
                    <p>Nomor: {verifyResult.certificate.certificateNumber}</p>
                    <p>Nama: {verifyResult.certificate.studentName}</p>
                    <p>Materi: {verifyResult.certificate.subjectTitle}</p>
                    <p>Nilai Objektif: {verifyResult.certificate.objectiveScore}/100</p>
                  </>
                ) : (
                  <p>{verifyResult.error}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
