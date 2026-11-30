import { Router } from 'express';
import crypto from 'crypto';
import { desc, eq, asc, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  users,
  classes,
  subjects,
  ebooks,
  chapters,
  pages,
  quizzes,
  questions,
  quizAttempts,
  studentAnswers,
  studentProgress,
  reflections,
  certificates,
  announcements,
  media,
  websiteSettings,
  activityLogs,
} from '../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { hashPassword } from '../lib/auth-crypto.ts';
import { recordActivity } from '../db/repository.ts';
import { sanitizeExternalUrl } from '../utils/scoring.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(['super_admin', 'guru']));

// 1. Dashboard Analytics Summary
adminRouter.get('/dashboard', async (_req: AuthRequest, res) => {
  try {
    const [
      allUsers,
      allEbooks,
      allSubjects,
      allClasses,
      allQuizzes,
      allAttempts,
      allProgress,
      allCerts,
      recentLogs,
    ] = await Promise.all([
      db.select({ id: users.id, roleName: users.roleName, isActive: users.isActive }).from(users),
      db.select({ id: ebooks.id, title: ebooks.title, status: ebooks.status, subjectId: ebooks.subjectId }).from(ebooks),
      db.select().from(subjects),
      db.select().from(classes),
      db.select().from(quizzes),
      db.select().from(quizAttempts).orderBy(desc(quizAttempts.completedAt)),
      db.select().from(studentProgress),
      db.select().from(certificates),
      db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(12),
    ]);

    const studentCount = allUsers.filter((u) => u.roleName === 'siswa').length;
    const teacherCount = allUsers.filter((u) => u.roleName === 'guru').length;
    const completedStudentsSet = new Set([
      ...allAttempts.filter((a) => a.passed).map((a) => a.studentName),
      ...allProgress.filter((p) => p.percentComplete >= 80).map((p) => String(p.userId ?? p.guestKey)),
    ]);

    // Average score per subject for chart
    const subjectScoreMap = new Map<string, { total: number; count: number }>();
    for (const att of allAttempts) {
      const eb = allEbooks.find((e) => e.id === att.ebookId);
      const subj = allSubjects.find((s) => s.id === eb?.subjectId);
      const name = subj?.name ?? eb?.title.slice(0, 18) ?? 'Umum';
      const prev = subjectScoreMap.get(name) ?? { total: 0, count: 0 };
      prev.total += att.percentage;
      prev.count += 1;
      subjectScoreMap.set(name, prev);
    }

    const avgScoreBySubject = allSubjects.slice(0, 6).map((s) => {
      const rec = subjectScoreMap.get(s.name);
      return {
        subject: s.name,
        rataRata: rec ? Math.round(rec.total / rec.count) : 0,
        peserta: rec ? rec.count : 0,
      };
    });

    // Learning activity trend (last 7 days + baseline real counts)
    const dayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Ahad'];
    const activityTrend = dayLabels.map((hari, idx) => {
      const attemptsOnSlot = allAttempts.filter((a) => new Date(a.completedAt).getDay() === (idx + 1) % 7).length;
      const progressOnSlot = allProgress.filter((p) => new Date(p.lastAccessedAt).getDay() === (idx + 1) % 7).length;
      return {
        hari,
        aktivitas: attemptsOnSlot + progressOnSlot + (idx === 6 ? allEbooks.length : 0),
        evaluasi: attemptsOnSlot,
      };
    });

    res.json({
      stats: {
        totalSiswa: studentCount,
        totalGuru: teacherCount,
        totalEbook: allEbooks.length,
        publishedEbook: allEbooks.filter((e) => e.status === 'published').length,
        totalMapel: allSubjects.length,
        totalKelas: allClasses.length,
        totalKuis: allQuizzes.length,
        siswaTuntas: completedStudentsSet.size,
        totalSertifikat: allCerts.filter((c) => c.status === 'active').length,
      },
      avgScoreBySubject,
      activityTrend,
      recentLogs,
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Gagal memuat statistik dashboard.' });
  }
});

// 2. E-Books Management
adminRouter.get('/ebooks', async (_req: AuthRequest, res) => {
  try {
    const list = await db.select().from(ebooks).orderBy(desc(ebooks.updatedAt));
    res.json(list);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat daftar e-book.' });
  }
});

adminRouter.post('/ebooks', async (req: AuthRequest, res) => {
  try {
    const {
      title,
      subtitle,
      description,
      coverUrl,
      subjectId,
      gradeLevel,
      semester,
      curriculum,
      authorName,
      authorTitle,
      authorBio,
      status,
      scheduledAt,
      pdfUrl,
      metadata,
    } = req.body;

    if (!title || !description) {
      return res.status(400).json({ error: 'Judul dan deskripsi e-book wajib diisi.' });
    }

    const baseSlug = String(title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const slug = `${baseSlug || 'ebook'}-${Date.now().toString(36)}`;

    const [created] = await db
      .insert(ebooks)
      .values({
        slug,
        title: String(title).trim(),
        subtitle: String(subtitle ?? '').trim(),
        description: String(description).trim(),
        coverUrl: sanitizeExternalUrl(coverUrl) || '/src/assets/images/cover_biologi_sel_1795961153623.jpg',
        subjectId: subjectId ? Number(subjectId) : null,
        gradeLevel: String(gradeLevel || 'XI'),
        semester: String(semester || 'Ganjil'),
        curriculum: String(curriculum || 'Kurikulum Merdeka Madrasah'),
        authorId: req.currentUser!.id,
        authorName: String(authorName || req.currentUser!.fullName).trim(),
        authorTitle: String(authorTitle || 'Guru MA Mafatihul Huda Cipari').trim(),
        authorBio: String(authorBio || '').trim(),
        status: ['draft', 'published', 'archived'].includes(status) ? status : 'draft',
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        pdfUrl: sanitizeExternalUrl(pdfUrl),
        metadata: metadata && typeof metadata === 'object' ? metadata : {
          learningOutcomes: ['Memahami konsep dasar materi secara sistematis.', 'Menerapkan nilai akhlakul karimah terkait materi.'],
          conceptMap: { center: String(title).trim(), branches: [{ title: 'Konsep Dasar', items: ['Pengertian', 'Ruang Lingkup'] }] },
          simulationType: 'fotosintesis',
          flashcards: [],
          glossary: [],
          bibliography: ['Kementerian Agama RI. (2024). Panduan Kurikulum Merdeka Madrasah.'],
        },
      })
      .returning();

    // Auto-create initial Chapter 1 & Page 1 so the WYSIWYG editor is immediately ready
    const [ch1] = await db
      .insert(chapters)
      .values({
        ebookId: created.id,
        orderIndex: 0,
        title: 'Bab 1: Pendahuluan & Konsep Inti',
        subtitle: 'Pengantar materi pembelajaran',
        learningObjectives: ['Memahami konsep utama bab ini.'],
        triggerQuestion: 'Apa manfaat mempelajari materi ini dalam kehidupan sehari-hari?',
        apperception: 'Mari memulai pembelajaran dengan membaca basmalah dan niat menuntut ilmu karena Allah SWT.',
        summary: 'Rangkuman inti materi Bab 1.',
      })
      .returning();

    await db.insert(pages).values({
      chapterId: ch1.id,
      ebookId: created.id,
      orderIndex: 0,
      title: 'Halaman 1: Pengantar Materi',
      layoutType: 'single',
      blocks: [
        { id: 'init-h', type: 'heading', content: { level: 2, text: created.title } },
        { id: 'init-p', type: 'paragraph', content: { text: created.description } },
      ],
    });

    // Auto-create an evaluation container
    await db.insert(quizzes).values({
      ebookId: created.id,
      title: `Evaluasi Akhir: ${created.title}`,
      description: 'Evaluasi pembelajaran siswa.',
      quizType: 'evaluasi',
      durationMinutes: 45,
      passingScore: 75,
      isPublished: true,
    });

    await recordActivity(req.currentUser!, 'CREATE_EBOOK', 'ebook', created.id, `Membuat e-book "${created.title}" (${created.status})`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat e-book baru.' });
  }
});

adminRouter.put('/ebooks/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'ID tidak valid.' });

    const {
      title,
      subtitle,
      description,
      coverUrl,
      subjectId,
      gradeLevel,
      semester,
      curriculum,
      authorName,
      authorTitle,
      authorBio,
      status,
      scheduledAt,
      pdfUrl,
      metadata,
    } = req.body;

    const patch: Record<string, any> = { updatedAt: new Date() };
    if (title !== undefined) patch.title = String(title).trim();
    if (subtitle !== undefined) patch.subtitle = String(subtitle).trim();
    if (description !== undefined) patch.description = String(description).trim();
    if (coverUrl !== undefined) patch.coverUrl = sanitizeExternalUrl(coverUrl);
    if (subjectId !== undefined) patch.subjectId = subjectId ? Number(subjectId) : null;
    if (gradeLevel !== undefined) patch.gradeLevel = String(gradeLevel);
    if (semester !== undefined) patch.semester = String(semester);
    if (curriculum !== undefined) patch.curriculum = String(curriculum);
    if (authorName !== undefined) patch.authorName = String(authorName).trim();
    if (authorTitle !== undefined) patch.authorTitle = String(authorTitle).trim();
    if (authorBio !== undefined) patch.authorBio = String(authorBio).trim();
    if (status !== undefined && ['draft', 'published', 'archived'].includes(status)) patch.status = status;
    if (scheduledAt !== undefined) patch.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
    if (pdfUrl !== undefined) patch.pdfUrl = sanitizeExternalUrl(pdfUrl);
    if (metadata !== undefined) patch.metadata = metadata;

    const [updated] = await db
      .update(ebooks)
      .set(patch)
      .where(eq(ebooks.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'E-book tidak ditemukan.' });
    await recordActivity(req.currentUser!, 'UPDATE_EBOOK', 'ebook', updated.id, `Memperbarui e-book "${updated.title}"`);
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui e-book.' });
  }
});

adminRouter.post('/ebooks/:id/duplicate', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [orig] = await db.select().from(ebooks).where(eq(ebooks.id, id)).limit(1);
    if (!orig) return res.status(404).json({ error: 'E-book tidak ditemukan.' });

    const [copy] = await db
      .insert(ebooks)
      .values({
        slug: `${orig.slug}-salinan-${Date.now().toString(36)}`,
        title: `${orig.title} (Salinan)`,
        subtitle: orig.subtitle,
        description: orig.description,
        coverUrl: orig.coverUrl,
        subjectId: orig.subjectId,
        gradeLevel: orig.gradeLevel,
        semester: orig.semester,
        curriculum: orig.curriculum,
        authorId: req.currentUser!.id,
        authorName: orig.authorName,
        authorTitle: orig.authorTitle,
        authorBio: orig.authorBio,
        status: 'draft',
        pdfUrl: orig.pdfUrl,
        metadata: orig.metadata,
      })
      .returning();

    const origChapters = await db.select().from(chapters).where(eq(chapters.ebookId, id)).orderBy(asc(chapters.orderIndex));
    for (const ch of origChapters) {
      const [newCh] = await db
        .insert(chapters)
        .values({
          ebookId: copy.id,
          orderIndex: ch.orderIndex,
          title: ch.title,
          subtitle: ch.subtitle,
          learningObjectives: ch.learningObjectives,
          triggerQuestion: ch.triggerQuestion,
          apperception: ch.apperception,
          summary: ch.summary,
          islamicValues: ch.islamicValues,
          didYouKnow: ch.didYouKnow,
          realLifeExample: ch.realLifeExample,
          workedExample: ch.workedExample,
          selfActivity: ch.selfActivity,
        })
        .returning();

      const origPages = await db.select().from(pages).where(eq(pages.chapterId, ch.id)).orderBy(asc(pages.orderIndex));
      for (const pg of origPages) {
        await db.insert(pages).values({
          chapterId: newCh.id,
          ebookId: copy.id,
          orderIndex: pg.orderIndex,
          title: pg.title,
          layoutType: pg.layoutType,
          blocks: pg.blocks,
          audioNarrationText: pg.audioNarrationText,
        });
      }
    }

    await recordActivity(req.currentUser!, 'DUPLICATE_EBOOK', 'ebook', copy.id, `Menduplikasi e-book "${orig.title}"`);
    res.status(201).json(copy);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menduplikasi e-book.' });
  }
});

