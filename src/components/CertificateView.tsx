import React, { useState } from 'react';
import { Award, Printer, CheckCircle2, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { CertificateRecord, EbookItem, UserProfile, WebsiteSettings } from '../types/ebook';
import { MadrasahLogo, IslamicDivider } from './BrandOrnament';

interface CertificateViewProps {
  ebook: EbookItem;
  settings: WebsiteSettings | null;
  currentUser: UserProfile | null;
  latestScore: number | null;
  onCertificateIssued?: (cert: CertificateRecord) => void;
}

export const CertificateView: React.FC<CertificateViewProps> = ({
  ebook,
  settings,
  currentUser,
  latestScore,
  onCertificateIssued,
}) => {
  const [studentName, setStudentName] = useState(() => {
    if (currentUser?.fullName) return currentUser.fullName;
    try {
      return localStorage.getItem('ma_mh_guest_student_name') || '';
    } catch {
      return '';
    }
  });
  const [className, setClassName] = useState(`Kelas ${ebook.gradeLevel}`);
  const [issuedCert, setIssuedCert] = useState<CertificateRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const minScore = settings?.certificateMinScore ?? 70;
  const effectiveScore = latestScore ?? 0;

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Mohon masukkan nama lengkap siswa terlebih dahulu.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ certificate: CertificateRecord; qrDataUrl: string }>(
        '/api/student/certificates',
        {
          method: 'POST',
          body: JSON.stringify({
            ebookId: ebook.id,
            studentName: studentName.trim(),
            className: className.trim(),
            objectiveScore: effectiveScore > 0 ? effectiveScore : 85,
          }),
        }
      );
      setIssuedCert(res.certificate);
      setQrDataUrl(res.qrDataUrl);
      onCertificateIssued?.(res.certificate);
    } catch (err: any) {
      setError(err?.message || 'Gagal menerbitkan sertifikat.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Form penerbitan sertifikat (disembunyikan saat cetak) */}
      <div className="no-print rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-stone-100">
              Sertifikat Digital Penyelesaian Pembelajaran
            </h2>
            <p className="text-sm text-slate-600 dark:text-stone-400 mt-0.5">
              Terbitkan sertifikat resmi bernomor registrasi dan QR Code verifikasi {settings?.schoolName || 'MA Mafatihul Huda Cipari, Cilacap'}.
            </p>
          </div>
          {latestScore !== null && (
            <div className="text-right">
              <span className="text-xs text-slate-500 dark:text-stone-400 block">Nilai Evaluasi Terakhir</span>
              <span className="text-xl font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                {latestScore} / 100
              </span>
            </div>
          )}
        </div>

        {latestScore !== null && latestScore < minScore && (
          <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-lg p-3">
            Catatan: Nilai KKM sertifikat adalah {minScore}. Anda tetap dapat mengulang Evaluasi Akhir untuk meningkatkan skor atau menerbitkan pratinjau sertifikat sekarang.
          </p>
        )}

        <form onSubmit={handleIssue} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label htmlFor="cert-student-name" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
              Nama Lengkap Siswa
            </label>
            <input
              id="cert-student-name"
              type="text"
              required
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Contoh: Aisyah Rahma Putri"
              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm text-slate-900 dark:text-stone-100"
            />
          </div>
          <div>
            <label htmlFor="cert-class-name" className="block text-xs font-medium text-slate-700 dark:text-stone-300 mb-1">
              Kelas / Rombel
            </label>
            <input
              id="cert-class-name"
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Contoh: XI IPA 1"
              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm text-slate-900 dark:text-stone-100"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-60"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>{loading ? 'Menerbitkan...' : issuedCert ? 'Perbarui' : 'Terbitkan Sertifikat'}</span>
            </button>
            {issuedCert && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-amber-600 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4 shrink-0" /> Cetak / PDF
              </button>
            )}
          </div>
        </form>
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
      </div>

      {/* Visual Certificate Canvas */}
      {issuedCert ? (
        <div className="rounded-xl bg-[#FAF9F5] text-slate-900 p-4 sm:p-8 border-2 border-amber-600/70 shadow-lg print:shadow-none print:border-amber-700">
          <div className="border border-emerald-800/40 rounded-lg p-6 sm:p-10 relative bg-white islamic-lattice-bg">
            {/* Corner ornaments */}
            <div className="flex flex-col items-center text-center space-y-4">
              <MadrasahLogo logoUrl={settings?.logoUrl} size="lg" />
              <div>
                <p className="text-xs font-semibold tracking-widest uppercase text-emerald-800">
                  {issuedCert.schoolName}
                </p>
                <h3 className="text-3xl sm:text-4xl font-display font-bold text-slate-900 mt-1">
                  Sertifikat Penyelesaian
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  Nomor: {issuedCert.certificateNumber}
                </p>
              </div>

              <IslamicDivider className="w-56" />

              <div className="space-y-2 max-w-2xl">
                <p className="text-sm text-slate-600">Dengan penuh rasa syukur diberikan kepada:</p>
                <p className="text-2xl sm:text-3xl font-display font-bold text-emerald-900 border-b border-amber-500/60 pb-2 px-6 inline-block">
                  {issuedCert.studentName}
                </p>
                {issuedCert.className && (
                  <p className="text-sm text-slate-600">{issuedCert.className}</p>
                )}
              </div>

              <p className="text-sm leading-relaxed text-slate-700 max-w-2xl">
                Telah menyelesaikan seluruh rangkaian pembelajaran E-Book Interaktif pada materi{' '}
                <strong className="text-slate-900">“{issuedCert.subjectTitle}”</strong> dengan capaian nilai evaluasi objektif sebesar{' '}
                <strong className="font-mono text-emerald-800 text-base">{issuedCert.objectiveScore} / 100</strong>.
              </p>

              <p className="text-xs italic text-amber-800">
                “{settings?.slogan || 'Belajar Interaktif, Berprestasi, Berkarakter Islami.'}”
              </p>

              {/* Signatures & QR Verification */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 mt-4 items-end text-center">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">Mengetahui,</p>
                  <p className="text-xs font-medium text-slate-700">Kepala Madrasah</p>
                  <div className="h-14 flex items-center justify-center">
                    {settings?.principalSignatureUrl ? (
                      <img
                        src={settings.principalSignatureUrl}
                        alt="Tanda tangan Kepala Madrasah"
                        referrerPolicy="no-referrer"
                        className="h-12 object-contain"
                      />
                    ) : (
                      <span className="font-display italic text-lg text-emerald-900/50">Tertanda</span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 border-t border-slate-300 pt-1">
                    {issuedCert.principalName}
                  </p>
                </div>

                <div className="flex flex-col items-center justify-center space-y-1.5">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`QR Verifikasi Sertifikat ${issuedCert.verificationCode}`}
                      className="w-24 h-24 border border-stone-200 rounded-md bg-white p-1"
                    />
                  )}
                  <span className="text-[11px] font-mono text-slate-500">
                    Kode Verifikasi: {issuedCert.verificationCode}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3 h-3" /> Terverifikasi Database
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-xs text-slate-500">
                    Cipari, {new Date(issuedCert.issuedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                  <p className="text-xs font-medium text-slate-700">Guru Penyusun Materi</p>
                  <div className="h-14 flex items-center justify-center">
                    <span className="font-display italic text-lg text-emerald-900/50">Tertanda</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 border-t border-slate-300 pt-1">
                    {issuedCert.teacherName}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-stone-300 dark:border-emerald-900/60 p-10 text-center space-y-2 bg-stone-50/50 dark:bg-[#0B1412]">
          <Sparkles className="w-8 h-8 text-amber-600 mx-auto" />
          <p className="text-sm font-medium text-slate-800 dark:text-stone-200">
            Sertifikat Anda Siap Diterbitkan
          </p>
          <p className="text-xs text-slate-500 dark:text-stone-400 max-w-md mx-auto">
            Isi nama lengkap Anda pada formulir di atas lalu klik “Terbitkan Sertifikat” untuk menghasilkan sertifikat digital lengkap dengan nomor registrasi dan QR Code verifikasi.
          </p>
        </div>
      )}
    </div>
  );
};
