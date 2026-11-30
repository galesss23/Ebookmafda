import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, AlertCircle, GraduationCap, BookOpenCheck, Info, UserRound } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, setAuthToken } from '../lib/api';
import { setPendingStudentIdentity } from '../lib/firestore-service';
import { parseStudentLoginIdentity } from '../utils/dashboard-stats';
import type { ClassItem, UserProfile } from '../types/ebook';
import { MadrasahLogo } from './BrandOrnament';

export type LoginPortalRole = 'siswa' | 'guru';

interface AuthModalProps {
  open: boolean;
  initialRole?: LoginPortalRole;
  classes?: ClassItem[];
  onClose: () => void;
  logoUrl?: string;
  onAuthSuccess: (user: UserProfile, preferredView?: 'student' | 'admin') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialRole = 'siswa',
  classes = [],
  onClose,
  logoUrl,
  onAuthSuccess,
}) => {
  const [selectedPortal, setSelectedPortal] = useState<LoginPortalRole>(initialRole);
  const [studentIdentifier, setStudentIdentifier] = useState('');
  const [studentClassId, setStudentClassId] = useState('');
  const [error, setError] = useState('');
  const [roleNoticeUser, setRoleNoticeUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedPortal(initialRole);
      setError('');
      setRoleNoticeUser(null);
    }
  }, [open, initialRole]);

  if (!open) return null;

  const trimmedIdentifier = studentIdentifier.trim();
  const isDigitsOnly = trimmedIdentifier.length > 0 && /^\d+$/.test(trimmedIdentifier);

  const handleGoogleSignIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setRoleNoticeUser(null);

    if (selectedPortal === 'siswa') {
      const parsed = parseStudentLoginIdentity(studentIdentifier, studentClassId);
      if (parsed.valid === false) {
        setError(parsed.error);
        return;
      }
      setPendingStudentIdentity({
        fullName: parsed.fullName,
        nisnOrNip: parsed.nisnOrNip,
        classId: parsed.classId,
      });
    } else {
      setPendingStudentIdentity(null);
    }

    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      setAuthToken(idToken);
      const me = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      const user = me.user;

      if (selectedPortal === 'guru' && user.roleName === 'siswa') {
        setRoleNoticeUser(user);
        return;
      }

      const targetView = selectedPortal === 'siswa' ? 'student' : (user.roleName === 'siswa' ? 'student' : 'admin');

      onAuthSuccess(user, targetView);
      onClose();
    } catch (err: any) {
      setPendingStudentIdentity(null);
      let msg = err?.message || 'Gagal masuk menggunakan akun Google.';
      try {
        const parsedErr = JSON.parse(msg);
        if (parsedErr && typeof parsedErr.error === 'string') {
          msg = parsedErr.error;
        }
      } catch {}
      if (msg.includes('popup-closed-by-user')) {
        setError('Jendela verifikasi Google ditutup sebelum proses masuk selesai.');
      } else if (msg.includes('Missing or insufficient permissions')) {
        setError('Izin akses database belum aktif untuk akun ini. Silakan coba masuk kembali.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md bg-white dark:bg-[#121F1C] border border-stone-200 dark:border-emerald-900/60 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-emerald-900/50">
          <div className="flex items-center gap-3">
            <MadrasahLogo logoUrl={logoUrl} size="sm" />
            <div>
              <h2 id="auth-modal-title" className="text-base font-semibold text-slate-900 dark:text-stone-100">
                Portal Login Madrasah
              </h2>
              <p className="text-xs text-slate-500 dark:text-stone-400">
                MA Mafatihul Huda Cipari, Cilacap
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela masuk"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-stone-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-emerald-950/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Role Segmented Tabs */}
          <div
            role="tablist"
            aria-label="Pilih Portal Masuk"
            className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-100 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedPortal === 'siswa'}
              onClick={() => {
                setSelectedPortal('siswa');
                setError('');
                setRoleNoticeUser(null);
              }}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedPortal === 'siswa'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Portal Siswa</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={selectedPortal === 'guru'}
              onClick={() => {
                setSelectedPortal('guru');
                setError('');
                setRoleNoticeUser(null);
              }}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                selectedPortal === 'guru'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookOpenCheck className="w-4 h-4 shrink-0" />
              <span>Portal Guru &amp; Admin</span>
            </button>
          </div>

          {selectedPortal === 'siswa' ? (
            <form onSubmit={handleGoogleSignIn} noValidate className="space-y-4">
              <div className="p-3.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <GraduationCap className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Masuk Siswa (NISN atau Nama Siswa)</span>
                </div>
                <p className="leading-relaxed">
                  Masukkan NISN atau Nama Lengkap Siswa agar progres belajar, nilai evaluasi, refleksi, dan sertifikat Anda tercatat dan dapat dipantau guru.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="student-login-identifier"
                  className="block text-xs font-semibold text-slate-700 dark:text-stone-200"
                >
                  NISN atau Nama Lengkap Siswa
                </label>
                <div className="relative">
                  <UserRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="student-login-identifier"
                    type="text"
                    required
                    value={studentIdentifier}
                    onChange={(ev) => {
                      setStudentIdentifier(ev.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Contoh: 0081234567 atau Siti Aisyah"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs sm:text-sm text-slate-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                {trimmedIdentifier && (
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    {isDigitsOnly
                      ? `Terdeteksi sebagai NISN: ${trimmedIdentifier}`
                      : `Terdeteksi sebagai Nama Siswa: ${trimmedIdentifier}`}
                  </p>
                )}
              </div>

              {classes.length > 0 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="student-login-class"
                    className="block text-xs font-semibold text-slate-700 dark:text-stone-200"
                  >
                    Kelas (Opsional)
                  </label>
                  <select
                    id="student-login-class"
                    value={studentClassId}
                    onChange={(ev) => setStudentClassId(ev.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs sm:text-sm text-slate-900 dark:text-stone-100"
                  >
                    <option value="">-- Pilih Kelas --</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-sm font-semibold text-white transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>{loading ? 'Memverifikasi Akun...' : 'Masuk & Verifikasi Siswa'}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-950 dark:text-amber-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span>Masuk ke Dashboard Guru &amp; CMS Admin</span>
                </div>
                <p className="leading-relaxed">
                  Kelola modul e-book WYSIWYG, bank soal, penilaian siswa, dan pengumuman madrasah menggunakan akun Google Guru atau Super Admin yang telah terdaftar.
                </p>
              </div>

              {error && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {roleNoticeUser && (
                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-300 dark:border-emerald-800 text-xs space-y-3">
                  <div className="flex items-start gap-2 text-slate-800 dark:text-stone-200">
                    <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold">Akun ({roleNoticeUser.email}) Terdaftar sebagai Siswa</p>
                      <p className="text-slate-600 dark:text-stone-400 leading-relaxed">
                        Untuk membuka Dashboard Guru, minta Super Admin mengubah peran akun ini menjadi Guru pada menu Data Siswa. Anda tetap dapat membuka Dashboard Siswa sekarang.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAuthSuccess(roleNoticeUser, 'student');
                      onClose();
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                  >
                    Lanjut ke Dashboard Siswa
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => handleGoogleSignIn()}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] hover:bg-stone-50 dark:hover:bg-emerald-950/60 text-sm font-semibold text-slate-800 dark:text-stone-100 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                <span>{loading ? 'Menghubungkan ke Google...' : 'Masuk Guru / Admin dengan Google'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
