import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gradeQuizAttempt,
  calculateProgressPercent,
  sanitizeExternalUrl,
  extractYoutubeId,
  buildCertificateNumber,
  toCsvString,
} from './scoring';

test('gradeQuizAttempt grades PG, Benar/Salah, Menjodohkan, HOTS, and Uraian accurately', () => {
  const questions = [
    { id: 1, questionType: 'pg', correctAnswer: 'A', weight: 10 },
    { id: 2, questionType: 'benar_salah', correctAnswer: true, weight: 10 },
    {
      id: 3,
      questionType: 'menjodohkan',
      correctAnswer: { Kloroplas: 'Fotosintesis', Mitokondria: 'Respirasi' },
      weight: 20,
    },
    { id: 4, questionType: 'hots', correctAnswer: 'C', weight: 20 },
    { id: 5, questionType: 'uraian', correctAnswer: 'Rubrik uraian', weight: 20 },
  ];

  const summary = gradeQuizAttempt(
    questions,
    {
      1: 'A',
      2: true,
      3: { Kloroplas: 'Fotosintesis', Mitokondria: 'Respirasi' },
      4: 'C',
      5: 'Proses fotosintesis menghasilkan oksigen dan glukosa dengan bantuan cahaya matahari.',
    },
    75
  );

  assert.equal(summary.objectiveScore, 60);
  assert.equal(summary.objectiveMaxScore, 60);
  assert.equal(summary.percentage, 100);
  assert.equal(summary.passed, true);
  assert.equal(summary.starsEarned, 5);
  assert.ok(summary.badges.includes('Mumtaz (Istimewa)'));
  assert.ok(summary.badges.includes('Pemikir HOTS Unggul'));
  assert.ok(summary.badges.includes('Reflektif & Analitis'));
});

test('gradeQuizAttempt handles partial matching and failing scores', () => {
  const questions = [
    { id: 1, questionType: 'pg', correctAnswer: 'B', weight: 10 },
    {
      id: 2,
      questionType: 'menjodohkan',
      correctAnswer: { A: '1', B: '2' },
      weight: 10,
    },
  ];

  const summary = gradeQuizAttempt(questions, { 1: 'A', 2: { A: '1', B: 'wrong' } }, 75);
  assert.equal(summary.objectiveScore, 5);
  assert.equal(summary.objectiveMaxScore, 20);
  assert.equal(summary.percentage, 25);
  assert.equal(summary.passed, false);
  assert.equal(summary.starsEarned, 1);
});

test('calculateProgressPercent deduplicates completed sections and caps at 100', () => {
  assert.equal(calculateProgressPercent(['beranda', 'materi', 'materi'], 10), 20);
  assert.equal(calculateProgressPercent(['a', 'b', 'c'], 2), 100);
  assert.equal(calculateProgressPercent([], 14), 0);
});

test('sanitizeExternalUrl blocks javascript: and allows safe paths/https/images', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('https://youtube.com/watch?v=dQw4w9WgXcQ'), 'https://youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(sanitizeExternalUrl('/src/assets/images/test.jpg'), '/src/assets/images/test.jpg');
});

test('extractYoutubeId extracts 11-char IDs from URLs and raw IDs', () => {
  assert.equal(extractYoutubeId('https://www.youtube.com/watch?v=abcDEF12345'), 'abcDEF12345');
  assert.equal(extractYoutubeId('https://youtu.be/abcDEF12345'), 'abcDEF12345');
  assert.equal(extractYoutubeId('abcDEF12345'), 'abcDEF12345');
});

test('buildCertificateNumber and toCsvString prevent CSV injection and format neatly', () => {
  assert.equal(buildCertificateNumber('MA-MH/EBOOK', 7, 2026), 'MA-MH/EBOOK/2026/0007');
  const csv = toCsvString(['Nama', 'Catatan'], [['=SUM(A1:A2)', 'Bagus, "hebat"']]);
  assert.ok(csv.includes("'=SUM(A1:A2)"));
  assert.ok(csv.includes('"Bagus, ""hebat"""'));
});
