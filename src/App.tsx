import React, { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { apiFetch, setAuthToken } from './lib/api';
import { clearUserCache } from './lib/firestore-service';
import { getPostLoginView } from './utils/dashboard-stats';
import type {
  AnnouncementItem,
  ClassItem,
  EbookItem,
  SubjectItem,
  UserProfile,
  WebsiteSettings,
} from './types/ebook';
import { LibraryPortal } from './components/LibraryPortal';
import { EbookReader } from './components/EbookReader';
import { AdminDashboard } from './components/AdminDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { AuthModal, type LoginPortalRole } from './components/AuthModal';
import { MadrasahLogo } from './components/BrandOrnament';

type AppView = 'library' | 'reader' | 'admin' | 'student';

export default function App() {
  const [view, setView] = useState<AppView>('library');
  const [selectedEbookId, setSelectedEbookId] = useState<number | null>(null);

  const [settings, setSettings] = useState<WebsiteSettings | null>(null);
  const [ebooks, setEbooks] = useState<EbookItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState('');

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialRole, setAuthInitialRole] = useState<LoginPortalRole>('siswa');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mh_theme_mode') === 'dark';
    } catch {
      return false;
    }
  });

  // Sync dark class cleanly to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('mh_theme_mode', darkMode ? 'dark' : 'light');
    } catch {}
  }, [darkMode]);

  const loadBootstrap = useCallback(async () => {
    try {
      const [boot, authStatus] = await Promise.all([
        apiFetch<{
          settings: WebsiteSettings | null;
          subjects: SubjectItem[];
          classes: ClassItem[];
          announcements: AnnouncementItem[];
          ebooks: EbookItem[];
        }>('/api/public/bootstrap'),
        apiFetch<{
          user: UserProfile | null;
        }>('/api/auth/status'),
      ]);
      setSettings(boot.settings);
      setSubjects(boot.subjects);
      setClasses(boot.classes || []);
      setAnnouncements(boot.announcements);
      setEbooks(boot.ebooks);
      setCurrentUser(authStatus.user ?? null);
      setBootError('');
    } catch (err: any) {
      setBootError(err?.message || 'Gagal terhubung ke server pembelajaran.');
    } finally {
      setBootLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Sync browser tab favicon with custom website logo when configured or reset
  useEffect(() => {
    const customIcon = settings?.logoUrl?.trim();
    const existingLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!customIcon) {
      if (existingLink) existingLink.remove();
      return;
    }
    const link = existingLink || document.createElement('link');
    link.rel = 'icon';
    link.href = customIcon;
    if (!existingLink) document.head.appendChild(link);
  }, [settings?.logoUrl]);

  // Listen to Firebase Auth state for Google Sign-In users
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          setAuthToken(idToken);
          const res = await apiFetch<{ user: UserProfile }>('/api/auth/me');
          setCurrentUser(res.user);
          await loadBootstrap();
        } catch {
          // Ignore transient Firebase token error
        }
      } else {
        clearUserCache();
        setAuthToken(null);
        setCurrentUser(null);
      }
    });
    return () => unsub();
  }, [loadBootstrap]);

  const handleOpenAuth = (initialRole: LoginPortalRole = 'siswa') => {
    setAuthInitialRole(initialRole);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (user: UserProfile, preferredView?: 'student' | 'admin') => {
    setCurrentUser(user);
    loadBootstrap();
    setView(preferredView ?? getPostLoginView(user.roleName));
  };

  const handleLogout = async () => {
    clearUserCache();
    setAuthToken(null);
    setCurrentUser(null);
    setView('library');
    try {
      await signOut(auth);
    } catch {}
    loadBootstrap();
  };

  if (bootLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5] dark:bg-[#0B1412]">
        <div className="text-center space-y-3">
          <MadrasahLogo logoUrl={settings?.logoUrl} size="lg" className="mx-auto animate-pulse" />
          <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
            Menyiapkan Perpustakaan Digital MA Mafatihul Huda Cipari...
          </p>
        </div>
      </div>
    );
  }

  if (bootError && ebooks.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FAF9F5] dark:bg-[#0B1412]">
        <div className="max-w-md text-center space-y-4">
          <MadrasahLogo logoUrl={settings?.logoUrl} size="md" className="mx-auto" />
          <h1 className="text-lg font-display font-bold">Koneksi Basis Data Belum Siap</h1>
          <p className="text-xs text-slate-600 dark:text-stone-400">{bootError}</p>
          <button
            type="button"
            onClick={() => { setBootLoading(true); loadBootstrap(); }}
            className="px-5 py-2.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
          >
            Muat Ulang Halaman
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {view === 'library' && (
        <LibraryPortal
          settings={settings}
          ebooks={ebooks}
          subjects={subjects}
          announcements={announcements}
          currentUser={currentUser}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onOpenEbook={(id) => {
            setSelectedEbookId(id);
            setView('reader');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenAuth={handleOpenAuth}
          onOpenAdmin={() => setView('admin')}
          onOpenStudentDashboard={() => setView('student')}
          onLogout={handleLogout}
        />
      )}

      {view === 'reader' && selectedEbookId !== null && (
        <EbookReader
          ebookId={selectedEbookId}
          settings={settings}
          currentUser={currentUser}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onBackToLibrary={() => {
            setView('library');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {view === 'student' && currentUser && (
        <StudentDashboard
          currentUser={currentUser}
          settings={settings}
          ebooks={ebooks}
          subjects={subjects}
          classes={classes}
          announcements={announcements}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onBackToPortal={() => setView('library')}
          onOpenAdmin={() => setView('admin')}
          onOpenEbook={(id) => {
            setSelectedEbookId(id);
            setView('reader');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onProfileUpdated={(updated) => setCurrentUser(updated)}
          onLogout={handleLogout}
        />
      )}

      {view === 'admin' && currentUser && (currentUser.roleName === 'super_admin' || currentUser.roleName === 'guru') && (
        <AdminDashboard
          currentUser={currentUser}
          settings={settings}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onBackToPortal={() => setView('library')}
          onOpenStudentDashboard={() => setView('student')}
          onPreviewEbook={(id) => {
            setSelectedEbookId(id);
            setView('reader');
          }}
          onBootstrapRefresh={loadBootstrap}
          onSettingsUpdated={(updated) => setSettings(updated)}
          onLogout={handleLogout}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialRole={authInitialRole}
        classes={classes}
        onClose={() => setAuthModalOpen(false)}
        logoUrl={settings?.logoUrl}
        onAuthSuccess={handleAuthSuccess}
      />
    </>
  );
}
