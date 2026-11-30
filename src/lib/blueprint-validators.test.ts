import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNonEmpty,
  clampString,
  isBootstrappedAdminEmail,
  isValidDocId,
  sanitizeHexColor,
} from './blueprint-validators';
import { getSeedBundle } from './seed-data';
import {
  deserializeBlocksFromFirestore,
  hasDirectNestedArray,
  sanitizeForFirestore,
  serializeBlocksForFirestore,
} from './firestore-serializers';

test('blueprint-validators enforce max lengths, hex color pattern, admin allowlist, and doc IDs', () => {
  assert.equal(isBootstrappedAdminEmail('ahlakuliah@gmail.com'), true);
  assert.equal(isBootstrappedAdminEmail('FAISOLINDRA74@GMAIL.COM '), true);
  assert.equal(isBootstrappedAdminEmail('student@example.com'), false);
  assert.equal(isBootstrappedAdminEmail(null), false);

  assert.equal(clampString('  abc  ', 'Subject', 'code').length, 3);
  assert.equal(clampString('A'.repeat(100), 'Subject', 'code').length, 30);
  assert.equal(clampNonEmpty('   ', 'Default Title', 'Ebook', 'title'), 'Default Title');

  assert.equal(sanitizeHexColor('#047857'), '#047857');
  assert.equal(sanitizeHexColor('red', '#047857'), '#047857');
  assert.equal(sanitizeHexColor('#123', '#047857'), '#047857');

  assert.equal(isValidDocId('valid-doc_123'), true);
  assert.equal(isValidDocId('bad/doc'), false);
  assert.equal(isValidDocId(''), false);
});

test('getSeedBundle returns complete, consistent Madrasah initial dataset', () => {
  const seed = getSeedBundle();

  assert.equal(seed.settings.schoolName, 'MA Mafatihul Huda Cipari, Cilacap');
  assert.equal(seed.ebooks.length, 4);
  assert.equal(seed.subjects.length, 8);
  assert.equal(seed.classes.length, 7);
  assert.equal(seed.quizzes.length, 4);
  assert.equal(seed.questions.length, 74);

  const ebookIds = new Set(seed.ebooks.map((e) => e.id));
  for (const ch of seed.chapters) {
    assert.ok(ebookIds.has(ch.ebookId), `Chapter ${ch.id} references valid ebookId ${ch.ebookId}`);
  }
  for (const pg of seed.pages) {
    assert.ok(ebookIds.has(pg.ebookId), `Page ${pg.id} references valid ebookId ${pg.ebookId}`);
  }
  for (const q of seed.questions) {
    assert.ok(q.prompt.trim().length > 0, `Question ${q.id} must have a prompt`);
    assert.ok(q.weight > 0, `Question ${q.id} must have positive weight`);
  }
});

test('Firestore serialization removes all direct nested arrays and round-trips table blocks cleanly', () => {
  const seed = getSeedBundle();

  for (const pg of seed.pages) {
    const serialized = sanitizeForFirestore({
      ...pg,
      blocks: serializeBlocksForFirestore(pg.blocks),
    });
    assert.equal(
      hasDirectNestedArray(serialized),
      false,
      `Serialized page ${pg.id} must not contain direct nested arrays`
    );

    const restored = deserializeBlocksFromFirestore(serialized.blocks);
    assert.deepEqual(restored, pg.blocks, `Page ${pg.id} blocks should round-trip identically`);
  }

  for (const [key, list] of Object.entries({
    subjects: seed.subjects,
    classes: seed.classes,
    users: seed.users,
    media: seed.media,
    ebooks: seed.ebooks,
    chapters: seed.chapters,
    quizzes: seed.quizzes,
    questions: seed.questions,
    announcements: seed.announcements,
    quizAttempts: seed.quizAttempts,
    activityLogs: seed.activityLogs,
  })) {
    const cleaned = sanitizeForFirestore(list);
    assert.equal(
      hasDirectNestedArray(cleaned),
      false,
      `Seed collection ${key} must not contain direct nested arrays after sanitizeForFirestore`
    );
  }
});

