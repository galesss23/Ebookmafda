import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  roles,
  classes,
  subjects,
  users,
  ebooks,
  chapters,
  pages,
  quizzes,
  questions,
  media,
  announcements,
  websiteSettings,
  quizAttempts,
  activityLogs,
} from './schema.ts';
import {
  BIOLOGI_QUESTIONS,
  FIQIH_QUESTIONS,
  FISIKA_QUESTIONS,
  MATEMATIKA_QUESTIONS,
  type SeedQuestionItem,
} from './seed-data-questions.ts';

let seedPromise: Promise<void> | null = null;

async function insertQuizWithQuestions(
  ebookId: number,
  subjectId: number,
  title: string,
  description: string,
  items: SeedQuestionItem[]
) {
  const [quiz] = await db
    .insert(quizzes)
    .values({
      ebookId,
      title,
      description,
      quizType: 'evaluasi',
      durationMinutes: 45,
      maxAttempts: 5,
      shuffleQuestions: false,
      passingScore: 75,
      isPublished: true,
    })
    .returning();

  for (let i = 0; i < items.length; i++) {
    const q = items[i];
    await db.insert(questions).values({
      quizId: quiz.id,
      ebookId,
      subjectId,
      questionType: q.questionType,
      prompt: q.prompt,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      rubric: q.rubric ?? '',
      weight: q.weight,
      difficulty: q.difficulty,
      orderIndex: i,
    });
  }
  return quiz;
}