adminRouter.delete('/ebooks/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const [deleted] = await db.delete(ebooks).where(eq(ebooks.id, id)).returning();
    if (!deleted) return res.status(404).json({ error: 'E-book tidak ditemukan.' });
    await recordActivity(req.currentUser!, 'DELETE_EBOOK', 'ebook', id, `Menghapus e-book "${deleted.title}"`);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus e-book.' });
  }
});

// 3. Chapters & Pages (WYSIWYG E-Book Editor)
adminRouter.post('/ebooks/:ebookId/chapters', async (req: AuthRequest, res) => {
  try {
    const ebookId = Number(req.params.ebookId);
    const {
      title,
      subtitle,
      learningObjectives,
      triggerQuestion,
      apperception,
      summary,
      didYouKnow,
      realLifeExample,
      selfActivity,
      islamicValues,
    } = req.body;

    const existing = await db.select({ id: chapters.id }).from(chapters).where(eq(chapters.ebookId, ebookId));
    const [created] = await db
      .insert(chapters)
      .values({
        ebookId,
        orderIndex: existing.length,
        title: String(title || `Bab ${existing.length + 1}`).trim(),
        subtitle: String(subtitle ?? ''),
        learningObjectives: Array.isArray(learningObjectives) ? learningObjectives : [],
        triggerQuestion: String(triggerQuestion ?? ''),
        apperception: String(apperception ?? ''),
        summary: String(summary ?? ''),
        didYouKnow: String(didYouKnow ?? ''),
        realLifeExample: String(realLifeExample ?? ''),
        selfActivity: String(selfActivity ?? ''),
        islamicValues: islamicValues ?? null,
      })
      .returning();

    // Create default first page in this chapter
    const [firstPage] = await db
      .insert(pages)
      .values({
        chapterId: created.id,
        ebookId,
        orderIndex: 0,
        title: `Halaman 1 — ${created.title}`,
        layoutType: 'single',
        blocks: [
          { id: `h-${Date.now()}`, type: 'heading', content: { level: 2, text: created.title } },
          { id: `p-${Date.now()}`, type: 'paragraph', content: { text: 'Tulis penjelasan materi pembelajaran di sini...' } },
        ],
      })
      .returning();

    await recordActivity(req.currentUser!, 'CREATE_CHAPTER', 'chapter', created.id, `Menambah bab "${created.title}"`);
    res.status(201).json({ chapter: created, page: firstPage });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menambah bab baru.' });
  }
});

