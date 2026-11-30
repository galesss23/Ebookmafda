import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  PenSquare,
  Library,
  School,
  UserCheck,
  Users,
  Database,
  ClipboardCheck,
  BarChart3,
  Award,
  Megaphone,
  Image as ImageIcon,
  FileSpreadsheet,
  Settings,
  HardDrive,
  ScrollText,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  Copy,
  Trash2,
  Eye,
  Sun,
  Moon,
  ArrowLeft,
  Upload,
  GraduationCap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '../lib/api';
import { toCsvString } from '../utils/scoring';
import { getVisibleAdminNavIds, type AdminMenuId } from '../utils/dashboard-stats';
import type {
  AnnouncementItem,
  CertificateRecord,
  ClassItem,
  EbookItem,
  MediaItem,
  QuestionItem,
  QuizItem,
  SubjectItem,
  UserProfile,
  WebsiteSettings,
} from '../types/ebook';
import { MadrasahLogo } from './BrandOrnament';
import { WysiwygEditor } from './WysiwygEditor';
import {
  QuestionBankPanel,
  ResultsAndReportsPanel,
  CertificatesAdminPanel,
  AnnouncementsAdminPanel,
  MediaLibraryPanel,
  WebsiteSettingsPanel,
  BackupRestorePanel,
  downloadTextFile,
} from './AdminSubPanels';

const ADMIN_NAV: Array<{ id: AdminMenuId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ebooks', label: 'Manajemen E-Book', icon: BookOpen },
  { id: 'editor', label: 'Editor E-Book', icon: PenSquare },
  { id: 'subjects', label: 'Mata Pelajaran', icon: Library },
  { id: 'classes', label: 'Manajemen Kelas', icon: School },
  { id: 'teachers', label: 'Data Guru', icon: UserCheck },
  { id: 'students', label: 'Data Siswa', icon: Users },
  { id: 'questions', label: 'Bank Soal', icon: Database },
  { id: 'quizzes', label: 'Kuis dan Evaluasi', icon: ClipboardCheck },
  { id: 'results', label: 'Hasil Pembelajaran', icon: BarChart3 },
  { id: 'certificates', label: 'Sertifikat', icon: Award },
  { id: 'announcements', label: 'Pengumuman', icon: Megaphone },
  { id: 'media', label: 'Media Library', icon: ImageIcon },
  { id: 'reports', label: 'Laporan', icon: FileSpreadsheet },
  { id: 'settings', label: 'Pengaturan Website', icon: Settings },
  { id: 'backup', label: 'Backup dan Restore', icon: HardDrive },
  { id: 'logs', label: 'Log Aktivitas', icon: ScrollText },
];

interface AdminDashboardProps {
  currentUser: UserProfile;
  settings: WebsiteSettings | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackToPortal: () => void;
  onOpenStudentDashboard?: () => void;
  onPreviewEbook: (ebookId: number) => void;
  onBootstrapRefresh: () => void;
  onSettingsUpdated: (updated: WebsiteSettings) => void;
  onLogout: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  settings,
  darkMode,
  onToggleDarkMode,
  onBackToPortal,
  onOpenStudentDashboard,
  onPreviewEbook,
  onBootstrapRefresh,
  onSettingsUpdated,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AdminMenuId>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [editorTargetId, setEditorTargetId] = useState<number | null>(null);

  // Live DB state
  const [dashData, setDashData] = useState<any>(null);
  const [ebooks, setEbooks] = useState<EbookItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [resultsData, setResultsData] = useState<any>(null);
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{ label: string; onConfirm: () => Promise<void> } | null>(null);

  // E-Book create form
  const [newEbookTitle, setNewEbookTitle] = useState('');
  const [newEbookDesc, setNewEbookDesc] = useState('');
  const [newEbookSubject, setNewEbookSubject] = useState('');
  const [newEbookGrade, setNewEbookGrade] = useState('XI');
  const [newEbookSemester, setNewEbookSemester] = useState('Ganjil');
  const [newEbookStatus, setNewEbookStatus] = useState<'draft' | 'published'>('published');

