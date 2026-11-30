CREATE TABLE "activity_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"user_name" text NOT NULL,
	"user_role" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text DEFAULT '',
	"details" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"category" text DEFAULT 'umum' NOT NULL,
	"target_role" text DEFAULT 'semua' NOT NULL,
	"image_url" text DEFAULT '',
	"attachment_name" text DEFAULT '',
	"attachment_url" text DEFAULT '',
	"author_name" text DEFAULT 'Administrator Madrasah' NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" serial PRIMARY KEY NOT NULL,
	"certificate_number" text NOT NULL,
	"user_id" integer,
	"ebook_id" integer NOT NULL,
	"student_name" text NOT NULL,
	"class_name" text DEFAULT '',
	"school_name" text DEFAULT 'MA Mafatihul Huda Cipari, Cilacap' NOT NULL,
	"subject_title" text NOT NULL,
	"objective_score" integer DEFAULT 0 NOT NULL,
	"teacher_name" text NOT NULL,
	"principal_name" text DEFAULT 'H. Ahmad Fauzi, M.Pd.I' NOT NULL,
	"verification_code" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"issued_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "certificates_certificate_number_unique" UNIQUE("certificate_number"),
	CONSTRAINT "certificates_verification_code_unique" UNIQUE("verification_code")
);
--> statement-breakpoint
CREATE TABLE "chapters" (
	"id" serial PRIMARY KEY NOT NULL,
	"ebook_id" integer NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"subtitle" text DEFAULT '',
	"learning_objectives" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"trigger_question" text DEFAULT '',
	"apperception" text DEFAULT '',
	"summary" text DEFAULT '',
	"islamic_values" jsonb,
	"did_you_know" text DEFAULT '',
	"real_life_example" text DEFAULT '',
	"worked_example" jsonb,
	"self_activity" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classes" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"grade_level" text NOT NULL,
	"rombel" text NOT NULL,
	"semester" text DEFAULT 'Ganjil' NOT NULL,
	"academic_year" text DEFAULT '2026/2027' NOT NULL,
	"homeroom_teacher" text DEFAULT '',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ebooks" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"subtitle" text DEFAULT '',
	"description" text NOT NULL,
	"cover_url" text DEFAULT '',
	"subject_id" integer,
	"grade_level" text DEFAULT 'XI' NOT NULL,
	"semester" text DEFAULT 'Ganjil' NOT NULL,
	"curriculum" text DEFAULT 'Kurikulum Merdeka Madrasah' NOT NULL,
	"author_id" integer,
	"author_name" text NOT NULL,
	"author_title" text DEFAULT 'Guru MA Mafatihul Huda Cipari',
	"author_bio" text DEFAULT '',
	"status" text DEFAULT 'published' NOT NULL,
	"scheduled_at" timestamp,
	"pdf_url" text DEFAULT '',
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ebooks_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"file_type" text DEFAULT 'image' NOT NULL,
	"mime_type" text DEFAULT 'image/jpeg' NOT NULL,
	"url" text NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"uploaded_by_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"chapter_id" integer NOT NULL,
	"ebook_id" integer NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"layout_type" text DEFAULT 'single' NOT NULL,
	"blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"audio_narration_text" text DEFAULT '',
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"quiz_id" integer,
	"ebook_id" integer,
	"subject_id" integer,
	"question_type" text NOT NULL,
	"prompt" text NOT NULL,
	"image_url" text DEFAULT '',
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"correct_answer" jsonb NOT NULL,
	"explanation" text DEFAULT '' NOT NULL,
	"rubric" text DEFAULT '',
	"weight" integer DEFAULT 1 NOT NULL,
	"difficulty" text DEFAULT 'sedang' NOT NULL,
	"order_index" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"quiz_id" integer NOT NULL,
	"ebook_id" integer NOT NULL,
	"user_id" integer,
	"student_name" text NOT NULL,
	"class_name" text DEFAULT '',
	"score" integer DEFAULT 0 NOT NULL,
	"max_score" integer DEFAULT 100 NOT NULL,
	"percentage" integer DEFAULT 0 NOT NULL,
	"passed" boolean DEFAULT false NOT NULL,
	"stars_earned" integer DEFAULT 0 NOT NULL,
	"badges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quizzes" (
	"id" serial PRIMARY KEY NOT NULL,
	"ebook_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '',
	"quiz_type" text DEFAULT 'evaluasi' NOT NULL,
	"duration_minutes" integer DEFAULT 45 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"shuffle_questions" boolean DEFAULT false NOT NULL,
	"passing_score" integer DEFAULT 75 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reflections" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"ebook_id" integer NOT NULL,
	"student_name" text NOT NULL,
	"class_name" text DEFAULT '',
	"learned_today" text NOT NULL,
	"understood_material" text NOT NULL,
	"difficult_material" text NOT NULL,
	"daily_application" text NOT NULL,
	"mood_emoji" text DEFAULT '😊' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"label" text NOT NULL,
	"description" text NOT NULL,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "student_answers" (
	"id" serial PRIMARY KEY NOT NULL,
	"attempt_id" integer NOT NULL,
	"question_id" integer NOT NULL,
	"answer" jsonb,
	"is_correct" boolean DEFAULT false,
	"score_awarded" integer DEFAULT 0 NOT NULL,
	"teacher_feedback" text DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE "student_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"guest_key" text DEFAULT '',
	"ebook_id" integer NOT NULL,
	"completed_sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"current_page_index" integer DEFAULT 0 NOT NULL,
	"percent_complete" integer DEFAULT 0 NOT NULL,
	"time_spent_seconds" integer DEFAULT 0 NOT NULL,
	"stars_earned" integer DEFAULT 0 NOT NULL,
	"badges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_accessed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'Umum' NOT NULL,
	"curriculum" text DEFAULT 'Kurikulum Merdeka Madrasah (KMA 450/2024)' NOT NULL,
	"description" text DEFAULT '',
	"teacher_name" text DEFAULT '',
	"icon_name" text DEFAULT 'BookOpen',
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "subjects_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text,
	"full_name" text NOT NULL,
	"role_name" text DEFAULT 'siswa' NOT NULL,
	"class_id" integer,
	"nisn_or_nip" text DEFAULT '',
	"avatar_url" text DEFAULT '',
	"bio" text DEFAULT '',
	"phone" text DEFAULT '',
	"assigned_subjects" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_uid_unique" UNIQUE("uid"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "website_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_name" text DEFAULT 'MA Mafatihul Huda Cipari, Cilacap' NOT NULL,
	"slogan" text DEFAULT 'Belajar Interaktif, Berprestasi, Berkarakter Islami.' NOT NULL,
	"logo_url" text DEFAULT '',
	"favicon_url" text DEFAULT '',
	"primary_color" text DEFAULT '#047857' NOT NULL,
	"theme_mode" text DEFAULT 'light' NOT NULL,
	"banner_url" text DEFAULT '/src/assets/images/hero_madrasah_campus_1795961153542.jpg',
	"contact_email" text DEFAULT 'info@mamafatihulhudacipari.sch.id' NOT NULL,
	"contact_phone" text DEFAULT '(0280) 6261-104' NOT NULL,
	"address" text DEFAULT 'Jl. Raya Cipari No. 45, Kec. Cipari, Kab. Cilacap, Jawa Tengah 53262' NOT NULL,
	"active_academic_year" text DEFAULT '2026/2027' NOT NULL,
	"active_semester" text DEFAULT 'Ganjil' NOT NULL,
	"principal_name" text DEFAULT 'H. Ahmad Fauzi, M.Pd.I' NOT NULL,
	"principal_signature_url" text DEFAULT '',
	"certificate_prefix" text DEFAULT 'MA-MH/EBOOK/2026' NOT NULL,
	"certificate_min_score" integer DEFAULT 70 NOT NULL,
	"footer_text" text DEFAULT '© MA Mafatihul Huda Cipari, Cilacap | Media Pembelajaran Digital.' NOT NULL,
	"developer_info" text DEFAULT 'Tim Pengembangan Media Digital MA Mafatihul Huda Cipari' NOT NULL,
	"maintenance_mode" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ebooks" ADD CONSTRAINT "ebooks_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ebooks" ADD CONSTRAINT "ebooks_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_uploaded_by_id_users_id_fk" FOREIGN KEY ("uploaded_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pages" ADD CONSTRAINT "pages_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_quiz_id_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."quizzes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_quiz_id_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."quizzes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reflections" ADD CONSTRAINT "reflections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reflections" ADD CONSTRAINT "reflections_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_answers" ADD CONSTRAINT "student_answers_attempt_id_quiz_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."quiz_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_answers" ADD CONSTRAINT "student_answers_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_progress" ADD CONSTRAINT "student_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_progress" ADD CONSTRAINT "student_progress_ebook_id_ebooks_id_fk" FOREIGN KEY ("ebook_id") REFERENCES "public"."ebooks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;