adminRouter.put('/chapters/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const {
      title,
      subtitle,
      learningObjectives,
      triggerQuestion,
      apperception,
      summary,
      didYouKnow,
      realLifeExample,
      selfActivity,
      islamicValues,
      workedExample,
    } = req.body;

    const [updated] = await db
      .update(chapters)
      .set({
        ...(title !== undefined ? { title: String(title) } : {}),
        ...(subtitle !== undefined ? { subtitle: String(subtitle) } : {}),
        ...(learningObjectives !== undefined ? { learningObjectives } : {}),
        ...(triggerQuestion !== undefined ? { triggerQuestion: String(triggerQuestion) } : {}),
        ...(apperception !== undefined ? { apperception: String(apperception) } : {}),
        ...(summary !== undefined ? { summary: String(summary) } : {}),
        ...(didYouKnow !== undefined ? { didYouKnow: String(didYouKnow) } : {}),
        ...(realLifeExample !== undefined ? { realLifeExample: String(realLifeExample) } : {}),
        ...(selfActivity !== undefined ? { selfActivity: String(selfActivity) } : {}),
        ...(islamicValues !== undefined ? { islamicValues } : {}),
        ...(workedExample !== undefined ? { workedExample } : {}),
      })
      .where(eq(chapters.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Bab tidak ditemukan.' });
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menyimpan perubahan bab.' });
  }
});