async function runSeed() {
  const [{ value: settingsCount }] = await db
    .select({ value: count() })
    .from(websiteSettings);

  if (settingsCount > 0) {
    return;
  }

  // 1. Roles
  await db
    .insert(roles)
    .values([
      {
        name: 'super_admin',
        label: 'Super Admin',
        description: 'Akses penuh mengelola pengguna, e-book, pengaturan website, dan backup database.',
        permissions: ['all'],
      },
      {
        name: 'guru',
        label: 'Guru',
        description: 'Membuat dan mengedit e-book, bank soal, evaluasi, dan memantau progres siswa.',
        permissions: ['ebooks:write', 'quizzes:write', 'reports:read', 'certificates:issue'],
      },
      {
        name: 'siswa',
        label: 'Siswa',
        description: 'Mengakses perpustakaan e-book, mengerjakan kuis, refleksi, dan mengunduh sertifikat.',
        permissions: ['ebooks:read', 'quizzes:attempt', 'reflections:write', 'certificates:read'],
      },
    ])
    .onConflictDoNothing();

  // 2. Website Settings
  await db.insert(websiteSettings).values({
    schoolName: 'MA Mafatihul Huda Cipari, Cilacap',
    slogan: 'Belajar Interaktif, Berprestasi, Berkarakter Islami.',
    primaryColor: '#047857',
    themeMode: 'light',
    bannerUrl: '/src/assets/images/hero_madrasah_campus_1795961153542.jpg',
    contactEmail: 'info@mamafatihulhudacipari.sch.id',
    contactPhone: '(0280) 6261-104',
    address: 'Jl. Raya Cipari No. 45, Kec. Cipari, Kab. Cilacap, Jawa Tengah 53262',
    activeAcademicYear: '2026/2027',
    activeSemester: 'Ganjil',
    principalName: 'H. Ahmad Fauzi, M.Pd.I',
    certificatePrefix: 'MA-MH/EBOOK',
    certificateMinScore: 70,
    footerText: '© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.',
    developerInfo: 'Tim Pengembangan Media Digital MA Mafatihul Huda Cipari',
    maintenanceMode: false,
  });

  // 3. Classes
  const insertedClasses = await db
    .insert(classes)
    .values([
      { name: 'X Fase E-1', gradeLevel: 'X', rombel: 'Fase E-1', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'Ustaz H. M. Luthfi Hakim, Lc., M.Pd.I' },
      { name: 'X Fase E-2', gradeLevel: 'X', rombel: 'Fase E-2', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'Siti Aminah, S.Pd' },
      { name: 'XI IPA 1', gradeLevel: 'XI', rombel: 'IPA 1', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'Siti Rahmawati, S.Pd., M.Si' },
      { name: 'XI IPS 1', gradeLevel: 'XI', rombel: 'IPS 1', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'Ahmad Syarifuddin, M.Pd' },
      { name: 'XI Keagamaan', gradeLevel: 'XI', rombel: 'Keagamaan', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'KH. Muhyiddin, M.Ag' },
      { name: 'XII IPA 1', gradeLevel: 'XII', rombel: 'IPA 1', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'Dra. Hj. Nurul Hidayah, M.Pd' },
      { name: 'XII IPS 1', gradeLevel: 'XII', rombel: 'IPS 1', semester: 'Ganjil', academicYear: '2026/2027', homeroomTeacher: 'Budi Santoso, M.Pd' },
    ])
    .returning();

  const clsX = insertedClasses[0];
  const clsXI = insertedClasses[2];
  const clsXII = insertedClasses[5];

  // 4. Subjects
  const insertedSubjects = await db
    .insert(subjects)
    .values([
      { code: 'BIO-MA', name: 'Biologi', category: 'MIPA', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Kajian ilmiah struktur sel, metabolisme, genetika, dan ekosistem bernuansa tadabbur alam.', teacherName: 'Siti Rahmawati, S.Pd., M.Si', iconName: 'Leaf' },
      { code: 'FQH-MA', name: 'Fiqih', category: 'PAI & Bahasa Arab', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Pemahaman hukum Islam tentang ibadah, muamalah syariah, zakat, dan etika ekonomi modern.', teacherName: 'H. M. Luthfi Hakim, Lc., M.Pd.I', iconName: 'Scale' },
      { code: 'FIS-MA', name: 'Fisika', category: 'MIPA', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Eksplorasi hukum mekanika, gelombang cahaya, optik geometri, dan energi terbarukan.', teacherName: 'Ahmad Syarifuddin, M.Pd', iconName: 'Sparkles' },
      { code: 'MTK-MA', name: 'Matematika', category: 'Umum', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Penalaran aljabar, geometri transformasi, kalkulus, dan keteraturan rasio dalam seni Islam.', teacherName: 'Dra. Hj. Nurul Hidayah, M.Pd', iconName: 'Compass' },
      { code: 'AQH-MA', name: 'Al-Qur\'an Hadis', category: 'PAI & Bahasa Arab', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Kajian tafsir tematik, ilmu hadis, dan pengamalan nilai Al-Qur\'an dalam kehidupan remaja.', teacherName: 'KH. Muhyiddin, M.Ag', iconName: 'BookOpen' },
      { code: 'AKA-MA', name: 'Akidah Akhlak', category: 'PAI & Bahasa Arab', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Penguatan tauhid, akhlakul karimah, etika digital, dan karakter pelajar rahmatan lil alamin.', teacherName: 'Siti Aminah, S.Pd', iconName: 'Heart' },
      { code: 'BIN-MA', name: 'Bahasa Indonesia', category: 'Umum', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Literasi kritis, karya tulis ilmiah madrasah, dan komunikasi publik yang santun.', teacherName: 'Budi Santoso, M.Pd', iconName: 'PenTool' },
      { code: 'SKI-MA', name: 'Sejarah Kebudayaan Islam', category: 'PAI & Bahasa Arab', curriculum: 'Kurikulum Merdeka Madrasah (KMA 450/2024)', description: 'Peradaban Islam klasik, kejayaan ilmuwan Muslim, dan dakwah Islam Nusantara.', teacherName: 'H. M. Luthfi Hakim, Lc., M.Pd.I', iconName: 'Landmark' },
    ])
    .returning();

  const subjBio = insertedSubjects[0];
  const subjFiqih = insertedSubjects[1];
  const subjFisika = insertedSubjects[2];
  const subjMat = insertedSubjects[3];

  // 5. Initial Directory Profiles (Teachers & Students — no hardcoded passwords)
  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'seed-guru-bio',
        email: 'siti.rahmawati@mamafatihulhudacipari.sch.id',
        fullName: 'Siti Rahmawati, S.Pd., M.Si',
        roleName: 'guru',
        nisnOrNip: '198604122014022001',
        bio: 'Guru Biologi MA Mafatihul Huda Cipari, pembina KSM Biologi & Madrasah Adiwiyata.',
        assignedSubjects: [subjBio.id],
        isActive: true,
      },
      {
        uid: 'seed-guru-fiqih',
        email: 'luthfi.hakim@mamafatihulhudacipari.sch.id',
        fullName: 'H. M. Luthfi Hakim, Lc., M.Pd.I',
        roleName: 'guru',
        nisnOrNip: '198209172011011004',
        bio: 'Pengampu Fiqih dan Ekonomi Syariah MA Mafatihul Huda Cipari, lulusan Universitas Al-Azhar Kairo.',
        assignedSubjects: [subjFiqih.id],
        isActive: true,
      },
      {
        uid: 'seed-guru-fisika',
        email: 'ahmad.syarifuddin@mamafatihulhudacipari.sch.id',
        fullName: 'Ahmad Syarifuddin, M.Pd',
        roleName: 'guru',
        nisnOrNip: '198907052016031002',
        bio: 'Guru Fisika dan pembina Karya Ilmiah Remaja (KIR) MA Mafatihul Huda Cipari.',
        assignedSubjects: [subjFisika.id],
        isActive: true,
      },
      {
        uid: 'seed-guru-mat',
        email: 'nurul.hidayah@mamafatihulhudacipari.sch.id',
        fullName: 'Dra. Hj. Nurul Hidayah, M.Pd',
        roleName: 'guru',
        nisnOrNip: '197811222005012003',
        bio: 'Guru Matematika senior dan koordinator kurikulum MA Mafatihul Huda Cipari.',
        assignedSubjects: [subjMat.id],
        isActive: true,
      },
      {
        uid: 'seed-siswa-1',
        email: 'aisyah.putri@siswa.mamafatihulhudacipari.sch.id',
        fullName: 'Aisyah Rahma Putri',
        roleName: 'siswa',
        classId: clsXI.id,
        nisnOrNip: '0094512831',
        isActive: true,
      },
      {
        uid: 'seed-siswa-2',
        email: 'muhammad.farhan@siswa.mamafatihulhudacipari.sch.id',
        fullName: 'Muhammad Farhan Al-Faruq',
        roleName: 'siswa',
        classId: clsX.id,
        nisnOrNip: '0103829174',
        isActive: true,
      },
      {
        uid: 'seed-siswa-3',
        email: 'zahra.nabila@siswa.mamafatihulhudacipari.sch.id',
        fullName: 'Zahra Nabila Khairunnisa',
        roleName: 'siswa',
        classId: clsXII.id,
        nisnOrNip: '0087712945',
        isActive: true,
      },
    ])
    .returning();

  const guruBio = insertedUsers[0];
  const guruFiqih = insertedUsers[1];
  const guruFisika = insertedUsers[2];
  const guruMat = insertedUsers[3];
  const siswa1 = insertedUsers[4];
  const siswa2 = insertedUsers[5];
  const siswa3 = insertedUsers[6];

  // 6. Media Library
  await db.insert(media).values([
    {
      title: 'Kampus & Perpustakaan MA Mafatihul Huda Cipari',
      fileType: 'image',
      mimeType: 'image/jpeg',
      url: '/src/assets/images/hero_madrasah_campus_1795961153542.jpg',
      sizeBytes: 245000,
      uploadedById: guruBio.id,
    },
    {
      title: 'Sampul E-Book Biologi: Sel & Fotosintesis',
      fileType: 'image',
      mimeType: 'image/jpeg',
      url: '/src/assets/images/cover_biologi_sel_1795961153623.jpg',
      sizeBytes: 198000,
      uploadedById: guruBio.id,
    },
    {
      title: 'Sampul E-Book Fiqih Muamalah & Zakat',
      fileType: 'image',
      mimeType: 'image/jpeg',
      url: '/src/assets/images/cover_fiqih_muamalah_1795961152906.jpg',
      sizeBytes: 210000,
      uploadedById: guruFiqih.id,
    },
    {
      title: 'Sampul E-Book Fisika: Cahaya & Optik Prisma',
      fileType: 'image',
      mimeType: 'image/jpeg',
      url: '/src/assets/images/cover_fisika_optik_1795961153474.jpg',
      sizeBytes: 204000,
      uploadedById: guruFisika.id,
    },
    {
      title: 'Sampul E-Book Matematika: Geometri & Rasio Emas',
      fileType: 'image',
      mimeType: 'image/jpeg',
      url: '/src/assets/images/cover_matematika_geometri_1795961152504.jpg',
      sizeBytes: 186000,
      uploadedById: guruMat.id,
    },
  ]);

  // 7. E-Books (4 Rich Published E-Books)
  const [ebookBio] = await db
    .insert(ebooks)
    .values({
      slug: 'biologi-xi-sel-dan-fotosintesis',
      title: 'Struktur Sel, Transpor Membran & Fotosintesis',
      subtitle: 'Menyingkap Rahasia Pabrik Kehidupan Tumbuhan dalam Perspektif Sains & Al-Qur\'an',
      description: 'E-book interaktif Biologi kelas XI yang membedah organisasi organel sel tumbuhan, mekanisme difusi-osmosis, serta reaksi terang dan gelap fotosintesis dilengkapi laboratorium simulasi interaktif dan 30 butir evaluasi.',
      coverUrl: '/src/assets/images/cover_biologi_sel_1795961153623.jpg',
      subjectId: subjBio.id,
      gradeLevel: 'XI',
      semester: 'Ganjil',
      curriculum: 'Kurikulum Merdeka Madrasah (Fase F)',
      authorId: guruBio.id,
      authorName: 'Siti Rahmawati, S.Pd., M.Si',
      authorTitle: 'Guru Biologi MA Mafatihul Huda Cipari',
      authorBio: 'Pendidik Biologi berpengalaman 14 tahun, pembina Kompetisi Sains Madrasah (KSM) tingkat Provinsi Jawa Tengah, dan penggerak Madrasah Adiwiyata.',
      status: 'published',
      metadata: {
        learningOutcomes: [
          'Menganalisis struktur dan fungsi organel sel tumbuhan serta keterkaitannya dengan proses fisiologis.',
          'Membedakan mekanisme transpor pasif (difusi, osmosis) dan transpor aktif melalui membran selektif permeabel.',
          'Menguraikan tahapan reaksi terang (tilakoid) dan siklus Calvin (stroma) beserta faktor pembatas laju fotosintesis.',
          'Menunjukkan rasa syukur, tanggung jawab ekologis, dan akhlak menjaga kelestarian alam sebagai pengamalan QS. Al-An\'am: 99.',
        ],
        conceptMap: {
          center: 'Biologi Sel & Fotosintesis',
          branches: [
            { title: 'Struktur Sel Tumbuhan', items: ['Dinding Sel Selulosa', 'Membran Fosfolipid', 'Kloroplas & Vakuola'] },
            { title: 'Transpor Membran', items: ['Difusi Sederhana', 'Osmosis & Turgor', 'Transpor Aktif (ATP)'] },
            { title: 'Fotosintesis', items: ['Reaksi Terang (Tilakoid)', 'Siklus Calvin (Stroma)', 'Faktor Pembatas (Cahaya, CO₂, Suhu)'] },
            { title: 'Integrasi Keislaman', items: ['Tadabbur QS. Al-An\'am: 99', 'Amanah Khalifah Lingkungan', 'Kejujuran Ilmiah'] },
          ],
        },
        videos: [
          {
            title: 'Mekanisme Fotosintesis: Reaksi Terang & Siklus Calvin',
            youtubeId: 'sQK3Yr4Sc_k',
            duration: '13:14',
            description: 'Visualisasi ilmiah perjalanan foton cahaya di membran tilakoid hingga pembentukan glukosa di stroma.',
          },
          {
            title: 'Transpor Membran: Difusi, Osmosis & Transpor Aktif',
            youtubeId: 'Ptmlvtei8hw',
            duration: '07:45',
            description: 'Memahami cara membran plasma mengatur keluar masuknya air dan nutrien sel.',
          },
        ],
        simulationType: 'fotosintesis',
        flashcards: [
          { id: 'f1', front: 'Kloroplas', back: 'Organel bermembran ganda tempat berlangsungnya fotosintesis; berisi grana (tilakoid) dan stroma.', category: 'Organel Sel' },
          { id: 'f2', front: 'Osmosis', back: 'Perpindahan molekul air dari larutan hipotonis ke hipertonis melalui membran semipermeabel.', category: 'Transpor Membran' },
          { id: 'f3', front: 'Plasmolisis', back: 'Terlepasnya membran plasma dari dinding sel tumbuhan akibat kehilangan air di lingkungan hipertonis.', category: 'Transpor Membran' },
          { id: 'f4', front: 'Fotolisis Air', back: 'Pemecahan molekul H₂O oleh energi cahaya di Fotosistem II yang menghasilkan elektron, H⁺, dan gas O₂.', category: 'Fotosintesis' },
          { id: 'f5', front: 'Siklus Calvin', back: 'Tahap reaksi gelap di stroma yang memfiksasi CO₂ menggunakan ATP dan NADPH untuk membentuk glukosa.', category: 'Fotosintesis' },
          { id: 'f6', front: 'Khadhiran (QS. Al-An\'am: 99)', back: 'Istilah Al-Qur\'an tentang zat hijau tumbuhan (klorofil) yang menjadi sumber pangan makhluk hidup.', category: 'Integrasi Islam' },
        ],
        dragDropActivity: {
          instruction: 'Kelompokkan setiap istilah biologis berikut ke dalam kategori yang paling tepat:',
          categories: ['Reaksi Terang', 'Siklus Calvin (Reaksi Gelap)', 'Transpor Membran'],
          items: [
            { id: 'd1', text: 'Fotolisis H₂O menghasilkan O₂', category: 'Reaksi Terang' },
            { id: 'd2', text: 'Berlangsung di membran tilakoid', category: 'Reaksi Terang' },
            { id: 'd3', text: 'Fiksasi CO₂ oleh enzim RuBisCO', category: 'Siklus Calvin (Reaksi Gelap)' },
            { id: 'd4', text: 'Sintesis glukosa di stroma', category: 'Siklus Calvin (Reaksi Gelap)' },
            { id: 'd5', text: 'Osmosis air menjaga turgor sel', category: 'Transpor Membran' },
            { id: 'd6', text: 'Pompa ion melawan gradien pakai ATP', category: 'Transpor Membran' },
          ],
        },
        glossary: [
          { term: 'ATP (Adenosin Trifosfat)', definition: 'Molekul pembawa energi utama di dalam sel hidup.' },
          { term: 'Difusi', definition: 'Perpindahan partikel zat terlarut dari konsentrasi tinggi ke konsentrasi rendah secara spontan.' },
          { term: 'Klorofil', definition: 'Pigmen hijau pada membran tilakoid yang menyerap cahaya merah dan biru untuk fotosintesis.' },
          { term: 'Osmosis', definition: 'Difusi pelarut (air) melintasi membran semipermeabel dari hipotonis ke hipertonis.' },
          { term: 'Plasmolisis', definition: 'Penyusutan protoplasma sel tumbuhan ketika berada di larutan hipertonis.' },
          { term: 'Stroma', definition: 'Cairan matriks di dalam kloroplas tempat berlangsungnya siklus Calvin.' },
          { term: 'Turgor', definition: 'Tekanan air dari dalam vakuola terhadap dinding sel yang membuat daun dan batang berdiri tegak.' },
        ],
        bibliography: [
          'Campbell, N. A., Urry, L. A., Cain, M. L., Wasserman, S. A., Minorsky, P. V., & Orr, R. B. (2020). Biology (12th ed.). Pearson Education.',
          'Kementerian Agama Republik Indonesia. (2024). Panduan Implementasi Kurikulum Merdeka pada Madrasah (KMA No. 450 Tahun 2024). Jakarta: Direktorat KSKK Madrasah.',
          'Lajnah Pentashihan Mushaf Al-Qur\'an Kemenag RI. (2019). Al-Qur\'an dan Terjemahannya Edisi Penyempurnaan.',
          'Taiz, L., Zeiger, E., Møller, I. M., & Murphy, A. (2018). Plant Physiology and Development (6th ed.). Oxford University Press.',
        ],
        islamicQuote: {
          arabic: 'وَهُوَ الَّذِي أَنزَلَ مِنَ السَّمَاءِ مَاءً فَأَخْرَجْنَا بِهِ نَبَاتَ كُلِّ شَيْءٍ فَأَخْرَجْنَا مِنْهُ خَضِرًا نُّخْرِجُ مِنْهُ حَبًّا مُّتَرَاكِبًا',
          translation: 'Dan Dialah yang menurunkan air dari langit, lalu Kami tumbuhkan dengan air itu segala macam tumbuh-tumbuhan, maka Kami keluarkan dari tumbuh-tumbuhan itu tanaman yang menghijau (khadhiran). Kami keluarkan dari tanaman yang menghijau itu butir yang banyak.',
          source: 'QS. Al-An\'am (6): 99',
        },
        teacherProfile: {
          education: 'S1 Pendidikan Biologi UNY · S2 Biologi Universitas Gadjah Mada',
          experience: '14 Tahun Mengajar di MA Mafatihul Huda Cipari, Pembina KSM Biologi',
          motto: 'Mempelajari sel adalah membaca tanda-tanda keagungan Sang Pencipta.',
          email: 'siti.rahmawati@mamafatihulhudacipari.sch.id',
        },
      },
    })
    .returning();

  // Chapters & Pages for Biology E-Book
  const [bioCh1] = await db
    .insert(chapters)
    .values({
      ebookId: ebookBio.id,
      orderIndex: 0,
      title: 'Bab 1: Arsitektur Sel Tumbuhan & Transpor Membran',
      subtitle: 'Memahami unit struktural kehidupan dan kecerdasan gerbang membran plasma',
      learningObjectives: [
        'Mengidentifikasi bagian-bagian khas sel tumbuhan (dinding sel, kloroplas, vakuola sentral).',
        'Menjelaskan cara kerja difusi, osmosis, dan transpor aktif pada jaringan tumbuhan.',
      ],
      triggerQuestion: 'Mengapa sayur bayam yang layu di pagi hari bisa kembali segar dan renyah setelah direndam air bersih, tetapi justru semakin layu jika direndam larutan garam pekat?',
      apperception: 'Setiap hari kita menyaksikan tanaman di halaman MA Mafatihul Huda berdiri tegak menghadap sinar matahari. Rahasianya terletak pada jutaan sel mikroskopis yang mengatur keluar masuknya air dan mineral secara presisi.',
      summary: 'Sel tumbuhan memiliki dinding sel selulosa, vakuola sentral, dan kloroplas. Membran plasma bersifat selektif permeabel sehingga zat berpindah melalui transpor pasif (difusi & osmosis tanpa ATP) maupun transpor aktif (melawan gradien dengan ATP).',
      islamicValues: {
        valueTitle: 'Keteraturan Ciptaan & Kedisiplinan',
        arabic: 'صُنْعَ اللَّهِ الَّذِي أَتْقَنَ كُلَّ شَيْءٍ',
        translation: 'Itulah ciptaan Allah yang membuat dengan kokoh tiap-tiap sesuatu.',
        source: 'QS. An-Naml (27): 88',
        characterNote: 'Sebagaimana membran sel hanya mengizinkan zat bermanfaat masuk, pelajar madrasah hendaknya disiplin menyaring informasi dan menjaga akhlak dalam pergaulan.',
      },
      didYouKnow: 'Dalam satu milimeter persegi permukaan daun hijau terdapat sekitar 500.000 kloroplas yang bekerja serentak menangkap energi foton matahari!',
      realLifeExample: 'Pembuatan ikan asin di pesisir Cilacap memanfaatkan prinsip osmosis: garam pekat menarik air keluar dari sel bakteri pembusuk sehingga makanan awet alami tanpa pengawet kimia berbahaya.',
      workedExample: {
        problem: 'Dua potongan kentang bermassa sama (10 gram) direndam selama 45 menit: Potongan A di air murni, Potongan B di larutan sukrosa 30%. Bagaimana perubahan massa dan tekstur keduanya?',
        steps: [
          'Identifikasi tonisitas larutan: air murni bersifat hipotonis terhadap cairan sel kentang, sedangkan sukrosa 30% bersifat hipertonis.',
          'Pada Potongan A (hipotonis): air masuk ke dalam sel kentang secara osmosis → massa bertambah (>10 g) dan tekstur menjadi keras/turgid.',
          'Pada Potongan B (hipertonis): air keluar dari vakuola sel kentang secara osmosis → massa berkurang (<10 g) dan tekstur menjadi lembek (plasmolisis).',
        ],
        answer: 'Potongan A bertambah massa & keras (turgid); Potongan B berkurang massa & lembek akibat plasmolisis.',
      },
      selfActivity: 'Lakukan pengamatan sederhana di rumah: rendam sebatang seledri layu dalam segelas air bersih selama 30 menit, catat perubahan kekakuan batangnya, lalu tuliskan penjelasan osmosisnya di buku catatanmu.',
    })
    .returning();

  await db.insert(pages).values([
    {
      chapterId: bioCh1.id,
      ebookId: ebookBio.id,
      orderIndex: 0,
      title: 'Mengenal Organel Kunci Sel Tumbuhan',
      layoutType: 'single',
      audioNarrationText: 'Sel tumbuhan adalah unit kehidupan yang memiliki tiga ciri khas utama, yaitu dinding sel berbahan selulosa, vakuola sentral penyimpan air, dan kloroplas yang mengandung pigmen klorofil.',
      blocks: [
        {
          id: 'b1',
          type: 'heading',
          content: { level: 2, text: 'Tiga Ciri Khas Sel Tumbuhan' },
        },
        {
          id: 'b2',
          type: 'paragraph',
          content: {
            text: 'Berbeda dengan sel hewan, sel tumbuhan dirancang untuk memproduksi makanannya sendiri (autotrof) dan menopang tegaknya batang tanpa kerangka tulang. Ada tiga struktur utama yang membuat kemampuan luar biasa ini mungkin terjadi: dinding sel selulosa, vakuola sentral berukuran besar, dan plastida berupa kloroplas.',
          },
        },
        {
          id: 'b3',
          type: 'table',
          content: {
            headers: ['Organel', 'Struktur Utama', 'Fungsi Fisiologis'],
            rows: [
              ['Dinding Sel', 'Serat selulosa & pektin berlapis', 'Melindungi sel & mencegah lisis saat tekanan turgor tinggi'],
              ['Kloroplas', 'Membran ganda, tilakoid (grana), stroma', 'Menangkap cahaya matahari dan mensintesis glukosa'],
              ['Vakuola Sentral', 'Kantung bermembran tonoplas', 'Menyimpan air, pigmen antosianin, dan menjaga turgiditas'],
              ['Membran Plasma', 'Fosfolipid bilayer & protein integral', 'Gerbang selektif pengatur lalu lintas ion dan molekul'],
            ],
          },
        },
        {
          id: 'b4',
          type: 'quran_hadith',
          content: {
            arabic: 'وَهُوَ الَّذِي أَنزَلَ مِنَ السَّمَاءِ مَاءً فَأَخْرَجْنَا بِهِ نَبَاتَ كُلِّ شَيْءٍ فَأَخْرَجْنَا مِنْهُ خَضِرًا',
            translation: 'Dan Dialah yang menurunkan air dari langit, lalu Kami tumbuhkan dengan air itu segala macam tumbuh-tumbuhan, maka Kami keluarkan darinya zat yang menghijau.',
            source: 'QS. Al-An\'am (6): 99',
          },
        },
      ],
    },
    {
      chapterId: bioCh1.id,
      ebookId: ebookBio.id,
      orderIndex: 1,
      title: 'Difusi, Osmosis, dan Transpor Aktif',
      layoutType: 'two-column',
      audioNarrationText: 'Transpor zat melewati membran plasma terbagi menjadi dua kelompok: transpor pasif yang tidak memerlukan energi ATP, seperti difusi dan osmosis, serta transpor aktif yang membutuhkan energi ATP untuk memompa zat melawan gradien konsentrasi.',
      blocks: [
        {
          id: 'b5',
          type: 'heading',
          content: { level: 2, text: 'Bagaimana Air dan Mineral Masuk ke Akar?' },
        },
        {
          id: 'b6',
          type: 'paragraph',
          content: {
            text: 'Membran plasma tersusun atas fosfolipid bilayer dengan bagian kepala hidrofilik (suka air) dan ekor hidrofobik (takut air). Molekul gas kecil seperti O₂ dan CO₂ melintas bebas melalui difusi sederhana dari konsentrasi tinggi ke rendah.',
          },
        },
        {
          id: 'b7',
          type: 'formula',
          content: {
            expression: 'Ψ = Ψs + Ψp   (Potensial Air = Potensial Zat Terlarut + Potensial Tekanan)',
            caption: 'Air selalu mengalir secara osmosis dari daerah berpotensial air tinggi (hipotonis) ke potensial air rendah (hipertonis).',
          },
        },
        {
          id: 'b8',
          type: 'paragraph',
          content: {
            text: 'Sementara itu, untuk menyerap ion mineral penting seperti Nitrat (NO₃⁻) dan Kalium (K⁺) yang konsentrasinya di tanah lebih rendah daripada di dalam sel akar, tumbuhan menggunakan transpor aktif dengan membongkar energi ATP.',
          },
        },
      ],
    },
  ]);

  const [bioCh2] = await db
    .insert(chapters)
    .values({
      ebookId: ebookBio.id,
      orderIndex: 1,
      title: 'Bab 2: Fotosintesis — Energi Cahaya Menjadi Kehidupan',
      subtitle: 'Reaksi terang di membran tilakoid, Siklus Calvin di stroma, dan faktor pembatas',
      learningObjectives: [
        'Menuliskan persamaan reaksi fotosintesis dan asal-usul gas oksigen.',
        'Menganalisis pengaruh intensitas cahaya, konsentrasi CO₂, dan suhu terhadap laju fotosintesis melalui simulasi.',
      ],
      triggerQuestion: 'Dari manakah sebenarnya asal gas oksigen (O₂) yang kita hirup setiap detik — apakah dari karbon dioksida (CO₂) atau dari molekul air (H₂O)?',
      apperception: 'Setiap hembusan napas kita bergantung pada proses sunyi di dalam daun hijau. Mari kita telusuri bagaimana klorofil mengubah foton cahaya matahari menjadi energi kimia glukosa.',
      summary: 'Fotosintesis terdiri dari Reaksi Terang di membran tilakoid (fotolisis H₂O → O₂, menghasilkan ATP & NADPH) dan Siklus Calvin di stroma (fiksasi CO₂ menjadi glukosa). Lajunya dipengaruhi intensitas cahaya, CO₂, dan suhu optimum enzim.',
      islamicValues: {
        valueTitle: 'Syukur & Tanggung Jawab Ekologis',
        arabic: 'وَلَا تُفْسِدُوا فِي الْأَرْضِ بَعْدَ إِصْلَاحِهَا',
        translation: 'Dan janganlah kamu berbuat kerusakan di muka bumi sesudah Allah memperbaikinya.',
        source: 'QS. Al-A\'raf (7): 56',
        characterNote: 'Menanam dan merawat pepohonan adalah sedekah jariyah yang manfaat oksigen dan keteduhannya dirasakan banyak makhluk (HR. Bukhari no. 2320).',
      },
      didYouKnow: 'Fitoplankton di lautan dan hutan hujan tropis Indonesia menyumbang sebagian besar pasokan oksigen global sekaligus menyerap ratusan juta ton CO₂ setiap tahun.',
      realLifeExample: 'Pertanian greenhouse modern mengatur lampu spektrum biru-merah, ventilasi CO₂, dan suhu 25–30°C agar hasil panen melon dan cabai meningkat optimal.',
      workedExample: {
        problem: 'Mengapa pada suhu 50°C laju fotosintesis tumbuhan C3 menurun tajam padahal intensitas cahaya sangat terik?',
        steps: [
          'Tahap Siklus Calvin dikatalisis oleh enzim protein (terutama enzim RuBisCO).',
          'Enzim bekerja optimal pada kisaran suhu 25°C–35°C.',
          'Pada suhu 50°C, ikatan hidrogen penopang struktur tiga dimensi enzim putus (denaturasi) dan stomata menutup untuk mengurangi penguapan, sehingga fiksasi CO₂ berhenti.',
        ],
        answer: 'Terjadi denaturasi enzim fotosintesis dan penutupan stomata akibat suhu melebihi batas optimum.',
      },
      selfActivity: 'Buka menu "Simulasi Interaktif" di sidebar kiri, atur slider Cahaya, CO₂, dan Suhu untuk menemukan kombinasi suhu optimum yang menghasilkan laju gelembung O₂ tertinggi!',
    })
    .returning();

  await db.insert(pages).values([
    {
      chapterId: bioCh2.id,
      ebookId: ebookBio.id,
      orderIndex: 0,
      title: 'Reaksi Terang dan Siklus Calvin',
      layoutType: 'single',
      audioNarrationText: 'Fotosintesis terbagi menjadi dua tahap yang saling melengkapi: reaksi terang di membran tilakoid yang memecah air dan menghasilkan ATP serta NADPH, diikuti siklus Calvin di stroma yang merakit karbon dioksida menjadi glukosa.',
      blocks: [
        {
          id: 'b9',
          type: 'heading',
          content: { level: 2, text: 'Persamaan Besar Fotosintesis' },
        },
        {
          id: 'b10',
          type: 'formula',
          content: {
            expression: '6 CO₂ + 6 H₂O + Energi Cahaya  →  C₆H₁₂O₆ (Glukosa) + 6 O₂',
            caption: 'Atom oksigen dalam O₂ yang dilepaskan ke udara berasal sepenuhnya dari pemecahan molekul air (fotolisis H₂O).',
          },
        },
        {
          id: 'b11',
          type: 'paragraph',
          content: {
            text: 'Pada Reaksi Terang, klorofil pada Fotosistem II menyerap energi cahaya dan memecah molekul air (2H₂O → 4H⁺ + 4e⁻ + O₂). Elektron mengalir melalui rantai transpor elektron menuju Fotosistem I, menghasilkan energi kimia berupa ATP dan NADPH.',
          },
        },
        {
          id: 'b12',
          type: 'paragraph',
          content: {
            text: 'Selanjutnya di dalam Stroma, Siklus Calvin mengambil CO₂ dari udara melalui stomata. Enzim RuBisCO memfiksasi karbon tersebut dan mereduksinya menggunakan ATP dan NADPH menjadi gula tiga karbon (G3P) yang dirakit menjadi glukosa dan amilum.',
          },
        },
      ],
    },
  ]);

  const quizBio = await insertQuizWithQuestions(
    ebookBio.id,
    subjBio.id,
    'Evaluasi Akhir Biologi: Struktur Sel & Fotosintesis',
    'Evaluasi komprehensif terdiri dari 10 Pilihan Ganda, 5 Benar/Salah, 5 Menjodohkan, 5 HOTS, dan 5 Uraian.',
    BIOLOGI_QUESTIONS
  );

  // E-Book 2: Fiqih Kelas X
  const [ebookFiqih] = await db
    .insert(ebooks)
    .values({
      slug: 'fiqih-x-muamalah-zakat-ekonomi-syariah',
      title: 'Fiqih Muamalah, Zakat & Etika Ekonomi Syariah',
      subtitle: 'Membangun Kejujuran Transaksi dan Kepedulian Sosial Berlandaskan Syariat Islam',
      description: 'E-book interaktif Fiqih kelas X yang membahas hukum zakat mal & pertanian, akad jual beli syariah, khiyar, etika perdagangan digital, serta dilengkapi Simulasi Kalkulator Zakat dan 30 soal evaluasi.',
      coverUrl: '/src/assets/images/cover_fiqih_muamalah_1795961152906.jpg',
      subjectId: subjFiqih.id,
      gradeLevel: 'X',
      semester: 'Ganjil',
      curriculum: 'Kurikulum Merdeka Madrasah (Fase E)',
      authorId: guruFiqih.id,
      authorName: 'H. M. Luthfi Hakim, Lc., M.Pd.I',
      authorTitle: 'Guru Fiqih MA Mafatihul Huda Cipari',
      authorBio: 'Alumnus Fakultas Syariah Universitas Al-Azhar Kairo, pengampu Fiqih Muamalah dan pembina kajian kitab kuning MA Mafatihul Huda Cipari.',
      status: 'published',
      metadata: {
        learningOutcomes: [
          'Memahami ketentuan nishab, haul, kadar zakat mal, zakat pertanian, dan delapan golongan mustahiq sesuai QS. At-Taubah: 60.',
          'Menganalisis rukun, syarat sah jual beli, konsep khiyar, serta larangan riba, gharar, dan tadlis.',
          'Menerapkan prinsip kejujuran (shiddiq), amanah, dan kepedulian sosial dalam transaksi sehari-hari maupun e-commerce.',
        ],
        conceptMap: {
          center: 'Fiqih Muamalah & Zakat',
          branches: [
            { title: 'Konsep Zakat', items: ['Nishab & Haul', 'Zakat Mal (2,5%)', 'Zakat Pertanian (5%/10%)', '8 Asnaf Mustahiq'] },
            { title: 'Akad Jual Beli', items: ['Rukun & Syarat Sah', 'Khiyar Majelis, Syarat, Aib', 'Transaksi Digital Halal'] },
            { title: 'Akad Kemitraan', items: ['Mudharabah', 'Murabahah', 'Ijarah & Qardh'] },
            { title: 'Etika & Larangan', items: ['Jauhi Riba & Gharar', 'Anti Tadlis & Ihtikar', 'Kejujuran Pedagang Muslim'] },
          ],
        },
        videos: [
          {
            title: 'Memahami Zakat Mal, Nishab, dan 8 Asnaf Mustahiq',
            youtubeId: 'dQw4w9WgXcQ',
            duration: '09:30',
            description: 'Ringkasan dalil Al-Qur\'an dan tata cara perhitungan zakat harta bagi keluarga Muslim modern.',
          },
        ],
        simulationType: 'zakat',
        flashcards: [
          { id: 'fq1', front: 'Nishab Zakat Mal', back: 'Batas minimal kepemilikan harta wajib zakat setara 85 gram emas murni.', category: 'Zakat' },
          { id: 'fq2', front: 'Haul', back: 'Masa kepemilikan harta telah genap satu tahun hijriah (qomariyah).', category: 'Zakat' },
          { id: 'fq3', front: 'Khiyar Aib', back: 'Hak pembeli membatalkan transaksi atau meminta ganti rugi bila ditemukan cacat tersembunyi.', category: 'Jual Beli' },
          { id: 'fq4', front: 'Mudharabah', back: 'Akad kerja sama modal penuh dari shahibul mal dan pengelolaan oleh mudharib dengan bagi hasil.', category: 'Ekonomi Syariah' },
          { id: 'fq5', front: 'Gharar', back: 'Ketidakpastian ekstrem dalam objek, harga, atau penyerahan transaksi yang dilarang syariat.', category: 'Larangan Muamalah' },
        ],
        dragDropActivity: {
          instruction: 'Kelompokkan praktik ekonomi berikut ke dalam kategori Diperbolehkan (Halal) atau Dilarang (Haram):',
          categories: ['Prinsip Muamalah Halal', 'Praktik Terlarang Syariat'],
          items: [
            { id: 'fd1', text: 'Jual beli transparan dengan hak khiyar aib', category: 'Prinsip Muamalah Halal' },
            { id: 'fd2', text: 'Bagi hasil usaha (Mudharabah)', category: 'Prinsip Muamalah Halal' },
            { id: 'fd3', text: 'Menyembunyikan cacat barang (Tadlis)', category: 'Praktik Terlarang Syariat' },
            { id: 'fd4', text: 'Menimbun sembako saat langka (Ihtikar)', category: 'Praktik Terlarang Syariat' },
            { id: 'fd5', text: 'Pinjaman kebajikan tanpa bunga (Qardh)', category: 'Prinsip Muamalah Halal' },
            { id: 'fd6', text: 'Tambahan bunga atas utang jatuh tempo (Riba)', category: 'Praktik Terlarang Syariat' },
          ],
        },
        glossary: [
          { term: 'Muzakki', definition: 'Muslim yang berkewajiban menunaikan zakat karena hartanya memenuhi syarat.' },
          { term: 'Mustahiq', definition: 'Delapan golongan orang yang berhak menerima distribusi zakat (QS. At-Taubah: 60).' },
          { term: 'Khiyar', definition: 'Hak pilih bagi penjual atau pembeli untuk meneruskan atau membatalkan akad.' },
          { term: 'Riba', definition: 'Tambahan tidak sah dalam pertukaran barang ribawi atau pinjaman utang-piutang.' },
          { term: 'Tadlis', definition: 'Tindakan menyembunyikan informasi penting atau cacat objek transaksi.' },
        ],
        bibliography: [
          'Al-Zuhaili, Wahbah. (2011). Fiqih Islam wa Adillatuhu (Terj. Abdul Hayyie al-Kattani). Jakarta: Gema Insani.',
          'Kementerian Agama RI. (2020). Buku Siswa Fikih Madrasah Aliyah Kelas X. Jakarta: Direktorat KSKK Madrasah.',
          'Dewan Syariah Nasional MUI. (2023). Himpunan Fatwa Ekonomi Syariah DSN-MUI.',
        ],
        islamicQuote: {
          arabic: 'خُذْ مِنْ أَمْوَالِهِمْ صَدَقَةً تُطَهِّرُهُمْ وَتُزَكِّيهِم بِهَا',
          translation: 'Ambillah zakat dari sebagian harta mereka, dengan zakat itu kamu membersihkan dan menyucikan mereka.',
          source: 'QS. At-Taubah (9): 103',
        },
        teacherProfile: {
          education: 'Lc. Syariah Islamiyah Univ. Al-Azhar Kairo · M.Pd.I UIN Saizu Purwokerto',
          experience: '15 Tahun Mengampu Fiqih & Pembina Kajian Kitab MA Mafatihul Huda Cipari',
          motto: 'Kejujuran dalam muamalah adalah kunci keberkahan rezeki dan kehormatan umat.',
          email: 'luthfi.hakim@mamafatihulhudacipari.sch.id',
        },
      },
    })
    .returning();

  const [fqCh1] = await db
    .insert(chapters)
    .values({
      ebookId: ebookFiqih.id,
      orderIndex: 0,
      title: 'Bab 1: Zakat sebagai Pilar Keadilan Ekonomi Islam',
      subtitle: 'Ketentuan nishab, haul, zakat pertanian, dan pemberdayaan mustahiq',
      learningObjectives: [
        'Menghitung besaran zakat mal dan zakat pertanian secara akurat.',
        'Menjelaskan hikmah zakat dalam mengentaskan kemiskinan masyarakat.',
      ],
      triggerQuestion: 'Bagaimana mekanisme zakat mampu mencegah penumpukan harta pada segelintir orang dan menggerakkan ekonomi warga sekitar Cipari?',
      apperception: 'Islam tidak melarang umatnya menjadi kaya, namun menetapkan hak sosial di dalam setiap harta yang telah mencapai batas kecukupan (nishab).',
      summary: 'Zakat mal wajib sebesar 2,5% bila mencapai nishab 85 gram emas dan haul 1 tahun. Zakat pertanian dikeluarkan saat panen (10% tadah hujan, 5% irigasi berbiaya) dan didistribusikan kepada 8 asnaf.',
      islamicValues: {
        valueTitle: 'Kepedulian Sosial & Amanah Harta',
        arabic: 'وَفِي أَمْوَالِهِمْ حَقٌّ لِّلسَّائِلِ وَالْمَحْرُومِ',
        translation: 'Dan pada harta-harta mereka ada hak untuk orang miskin yang meminta dan orang miskin yang tidak mendapat bagian.',
        source: 'QS. Adz-Dzariyat (51): 19',
        characterNote: 'Harta adalah titipan Allah SWT. Menunaikan zakat dan gemar berinfak melatih jiwa dermawan dan tanggung jawab sosial.',
      },
      didYouKnow: 'Pada masa Khalifah Umar bin Abdul Aziz, pengelolaan zakat yang transparan dan produktif membuat amil kesulitan mencari warga miskin yang berhak menerima zakat.',
      realLifeExample: 'Unit Pengumpul Zakat (UPZ) madrasah menghimpun zakat dan infak untuk beasiswa pendidikan santri yatim serta bantuan modal usaha kecil warga Cipari.',
      workedExample: {
        problem: 'Bu Maryam memiliki simpanan emas 100 gram selama 1 tahun penuh. Jika harga emas Rp1.400.000/gram, berapa zakat yang wajib dibayarkan?',
        steps: [
          'Cek nishab emas: 85 gram. Kepemilikan Bu Maryam 100 gram (≥ 85 gram, sudah wajib zakat).',
          'Hitung total nilai emas: 100 × Rp1.400.000 = Rp140.000.000.',
          'Hitung zakat 2,5%: 2,5% × Rp140.000.000 = Rp3.500.000 (atau 2,5 gram emas).',
        ],
        answer: 'Rp3.500.000 (setara 2,5 gram emas).',
      },
      selfActivity: 'Gunakan Simulasi Kalkulator Zakat di menu Simulasi Interaktif untuk menguji perhitungan zakat simpanan dan zakat panen padi di daerahmu!',
    })
    .returning();

  await db.insert(pages).values([
    {
      chapterId: fqCh1.id,
      ebookId: ebookFiqih.id,
      orderIndex: 0,
      title: 'Hukum Zakat, Nishab, dan 8 Golongan Mustahiq',
      layoutType: 'single',
      audioNarrationText: 'Zakat adalah rukun Islam ketiga yang menyucikan harta dan jiwa. Harta wajib dizakati apabila telah mencapai nishab dan haul, lalu disalurkan kepada delapan golongan mustahiq.',
      blocks: [
        { id: 'fqb1', type: 'heading', content: { level: 2, text: 'Ketentuan Dasar Zakat Harta & Pertanian' } },
        {
          id: 'fqb2',
          type: 'paragraph',
          content: {
            text: 'Zakat merupakan ibadah maliyah ijtima\'iyyah (ibadah harta yang berdampak sosial). Setiap Muslim yang memiliki harta bersih melampaui nishab selama satu tahun hijriah (haul) berkewajiban menyalurkan 2,5% hartanya kepada 8 asnaf mustahiq sebagaimana termaktub dalam QS. At-Taubah ayat 60.',
          },
        },
        {
          id: 'fqb3',
          type: 'table',
          content: {
            headers: ['Jenis Zakat', 'Nishab', 'Haul', 'Kadar Zakat'],
            rows: [
              ['Emas, Tabungan & Perdagangan', 'Setara 85 gram emas', '1 Tahun Hijriah', '2,5%'],
              ['Pertanian Tadah Hujan', '653 kg gabah / 520 kg beras', 'Setiap Panen', '10%'],
              ['Pertanian Irigasi Berbiaya', '653 kg gabah / 520 kg beras', 'Setiap Panen', '5%'],
            ],
          },
        },
        {
          id: 'fqb4',
          type: 'quran_hadith',
          content: {
            arabic: 'وَأَحَلَّ اللَّهُ الْبَيْعَ وَحَرَّمَ الرِّبَا',
            translation: 'Padahal Allah telah menghalalkan jual beli dan mengharamkan riba.',
            source: 'QS. Al-Baqarah (2): 275',
          },
        },
      ],
    },
  ]);

  const quizFiqih = await insertQuizWithQuestions(
    ebookFiqih.id,
    subjFiqih.id,
    'Evaluasi Akhir Fiqih: Muamalah, Zakat & Ekonomi Syariah',
    'Evaluasi komprehensif terdiri dari 10 Pilihan Ganda, 5 Benar/Salah, 5 Menjodohkan, 5 HOTS, dan 5 Uraian.',
    FIQIH_QUESTIONS
  );

  // E-Book 3: Fisika Kelas XI
  const [ebookFisika] = await db
    .insert(ebooks)
    .values({
      slug: 'fisika-xi-gelombang-cahaya-dan-optik',
      title: 'Gelombang Cahaya, Pembiasan Prisma & Alat Optik',
      subtitle: 'Jejak Sains Optik dari Ibnu al-Haitsam hingga Teknologi Serat Optik Modern',
      description: 'E-book interaktif Fisika kelas XI yang mengupas sifat gelombang cahaya, Hukum Snellius, dispersi prisma, pemantulan sempurna pada serat optik, dilengkapi Simulator Pembiasan Cahaya.',
      coverUrl: '/src/assets/images/cover_fisika_optik_1795961153474.jpg',
      subjectId: subjFisika.id,
      gradeLevel: 'XI',
      semester: 'Genap',
      curriculum: 'Kurikulum Merdeka Madrasah (Fase F)',
      authorId: guruFisika.id,
      authorName: 'Ahmad Syarifuddin, M.Pd',
      authorTitle: 'Guru Fisika MA Mafatihul Huda Cipari',
      authorBio: 'Pengajar Fisika eksperimental dan pembina riset sains siswa MA Mafatihul Huda Cipari.',
      status: 'published',
      metadata: {
        learningOutcomes: [
          'Menerapkan Hukum Snellius untuk menganalisis arah sinar bias antar dua medium optik.',
          'Menjelaskan peristiwa dispersi cahaya putih melalui prisma dan pemantulan sempurna pada serat optik.',
          'Meneladani etos riset jujur ilmuwan Muslim Ibnu al-Haitsam dalam metode ilmiah.',
        ],
        conceptMap: {
          center: 'Gelombang Cahaya & Optik',
          branches: [
            { title: 'Pembiasan Cahaya', items: ['Hukum Snellius', 'Indeks Bias Medium', 'Sudut Kritis'] },
            { title: 'Dispersi & Spektrum', items: ['Prisma Kaca', 'Pelangi Alami', 'Panjang Gelombang'] },
            { title: 'Aplikasi Modern', items: ['Kabel Serat Optik', 'Mikroskop & Teleskop', 'Lensa Kacamata'] },
          ],
        },
        videos: [
          {
            title: 'Hukum Snellius dan Pembiasan Cahaya pada Prisma',
            youtubeId: '95V-QJYZ2Dw',
            duration: '08:20',
            description: 'Demonstrasi laboratorium pembelokan berkas laser dan pembentukan spektrum warna.',
          },
        ],
        simulationType: 'optik',
        flashcards: [
          { id: 'fs1', front: 'Hukum Snellius', back: 'n₁ · sin(θ₁) = n₂ · sin(θ₂), menghubungkan sudut datang, sudut bias, dan indeks bias.', category: 'Refraksi' },
          { id: 'fs2', front: 'Sudut Kritis', back: 'Sudut datang pada medium rapat yang menghasilkan sudut bias tepat 90°.', category: 'Pemantulan Sempurna' },
          { id: 'fs3', front: 'Ibnu al-Haitsam', back: 'Bapak Optik Modern penulis Kitab al-Manazir yang membuktikan cahaya memantul dari benda ke mata.', category: 'Sejarah Sains Islam' },
        ],
        dragDropActivity: {
          instruction: 'Cocokkan fenomena optik berikut dengan prinsip fisika yang tepat:',
          categories: ['Pembiasan (Refraksi)', 'Pemantulan Sempurna'],
          items: [
            { id: 'fsd1', text: 'Sedotan terlihat bengkok di dalam gelas air', category: 'Pembiasan (Refraksi)' },
            { id: 'fsd2', text: 'Penguraian cahaya putih menjadi pelangi oleh prisma', category: 'Pembiasan (Refraksi)' },
            { id: 'fsd3', text: 'Transmisi data berkecepatan tinggi di kabel fiber optic', category: 'Pemantulan Sempurna' },
            { id: 'fsd4', text: 'Kilau berlian yang memantulkan cahaya ke segala arah', category: 'Pemantulan Sempurna' },
          ],
        },
        glossary: [
          { term: 'Indeks Bias (n)', definition: 'Perbandingan cepat rambat cahaya di ruang hampa terhadap cepat rambatnya di suatu medium.' },
          { term: 'Dispersi', definition: 'Penguraian cahaya polikromatik menjadi komponen warna monokromatik karena perbedaan indeks bias.' },
          { term: 'Serat Optik', definition: 'Saluran kaca/plastik sangat halus yang menghantarkan sinyal cahaya melalui pemantulan sempurna.' },
        ],
        bibliography: [
          'Halliday, D., Resnick, R., & Walker, J. (2018). Fundamentals of Physics (11th ed.). Wiley.',
          'Al-Khalili, J. (2011). The House of Wisdom: How Arabic Science Saved Ancient Knowledge. Penguin Books.',
        ],
        islamicQuote: {
          arabic: 'اللَّهُ نُورُ السَّمَاوَاتِ وَالْأَرْضِ',
          translation: 'Allah (Pemberi) cahaya (kepada) langit dan bumi.',
          source: 'QS. An-Nur (24): 35',
        },
        teacherProfile: {
          education: 'S1 & S2 Pendidikan Fisika Universitas Negeri Semarang',
          experience: '10 Tahun Mengajar Fisika di MA Mafatihul Huda Cipari',
          motto: 'Eksperimen yang jujur adalah jembatan menuju pemahaman hukum alam ciptaan Ilahi.',
          email: 'ahmad.syarifuddin@mamafatihulhudacipari.sch.id',
        },
      },
    })
    .returning();

  const [fisCh1] = await db
    .insert(chapters)
    .values({
      ebookId: ebookFisika.id,
      orderIndex: 0,
      title: 'Bab 1: Hukum Snellius, Dispersi Prisma & Serat Optik',
      subtitle: 'Menghitung arah rambat cahaya dan memahami keajaiban spektrum warna',
      learningObjectives: ['Menghitung sudut bias dengan Hukum Snellius.', 'Menganalisis syarat pemantulan sempurna.'],
      triggerQuestion: 'Bagaimana jaringan internet kabel serat optik mampu membawa data lintas benua dengan kecepatan mendekati kecepatan cahaya?',
      apperception: 'Dari fenomena pelangi usai hujan di Cipari hingga kamera ponsel dan serat optik, semuanya bekerja mengikuti hukum pembiasan dan pemantulan cahaya yang teratur.',
      summary: 'Cahaya berubah arah saat berpindah medium mengikuti n₁ sin θ₁ = n₂ sin θ₂. Jika sudut datang dari medium rapat melebihi sudut kritis, terjadi pemantulan sempurna.',
      islamicValues: {
        valueTitle: 'Etos Ilmuwan Muslim & Kejujuran Eksperimen',
        arabic: 'يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ',
        translation: 'Allah akan meninggikan orang-orang yang beriman di antaramu dan orang-orang yang diberi ilmu pengetahuan beberapa derajat.',
        source: 'QS. Al-Mujadilah (58): 11',
        characterNote: 'Ibnu al-Haitsam menuliskan prinsip ilmiah: "Pencari kebenaran wajib menguji setiap klaim secara objektif dan jujur."',
      },
      didYouKnow: 'Cahaya merambat di ruang hampa dengan kecepatan 299.792.458 m/s — mampu mengelilingi bumi lebih dari 7 kali hanya dalam satu detik!',
      realLifeExample: 'Teknologi kabel fiber optic yang menghubungkan madrasah dengan internet kecepatan tinggi memanfaatkan pemantulan sempurna cahaya di dalam inti kaca.',
      workedExample: {
        problem: 'Seberkas sinar laser datang dari udara (n₁ = 1,0) menuju kaca (n₂ = 1,5) dengan sudut datang 30°. Berapa nilai sin θ₂?',
        steps: [
          'Gunakan Hukum Snellius: n₁ · sin θ₁ = n₂ · sin θ₂',
          'Substitusi nilai: 1,0 · sin 30° = 1,5 · sin θ₂ → 0,5 = 1,5 · sin θ₂',
          'sin θ₂ = 0,5 / 1,5 = 1/3 ≈ 0,333 (θ₂ ≈ 19,5°).',
        ],
        answer: 'sin θ₂ = 0,333 (sudut bias ≈ 19,5°, mendekati garis normal).',
      },
      selfActivity: 'Eksplorasi Simulator Pembiasan Cahaya di tab Simulasi Interaktif dan amati kapan terjadinya pemantulan sempurna saat cahaya bergerak dari kaca ke udara!',
    })
    .returning();

  await db.insert(pages).values([
    {
      chapterId: fisCh1.id,
      ebookId: ebookFisika.id,
      orderIndex: 0,
      title: 'Prinsip Pembiasan dan Hukum Snellius',
      layoutType: 'single',
      audioNarrationText: 'Hukum Snellius menyatakan bahwa hasil kali indeks bias medium pertama dengan sinus sudut datang sama dengan hasil kali indeks bias medium kedua dengan sinus sudut bias.',
      blocks: [
        { id: 'fsb1', type: 'heading', content: { level: 2, text: 'Rumus Dasar Pembiasan Cahaya' } },
        {
          id: 'fsb2',
          type: 'formula',
          content: {
            expression: 'n₁ · sin(θ₁) = n₂ · sin(θ₂)',
            caption: 'n₁ = indeks bias medium datang, n₂ = indeks bias medium tujuan, θ₁ = sudut datang, θ₂ = sudut bias.',
          },
        },
        {
          id: 'fsb3',
          type: 'paragraph',
          content: {
            text: 'Apabila cahaya merambat dari medium kurang rapat (seperti udara, n = 1,00) menuju medium lebih rapat (seperti air n = 1,33 atau kaca n = 1,50), kelajuan cahaya melambat sehingga berkas sinar dibelokkan mendekati garis normal.',
          },
        },
      ],
    },
  ]);

  await insertQuizWithQuestions(
    ebookFisika.id,
    subjFisika.id,
    'Evaluasi Fisika: Gelombang Cahaya & Optik',
    'Uji pemahaman hukum pembiasan, dispersi prisma, dan aplikasi serat optik.',
    FISIKA_QUESTIONS
  );

  // E-Book 4: Matematika Kelas XII
  const [ebookMat] = await db
    .insert(ebooks)
    .values({
      slug: 'matematika-xii-geometri-transformasi-dan-ornamen',
      title: 'Geometri Transformasi, Rasio Emas & Ornamen Islami',
      subtitle: 'Keindahan Simetri Matematis pada Arsitektur Masjid dan Proporsi Alam',
      description: 'E-book interaktif Matematika kelas XII membahas translasi, refleksi, rotasi, dilatasi, matriks transformasi, serta eksplorasi simetri 8-lipat ornamen geometris Islam.',
      coverUrl: '/src/assets/images/cover_matematika_geometri_1795961152504.jpg',
      subjectId: subjMat.id,
      gradeLevel: 'XII',
      semester: 'Ganjil',
      curriculum: 'Kurikulum Merdeka Madrasah (Fase F Lanjutan)',
      authorId: guruMat.id,
      authorName: 'Dra. Hj. Nurul Hidayah, M.Pd',
      authorTitle: 'Guru Matematika MA Mafatihul Huda Cipari',
      authorBio: 'Pendidik Matematika berpengalaman 21 tahun, penyusun modul olimpiade Matematika Madrasah Aliyah.',
      status: 'published',
      metadata: {
        learningOutcomes: [
          'Menentukan bayangan titik dan kurva akibat translasi, refleksi, rotasi, dan dilatasi.',
          'Menghubungkan konsep simetri transformasi dengan pola teselasi arsitektur Islam.',
          'Menghargai ketelitian, logika terstruktur, dan keteraturan ukuran ciptaan Allah SWT (QS. Al-Qamar: 49).',
        ],
        conceptMap: {
          center: 'Geometri Transformasi',
          branches: [
            { title: 'Isometri (Ukuran Tetap)', items: ['Translasi (Pergeseran)', 'Refleksi (Pencerminan)', 'Rotasi (Perputaran)'] },
            { title: 'Non-Isometri', items: ['Dilatasi Faktor Skala k', 'Perubahan Luas = k² × L'] },
            { title: 'Seni & Arsitektur', items: ['Bintang Rub el Hizb (45°)', 'Rasio Emas (φ ≈ 1,618)', 'Teselasi Geometris'] },
          ],
        },
        videos: [
          {
            title: 'Geometri Transformasi & Pola Simetri Islami',
            youtubeId: 'pg1NpMmPv48',
            duration: '06:45',
            description: 'Mengungkap keajaiban simetri rotasi dan refleksi dalam desain pola geometris klasik.',
          },
        ],
        simulationType: 'geometri',
        flashcards: [
          { id: 'mt1', front: 'Translasi T(a, b)', back: 'Memetakan titik (x, y) menjadi (x + a, y + b) tanpa mengubah ukuran bangun.', category: 'Transformasi' },
          { id: 'mt2', front: 'Rotasi +90° pusat O(0,0)', back: 'Memetakan titik (x, y) menjadi (-y, x).', category: 'Transformasi' },
          { id: 'mt3', front: 'Dilatasi [O, k]', back: 'Memetakan (x, y) → (kx, ky) dengan perubahan luas sebesar k² kali luas semula.', category: 'Transformasi' },
        ],
        dragDropActivity: {
          instruction: 'Klasifikasikan jenis transformasi berikut berdasarkan perubahan ukurannya:',
          categories: ['Transformasi Isometri (Ukuran Tetap)', 'Transformasi Non-Isometri (Ukuran Berubah)'],
          items: [
            { id: 'mtd1', text: 'Translasi vektor T(3, -5)', category: 'Transformasi Isometri (Ukuran Tetap)' },
            { id: 'mtd2', text: 'Refleksi terhadap garis y = x', category: 'Transformasi Isometri (Ukuran Tetap)' },
            { id: 'mtd3', text: 'Rotasi 45° membentuk bintang delapan', category: 'Transformasi Isometri (Ukuran Tetap)' },
            { id: 'mtd4', text: 'Dilatasi perbesaran k = 3', category: 'Transformasi Non-Isometri (Ukuran Berubah)' },
          ],
        },
        glossary: [
          { term: 'Isometri', definition: 'Transformasi yang mempertahankan jarak antar titik sehingga bayangan kongruen dengan bangun asal.' },
          { term: 'Teselasi', definition: 'Pengubinan bidang datar menggunakan bentuk geometris berulang tanpa celah atau tumpang tindih.' },
          { term: 'Rasio Emas (φ)', definition: 'Konstanta proporsi harmonis bernilai (1 + √5)/2 ≈ 1,618.' },
        ],
        bibliography: [
          'Kemendikbudristek. (2022). Matematika Tingkat Lanjut SMA/MA Kelas XII. Jakarta.',
          'Broug, E. (2013). Islamic Geometric Design. Thames & Hudson.',
        ],
        islamicQuote: {
          arabic: 'إِنَّا كُلَّ شَيْءٍ خَلَقْنَاهُ بِقَدَرٍ',
          translation: 'Sesungguhnya Kami menciptakan segala sesuatu menurut ukuran.',
          source: 'QS. Al-Qamar (54): 49',
        },
        teacherProfile: {
          education: 'S1 Pendidikan Matematika IKIP Yogyakarta · S2 Pendidikan Matematika UNS',
          experience: '21 Tahun Mengajar Matematika di MA Mafatihul Huda Cipari',
          motto: 'Matematika melatih ketelitian berpikir, kesabaran proses, dan kekaguman pada keseimbangan alam.',
          email: 'nurul.hidayah@mamafatihulhudacipari.sch.id',
        },
      },
    })
    .returning();

  const [matCh1] = await db
    .insert(chapters)
    .values({
      ebookId: ebookMat.id,
      orderIndex: 0,
      title: 'Bab 1: Transformasi Geometri & Simetri Ornamen Islam',
      subtitle: 'Matriks transformasi dan penerapan rotasi-dilatasi dalam desain modern',
      learningObjectives: ['Menghitung koordinat bayangan transformasi.', 'Mendesain pola simetri rotasi secara interaktif.'],
      triggerQuestion: 'Bagaimana para arsitek peradaban Islam merancang pola bintang rumit di dinding masjid hanya dengan jangka, penggaris, dan prinsip rotasi?',
      apperception: 'Pola geometris pada kaligrafi, kubah masjid, hingga batik Cilacap semuanya menerapkan prinsip translasi, refleksi, rotasi, dan dilatasi.',
      summary: 'Translasi, refleksi, dan rotasi adalah transformasi isometri, sedangkan dilatasi mengubah skala bangun sebesar faktor k (luas berubah k² kali).',
      islamicValues: {
        valueTitle: 'Ketelitian, Keseimbangan & Estetika Islam',
        arabic: 'إِنَّا كُلَّ شَيْءٍ خَلَقْنَاهُ بِقَدَرٍ',
        translation: 'Sesungguhnya Kami menciptakan segala sesuatu menurut ukuran.',
        source: 'QS. Al-Qamar (54): 49',
        characterNote: 'Ketelitian dalam menghitung mencerminkan sikap amanah dan profesionalisme seorang pelajar Muslim.',
      },
      didYouKnow: 'Motif delapan sudut Rub el Hizb dibentuk sederhana dengan merotasi satu bujur sangkar sebesar 45° terhadap titik pusatnya!',
      realLifeExample: 'Pengrajin batik dan arsitek kaligrafi menggunakan refleksi berulang dan rotasi 45°/60° untuk menciptakan motif simetris yang menenangkan mata.',
      workedExample: {
        problem: 'Tentukan bayangan titik B(2, 5) setelah dicerminkan terhadap sumbu-X lalu ditranslasikan oleh T(3, 1)!',
        steps: [
          'Langkah 1 (Refleksi sumbu-X): (x, y) → (x, -y) maka B(2, 5) → B\'(2, -5).',
          'Langkah 2 (Translasi T(3, 1)): B\'\'(2 + 3, -5 + 1) = B\'\'(5, -4).',
        ],
        answer: 'B\'\'(5, -4).',
      },
      selfActivity: 'Coba ubah sudut rotasi, jumlah lipatan simetri, dan faktor skala pada Simulator Geometri Ornamen Islami di menu Simulasi Interaktif!',
    })
    .returning();

  await db.insert(pages).values([
    {
      chapterId: matCh1.id,
      ebookId: ebookMat.id,
      orderIndex: 0,
      title: 'Ringkasan Matriks Transformasi Geometri',
      layoutType: 'single',
      audioNarrationText: 'Empat transformasi geometri dasar terdiri dari translasi, refleksi, rotasi, dan dilatasi yang dapat dinyatakan secara ringkas menggunakan operasi koordinat dan matriks.',
      blocks: [
        { id: 'mtb1', type: 'heading', content: { level: 2, text: 'Tabel Pemetaan Transformasi Koordinat' } },
        {
          id: 'mtb2',
          type: 'table',
          content: {
            headers: ['Transformasi', 'Rumus Pemetaan', 'Sifat Ukuran'],
            rows: [
              ['Translasi T(a, b)', '(x + a, y + b)', 'Isometri (tetap)'],
              ['Refleksi Sumbu-X', '(x, -y)', 'Isometri (tetap)'],
              ['Rotasi +90° pusat O', '(-y, x)', 'Isometri (tetap)'],
              ['Dilatasi pusat O skala k', '(kx, ky)', 'Luas baru = k² × Luas asal'],
            ],
          },
        },
      ],
    },
  ]);

  await insertQuizWithQuestions(
    ebookMat.id,
    subjMat.id,
    'Evaluasi Matematika: Geometri Transformasi',
    'Uji kemampuan menghitung bayangan transformasi dan pemecahan soal HOTS geometri.',
    MATEMATIKA_QUESTIONS
  );

  // 8. Announcements
  await db.insert(announcements).values([
    {
      title: 'Peluncuran Perpustakaan E-Book Interaktif Semester Ganjil 2026/2027',
      content: 'Seluruh siswa kelas X, XI, dan XII MA Mafatihul Huda Cipari kini dapat mengakses modul e-book interaktif, simulasi praktikum, dan evaluasi akhir secara terpusat. Jangan lupa mengisi refleksi pembelajaran dan mengunduh sertifikat ketuntasan.',
      category: 'ebook',
      targetRole: 'semua',
      authorName: 'H. Ahmad Fauzi, M.Pd.I',
      isPinned: true,
    },
    {
      title: 'Jadwal Evaluasi Tengah Semester Berbasis E-Book Digital',
      content: 'Evaluasi Biologi Kelas XI dan Fiqih Kelas X dijadwalkan mulai pekan depan. Siswa diimbau menuntaskan latihan soal dan simulasi interaktif sebelum mengerjakan Evaluasi Akhir.',
      category: 'ujian',
      targetRole: 'siswa',
      authorName: 'Tim Kurikulum MA Mafatihul Huda',
      isPinned: false,
    },
    {
      title: 'Workshop Penyusunan E-Book WYSIWYG bagi Dewan Guru',
      content: 'Bapak/Ibu Guru dapat memanfaatkan fitur Editor E-Book untuk menambahkan ayat Al-Qur\'an, rumus matematika, flashcard, serta soal HOTS secara langsung tanpa coding.',
      category: 'tugas',
      targetRole: 'guru',
      authorName: 'Wakamad Bidang Kurikulum',
      isPinned: false,
    },
  ]);

  // 9. Sample Historical Quiz Attempts for Real Dashboard Analytics Charts
  await db.insert(quizAttempts).values([
    {
      quizId: quizBio.id,
      ebookId: ebookBio.id,
      userId: siswa1.id,
      studentName: siswa1.fullName,
      className: 'XI IPA 1',
      score: 92,
      maxScore: 100,
      percentage: 92,
      passed: true,
      starsEarned: 4,
      badges: ['Cendekia Muda', 'Tuntas Evaluasi'],
      durationSeconds: 1120,
    },
    {
      quizId: quizFiqih.id,
      ebookId: ebookFiqih.id,
      userId: siswa2.id,
      studentName: siswa2.fullName,
      className: 'X Fase E-1',
      score: 88,
      maxScore: 100,
      percentage: 88,
      passed: true,
      starsEarned: 4,
      badges: ['Cendekia Muda', 'Tuntas Evaluasi'],
      durationSeconds: 980,
    },
    {
      quizId: quizBio.id,
      ebookId: ebookBio.id,
      userId: siswa3.id,
      studentName: siswa3.fullName,
      className: 'XII IPA 1',
      score: 96,
      maxScore: 100,
      percentage: 96,
      passed: true,
      starsEarned: 5,
      badges: ['Mumtaz (Istimewa)', 'Pemikir HOTS Unggul', 'Tuntas Evaluasi'],
      durationSeconds: 1040,
    },
  ]);

  // 10. Initial Activity Log
  await db.insert(activityLogs).values({
    userId: guruBio.id,
    userName: 'Sistem Inisialisasi Madrasah',
    userRole: 'super_admin',
    action: 'INIT_CATALOG',
    entityType: 'system',
    entityId: '1',
    details: 'Inisialisasi awal katalog 4 E-Book Interaktif, 8 Mata Pelajaran, 7 Kelas, dan Bank Soal Kurikulum Merdeka Madrasah.',
  });
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export async function hasAnySuperAdminWithPassword(): Promise<boolean> {
  const admins = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.roleName, 'super_admin'));
  return admins.some((a) => Boolean(a.passwordHash));
}
