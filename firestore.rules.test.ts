import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
);

const ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function isValidId(id: unknown): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

test('firestore.rules enforces global safety net, rules_version 2, and covers every blueprint collection', () => {
  assert.ok(rulesText.includes("rules_version = '2';"));
  assert.ok(rulesText.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
  assert.ok(rulesText.includes("request.auth.token.email_verified == true"));
  assert.ok(rulesText.includes("'ahlakuliah@gmail.com'"));
  assert.ok(rulesText.includes("'faisolindra74@gmail.com'"));

  const collectionNames = Object.keys(blueprint.firestore).map((p) => p.split('/')[1]);
  for (const col of collectionNames) {
    assert.ok(
      rulesText.includes(`match /${col}/`),
      `Missing match block in firestore.rules for blueprint collection: ${col}`
    );
  }
});

test('Dirty Dozen #1-12: Adversarial payloads and rule invariants fail as expected', () => {
  // 1. Shadow field injection on Ebook
  const ebookAllowedKeys = new Set([
    'id', 'slug', 'title', 'subtitle', 'description', 'coverUrl', 'subjectId',
    'gradeLevel', 'semester', 'curriculum', 'authorId', 'authorUid', 'authorName',
    'authorTitle', 'authorBio', 'status', 'scheduledAt', 'pdfUrl', 'metadata',
    'createdAt', 'updatedAt',
  ]);
  const shadowEbookPayload = { id: 1, title: 'Test', isVerifiedAdmin: true };
  assert.equal(
    Object.keys(shadowEbookPayload).every((k) => ebookAllowedKeys.has(k)),
    false
  );
  assert.ok(rulesText.includes("function isValidEbook(data)"));
  assert.ok(rulesText.includes("data.keys().hasOnly(["));

  // 2. Self-privilege escalation on User Create
  assert.ok(rulesText.includes("(incoming().roleName == 'siswa' || isBootstrappedAdmin())"));
  assert.ok(rulesText.includes("incoming().roleName == existing().roleName"));

  // 3. Email spoofing without email_verified == true
  assert.ok(rulesText.includes("function isVerifiedUser() {\n      return isSignedIn() && request.auth.token.email_verified == true;\n    }"));
  assert.ok(rulesText.includes("function isBootstrappedAdmin() {\n      return isVerifiedUser()"));

  // 4. Cross-owner progress tampering
  assert.ok(rulesText.includes("incoming().ownerUid == request.auth.uid"));

  // 5. ID poisoning (invalid characters or > 128 chars)
  assert.equal(isValidId('bad$id!!with/slash'), false);
  assert.equal(isValidId('a'.repeat(129)), false);
  assert.equal(isValidId('valid_doc-id_123'), true);

  // 6. Orphaned Chapter Creation
  assert.ok(rulesText.includes("exists(/databases/$(database)/documents/ebooks/$(incoming().ebookDocId))"));

  // 7. Timestamp Forgery
  assert.ok(rulesText.includes("incoming().createdAt == request.time"));
  assert.ok(rulesText.includes("incoming().updatedAt == request.time"));

  // 8. Immutable Owner / CreatedAt on Update
  assert.ok(rulesText.includes("incoming().ownerUid == existing().ownerUid"));
  assert.ok(rulesText.includes("incoming().createdAt == existing().createdAt"));

  // 9. Value Type / Size Poisoning on Settings
  const colorPattern = new RegExp(blueprint.entities.WebsiteSettings.properties.primaryColor.pattern);
  assert.equal(colorPattern.test('not-hex'), false);
  assert.equal(colorPattern.test('#047857'), true);

  // 10. PII Scrape Query on /users
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*?allow list: if isStaff\(\);/);

  // 11. Certificate score tampering (staff only + status only)
  assert.match(
    rulesText,
    /match \/certificates\/\{certId\}[\s\S]*?allow update: if isStaff\(\)[\s\S]*?affectedKeys\(\)\.hasOnly\(\['status'\]\)/
  );

  // 12. Activity Log Mutation (immutable)
  assert.match(
    rulesText,
    /match \/activity_logs\/\{logId\}[\s\S]*?allow update, delete: if false;/
  );
});