adminRouter.delete('/chapters/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(chapters).where(eq(chapters.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus bab.' });
  }
});

adminRouter.post('/chapters/:chapterId/pages', async (req: AuthRequest, res) => {
  try {
    const chapterId = Number(req.params.chapterId);
    const [ch] = await db.select().from(chapters).where(eq(chapters.id, chapterId)).limit(1);
    if (!ch) return res.status(404).json({ error: 'Bab tidak ditemukan.' });

    const existing = await db.select({ id: pages.id }).from(pages).where(eq(pages.chapterId, chapterId));
    const [created] = await db
      .insert(pages)
      .values({
        chapterId,
        ebookId: ch.ebookId,
        orderIndex: existing.length,
        title: String(req.body.title || `Halaman ${existing.length + 1}`),
        layoutType: String(req.body.layoutType || 'single'),
        blocks: Array.isArray(req.body.blocks)
          ? req.body.blocks
          : [{ id: `p-${Date.now()}`, type: 'paragraph', content: { text: 'Mulai menyusun konten halaman ini...' } }],
        audioNarrationText: String(req.body.audioNarrationText ?? ''),
      })
      .returning();

    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat halaman baru.' });
  }
});

adminRouter.put('/pages/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { title, layoutType, blocks, audioNarrationText, orderIndex } = req.body;
    const [updated] = await db
      .update(pages)
      .set({
        ...(title !== undefined ? { title: String(title) } : {}),
        ...(layoutType !== undefined ? { layoutType: String(layoutType) } : {}),
        ...(blocks !== undefined ? { blocks } : {}),
        ...(audioNarrationText !== undefined ? { audioNarrationText: String(audioNarrationText) } : {}),
        ...(orderIndex !== undefined ? { orderIndex: Number(orderIndex) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(pages.id, id))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Halaman tidak ditemukan.' });
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menyimpan halaman.' });
  }
});

adminRouter.put('/ebooks/:ebookId/pages/reorder', async (req: AuthRequest, res) => {
  try {
    const { orderedPageIds } = req.body;
    if (!Array.isArray(orderedPageIds)) {
      return res.status(400).json({ error: 'Daftar urutan halaman tidak valid.' });
    }
    for (let i = 0; i < orderedPageIds.length; i++) {
      const pageId = Number(orderedPageIds[i]);
      if (Number.isFinite(pageId)) {
        await db.update(pages).set({ orderIndex: i }).where(eq(pages.id, pageId));
      }
    }
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal mengatur ulang urutan halaman.' });
  }
});

adminRouter.delete('/pages/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(pages).where(eq(pages.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus halaman.' });
  }
});

// 4. Subjects Management
adminRouter.get('/subjects', async (_req, res) => {
  try {
    const rows = await db.select().from(subjects).orderBy(asc(subjects.name));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat mata pelajaran.' });
  }
});

adminRouter.post('/subjects', async (req: AuthRequest, res) => {
  try {
    const { code, name, category, curriculum, description, teacherName } = req.body;
    if (!code || !name) return res.status(400).json({ error: 'Kode dan nama mata pelajaran wajib diisi.' });
    const [created] = await db
      .insert(subjects)
      .values({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        category: String(category || 'Umum'),
        curriculum: String(curriculum || 'Kurikulum Merdeka Madrasah (KMA 450/2024)'),
        description: String(description || ''),
        teacherName: String(teacherName || ''),
      })
      .returning();
    await recordActivity(req.currentUser!, 'CREATE_SUBJECT', 'subject', created.id, `Menambah mapel "${created.name}"`);
    res.status(201).json(created);
  } catch (error: any) {
    console.error(error);
    res.status(400).json({ error: 'Kode mata pelajaran sudah digunakan atau data tidak valid.' });
  }
});

