import React, { useState, useEffect } from 'react';
import {
  Plus,
  Trash2,
  Download,
  Upload,
  Printer,
  CheckCircle2,
  XCircle,
  Save,
  Copy,
  FileSpreadsheet,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { toCsvString, sanitizeExternalUrl } from '../utils/scoring';
import { MadrasahLogo } from './BrandOrnament';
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

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// --- BANK SOAL & KUIS PANEL ---
export const QuestionBankPanel: React.FC<{
  ebooks: EbookItem[];
  subjects: SubjectItem[];
  quizzes: QuizItem[];
  questions: QuestionItem[];
  onRefresh: () => void;
}> = ({ ebooks, subjects, quizzes, questions, onRefresh }) => {
  const [ebookId, setEbookId] = useState(String(ebooks[0]?.id || ''));
  const [questionType, setQuestionType] = useState<'pg' | 'benar_salah' | 'isian' | 'uraian' | 'hots'>('pg');
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState('A');
  const [explanation, setExplanation] = useState('');
  const [rubric, setRubric] = useState('');
  const [weight, setWeight] = useState(5);
  const [difficulty, setDifficulty] = useState('sedang');
  const [saving, setSaving] = useState(false);

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setSaving(true);
    try {
      const targetEbook = ebooks.find((eb) => String(eb.id) === ebookId);
      const targetQuiz = quizzes.find((q) => String(q.ebookId) === ebookId);

      let options: any = [];
      let answer: any = correctAnswer;

      if (questionType === 'pg' || questionType === 'hots') {
        options = [
          { key: 'A', text: optA || 'Pilihan A' },
          { key: 'B', text: optB || 'Pilihan B' },
          { key: 'C', text: optC || 'Pilihan C' },
          { key: 'D', text: optD || 'Pilihan D' },
        ];
      } else if (questionType === 'benar_salah') {
        options = [{ key: true, text: 'Benar' }, { key: false, text: 'Salah' }];
        answer = correctAnswer === 'true';
      }

      await apiFetch('/api/admin/questions', {
        method: 'POST',
        body: JSON.stringify({
          quizId: targetQuiz?.id ?? null,
          ebookId: targetEbook?.id ?? null,
          subjectId: targetEbook?.subjectId ?? subjects[0]?.id ?? null,
          questionType,
          prompt,
          options,
          correctAnswer: answer,
          explanation,
          rubric,
          weight,
          difficulty,
        }),
      });
      setPrompt('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setExplanation('');
      setRubric('');
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    await apiFetch(`/api/admin/questions/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateQuestion}
        className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-4"
      >
        <h3 className="text-base font-semibold text-slate-900 dark:text-stone-100">Tambah Butir Soal Baru</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            aria-label="Pilih e-book soal"
            value={ebookId}
            onChange={(e) => setEbookId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          >
            {ebooks.map((eb) => (
              <option key={eb.id} value={eb.id}>{eb.title}</option>
            ))}
          </select>
          <select
            aria-label="Tipe soal"
            value={questionType}
            onChange={(e) => {
              const v = e.target.value as any;
              setQuestionType(v);
              setCorrectAnswer(v === 'benar_salah' ? 'true' : 'A');
            }}
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          >
            <option value="pg">Pilihan Ganda</option>
            <option value="hots">Soal HOTS</option>
            <option value="benar_salah">Benar / Salah</option>
            <option value="isian">Isian Singkat</option>
            <option value="uraian">Uraian (Dengan Rubrik)</option>
          </select>
          <select
            aria-label="Tingkat kesulitan"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          >
            <option value="mudah">Mudah</option>
            <option value="sedang">Sedang</option>
            <option value="sulit">Sulit</option>
            <option value="hots">HOTS</option>
          </select>
          <input
            type="number"
            min={1}
            max={50}
            aria-label="Bobot nilai soal"
            value={weight}
            onChange={(e) => setWeight(Number(e.target.value))}
            placeholder="Bobot poin"
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs font-mono"
          />
        </div>

        <textarea
          rows={2}
          required
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Tulis pertanyaan soal di sini..."
          className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
        />

        {(questionType === 'pg' || questionType === 'hots') && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <input type="text" required value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Opsi A" className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
            <input type="text" required value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Opsi B" className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
            <input type="text" required value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Opsi C" className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
            <input type="text" required value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Opsi D" className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {questionType === 'pg' || questionType === 'hots' ? (
            <select value={correctAnswer} onChange={(e) => setCorrectAnswer(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
              <option value="A">Kunci Jawaban: A</option>
              <option value="B">Kunci Jawaban: B</option>
              <option value="C">Kunci Jawaban: C</option>
              <option value="D">Kunci Jawaban: D</option>
            </select>
          ) : questionType === 'benar_salah' ? (
            <select value={correctAnswer} onChange={(e) => setCorrectAnswer(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
              <option value="true">Kunci: Benar</option>
              <option value="false">Kunci: Salah</option>
            </select>
          ) : (
            <input type="text" value={correctAnswer} onChange={(e) => setCorrectAnswer(e.target.value)} placeholder="Kunci / Pedoman Jawaban" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
          )}

          <input
            type="text"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Pembahasan jawaban untuk siswa"
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          />
        </div>

        {questionType === 'uraian' && (
          <input
            type="text"
            value={rubric}
            onChange={(e) => setRubric(e.target.value)}
            placeholder="Rubrik penilaian (Skor 4, Skor 3, Skor 2, Skor 1)"
            className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          />
        )}

        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold">
          <Plus className="w-4 h-4" /> Simpan ke Bank Soal
        </button>
      </form>

      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 dark:border-emerald-900/50 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Daftar Bank Soal ({questions.length} butir)</h3>
        </div>
        <div className="divide-y divide-stone-200 dark:divide-emerald-900/40 max-h-[460px] overflow-y-auto">
          {questions.map((q) => (
            <div key={q.id} className="p-4 flex items-start justify-between gap-4 text-xs">
              <div className="space-y-1">
                <p className="text-slate-500 dark:text-stone-400">
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 uppercase">{q.questionType}</span>
                  {' · '}Kesulitan: {q.difficulty} · Bobot {q.weight}
                </p>
                <p className="text-sm text-slate-900 dark:text-stone-100">{q.prompt}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(q.id)}
                aria-label={`Hapus soal ${q.id}`}
                className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// --- HASIL PEMBELAJARAN & LAPORAN PANEL ---
export const ResultsAndReportsPanel: React.FC<{
  resultsData: { attempts: any[]; reflections: any[]; progress: any[] } | null;
  ebooks: EbookItem[];
  classes: ClassItem[];
}> = ({ resultsData, ebooks, classes }) => {
  const [classFilter, setClassFilter] = useState('Semua');
  const [ebookFilter, setEbookFilter] = useState('Semua');

  const attempts = (resultsData?.attempts || []).filter((a) => {
    if (classFilter !== 'Semua' && a.className !== classFilter) return false;
    if (ebookFilter !== 'Semua' && String(a.ebookId) !== ebookFilter) return false;
    return true;
  });

  const handleExportCsv = () => {
    const csv = toCsvString(
      ['Nama Siswa', 'Kelas', 'Materi E-Book', 'Skor', 'Nilai (%)', 'Status', 'Tanggal'],
      attempts.map((a) => [
        a.studentName,
        a.className || '-',
        ebooks.find((e) => e.id === a.ebookId)?.title || `E-Book #${a.ebookId}`,
        `${a.score}/${a.maxScore}`,
        `${a.percentage}%`,
        a.passed ? 'Tuntas' : 'Belum Tuntas',
        new Date(a.completedAt).toLocaleDateString('id-ID'),
      ])
    );
    downloadTextFile('rekap-nilai-ma-mafatihul-huda.csv', csv);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter laporan berdasarkan kelas"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          >
            <option value="Semua">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          <select
            aria-label="Filter laporan berdasarkan e-book"
            value={ebookFilter}
            onChange={(e) => setEbookFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
          >
            <option value="Semua">Semua E-Book</option>
            {ebooks.map((e) => (
              <option key={e.id} value={String(e.id)}>{e.title}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
          >
            <FileSpreadsheet className="w-4 h-4" /> Ekspor CSV / Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold"
          >
            <Printer className="w-4 h-4" /> Cetak PDF
          </button>
        </div>
      </div>

      {/* Table Rekap Nilai */}
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-stone-50 dark:bg-[#0B1412] text-slate-600 dark:text-stone-300 border-b border-stone-200 dark:border-emerald-900/50">
            <tr>
              <th className="px-4 py-3 font-semibold">Nama Siswa</th>
              <th className="px-4 py-3 font-semibold">Kelas</th>
              <th className="px-4 py-3 font-semibold">E-Book</th>
              <th className="px-4 py-3 font-semibold text-right">Nilai</th>
              <th className="px-4 py-3 font-semibold">Ketuntasan</th>
              <th className="px-4 py-3 font-semibold">Tanggal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200 dark:divide-emerald-900/40">
            {attempts.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Belum ada riwayat pengerjaan evaluasi yang sesuai filter.
                </td>
              </tr>
            ) : (
              attempts.map((a) => (
                <tr key={a.id} className="hover:bg-stone-50/70 dark:hover:bg-emerald-950/30">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-stone-100">{a.studentName}</td>
                  <td className="px-4 py-3 text-slate-600 dark:text-stone-400">{a.className || '-'}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-stone-300">
                    {ebooks.find((e) => e.id === a.ebookId)?.title || `E-Book #${a.ebookId}`}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                    {a.percentage}%
                  </td>
                  <td className="px-4 py-3">
                    <span className={a.passed ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                      {a.passed ? 'Tuntas' : 'Remidi'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500">
                    {new Date(a.completedAt).toLocaleDateString('id-ID')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Refleksi Siswa */}
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-stone-100">
          Jawaban Refleksi Siswa ({resultsData?.reflections?.length || 0})
        </h3>
        {(resultsData?.reflections || []).length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada jawaban refleksi siswa yang masuk.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(resultsData?.reflections || []).map((r) => (
              <div key={r.id} className="p-4 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <strong className="text-slate-900 dark:text-stone-100">{r.studentName}</strong>
                  <span className="text-base">{r.moodEmoji}</span>
                </div>
                <p><strong>Dipelajari:</strong> {r.learnedToday}</p>
                <p><strong>Sudah Dipahami:</strong> {r.understoodMaterial}</p>
                <p><strong>Kesulitan:</strong> {r.difficultMaterial}</p>
                <p><strong>Penerapan:</strong> {r.dailyApplication}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// --- CERTIFICATES MANAGEMENT PANEL ---
export const CertificatesAdminPanel: React.FC<{
  certs: CertificateRecord[];
  onRefresh: () => void;
}> = ({ certs, onRefresh }) => {
  const toggleStatus = async (c: CertificateRecord) => {
    const next = c.status === 'active' ? 'revoked' : 'active';
    await apiFetch(`/api/admin/certificates/${c.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: next }),
    });
    onRefresh();
  };

  return (
    <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead className="bg-stone-50 dark:bg-[#0B1412] border-b border-stone-200 dark:border-emerald-900/50">
          <tr>
            <th className="px-4 py-3 font-semibold">No. Sertifikat</th>
            <th className="px-4 py-3 font-semibold">Siswa</th>
            <th className="px-4 py-3 font-semibold">Materi</th>
            <th className="px-4 py-3 font-semibold text-right">Nilai</th>
            <th className="px-4 py-3 font-semibold">Kode QR</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold text-right">Aksi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200 dark:divide-emerald-900/40">
          {certs.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                Belum ada sertifikat digital yang diterbitkan.
              </td>
            </tr>
          ) : (
            certs.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-mono">{c.certificateNumber}</td>
                <td className="px-4 py-3 font-medium">{c.studentName}</td>
                <td className="px-4 py-3">{c.subjectTitle}</td>
                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">{c.objectiveScore}</td>
                <td className="px-4 py-3 font-mono text-emerald-700 dark:text-emerald-400">{c.verificationCode}</td>
                <td className="px-4 py-3">
                  <span className={c.status === 'active' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-red-600 font-semibold'}>
                    {c.status === 'active' ? 'Aktif' : 'Dibatalkan'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleStatus(c)}
                    className="px-2.5 py-1 rounded border border-stone-300 dark:border-emerald-800 hover:bg-stone-100 dark:hover:bg-emerald-950"
                  >
                    {c.status === 'active' ? 'Batalkan' : 'Aktifkan'}
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

// --- ANNOUNCEMENTS PANEL ---
export const AnnouncementsAdminPanel: React.FC<{
  announcements: AnnouncementItem[];
  onRefresh: () => void;
}> = ({ announcements, onRefresh }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<'umum' | 'ujian' | 'tugas' | 'ebook'>('umum');
  const [targetRole, setTargetRole] = useState<'semua' | 'siswa' | 'guru'>('semua');
  const [isPinned, setIsPinned] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await apiFetch('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify({ title, content, category, targetRole, isPinned }),
    });
    setTitle('');
    setContent('');
    setIsPinned(false);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-3">
        <h3 className="text-base font-semibold">Buat Pengumuman Baru</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul Pengumuman"
            className="md:col-span-2 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value as any)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs">
            <option value="umum">Kategori: Umum</option>
            <option value="ujian">Jadwal Ujian</option>
            <option value="tugas">Tugas Siswa</option>
            <option value="ebook">E-Book Terbaru</option>
          </select>
        </div>
        <textarea
          rows={3}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Isi informasi untuk siswa dan guru..."
          className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs">
            <select value={targetRole} onChange={(e) => setTargetRole(e.target.value as any)} className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]">
              <option value="semua">Sasaran: Semua</option>
              <option value="siswa">Khusus Siswa</option>
              <option value="guru">Khusus Guru</option>
            </select>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              <span>Sematkan di atas</span>
            </label>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold">
            Terbitkan Pengumuman
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {announcements.map((a) => (
          <div key={a.id} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs text-slate-500">
                <span className="uppercase font-semibold text-amber-700 dark:text-amber-400">{a.category}</span> · Sasaran: {a.targetRole} {a.isPinned ? '· Disematkan' : ''}
              </p>
              <h4 className="text-sm font-semibold">{a.title}</h4>
              <p className="text-xs text-slate-600 dark:text-stone-400">{a.content}</p>
            </div>
            <button
              type="button"
              onClick={async () => { await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' }); onRefresh(); }}
              aria-label={`Hapus pengumuman ${a.title}`}
              className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

// --- MEDIA LIBRARY PANEL ---
export const MediaLibraryPanel: React.FC<{
  mediaList: MediaItem[];
  onRefresh: () => void;
}> = ({ mediaList, onRefresh }) => {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await apiFetch('/api/admin/media', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || file.name,
            fileType: file.type.startsWith('audio/') ? 'audio' : 'image',
            mimeType: file.type,
            url: reader.result,
            sizeBytes: file.size,
          }),
        });
        setTitle('');
        onRefresh();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;
    await apiFetch('/api/admin/media', {
      method: 'POST',
      body: JSON.stringify({ title, url, fileType: 'image', mimeType: 'image/jpeg' }),
    });
    setTitle('');
    setUrl('');
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-4">
        <h3 className="text-base font-semibold">Unggah Aset Media (Gambar / Audio)</h3>
        <form onSubmit={handleAddByUrl} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul Aset Media" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
          <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL gambar / media (https://...)" className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs" />
          <div className="flex items-center gap-2">
            <button type="submit" className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold">Simpan URL</button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold cursor-pointer hover:bg-stone-50 dark:hover:bg-emerald-950">
              <Upload className="w-3.5 h-3.5" /> File Lokal
              <input type="file" accept="image/*,audio/*" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {mediaList.map((m) => (
          <div key={m.id} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] overflow-hidden">
            {m.fileType === 'image' && (
              <img src={sanitizeExternalUrl(m.url)} alt={m.title} referrerPolicy="no-referrer" className="w-full h-36 object-cover bg-stone-100" />
            )}
            <div className="p-3.5 flex items-center justify-between gap-2">
              <p className="text-xs font-medium truncate">{m.title}</p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(m.url).catch(() => {});
                    setCopiedId(m.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  aria-label="Salin URL media"
                  className="p-1.5 rounded hover:bg-stone-100 dark:hover:bg-emerald-950 text-emerald-700 dark:text-emerald-400"
                >
                  {copiedId === m.id ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={async () => { await apiFetch(`/api/admin/media/${m.id}`, { method: 'DELETE' }); onRefresh(); }}
                  aria-label={`Hapus ${m.title}`}
                  className="p-1.5 rounded hover:bg-red-50 text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// --- WEBSITE SETTINGS PANEL (SUPER ADMIN) ---
export const WebsiteSettingsPanel: React.FC<{
  settings: WebsiteSettings | null;
  currentUser: UserProfile;
  onSaved: (updated: WebsiteSettings) => void;
}> = ({ settings, currentUser, onSaved }) => {
  const [form, setForm] = useState<Partial<WebsiteSettings>>(settings || {});
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [logoError, setLogoError] = useState('');

  useEffect(() => {
    if (settings) {
      setForm(settings);
    }
  }, [settings]);

  if (currentUser.roleName !== 'super_admin') {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0" />
        <span>Hanya Super Admin yang berwenang mengubah identitas dan pengaturan website madrasah.</span>
      </div>
    );
  }

  const persistLogoImmediate = async (nextLogoUrl: string, successText: string) => {
    setUploadingLogo(true);
    setLogoError('');
    setSavedMsg('');
    try {
      const updated = await apiFetch<WebsiteSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({ logoUrl: nextLogoUrl }),
      });
      setForm(updated);
      onSaved(updated);
      setSavedMsg(successText);
    } catch (err: any) {
      setLogoError(err?.message || 'Gagal memperbarui logo website.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setLogoError('Format logo tidak didukung. Gunakan file PNG, JPG, WEBP, atau GIF.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setLogoError('Ukuran file logo maksimal 2 MB.');
      return;
    }

    setLogoError('');
    setSavedMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = async () => {
        try {
          const maxDim = 256;
          let targetW = img.naturalWidth || maxDim;
          let targetH = img.naturalHeight || maxDim;
          if (targetW > maxDim || targetH > maxDim) {
            const ratio = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.max(1, Math.round(targetW * ratio));
            targetH = Math.max(1, Math.round(targetH * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          let optimizedUrl = rawDataUrl;
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            optimizedUrl = canvas.toDataURL('image/png');
          }
          setForm((prev) => ({ ...prev, logoUrl: optimizedUrl }));
          await persistLogoImmediate(
            optimizedUrl,
            'Logo website baru berhasil diunggah, disimpan ke database, dan langsung diperbarui di seluruh aplikasi!'
          );
        } catch {
          setLogoError('Gagal memproses gambar logo. Silakan coba file lain.');
        }
      };
      img.onerror = () => {
        setLogoError('File gambar tidak dapat dibaca. Pastikan file PNG/JPG/WEBP valid.');
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => {
      setLogoError('Gagal membaca file gambar. Silakan coba file lain.');
    };
    reader.readAsDataURL(file);
  };

  const handleResetLogo = async () => {
    setForm((prev) => ({ ...prev, logoUrl: '' }));
    await persistLogoImmediate(
      '',
      'Logo website dikembalikan ke lambang bawaan MA Mafatihul Huda Cipari secara real-time!'
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setLogoError('');
    try {
      const updated = await apiFetch<WebsiteSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setForm(updated);
      onSaved(updated);
      setSavedMsg('Pengaturan website dan logo tersimpan di Cloud Firestore dan langsung aktif di seluruh aplikasi!');
    } catch (err: any) {
      setLogoError(err?.message || 'Gagal menyimpan pengaturan website.');
    } finally {
      setSaving(false);
    }
  };

  const isDataUrlLogo = Boolean(form.logoUrl && form.logoUrl.startsWith('data:image/'));

  return (
    <form onSubmit={handleSave} className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold">Identitas & Pengaturan Website Madrasah</h3>
        <button type="submit" disabled={saving || uploadingLogo} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-60">
          <Save className="w-4 h-4" /> {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>
      {savedMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{savedMsg}</p>}
      {logoError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{logoError}</p>}

      {/* Logo Website & Madrasah Section */}
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-stone-50/70 dark:bg-[#0B1412] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-24 h-24 rounded-xl border border-stone-200 dark:border-emerald-800 bg-white dark:bg-[#121F1C] flex items-center justify-center shrink-0 p-2">
            <MadrasahLogo logoUrl={form.logoUrl} size="lg" />
          </div>
          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-stone-100">
                Logo Website & Madrasah
              </h4>
              <p className="text-xs text-slate-600 dark:text-stone-400 mt-0.5 leading-relaxed">
                Unggah gambar logo baru (PNG/JPG/WEBP, maks. 2 MB) untuk langsung disimpan ke database dan diperbarui secara real-time di bilah navigasi portal siswa, sidebar CMS, halaman sampul e-book, sertifikat digital, serta ikon tab browser.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors ${uploadingLogo ? 'opacity-60 pointer-events-none' : ''}`}>
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingLogo ? 'Menyimpan Logo...' : 'Unggah Logo Baru'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleLogoFileChange}
                  disabled={uploadingLogo}
                  aria-label="Unggah file logo website"
                  className="hidden"
                />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={handleResetLogo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-slate-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-emerald-950/60 text-xs font-medium transition-colors disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Gunakan Logo Bawaan</span>
                </button>
              )}
              {isDataUrlLogo && !uploadingLogo && (
                <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  Logo kustom aktif di seluruh aplikasi
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="text-xs">
          <label htmlFor="website-logo-url" className="block font-medium text-slate-700 dark:text-stone-300 mb-1">
            Atau Tautan URL Logo (Opsional)
          </label>
          <input
            id="website-logo-url"
            type="text"
            value={isDataUrlLogo ? '' : form.logoUrl || ''}
            onChange={(e) => {
              setLogoError('');
              setForm({ ...form, logoUrl: e.target.value });
            }}
            placeholder={
              isDataUrlLogo
                ? 'Menggunakan file logo yang diunggah (kosongkan atau klik Gunakan Logo Bawaan untuk mengganti dengan URL)'
                : 'https://contoh.sch.id/logo-madrasah.png'
            }
            className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-slate-900 dark:text-stone-100"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block font-medium mb-1">Nama Madrasah</label>
          <input type="text" value={form.schoolName || ''} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Slogan Madrasah</label>
          <input type="text" value={form.slogan || ''} onChange={(e) => setForm({ ...form, slogan: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Kepala Madrasah (Untuk Sertifikat)</label>
          <input type="text" value={form.principalName || ''} onChange={(e) => setForm({ ...form, principalName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
        </div>
        <div>
          <label className="block font-medium mb-1">Tahun Ajaran & Semester Aktif</label>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={form.activeAcademicYear || ''} onChange={(e) => setForm({ ...form, activeAcademicYear: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
            <select value={form.activeSemester || 'Ganjil'} onChange={(e) => setForm({ ...form, activeSemester: e.target.value as any })} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]">
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-medium mb-1">Prefix Nomor Sertifikat & KKM Minimal</label>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={form.certificatePrefix || ''} onChange={(e) => setForm({ ...form, certificatePrefix: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] font-mono" />
            <input type="number" value={form.certificateMinScore ?? 70} onChange={(e) => setForm({ ...form, certificateMinScore: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] font-mono" />
          </div>
        </div>
        <div>
          <label className="block font-medium mb-1">Email & Telepon Kontak</label>
          <div className="grid grid-cols-2 gap-2">
            <input type="email" value={form.contactEmail || ''} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
            <input type="text" value={form.contactPhone || ''} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
          </div>
        </div>
        <div className="md:col-span-2">
          <label className="block font-medium mb-1">Alamat Lengkap Madrasah</label>
          <input type="text" value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
        </div>
        <div className="md:col-span-2">
          <label className="block font-medium mb-1">Teks Footer Website</label>
          <input type="text" value={form.footerText || ''} onChange={(e) => setForm({ ...form, footerText: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412]" />
        </div>
        <div className="md:col-span-2 flex items-center gap-2 pt-2">
          <input id="maint-mode" type="checkbox" checked={Boolean(form.maintenanceMode)} onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })} />
          <label htmlFor="maint-mode" className="font-medium">Aktifkan Mode Pemeliharaan Website (Maintenance Banner)</label>
        </div>
      </div>
    </form>
  );
};

// --- BACKUP & RESTORE PANEL ---
export const BackupRestorePanel: React.FC<{
  currentUser: UserProfile;
  onRestored: () => void;
}> = ({ currentUser, onRestored }) => {
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  if (currentUser.roleName !== 'super_admin') {
    return (
      <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200">
        Hanya Super Admin yang memiliki akses Backup dan Restore Database.
      </div>
    );
  }

  const handleDownloadBackup = async () => {
    setBusy(true);
    try {
      const snapshot = await apiFetch('/api/admin/backup');
      downloadTextFile(
        `backup-ebook-mafatihul-huda-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(snapshot, null, 2),
        'application/json'
      );
      setStatusMsg('Arsip backup JSON Cloud Firestore berhasil diunduh.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setBusy(true);
        const parsed = JSON.parse(String(reader.result));
        const res = await apiFetch<{ restoredItems: number }>('/api/admin/restore', {
          method: 'POST',
          body: JSON.stringify(parsed),
        });
        setStatusMsg(`Restore selesai (${res.restoredItems} entri diproses).`);
        onRestored();
      } catch (err: any) {
        setStatusMsg(err?.message || 'File backup tidak valid.');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-5">
      <div>
        <h3 className="text-lg font-semibold">Backup & Restore Basis Data Cloud Firestore</h3>
        <p className="text-xs text-slate-600 dark:text-stone-400 mt-1">
          Unduh salinan data madrasah dalam format JSON terstruktur atau pulihkan data dari arsip sebelumnya.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={handleDownloadBackup}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
        >
          <Download className="w-4 h-4" /> Unduh Backup JSON
        </button>
        <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-semibold cursor-pointer hover:bg-stone-50 dark:hover:bg-emerald-950">
          <Upload className="w-4 h-4" /> Pulihkan dari File Backup
          <input type="file" accept=".json" onChange={handleRestoreFile} className="hidden" />
        </label>
      </div>
      {statusMsg && <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{statusMsg}</p>}
    </div>
  );
};