  // Subject create form
  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjCat, setSubjCat] = useState('PAI & Bahasa Arab');
  const [subjTeacher, setSubjTeacher] = useState('');

  // Class create form
  const [clsName, setClsName] = useState('');
  const [clsGrade, setClsGrade] = useState('X');
  const [clsTeacher, setClsTeacher] = useState('');

  // User create form
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uNisn, setUNisn] = useState('');
  const [uClassId, setUClassId] = useState('');
  const [uSearch, setUSearch] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [dash, ebs, subjs, clss, usrs, qzs, qs, res, cts, anns, meds, lgs] = await Promise.all([
        apiFetch('/api/admin/dashboard'),
        apiFetch<EbookItem[]>('/api/admin/ebooks'),
        apiFetch<SubjectItem[]>('/api/admin/subjects'),
        apiFetch<ClassItem[]>('/api/admin/classes'),
        apiFetch<UserProfile[]>('/api/admin/users'),
        apiFetch<QuizItem[]>('/api/admin/quizzes'),
        apiFetch<QuestionItem[]>('/api/admin/questions'),
        apiFetch('/api/admin/results'),
        apiFetch<CertificateRecord[]>('/api/admin/certificates'),
        apiFetch<AnnouncementItem[]>('/api/admin/announcements'),
        apiFetch<MediaItem[]>('/api/admin/media'),
        apiFetch<any[]>('/api/admin/activity-logs'),
      ]);
      setDashData(dash);
      setEbooks(ebs);
      setSubjects(subjs);
      setClasses(clss);
      setUsersList(usrs);
      setQuizzes(qzs);
      setQuestions(qs);
      setResultsData(res);
      setCerts(cts);
      setAnnouncements(anns);
      setMediaList(meds);
      setLogs(lgs);
    } catch (err) {
      console.error('Admin load error:', err);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateEbook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEbookTitle.trim() || !newEbookDesc.trim()) return;
    await apiFetch('/api/admin/ebooks', {
      method: 'POST',
      body: JSON.stringify({
        title: newEbookTitle,
        description: newEbookDesc,
        subjectId: newEbookSubject ? Number(newEbookSubject) : subjects[0]?.id ?? null,
        gradeLevel: newEbookGrade,
        semester: newEbookSemester,
        status: newEbookStatus,
      }),
    });
    setNewEbookTitle('');
    setNewEbookDesc('');
    await loadAll();
    onBootstrapRefresh();
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjCode.trim() || !subjName.trim()) return;
    await apiFetch('/api/admin/subjects', {
      method: 'POST',
      body: JSON.stringify({ code: subjCode, name: subjName, category: subjCat, teacherName: subjTeacher }),
    });
    setSubjCode('');
    setSubjName('');
    setSubjTeacher('');
    await loadAll();
    onBootstrapRefresh();
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim()) return;
    await apiFetch('/api/admin/classes', {
      method: 'POST',
      body: JSON.stringify({ name: clsName, gradeLevel: clsGrade, rombel: clsName, homeroomTeacher: clsTeacher }),
    });
    setClsName('');
    setClsTeacher('');
    await loadAll();
    onBootstrapRefresh();
  };

  const handleCreateUser = async (e: React.FormEvent, roleName: 'guru' | 'siswa') => {
    e.preventDefault();
    if (!uName.trim() || !uEmail.trim()) return;
    await apiFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        fullName: uName,
        email: uEmail,
        roleName,
        nisnOrNip: uNisn,
        classId: uClassId ? Number(uClassId) : null,
      }),
    });
    setUName('');
    setUEmail('');
    setUNisn('');
    await loadAll();
  };

  const handleCsvUserImport = (e: React.ChangeEvent<HTMLInputElement>, defaultRole: 'guru' | 'siswa') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const lines = String(reader.result || '').split(/\r?\n/).filter(Boolean);
      const rows = lines.slice(1).map((line) => {
        const [fullName, email, nisnOrNip] = line.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
        return { fullName, email, nisnOrNip };
      });
      await apiFetch('/api/admin/users/import', {
        method: 'POST',
        body: JSON.stringify({ rows, defaultRole }),
      });
      loadAll();
    };
    reader.readAsText(file);
  };

  const isSuperAdmin = currentUser.roleName === 'super_admin';
  const visibleIds = getVisibleAdminNavIds(currentUser.roleName);
  const visibleNav = ADMIN_NAV.filter((item) => visibleIds.includes(item.id));
  const effectiveTab: AdminMenuId = visibleIds.includes(activeTab) ? activeTab : 'dashboard';
  const activeNavLabel = visibleNav.find((n) => n.id === effectiveTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#F7F6F2] dark:bg-[#0B1412] text-slate-900 dark:text-stone-100">
      {/* Collapsible Emerald-White-Gold Sidebar */}
      <aside
        className={`no-print sticky top-0 h-screen bg-[#064E3B] text-stone-100 border-r border-amber-500/25 flex flex-col transition-all duration-200 shrink-0 ${
          collapsed ? 'w-[70px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-emerald-800/80">
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <MadrasahLogo logoUrl={settings?.logoUrl} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-display font-bold truncate text-white">
                  {isSuperAdmin ? 'CMS Madrasah' : 'Dashboard Guru'}
                </p>
                <p className="text-[10px] text-amber-300 truncate">MA Mafatihul Huda</p>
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

        <nav aria-label={isSuperAdmin ? 'Menu Administrator' : 'Menu Guru'} className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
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
            title="Keluar"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-rose-200 hover:bg-rose-950/50 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navbar */}
        <header className="no-print sticky top-0 z-20 h-16 px-6 bg-white/95 dark:bg-[#121F1C]/95 backdrop-blur-xs border-b border-stone-200 dark:border-emerald-900/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-base sm:text-lg font-display font-bold truncate">{activeNavLabel}</h1>
            <span className="hidden sm:inline text-xs text-slate-400">·</span>
            <span className="hidden sm:inline text-xs text-slate-500 dark:text-stone-400 truncate">
              {currentUser.fullName} ({currentUser.roleName === 'super_admin' ? 'Super Admin' : 'Guru'})
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenStudentDashboard && (
              <button
                type="button"
                onClick={onOpenStudentDashboard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/50 whitespace-nowrap"
              >
                <GraduationCap className="w-3.5 h-3.5" /> Dashboard Siswa
              </button>
            )}
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-emerald-950 whitespace-nowrap"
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
          {/* 1. DASHBOARD OVERVIEW */}
          {effectiveTab === 'dashboard' && dashData && (
            <div className="space-y-6">
              {!isSuperAdmin && (
                <section className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 dark:text-stone-400">
                      Portal Mengajar Guru · {settings?.activeAcademicYear || '2026/2027'} ({settings?.activeSemester || 'Ganjil'})
                    </p>
                    <h2 className="text-lg font-display font-bold">
                      Assalamu&apos;alaikum, {currentUser.fullName}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-stone-400">
                      Kelola materi e-book interaktif, bank soal, penilaian siswa, dan pengumuman kelas dari satu ruang kerja.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('editor')}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      Buka Editor E-Book
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('questions')}
                      className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-emerald-950"
                    >
                      Bank Soal
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('results')}
                      className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-emerald-950"
                    >
                      Nilai Siswa
                    </button>
                  </div>
                </section>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Jumlah Siswa', val: dashData.stats.totalSiswa },
                  { label: 'Jumlah Guru', val: dashData.stats.totalGuru },
                  { label: 'Total E-Book', val: dashData.stats.totalEbook },
                  { label: 'Mata Pelajaran', val: dashData.stats.totalMapel },
                  { label: 'Jumlah Kelas', val: dashData.stats.totalKelas },
                  { label: 'Jumlah Kuis', val: dashData.stats.totalKuis },
                  { label: 'Siswa Tuntas', val: dashData.stats.siswaTuntas },
                  { label: 'Sertifikat Aktif', val: dashData.stats.totalSertifikat },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4"
                  >
                    <p className="text-xs text-slate-500 dark:text-stone-400">{kpi.label}</p>
                    <p className="text-2xl font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300 mt-1">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Grafik Aktivitas Belajar Mingguan</h2>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dashData.activityTrend}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="hari" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="aktivitas"
                          stroke="#047857"
                          strokeWidth={2.5}
                          fill="#10B981"
                          fillOpacity={0.22}
                          dot={{ r: 3.5, fill: '#047857', strokeWidth: 0 }}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Grafik Rata-Rata Nilai per Mata Pelajaran</h2>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dashData.avgScoreBySubject}>
                        <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                        <XAxis dataKey="subject" tick={{ fontSize: 11 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="rataRata" fill="#B58931" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3">
                <h2 className="text-sm font-semibold">Aktivitas Pengguna Terbaru</h2>
                <div className="divide-y divide-stone-200 dark:divide-emerald-900/40 text-xs">
                  {(dashData.recentLogs || []).slice(0, 6).map((l: any) => (
                    <div key={l.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <span className="font-semibold">{l.userName}</span> · {l.details || l.action}
                      </div>
                      <span className="font-mono text-slate-400 shrink-0">
                        {new Date(l.createdAt).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. MANAJEMEN E-BOOK */}
          {effectiveTab === 'ebooks' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateEbook}
                className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3"
              >
                <h2 className="text-base font-semibold">Tambah E-Book Pembelajaran Baru</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newEbookTitle}
                    onChange={(e) => setNewEbookTitle(e.target.value)}
                    placeholder="Judul E-Book Pembelajaran"
                    className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select value={newEbookSubject} onChange={(e) => setNewEbookSubject(e.target.value)} className="px-2.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                      <option value="">Mapel</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                    <select value={newEbookGrade} onChange={(e) => setNewEbookGrade(e.target.value)} className="px-2.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                      <option value="X">Kelas X</option>
                      <option value="XI">Kelas XI</option>
                      <option value="XII">Kelas XII</option>
                    </select>
                    <select value={newEbookSemester} onChange={(e) => setNewEbookSemester(e.target.value)} className="px-2.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                      <option value="Ganjil">Ganjil</option>
                      <option value="Genap">Genap</option>
                    </select>
                  </div>
                </div>
                <textarea
                  rows={2}
                  required
                  value={newEbookDesc}
                  onChange={(e) => setNewEbookDesc(e.target.value)}
                  placeholder="Deskripsi ringkas materi e-book..."
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <select value={newEbookStatus} onChange={(e) => setNewEbookStatus(e.target.value as any)} className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                    <option value="published">Langsung Publikasikan</option>
                    <option value="draft">Simpan sebagai Draft</option>
                  </select>
                  <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold">
                    <Plus className="w-4 h-4" /> Buat E-Book
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-stone-50 dark:bg-[#0B1412] border-b border-stone-200 dark:border-emerald-900/50">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Judul E-Book</th>
                      <th className="px-4 py-3 font-semibold">Kelas / Sem</th>
                      <th className="px-4 py-3 font-semibold">Penyusun</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 dark:divide-emerald-900/40">
                    {ebooks.map((eb) => (
                      <tr key={eb.id}>
                        <td className="px-4 py-3 font-semibold">{eb.title}</td>
                        <td className="px-4 py-3">Kelas {eb.gradeLevel} · {eb.semester}</td>
                        <td className="px-4 py-3 text-slate-500">{eb.authorName}</td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Ubah status ${eb.title}`}
                            value={eb.status}
                            onChange={async (e) => {
                              await apiFetch(`/api/admin/ebooks/${eb.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ status: e.target.value }),
                              });
                              await loadAll();
                              onBootstrapRefresh();
                            }}
                            className="px-2 py-1 rounded border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
                          >
                            <option value="published">Terbit</option>
                            <option value="draft">Draft</option>
                            <option value="archived">Arsip</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => { setEditorTargetId(eb.id); setActiveTab('editor'); }}
                              className="px-2.5 py-1 rounded bg-emerald-700 text-white font-medium"
                            >
                              Editor
                            </button>
                            <button
                              type="button"
                              onClick={() => onPreviewEbook(eb.id)}
                              aria-label={`Preview ${eb.title}`}
                              className="p-1.5 rounded border border-stone-300 dark:border-emerald-800"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/ebooks/${eb.id}/duplicate`, { method: 'POST' });
                                loadAll();
                              }}
                              aria-label={`Duplikat ${eb.title}`}
                              className="p-1.5 rounded border border-stone-300 dark:border-emerald-800"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  label: `Hapus e-book "${eb.title}" beserta seluruh bab dan halamannya?`,
                                  onConfirm: async () => {
                                    await apiFetch(`/api/admin/ebooks/${eb.id}`, { method: 'DELETE' });
                                    await loadAll();
                                    onBootstrapRefresh();
                                  },
                                })
                              }
                              aria-label={`Hapus ${eb.title}`}
                              className="p-1.5 rounded text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. EDITOR E-BOOK WYSIWYG */}
          {effectiveTab === 'editor' && (
            <WysiwygEditor
              ebooks={ebooks}
              initialEbookId={editorTargetId}
              mediaList={mediaList}
              onRefreshParent={() => { loadAll(); onBootstrapRefresh(); }}
            />
          )}

          {/* 4. MATA PELAJARAN */}
          {effectiveTab === 'subjects' && (
            <div className="space-y-5">
              <form onSubmit={handleCreateSubject} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 grid grid-cols-1 md:grid-cols-5 gap-3">
                <input type="text" required value={subjCode} onChange={(e) => setSubjCode(e.target.value)} placeholder="Kode (mis. KIM-MA)" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                <input type="text" required value={subjName} onChange={(e) => setSubjName(e.target.value)} placeholder="Nama Mata Pelajaran" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                <select value={subjCat} onChange={(e) => setSubjCat(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                  <option value="PAI & Bahasa Arab">PAI & Bahasa Arab</option>
                  <option value="MIPA">MIPA</option>
                  <option value="IPS & Bahasa">IPS & Bahasa</option>
                  <option value="Umum">Umum</option>
                </select>
                <input type="text" value={subjTeacher} onChange={(e) => setSubjTeacher(e.target.value)} placeholder="Guru Pengampu" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold">+ Tambah Mapel</button>
              </form>

              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] divide-y divide-stone-200 dark:divide-emerald-900/40">
                {subjects.map((s) => (
                  <div key={s.id} className="p-4 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-sm">{s.name} <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">({s.code})</span></p>
                      <p className="text-slate-500">{s.category} · {s.teacherName || 'Belum ditugaskan'} · {s.curriculum}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => { await apiFetch(`/api/admin/subjects/${s.id}`, { method: 'DELETE' }); await loadAll(); onBootstrapRefresh(); }}
                      aria-label={`Hapus mapel ${s.name}`}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. MANAJEMEN KELAS */}
          {effectiveTab === 'classes' && (
            <div className="space-y-5">
              <form onSubmit={handleCreateClass} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
                <input type="text" required value={clsName} onChange={(e) => setClsName(e.target.value)} placeholder="Nama Kelas (mis. XI IPA 2)" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                <select value={clsGrade} onChange={(e) => setClsGrade(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                  <option value="X">Jenjang Kelas X</option>
                  <option value="XI">Jenjang Kelas XI</option>
                  <option value="XII">Jenjang Kelas XII</option>
                </select>
                <input type="text" value={clsTeacher} onChange={(e) => setClsTeacher(e.target.value)} placeholder="Wali Kelas" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold">+ Tambah Kelas</button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {classes.map((c) => (
                  <div key={c.id} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 flex items-start justify-between">
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-semibold">{c.name}</p>
                      <p className="text-slate-500">Jenjang {c.gradeLevel} · {c.semester} {c.academicYear}</p>
                      <p className="text-slate-600 dark:text-stone-300">Wali: {c.homeroomTeacher || '-'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => { await apiFetch(`/api/admin/classes/${c.id}`, { method: 'DELETE' }); loadAll(); }}
                      aria-label={`Hapus kelas ${c.name}`}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6 & 7. DATA GURU & DATA SISWA */}
          {(effectiveTab === 'teachers' || effectiveTab === 'students') && (() => {
            const roleKey = effectiveTab === 'teachers' ? 'guru' : 'siswa';
            const filtered = usersList.filter(
              (u) =>
                u.roleName === roleKey &&
                (!uSearch.trim() ||
                  u.fullName.toLowerCase().includes(uSearch.toLowerCase()) ||
                  u.email.toLowerCase().includes(uSearch.toLowerCase()))
            );
            return (
              <div className="space-y-5">
                {currentUser.roleName === 'super_admin' && (
                  <p className="text-xs text-slate-600 dark:text-stone-400">
                    {roleKey === 'guru'
                      ? 'Untuk mengaktifkan akun Google baru sebagai Guru, minta guru masuk sekali lewat Portal Login lalu ubah perannya di tab Data Siswa menjadi Guru.'
                      : 'Daftar siswa yang masuk lewat Google Sign-In muncul otomatis di sini. Super Admin dapat mempromosikan akun ke Guru atau Super Admin langsung dari kolom Aksi.'}
                  </p>
                )}
                {currentUser.roleName === 'super_admin' && (
                  <form
                    onSubmit={(e) => handleCreateUser(e, roleKey)}
                    className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 grid grid-cols-1 md:grid-cols-5 gap-2.5"
                  >
                    <input type="text" required value={uName} onChange={(e) => setUName(e.target.value)} placeholder={`Nama ${roleKey === 'guru' ? 'Guru' : 'Siswa'}`} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                    <input type="email" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="Email Google" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                    <input type="text" value={uNisn} onChange={(e) => setUNisn(e.target.value)} placeholder={roleKey === 'guru' ? 'NIP' : 'NISN'} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
                    {roleKey === 'siswa' ? (
                      <select value={uClassId} onChange={(e) => setUClassId(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
                        <option value="">Kelas</option>
                        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    ) : <div />}
                    <button type="submit" className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
                      + Tambah {roleKey === 'guru' ? 'Guru' : 'Siswa'}
                    </button>
                  </form>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="search"
                    value={uSearch}
                    onChange={(e) => setUSearch(e.target.value)}
                    placeholder={`Cari ${roleKey}...`}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs w-64"
                  />
                  <div className="flex items-center gap-2">
                    {currentUser.roleName === 'super_admin' && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" /> Impor CSV
                        <input type="file" accept=".csv" onChange={(e) => handleCsvUserImport(e, roleKey)} className="hidden" />
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const csv = toCsvString(
                          ['Nama', 'Email', 'Peran', 'NISN/NIP', 'Status'],
                          filtered.map((u) => [u.fullName, u.email, u.roleName, u.nisnOrNip, u.isActive ? 'Aktif' : 'Nonaktif'])
                        );
                        downloadTextFile(`data-${roleKey}-ma-mafatihul-huda.csv`, csv);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" /> Ekspor CSV
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-stone-50 dark:bg-[#0B1412] border-b border-stone-200 dark:border-emerald-900/50">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Nama Lengkap</th>
                        <th className="px-4 py-3 font-semibold">Email</th>
                        <th className="px-4 py-3 font-semibold">{roleKey === 'guru' ? 'NIP' : 'NISN / Kelas'}</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        {currentUser.roleName === 'super_admin' && <th className="px-4 py-3 font-semibold text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 dark:divide-emerald-900/40">
                      {filtered.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-medium">{u.fullName}</td>
                          <td className="px-4 py-3 text-slate-500">{u.email}</td>
                          <td className="px-4 py-3 font-mono">
                            {u.nisnOrNip || '-'} {u.classId ? `· ${classes.find((c) => c.id === u.classId)?.name || ''}` : ''}
                          </td>
                          <td className="px-4 py-3">
                            <span className={u.isActive ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-red-600 font-semibold'}>
                              {u.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          {currentUser.roleName === 'super_admin' && (
                            <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                              <select
                                aria-label={`Ubah peran ${u.fullName}`}
                                value={u.roleName}
                                onChange={async (e) => {
                                  await apiFetch(`/api/admin/users/${u.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ roleName: e.target.value }),
                                  });
                                  loadAll();
                                }}
                                className="px-2 py-1 rounded border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
                              >
                                <option value="siswa">Siswa</option>
                                <option value="guru">Guru</option>
                                <option value="super_admin">Super Admin</option>
                              </select>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/users/${u.id}`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ isActive: !u.isActive }),
                                  });
                                  loadAll();
                                }}
                                className="px-2.5 py-1 rounded border border-stone-300 dark:border-emerald-800"
                              >
                                {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* 8. BANK SOAL */}
          {effectiveTab === 'questions' && (
            <QuestionBankPanel
              ebooks={ebooks}
              subjects={subjects}
              quizzes={quizzes}
              questions={questions}
              onRefresh={loadAll}
            />
          )}

          {/* 9. KUIS & EVALUASI */}
          {effectiveTab === 'quizzes' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] divide-y divide-stone-200 dark:divide-emerald-900/40">
              {quizzes.map((qz) => (
                <div key={qz.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="text-sm font-semibold">{qz.title}</p>
                    <p className="text-slate-500">Durasi {qz.durationMinutes} mnt · Batas {qz.maxAttempts}x · KKM {qz.passingScore}%</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5">
                      <span>KKM:</span>
                      <input
                        type="number"
                        defaultValue={qz.passingScore}
                        onBlur={async (e) => {
                          await apiFetch(`/api/admin/quizzes/${qz.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ passingScore: Number(e.target.value) }),
                          });
                          loadAll();
                        }}
                        className="w-16 px-2 py-1 rounded border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] font-mono"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={qz.shuffleQuestions}
                        onChange={async (e) => {
                          await apiFetch(`/api/admin/quizzes/${qz.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ shuffleQuestions: e.target.checked }),
                          });
                          loadAll();
                        }}
                      />
                      <span>Acak Soal</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 10 & 14. HASIL PEMBELAJARAN & LAPORAN */}
          {(effectiveTab === 'results' || effectiveTab === 'reports') && (
            <ResultsAndReportsPanel resultsData={resultsData} ebooks={ebooks} classes={classes} />
          )}

          {/* 11. SERTIFIKAT */}
          {effectiveTab === 'certificates' && (
            <CertificatesAdminPanel certs={certs} onRefresh={loadAll} />
          )}

          {/* 12. PENGUMUMAN */}
          {effectiveTab === 'announcements' && (
            <AnnouncementsAdminPanel
              announcements={announcements}
              onRefresh={() => { loadAll(); onBootstrapRefresh(); }}
            />
          )}

          {/* 13. MEDIA LIBRARY */}
          {effectiveTab === 'media' && (
            <MediaLibraryPanel mediaList={mediaList} onRefresh={loadAll} />
          )}

          {/* 15. PENGATURAN WEBSITE */}
          {effectiveTab === 'settings' && (
            <WebsiteSettingsPanel
              settings={settings}
              currentUser={currentUser}
              onSaved={(updatedSettings) => {
                onSettingsUpdated(updatedSettings);
                loadAll();
              }}
            />
          )}

          {/* 16. BACKUP & RESTORE */}
          {effectiveTab === 'backup' && (
            <BackupRestorePanel currentUser={currentUser} onRestored={() => { loadAll(); onBootstrapRefresh(); }} />
          )}

          {/* 17. LOG AKTIVITAS */}
          {effectiveTab === 'logs' && (
            <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] divide-y divide-stone-200 dark:divide-emerald-900/40 text-xs">
              {logs.map((l) => (
                <div key={l.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">{l.action}</span>
                    {' · '}
                    <strong>{l.userName}</strong> ({l.userRole}) — {l.details}
                  </div>
                  <span className="font-mono text-slate-400">{new Date(l.createdAt).toLocaleString('id-ID')}</span>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Confirmation Dialog before Destructive Delete */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#121F1C] border border-stone-200 dark:border-emerald-800 p-6 space-y-4">
            <h3 className="text-base font-semibold">Konfirmasi Penghapusan</h3>
            <p className="text-xs text-slate-600 dark:text-stone-300 leading-relaxed">{confirmDelete.label}</p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="px-4 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold">
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDelete.onConfirm();
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