adminRouter.put('/subjects/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { code, name, category, curriculum, description, teacherName } = req.body;
    const [updated] = await db
      .update(subjects)
      .set({
        ...(code ? { code: String(code).trim().toUpperCase() } : {}),
        ...(name ? { name: String(name).trim() } : {}),
        ...(category ? { category: String(category) } : {}),
        ...(curriculum ? { curriculum: String(curriculum) } : {}),
        ...(description !== undefined ? { description: String(description) } : {}),
        ...(teacherName !== undefined ? { teacherName: String(teacherName) } : {}),
      })
      .where(eq(subjects.id, id))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui mata pelajaran.' });
  }
});

adminRouter.delete('/subjects/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(subjects).where(eq(subjects.id, id));
    await recordActivity(req.currentUser!, 'DELETE_SUBJECT', 'subject', id, 'Menghapus mata pelajaran');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus mata pelajaran.' });
  }
});

// 5. Classes Management
adminRouter.get('/classes', async (_req, res) => {
  try {
    const rows = await db.select().from(classes).orderBy(asc(classes.gradeLevel), asc(classes.name));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat data kelas.' });
  }
});

adminRouter.post('/classes', async (req: AuthRequest, res) => {
  try {
    const { name, gradeLevel, rombel, semester, academicYear, homeroomTeacher } = req.body;
    if (!name || !gradeLevel) return res.status(400).json({ error: 'Nama kelas dan jenjang wajib diisi.' });
    const [created] = await db
      .insert(classes)
      .values({
        name: String(name).trim(),
        gradeLevel: String(gradeLevel),
        rombel: String(rombel || name).trim(),
        semester: String(semester || 'Ganjil'),
        academicYear: String(academicYear || '2026/2027'),
        homeroomTeacher: String(homeroomTeacher || ''),
      })
      .returning();
    await recordActivity(req.currentUser!, 'CREATE_CLASS', 'class', created.id, `Menambah kelas "${created.name}"`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menambah kelas.' });
  }
});

adminRouter.delete('/classes/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(classes).where(eq(classes.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus kelas.' });
  }
});

// 6. Users Management (Guru & Siswa)
adminRouter.get('/users', async (req: AuthRequest, res) => {
  try {
    const roleFilter = req.query.role ? String(req.query.role) : null;
    const list = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        roleName: users.roleName,
        classId: users.classId,
        nisnOrNip: users.nisnOrNip,
        bio: users.bio,
        phone: users.phone,
        assignedSubjects: users.assignedSubjects,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    res.json(roleFilter ? list.filter((u) => u.roleName === roleFilter) : list);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat data pengguna.' });
  }
});

adminRouter.post('/users', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const { email, fullName, password, roleName, classId, nisnOrNip, phone, assignedSubjects } = req.body;
    if (!email || !fullName) return res.status(400).json({ error: 'Email dan nama lengkap wajib diisi.' });
    const role = ['super_admin', 'guru', 'siswa'].includes(roleName) ? roleName : 'siswa';
    const hashed = password && String(password).length >= 6 ? hashPassword(String(password)) : null;

    const [created] = await db
      .insert(users)
      .values({
        uid: `local-${crypto.randomUUID()}`,
        email: String(email).trim().toLowerCase(),
        passwordHash: hashed,
        fullName: String(fullName).trim(),
        roleName: role,
        classId: classId ? Number(classId) : null,
        nisnOrNip: String(nisnOrNip || ''),
        phone: String(phone || ''),
        assignedSubjects: Array.isArray(assignedSubjects) ? assignedSubjects.map(Number) : [],
        isActive: true,
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        roleName: users.roleName,
        classId: users.classId,
        nisnOrNip: users.nisnOrNip,
        isActive: users.isActive,
      });

    await recordActivity(req.currentUser!, 'CREATE_USER', 'user', created.id, `Menambah akun ${role}: ${created.fullName}`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(400).json({ error: 'Email sudah terdaftar atau data tidak valid.' });
  }
});

adminRouter.post('/users/import', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const { rows, defaultRole } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Data CSV kosong.' });
    }
    const role = ['guru', 'siswa'].includes(defaultRole) ? defaultRole : 'siswa';
    let importedCount = 0;
    for (const row of rows.slice(0, 200)) {
      const email = String(row.email || '').trim().toLowerCase();
      const fullName = String(row.fullName || row.nama || '').trim();
      if (!email || !fullName || !email.includes('@')) continue;
      await db
        .insert(users)
        .values({
          uid: `csv-${crypto.randomUUID()}`,
          email,
          fullName,
          roleName: role,
          nisnOrNip: String(row.nisnOrNip || row.nisn || row.nip || ''),
          isActive: true,
        })
        .onConflictDoNothing();
      importedCount += 1;
    }
    await recordActivity(req.currentUser!, 'IMPORT_USERS', 'user', null, `Impor CSV ${importedCount} akun ${role}`);
    res.json({ importedCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal mengimpor data CSV.' });
  }
});

