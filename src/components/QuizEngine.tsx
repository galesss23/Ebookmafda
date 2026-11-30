import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  XCircle,
  Star,
  Award,
  RotateCcw,
  Clock,
  Send,
  BookOpenCheck,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { QuestionItem, QuizItem, UserProfile } from '../types/ebook';

interface QuizEngineProps {
  quiz: QuizItem | null;
  questions: QuestionItem[];
  mode: 'latihan' | 'kuis' | 'evaluasi';
  currentUser: UserProfile | null;
  onScoreRecorded?: (percentage: number, stars: number, badges: string[]) => void;
}

const TYPE_LABELS: Record<string, string> = {
  pg: 'Pilihan Ganda',
  pg_kompleks: 'Pilihan Ganda Kompleks',
  benar_salah: 'Benar / Salah',
  menjodohkan: 'Mencocokkan Jawaban',
  isian: 'Isian Singkat',
  hots: 'Soal HOTS',
  uraian: 'Evaluasi Uraian',
};

export const QuizEngine: React.FC<QuizEngineProps> = ({
  quiz,
  questions,
  mode,
  currentUser,
  onScoreRecorded,
}) => {
  const filteredQuestions = useMemo(() => {
    if (mode === 'latihan') return questions.slice(0, 5);
    if (mode === 'kuis') return questions.filter((q) => q.questionType !== 'uraian').slice(0, 12);
    return questions;
  }, [questions, mode]);

  const [studentName, setStudentName] = useState(() => {
    if (currentUser?.fullName) return currentUser.fullName;
    try {
      return localStorage.getItem('ma_mh_guest_student_name') || '';
    } catch {
      return '';
    }
  });
  const [answers, setAnswers] = useState<Record<number, any>>({});
  const [activeCategory, setActiveCategory] = useState<string>('semua');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resultSummary, setResultSummary] = useState<{
    objectiveScore: number;
    objectiveMaxScore: number;
    percentage: number;
    passed: boolean;
    starsEarned: number;
    badges: string[];
    results: Array<{ questionId: number; isCorrect: boolean; scoreAwarded: number; maxWeight: number; isSubjective: boolean }>;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (submitted) return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [submitted]);

  const categories = useMemo(() => {
    const types = Array.from(new Set(filteredQuestions.map((q) => q.questionType)));
    return ['semua', ...types];
  }, [filteredQuestions]);

  const visibleQuestions = useMemo(() => {
    if (activeCategory === 'semua') return filteredQuestions;
    return filteredQuestions.filter((q) => q.questionType === activeCategory);
  }, [filteredQuestions, activeCategory]);

  const answeredCount = useMemo(() => {
    return filteredQuestions.filter((q) => {
      const val = answers[q.id];
      if (val === undefined || val === null || val === '') return false;
      if (typeof val === 'object') return Object.keys(val).length > 0;
      return true;
    }).length;
  }, [filteredQuestions, answers]);

  const handleSubmit = async () => {
    if (!quiz) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ summary: NonNullable<typeof resultSummary> }>(
        `/api/student/quizzes/${quiz.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            studentName: studentName.trim() || currentUser?.fullName || 'Siswa MA Mafatihul Huda',
            answers,
            durationSeconds: elapsedSeconds,
          }),
        }
      );
      setResultSummary(res.summary);
      setSubmitted(true);
      onScoreRecorded?.(res.summary.percentage, res.summary.starsEarned, res.summary.badges);
    } catch (err: any) {
      setError(err?.message || 'Gagal mengirimkan jawaban evaluasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setAnswers({});
    setSubmitted(false);
    setResultSummary(null);
    setElapsedSeconds(0);
    setError('');
  };

  if (!quiz || filteredQuestions.length === 0) {
    return (
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-8 text-center">
        <p className="text-sm text-slate-600 dark:text-stone-400">
          Soal evaluasi untuk e-book ini belum ditambahkan oleh guru pengampu.
        </p>
      </div>
    );
  }

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-stone-400">
            {mode === 'latihan' ? 'Latihan Mandiri Terbimbing' : mode === 'kuis' ? 'Kuis Interaktif Cepat' : 'Evaluasi Akhir Lengkap'} · KKM {quiz.passingScore}%
          </p>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-stone-100 mt-0.5">
            {quiz.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-stone-300 font-mono tabular-nums">
            <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>{formatDuration(elapsedSeconds)}</span>
          </div>
          <div className="font-mono tabular-nums text-slate-700 dark:text-stone-200">
            Terjawab: <strong>{answeredCount}/{filteredQuestions.length}</strong>
          </div>
          {!currentUser && !submitted && (
            <input
              type="text"
              aria-label="Nama siswa peserta evaluasi"
              value={studentName}
              onChange={(e) => {
                const val = e.target.value;
                setStudentName(val);
                try {
                  localStorage.setItem('ma_mh_guest_student_name', val);
                } catch {}
              }}
              placeholder="Nama Lengkap Siswa"
              className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs text-slate-900 dark:text-stone-100"
            />
          )}
        </div>
      </div>

      {/* Results Banner & Badges */}
      {submitted && resultSummary && (
        <div
          className={`rounded-xl border p-6 space-y-4 ${
            resultSummary.passed
              ? 'border-emerald-600/50 bg-gradient-to-br from-emerald-50/90 to-[#FAF9F5] dark:from-emerald-950/60 dark:to-[#121F1C]'
              : 'border-amber-500/60 bg-gradient-to-br from-amber-50/90 to-[#FAF9F5] dark:from-amber-950/40 dark:to-[#121F1C]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p
                className={`text-xs font-semibold ${
                  resultSummary.passed
                    ? 'text-emerald-800 dark:text-emerald-300'
                    : 'text-amber-800 dark:text-amber-300'
                }`}
              >
                {resultSummary.passed ? 'SELAMAT! ANDA TUNTAS EVALUASI' : 'TERUS BERLATIH — BELUM MENCAPAI KKM'}
              </p>
              <h3 className="text-3xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                Nilai Objektif: {resultSummary.percentage}%{' '}
                <span className="text-sm font-normal text-slate-500 dark:text-stone-400">
                  ({resultSummary.objectiveScore} / {resultSummary.objectiveMaxScore} poin)
                </span>
              </h3>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-1" aria-label={`Bintang pencapaian: ${resultSummary.starsEarned} dari 5`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-6 h-6 ${
                      n <= resultSummary.starsEarned
                        ? 'text-amber-500 fill-amber-400'
                        : 'text-stone-300 dark:text-emerald-900'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-950 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Ulangi Evaluasi
              </button>
            </div>
          </div>

          {resultSummary.badges.length > 0 && (
            <div className="pt-3 border-t border-emerald-700/15 flex flex-wrap items-center gap-3 text-xs text-emerald-900 dark:text-emerald-200">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Award className="w-4 h-4 text-amber-600" /> Lencana Pencapaian:
              </span>
              {resultSummary.badges.map((b, i) => (
                <span key={b} className="font-medium">
                  {i > 0 ? '· ' : ''}
                  {b}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Question Type Filter Tabs */}
      {categories.length > 2 && (
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-stone-100 dark:bg-[#0B1412] rounded-lg border border-stone-200 dark:border-emerald-900/50">
          {categories.map((cat) => {
            const countInCat =
              cat === 'semua'
                ? filteredQuestions.length
                : filteredQuestions.filter((q) => q.questionType === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeCategory === cat
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat === 'semua' ? 'Semua Bagian' : TYPE_LABELS[cat] || cat} ({countInCat})
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 p-3 rounded-lg border border-red-200 dark:border-red-900">
          {error}
        </p>
      )}

      {/* Question Cards */}
      <div className="space-y-4">
        {visibleQuestions.map((q, idx) => {
          const globalNum = filteredQuestions.findIndex((item) => item.id === q.id) + 1;
          const graded = resultSummary?.results.find((r) => r.questionId === q.id);
          const userVal = answers[q.id];

          return (
            <div
              key={q.id}
              className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-stone-400">
                <span>
                  Soal {globalNum} · {TYPE_LABELS[q.questionType] || q.questionType} · Bobot {q.weight} poin
                </span>
                {submitted && graded && !graded.isSubjective && (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      graded.isCorrect
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {graded.isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Benar (+{graded.scoreAwarded})
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" /> Belum Tepat ({graded.scoreAwarded}/{graded.maxWeight})
                      </>
                    )}
                  </span>
                )}
              </div>

              <p className="text-sm sm:text-base font-medium leading-relaxed text-slate-900 dark:text-stone-100">
                {q.prompt}
              </p>

              {q.imageUrl && (
                <img
                  src={q.imageUrl}
                  alt={`Ilustrasi soal ${globalNum}`}
                  referrerPolicy="no-referrer"
                  className="max-h-56 rounded-lg border border-stone-200 dark:border-emerald-900/60 object-contain"
                />
              )}

              {/* PG & HOTS */}
              {(q.questionType === 'pg' || q.questionType === 'hots') && Array.isArray(q.options) && (
                <div className="grid grid-cols-1 gap-2">
                  {q.options.map((opt: { key: string; text: string }) => {
                    const selected = userVal === opt.key;
                    const isKey = submitted && String(q.correctAnswer) === String(opt.key);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                        className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-start gap-3 ${
                          submitted
                            ? isKey
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-600 text-emerald-900 dark:text-emerald-200'
                              : selected
                              ? 'bg-red-50 dark:bg-red-950/50 border-red-400 text-red-900 dark:text-red-200'
                              : 'border-stone-200 dark:border-emerald-900/50 text-slate-600 dark:text-stone-400'
                            : selected
                            ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-700 text-emerald-950 dark:text-emerald-100 font-medium'
                            : 'border-stone-200 dark:border-emerald-900/60 hover:border-emerald-500 text-slate-800 dark:text-stone-200'
                        }`}
                      >
                        <span className="font-mono font-semibold shrink-0">{opt.key}.</span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Benar / Salah */}
              {q.questionType === 'benar_salah' && (
                <div className="grid grid-cols-2 gap-3 max-w-md">
                  {[
                    { key: true, label: 'Benar' },
                    { key: false, label: 'Salah' },
                  ].map((opt) => {
                    const selected = userVal === opt.key;
                    return (
                      <button
                        key={String(opt.key)}
                        type="button"
                        disabled={submitted}
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.key }))}
                        className={`px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                          selected
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'border-stone-300 dark:border-emerald-800 text-slate-800 dark:text-stone-200 hover:border-emerald-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Menjodohkan */}
              {q.questionType === 'menjodohkan' && q.options?.left && q.options?.right && (
                <div className="space-y-2.5">
                  {(q.options.left as string[]).map((leftItem) => {
                    const currentMap = (userVal && typeof userVal === 'object' ? userVal : {}) as Record<string, string>;
                    return (
                      <div
                        key={leftItem}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center p-2.5 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50"
                      >
                        <span className="text-sm font-medium text-slate-800 dark:text-stone-200">{leftItem}</span>
                        <select
                          disabled={submitted}
                          aria-label={`Pasangan untuk ${leftItem}`}
                          value={currentMap[leftItem] || ''}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: { ...currentMap, [leftItem]: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs sm:text-sm text-slate-900 dark:text-stone-100"
                        >
                          <option value="">-- Pilih Pasangan Tepat --</option>
                          {(q.options.right as string[]).map((rOpt) => (
                            <option key={rOpt} value={rOpt}>
                              {rOpt}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Isian Singkat */}
              {q.questionType === 'isian' && (
                <input
                  type="text"
                  disabled={submitted}
                  aria-label={`Jawaban isian soal ${globalNum}`}
                  value={userVal || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Ketik jawaban singkat Anda..."
                  className="w-full max-w-md px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm text-slate-900 dark:text-stone-100"
                />
              )}

              {/* Uraian */}
              {q.questionType === 'uraian' && (
                <div className="space-y-3">
                  <textarea
                    rows={4}
                    disabled={submitted}
                    aria-label={`Jawaban uraian soal ${globalNum}`}
                    value={userVal || ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Tuliskan penjelasan analitis Anda secara runtut..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm text-slate-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  {q.rubric && (
                    <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-950 dark:text-amber-200">
                      <strong>Rubrik Penilaian Guru: </strong>
                      {q.rubric}
                    </div>
                  )}
                </div>
              )}

              {/* Pembahasan Langsung Setelah Submit */}
              {submitted && (
                <div className="p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 text-xs leading-relaxed text-slate-700 dark:text-stone-300 space-y-1">
                  <p className="font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
                    <BookOpenCheck className="w-4 h-4" /> Pembahasan & Kunci Jawaban
                  </p>
                  <p>{q.explanation || String(q.correctAnswer)}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Submit Action */}
      {!submitted && (
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || answeredCount === 0}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Memeriksa Jawaban...' : 'Kirim & Periksa Nilai'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
