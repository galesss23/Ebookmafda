export interface QuestionForGrading {
  id: number;
  questionType: string; // 'pg' | 'pg_kompleks' | 'benar_salah' | 'menjodohkan' | 'isian' | 'uraian' | 'hots'
  correctAnswer: any;
  weight?: number;
}

export interface GradedQuestionResult {
  questionId: number;
  isCorrect: boolean;
  scoreAwarded: number;
  maxWeight: number;
  isSubjective: boolean;
}

export interface QuizGradeSummary {
  objectiveScore: number;
  objectiveMaxScore: number;
  percentage: number;
  passed: boolean;
  starsEarned: number;
  badges: string[];
  results: GradedQuestionResult[];
}

export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function gradeQuizAttempt(
  questions: QuestionForGrading[],
  answers: Record<number | string, any>,
  passingScore = 75
): QuizGradeSummary {
  let objectiveScore = 0;
  let objectiveMaxScore = 0;
  const results: GradedQuestionResult[] = [];

  for (const q of questions) {
    const weight = Math.max(1, Number(q.weight ?? 1));
    const rawAns = answers[q.id] ?? answers[String(q.id)];

    if (q.questionType === 'uraian') {
      const answered = typeof rawAns === 'string' && rawAns.trim().length >= 10;
      results.push({
        questionId: q.id,
        isCorrect: answered,
        scoreAwarded: 0,
        maxWeight: weight,
        isSubjective: true,
      });
      continue;
    }

    objectiveMaxScore += weight;
    let isCorrect = false;

    if (q.questionType === 'pg' || q.questionType === 'hots') {
      isCorrect = normalizeText(rawAns) === normalizeText(q.correctAnswer);
    } else if (q.questionType === 'benar_salah') {
      const expected = typeof q.correctAnswer === 'boolean'
        ? q.correctAnswer
        : normalizeText(q.correctAnswer) === 'true' || normalizeText(q.correctAnswer) === 'benar';
      const actual = typeof rawAns === 'boolean'
        ? rawAns
        : normalizeText(rawAns) === 'true' || normalizeText(rawAns) === 'benar';
      isCorrect = rawAns !== undefined && rawAns !== null && rawAns !== '' && actual === expected;
    } else if (q.questionType === 'pg_kompleks') {
      const expectedArr = Array.isArray(q.correctAnswer)
        ? [...q.correctAnswer].map(normalizeText).sort()
        : [];
      const actualArr = Array.isArray(rawAns)
        ? [...rawAns].map(normalizeText).sort()
        : [];
      isCorrect =
        expectedArr.length > 0 &&
        expectedArr.length === actualArr.length &&
        expectedArr.every((v, idx) => v === actualArr[idx]);
    } else if (q.questionType === 'menjodohkan') {
      const expectedObj = (q.correctAnswer && typeof q.correctAnswer === 'object') ? q.correctAnswer : {};
      const actualObj = (rawAns && typeof rawAns === 'object') ? rawAns : {};
      const keys = Object.keys(expectedObj);
      if (keys.length > 0) {
        let matched = 0;
        for (const k of keys) {
          if (normalizeText(actualObj[k]) === normalizeText(expectedObj[k])) {
            matched += 1;
          }
        }
        isCorrect = matched === keys.length;
        const partialScore = Math.round((matched / keys.length) * weight);
        objectiveScore += partialScore;
        results.push({
          questionId: q.id,
          isCorrect,
          scoreAwarded: partialScore,
          maxWeight: weight,
          isSubjective: false,
        });
        continue;
      }
    } else if (q.questionType === 'isian') {
      const accepted = Array.isArray(q.correctAnswer)
        ? q.correctAnswer.map(normalizeText)
        : [normalizeText(q.correctAnswer)];
      isCorrect = accepted.includes(normalizeText(rawAns));
    }

    const awarded = isCorrect ? weight : 0;
    objectiveScore += awarded;
    results.push({
      questionId: q.id,
      isCorrect,
      scoreAwarded: awarded,
      maxWeight: weight,
      isSubjective: false,
    });
  }

  const percentage =
    objectiveMaxScore > 0 ? Math.round((objectiveScore / objectiveMaxScore) * 100) : 0;
  const passed = percentage >= passingScore;

  let starsEarned = 1;
  if (percentage >= 95) starsEarned = 5;
  else if (percentage >= 85) starsEarned = 4;
  else if (percentage >= passingScore) starsEarned = 3;
  else if (percentage >= 50) starsEarned = 2;

  const badges: string[] = [];
  if (percentage >= 95) badges.push('Mumtaz (Istimewa)');
  if (percentage >= 85) badges.push('Cendekia Muda');
  if (passed) badges.push('Tuntas Evaluasi');
  const hotsQuestions = results.filter((r) => {
    const q = questions.find((item) => item.id === r.questionId);
    return q?.questionType === 'hots';
  });
  if (hotsQuestions.length > 0 && hotsQuestions.every((r) => r.isCorrect)) {
    badges.push('Pemikir HOTS Unggul');
  }
  const hasEssayAnswered = results.some((r) => r.isSubjective && r.isCorrect);
  if (hasEssayAnswered) {
    badges.push('Reflektif & Analitis');
  }

  return {
    objectiveScore,
    objectiveMaxScore,
    percentage,
    passed,
    starsEarned,
    badges,
    results,
  };
}

export function calculateProgressPercent(
  completedSections: string[],
  totalSections: number
): number {
  if (totalSections <= 0) return 0;
  const uniqueCount = new Set(completedSections).size;
  return Math.min(100, Math.round((uniqueCount / totalSections) * 100));
}

export function sanitizeExternalUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/')) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:audio\/(mpeg|mp3|ogg|wav);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function extractYoutubeId(input: string): string {
  if (!input) return '';
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  return match ? match[1] : '';
}

export function buildCertificateNumber(prefix: string, seq: number, year = 2026): string {
  const padded = String(seq).padStart(4, '0');
  const cleanPrefix = (prefix || 'MA-MH/EBOOK').replace(/\/+$/, '');
  return `${cleanPrefix}/${year}/${padded}`;
}

export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function toCsvString(headers: string[], rows: unknown[][]): string {
  const headLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return '\uFEFF' + [headLine, ...bodyLines].join('\n');
}