adminRouter.put('/users/:id', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { fullName, roleName, classId, nisnOrNip, phone, isActive, newPassword, assignedSubjects } = req.body;
    const patch: Record<string, any> = { updatedAt: new Date() };
    if (fullName !== undefined) patch.fullName = String(fullName).trim();
    if (roleName && ['super_admin', 'guru', 'siswa'].includes(roleName)) patch.roleName = roleName;
    if (classId !== undefined) patch.classId = classId ? Number(classId) : null;
    if (nisnOrNip !== undefined) patch.nisnOrNip = String(nisnOrNip);
    if (phone !== undefined) patch.phone = String(phone);
    if (typeof isActive === 'boolean') patch.isActive = isActive;
    if (Array.isArray(assignedSubjects)) patch.assignedSubjects = assignedSubjects.map(Number);
    if (newPassword && String(newPassword).length >= 6) {
      patch.passwordHash = hashPassword(String(newPassword));
    }

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        roleName: users.roleName,
        classId: users.classId,
        nisnOrNip: users.nisnOrNip,
        isActive: users.isActive,
      });

    if (!updated) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    await recordActivity(req.currentUser!, 'UPDATE_USER', 'user', id, `Memperbarui profil/akses "${updated.fullName}"`);
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui pengguna.' });
  }
});

adminRouter.delete('/users/:id', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.currentUser!.id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun sendiri.' });
    }
    await db.delete(users).where(eq(users.id, id));
    await recordActivity(req.currentUser!, 'DELETE_USER', 'user', id, 'Menghapus akun pengguna');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus pengguna.' });
  }
});

// 7. Question Bank & Quizzes Management
adminRouter.get('/quizzes', async (_req, res) => {
  try {
    const rows = await db.select().from(quizzes).orderBy(desc(quizzes.createdAt));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat daftar kuis.' });
  }
});

adminRouter.post('/quizzes', async (req: AuthRequest, res) => {
  try {
    const { ebookId, title, description, quizType, durationMinutes, maxAttempts, shuffleQuestions, passingScore } = req.body;
    if (!ebookId || !title) return res.status(400).json({ error: 'E-book dan judul kuis wajib diisi.' });
    const [created] = await db
      .insert(quizzes)
      .values({
        ebookId: Number(ebookId),
        title: String(title).trim(),
        description: String(description || ''),
        quizType: ['latihan', 'kuis', 'evaluasi'].includes(quizType) ? quizType : 'evaluasi',
        durationMinutes: Math.max(5, Number(durationMinutes || 45)),
        maxAttempts: Math.max(1, Number(maxAttempts || 5)),
        shuffleQuestions: Boolean(shuffleQuestions),
        passingScore: Math.min(100, Math.max(10, Number(passingScore || 75))),
        isPublished: true,
      })
      .returning();
    await recordActivity(req.currentUser!, 'CREATE_QUIZ', 'quiz', created.id, `Membuat kuis "${created.title}"`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat kuis.' });
  }
});

adminRouter.put('/quizzes/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { title, durationMinutes, maxAttempts, shuffleQuestions, passingScore, isPublished } = req.body;
    const [updated] = await db
      .update(quizzes)
      .set({
        ...(title ? { title: String(title) } : {}),
        ...(durationMinutes !== undefined ? { durationMinutes: Number(durationMinutes) } : {}),
        ...(maxAttempts !== undefined ? { maxAttempts: Number(maxAttempts) } : {}),
        ...(typeof shuffleQuestions === 'boolean' ? { shuffleQuestions } : {}),
        ...(passingScore !== undefined ? { passingScore: Number(passingScore) } : {}),
        ...(typeof isPublished === 'boolean' ? { isPublished } : {}),
      })
      .where(eq(quizzes.id, id))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui kuis.' });
  }
});

adminRouter.get('/questions', async (req, res) => {
  try {
    const ebookId = req.query.ebookId ? Number(req.query.ebookId) : null;
    const rows = ebookId
      ? await db.select().from(questions).where(eq(questions.ebookId, ebookId)).orderBy(asc(questions.orderIndex))
      : await db.select().from(questions).orderBy(desc(questions.createdAt)).limit(200);
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat bank soal.' });
  }
});

adminRouter.post('/questions', async (req: AuthRequest, res) => {
  try {
    const {
      quizId,
      ebookId,
      subjectId,
      questionType,
      prompt,
      imageUrl,
      options,
      correctAnswer,
      explanation,
      rubric,
      weight,
      difficulty,
    } = req.body;
    if (!prompt || !questionType) {
      return res.status(400).json({ error: 'Pertanyaan dan tipe soal wajib diisi.' });
    }
    const [created] = await db
      .insert(questions)
      .values({
        quizId: quizId ? Number(quizId) : null,
        ebookId: ebookId ? Number(ebookId) : null,
        subjectId: subjectId ? Number(subjectId) : null,
        questionType: String(questionType),
        prompt: String(prompt).trim(),
        imageUrl: sanitizeExternalUrl(imageUrl),
        options: options ?? [],
        correctAnswer: correctAnswer ?? '',
        explanation: String(explanation || ''),
        rubric: String(rubric || ''),
        weight: Math.max(1, Number(weight || 5)),
        difficulty: String(difficulty || 'sedang'),
      })
      .returning();
    await recordActivity(req.currentUser!, 'CREATE_QUESTION', 'question', created.id, `Menambah soal (${created.questionType})`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menambahkan soal.' });
  }
});

adminRouter.delete('/questions/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(questions).where(eq(questions.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus soal.' });
  }
});

// 8. Monitoring, Learning Results & Reflections
adminRouter.get('/results', async (_req, res) => {
  try {
    const [attemptsList, reflectionsList, progressList, answersList] = await Promise.all([
      db.select().from(quizAttempts).orderBy(desc(quizAttempts.completedAt)),
      db.select().from(reflections).orderBy(desc(reflections.createdAt)),
      db.select().from(studentProgress).orderBy(desc(studentProgress.lastAccessedAt)),
      db.select().from(studentAnswers).orderBy(desc(studentAnswers.id)).limit(300),
    ]);
    res.json({
      attempts: attemptsList,
      reflections: reflectionsList,
      progress: progressList,
      answers: answersList,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat hasil pembelajaran.' });
  }
});

adminRouter.put('/student-answers/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { scoreAwarded, teacherFeedback } = req.body;
    const [updated] = await db
      .update(studentAnswers)
      .set({
        scoreAwarded: Number(scoreAwarded ?? 0),
        teacherFeedback: String(teacherFeedback ?? ''),
        isCorrect: Number(scoreAwarded ?? 0) > 0,
      })
      .where(eq(studentAnswers.id, id))
      .returning();
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui penilaian jawaban uraian.' });
  }
});

// 9. Certificates Management
adminRouter.get('/certificates', async (_req, res) => {
  try {
    const rows = await db.select().from(certificates).orderBy(desc(certificates.issuedAt));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat daftar sertifikat.' });
  }
});

adminRouter.put('/certificates/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = req.body.status === 'revoked' ? 'revoked' : 'active';
    const [updated] = await db
      .update(certificates)
      .set({ status })
      .where(eq(certificates.id, id))
      .returning();
    await recordActivity(req.currentUser!, 'UPDATE_CERTIFICATE', 'certificate', id, `Mengubah status sertifikat menjadi ${status}`);
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal mengubah status sertifikat.' });
  }
});

// 10. Announcements Management
adminRouter.get('/announcements', async (_req, res) => {
  try {
    const rows = await db.select().from(announcements).orderBy(desc(announcements.isPinned), desc(announcements.createdAt));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat pengumuman.' });
  }
});

adminRouter.post('/announcements', async (req: AuthRequest, res) => {
  try {
    const { title, content, category, targetRole, imageUrl, attachmentName, attachmentUrl, isPinned } = req.body;
    if (!title || !content) return res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
    const [created] = await db
      .insert(announcements)
      .values({
        title: String(title).trim(),
        content: String(content).trim(),
        category: ['umum', 'ujian', 'tugas', 'ebook'].includes(category) ? category : 'umum',
        targetRole: ['semua', 'siswa', 'guru'].includes(targetRole) ? targetRole : 'semua',
        imageUrl: sanitizeExternalUrl(imageUrl),
        attachmentName: String(attachmentName || ''),
        attachmentUrl: sanitizeExternalUrl(attachmentUrl),
        authorName: req.currentUser!.fullName,
        isPinned: Boolean(isPinned),
      })
      .returning();
    await recordActivity(req.currentUser!, 'CREATE_ANNOUNCEMENT', 'announcement', created.id, `Menerbitkan pengumuman "${created.title}"`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal membuat pengumuman.' });
  }
});

adminRouter.delete('/announcements/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(announcements).where(eq(announcements.id, id));
    await recordActivity(req.currentUser!, 'DELETE_ANNOUNCEMENT', 'announcement', id, 'Menghapus pengumuman');
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus pengumuman.' });
  }
});

// 11. Media Library
adminRouter.get('/media', async (_req, res) => {
  try {
    const rows = await db.select().from(media).orderBy(desc(media.createdAt));
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat media library.' });
  }
});

adminRouter.post('/media', async (req: AuthRequest, res) => {
  try {
    const { title, fileType, mimeType, url, sizeBytes } = req.body;
    const safeUrl = sanitizeExternalUrl(url);
    if (!title || !safeUrl) {
      return res.status(400).json({ error: 'Judul dan URL/data file valid wajib disediakan.' });
    }
    const [created] = await db
      .insert(media)
      .values({
        title: String(title).trim(),
        fileType: ['image', 'pdf', 'audio', 'video', 'document'].includes(fileType) ? fileType : 'image',
        mimeType: String(mimeType || 'image/jpeg'),
        url: safeUrl,
        sizeBytes: Number(sizeBytes || 0),
        uploadedById: req.currentUser!.id,
      })
      .returning();
    await recordActivity(req.currentUser!, 'UPLOAD_MEDIA', 'media', created.id, `Mengunggah media "${created.title}"`);
    res.status(201).json(created);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menyimpan media.' });
  }
});

adminRouter.delete('/media/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(media).where(eq(media.id, id));
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menghapus media.' });
  }
});

// 12. Website Settings (Super Admin Only)
adminRouter.put('/settings', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const existing = await db.select().from(websiteSettings).limit(1);
    const s = req.body;
    const patch = {
      schoolName: String(s.schoolName || 'MA Mafatihul Huda Cipari, Cilacap').trim(),
      slogan: String(s.slogan || 'Belajar Interaktif, Berprestasi, Berkarakter Islami.').trim(),
      logoUrl: sanitizeExternalUrl(s.logoUrl),
      faviconUrl: sanitizeExternalUrl(s.faviconUrl),
      primaryColor: /^#[0-9A-Fa-f]{6}$/.test(String(s.primaryColor)) ? String(s.primaryColor) : '#047857',
      themeMode: s.themeMode === 'dark' ? 'dark' : 'light',
      bannerUrl: sanitizeExternalUrl(s.bannerUrl) || '/src/assets/images/hero_madrasah_campus_1795961153542.jpg',
      contactEmail: String(s.contactEmail || ''),
      contactPhone: String(s.contactPhone || ''),
      address: String(s.address || ''),
      activeAcademicYear: String(s.activeAcademicYear || '2026/2027'),
      activeSemester: s.activeSemester === 'Genap' ? 'Genap' : 'Ganjil',
      principalName: String(s.principalName || 'H. Ahmad Fauzi, M.Pd.I'),
      principalSignatureUrl: sanitizeExternalUrl(s.principalSignatureUrl),
      certificatePrefix: String(s.certificatePrefix || 'MA-MH/EBOOK'),
      certificateMinScore: Math.min(100, Math.max(0, Number(s.certificateMinScore ?? 70))),
      footerText: String(s.footerText || '© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.'),
      developerInfo: String(s.developerInfo || ''),
      maintenanceMode: Boolean(s.maintenanceMode),
      updatedAt: new Date(),
    };

    const [updated] = existing[0]
      ? await db.update(websiteSettings).set(patch).where(eq(websiteSettings.id, existing[0].id)).returning()
      : await db.insert(websiteSettings).values(patch).returning();

    await recordActivity(req.currentUser!, 'UPDATE_SETTINGS', 'website_settings', updated.id, 'Memperbarui identitas & pengaturan website');
    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menyimpan pengaturan website.' });
  }
});

// 13. Backup & Restore (Super Admin Only)
adminRouter.get('/backup', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const [allSettings, allSubjects, allClasses, allEbooks, allAnnouncements, allQuizzes, allCertificates] = await Promise.all([
      db.select().from(websiteSettings),
      db.select().from(subjects),
      db.select().from(classes),
      db.select().from(ebooks),
      db.select().from(announcements),
      db.select().from(quizzes),
      db.select().from(certificates),
    ]);

    await recordActivity(req.currentUser!, 'BACKUP_DATABASE', 'system', null, 'Mengunduh arsip backup JSON PostgreSQL');
    res.json({
      exportedAt: new Date().toISOString(),
      school: 'MA Mafatihul Huda Cipari, Cilacap',
      counts: {
        subjects: allSubjects.length,
        classes: allClasses.length,
        ebooks: allEbooks.length,
        announcements: allAnnouncements.length,
        quizzes: allQuizzes.length,
        certificates: allCertificates.length,
      },
      data: {
        websiteSettings: allSettings,
        subjects: allSubjects,
        classes: allClasses,
        announcements: allAnnouncements,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal mengekspor backup database.' });
  }
});

adminRouter.post('/restore', requireRole(['super_admin']), async (req: AuthRequest, res) => {
  try {
    const payload = req.body?.data;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ error: 'Format file backup JSON tidak valid.' });
    }
    let restoredItems = 0;
    if (Array.isArray(payload.subjects)) {
      for (const s of payload.subjects) {
        if (!s.code || !s.name) continue;
        await db
          .insert(subjects)
          .values({
            code: String(s.code),
            name: String(s.name),
            category: String(s.category || 'Umum'),
            curriculum: String(s.curriculum || 'Kurikulum Merdeka Madrasah'),
            description: String(s.description || ''),
            teacherName: String(s.teacherName || ''),
          })
          .onConflictDoNothing();
        restoredItems += 1;
      }
    }
    if (Array.isArray(payload.announcements)) {
      for (const a of payload.announcements) {
        if (!a.title || !a.content) continue;
        const exists = await db
          .select({ id: announcements.id })
          .from(announcements)
          .where(sql`lower(${announcements.title}) = lower(${String(a.title)})`)
          .limit(1);
        if (!exists[0]) {
          await db.insert(announcements).values({
            title: String(a.title),
            content: String(a.content),
            category: String(a.category || 'umum'),
            targetRole: String(a.targetRole || 'semua'),
            authorName: String(a.authorName || req.currentUser!.fullName),
            isPinned: Boolean(a.isPinned),
          });
          restoredItems += 1;
        }
      }
    }
    await recordActivity(req.currentUser!, 'RESTORE_DATABASE', 'system', null, `Memulihkan ${restoredItems} entri dari arsip backup`);
    res.json({ success: true, restoredItems });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memulihkan data backup.' });
  }
});

// 14. Activity Logs
adminRouter.get('/activity-logs', async (_req, res) => {
  try {
    const rows = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(100);
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memuat log aktivitas.' });
  }
});
