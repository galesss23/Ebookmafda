import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Save,
  Undo2,
  Redo2,
  Monitor,
  Smartphone,
  ArrowUp,
  ArrowDown,
  FileText,
  Image as ImageIcon,
  Table as TableIcon,
  Sigma,
  Youtube,
  Volume2,
  BookOpen,
  Link as LinkIcon,
  Sparkles,
  Check,
  Layers,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  BlockType,
  ChapterItem,
  EbookDetailResponse,
  EbookItem,
  MediaItem,
  PageBlock,
  PageItem,
} from '../types/ebook';
import { BlockRenderer } from './EbookReader';

interface WysiwygEditorProps {
  ebooks: EbookItem[];
  initialEbookId?: number | null;
  mediaList: MediaItem[];
  onRefreshParent: () => void;
}

const BLOCK_PALETTE: Array<{ type: BlockType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { type: 'heading', label: 'Judul', icon: FileText },
  { type: 'paragraph', label: 'Paragraf', icon: FileText },
  { type: 'image', label: 'Gambar', icon: ImageIcon },
  { type: 'table', label: 'Tabel', icon: TableIcon },
  { type: 'formula', label: 'Rumus', icon: Sigma },
  { type: 'quran_hadith', label: 'Ayat / Hadis', icon: BookOpen },
  { type: 'youtube', label: 'YouTube', icon: Youtube },
  { type: 'audio', label: 'Audio', icon: Volume2 },
  { type: 'flashcard', label: 'Flashcard', icon: Layers },
  { type: 'animation_callout', label: 'Sorotan', icon: Sparkles },
  { type: 'link', label: 'Tombol / Link', icon: LinkIcon },
];

export const WysiwygEditor: React.FC<WysiwygEditorProps> = ({
  ebooks,
  initialEbookId,
  mediaList,
  onRefreshParent,
}) => {
  const [selectedEbookId, setSelectedEbookId] = useState<number>(
    initialEbookId || ebooks[0]?.id || 0
  );
  const [detail, setDetail] = useState<EbookDetailResponse | null>(null);
  const [activePageId, setActivePageId] = useState<number | null>(null);

  const [pageTitle, setPageTitle] = useState('');
  const [layoutType, setLayoutType] = useState('single');
  const [narrationText, setNarrationText] = useState('');
  const [blocks, setBlocks] = useState<PageBlock[]>([]);

  // Undo / Redo history stacks
  const [past, setPast] = useState<PageBlock[][]>([]);
  const [future, setFuture] = useState<PageBlock[][]>([]);

  const [previewMode, setPreviewMode] = useState<'edit' | 'desktop' | 'mobile'>('edit');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [newChapterTitle, setNewChapterTitle] = useState('');

  const loadEbookDetail = useCallback(async (id: number) => {
    if (!id) return;
    try {
      const res = await apiFetch<EbookDetailResponse>(`/api/public/ebooks/${id}`);
      setDetail(res);
      const firstPage = res.pages[0] ?? null;
      if (firstPage) {
        setActivePageId(firstPage.id);
        setPageTitle(firstPage.title);
        setLayoutType(firstPage.layoutType || 'single');
        setNarrationText(firstPage.audioNarrationText || '');
        setBlocks(firstPage.blocks || []);
        setPast([]);
        setFuture([]);
        setSaveStatus('saved');
      } else {
        setActivePageId(null);
        setBlocks([]);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (selectedEbookId) loadEbookDetail(selectedEbookId);
  }, [selectedEbookId, loadEbookDetail]);

  const selectPage = (pg: PageItem) => {
    setActivePageId(pg.id);
    setPageTitle(pg.title);
    setLayoutType(pg.layoutType || 'single');
    setNarrationText(pg.audioNarrationText || '');
    setBlocks(pg.blocks || []);
    setPast([]);
    setFuture([]);
    setSaveStatus('saved');
  };

  const commitBlocks = (nextBlocks: PageBlock[]) => {
    setPast((p) => [...p.slice(-19), blocks]);
    setFuture([]);
    setBlocks(nextBlocks);
    setSaveStatus('dirty');
  };

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setFuture((f) => [blocks, ...f]);
    setPast((p) => p.slice(0, -1));
    setBlocks(prev);
    setSaveStatus('dirty');
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((p) => [...p, blocks]);
    setFuture((f) => f.slice(1));
    setBlocks(next);
    setSaveStatus('dirty');
  };

  const handleSavePage = useCallback(async () => {
    if (!activePageId) return;
    setSaveStatus('saving');
    try {
      await apiFetch(`/api/admin/pages/${activePageId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: pageTitle,
          layoutType,
          audioNarrationText: narrationText,
          blocks,
        }),
      });
      setSaveStatus('saved');
      if (detail) {
        setDetail({
          ...detail,
          pages: detail.pages.map((p) =>
            p.id === activePageId
              ? { ...p, title: pageTitle, layoutType, audioNarrationText: narrationText, blocks }
              : p
          ),
        });
      }
      onRefreshParent();
    } catch {
      setSaveStatus('dirty');
    }
  }, [activePageId, pageTitle, layoutType, narrationText, blocks, detail, onRefreshParent]);

  // Autosave debounce (2.5 seconds after edit)
  useEffect(() => {
    if (saveStatus !== 'dirty' || !activePageId) return;
    const timer = setTimeout(() => {
      handleSavePage();
    }, 2500);
    return () => clearTimeout(timer);
  }, [saveStatus, activePageId, handleSavePage]);

  const addBlock = (type: BlockType) => {
    const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let content: Record<string, any> = { text: '' };
    if (type === 'heading') content = { level: 2, text: 'Subjudul Materi Baru' };
    if (type === 'paragraph') content = { text: 'Tuliskan uraian konsep secara komunikatif dan mudah dipahami siswa...' };
    if (type === 'image') content = { url: mediaList[0]?.url || '/src/assets/images/cover_biologi_sel_1795961153623.jpg', caption: 'Keterangan gambar' };
    if (type === 'table') content = { headers: ['Konsep', 'Penjelasan'], rows: [['Istilah A', 'Definisi A'], ['Istilah B', 'Definisi B']] };
    if (type === 'formula') content = { expression: 'E = m · c²', caption: 'Keterangan rumus matematika/fisika' };
    if (type === 'quran_hadith') content = { arabic: 'وَقُل رَّبِّ زِدْنِي عِلْمًا', translation: 'Dan katakanlah: Ya Tuhanku, tambahkanlah kepadaku ilmu pengetahuan.', source: 'QS. Thaha (20): 114' };
    if (type === 'youtube') content = { url: 'https://www.youtube.com/watch?v=sQK3Yr4Sc_k', title: 'Video Penjelasan' };
    if (type === 'audio') content = { url: '', title: 'Audio Penjelasan Guru' };
    if (type === 'flashcard') content = { front: 'Istilah Kunci', back: 'Penjelasan singkat istilah' };
    if (type === 'animation_callout') content = { title: 'Catatan Penting', text: 'Poin inti yang perlu diingat siswa.' };
    if (type === 'link') content = { label: 'Buka Referensi Tambahan', url: 'https://kemenag.go.id' };
    commitBlocks([...blocks, { id, type, content }]);
  };

  const updateBlockContent = (id: string, patch: Record<string, any>) => {
    commitBlocks(blocks.map((b) => (b.id === id ? { ...b, content: { ...b.content, ...patch } } : b)));
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    commitBlocks(copy);
  };

  const deleteBlock = (id: string) => {
    commitBlocks(blocks.filter((b) => b.id !== id));
  };

  const handleAddChapter = async () => {
    if (!selectedEbookId || !newChapterTitle.trim()) return;
    await apiFetch(`/api/admin/ebooks/${selectedEbookId}/chapters`, {
      method: 'POST',
      body: JSON.stringify({ title: newChapterTitle.trim() }),
    });
    setNewChapterTitle('');
    loadEbookDetail(selectedEbookId);
  };

  const handleAddPage = async (chapterId: number) => {
    const created = await apiFetch<PageItem>(`/api/admin/chapters/${chapterId}/pages`, {
      method: 'POST',
      body: JSON.stringify({ title: `Halaman Baru ${(detail?.pages.length || 0) + 1}` }),
    });
    await loadEbookDetail(selectedEbookId);
    selectPage(created);
  };

  const handleReorderPage = async (idx: number, dir: -1 | 1) => {
    if (!detail) return;
    const target = idx + dir;
    if (target < 0 || target >= detail.pages.length) return;
    const reordered = [...detail.pages];
    [reordered[idx], reordered[target]] = [reordered[target], reordered[idx]];
    setDetail({ ...detail, pages: reordered });
    await apiFetch(`/api/admin/ebooks/${selectedEbookId}/pages/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ orderedPageIds: reordered.map((p) => p.id) }),
    });
  };

  return (
    <div className="space-y-5">
      {/* Editor Top Toolbar */}
      <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Pilih e-book untuk diedit"
            value={selectedEbookId}
            onChange={(e) => setSelectedEbookId(Number(e.target.value))}
            className="px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs font-semibold max-w-xs"
          >
            {ebooks.map((eb) => (
              <option key={eb.id} value={eb.id}>
                {eb.title} (Kelas {eb.gradeLevel})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              aria-label="Undo perubahan"
              className="p-2 rounded-lg border border-stone-200 dark:border-emerald-800 disabled:opacity-40"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              aria-label="Redo perubahan"
              className="p-2 rounded-lg border border-stone-200 dark:border-emerald-800 disabled:opacity-40"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-stone-100 dark:bg-[#0B1412] rounded-lg">
            {[
              { id: 'edit', label: 'Editor', icon: FileText },
              { id: 'desktop', label: 'Desktop', icon: Monitor },
              { id: 'mobile', label: 'HP', icon: Smartphone },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreviewMode(m.id as any)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                    previewMode === m.id
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-stone-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleSavePage}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
          >
            {saveStatus === 'saved' ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>
              {saveStatus === 'saving' ? 'Menyimpan...' : saveStatus === 'saved' ? 'Tersimpan' : 'Simpan Halaman'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Chapters & Pages Tree with Reorder */}
        <div className="lg:col-span-3 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 space-y-4">
          <h3 className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Struktur Bab & Halaman
          </h3>

          <div className="space-y-3">
            {(detail?.chapters || []).map((ch: ChapterItem) => {
              const chPages = (detail?.pages || []).filter((p) => p.chapterId === ch.id);
              return (
                <div key={ch.id} className="space-y-1.5 pb-3 border-b border-stone-100 dark:border-emerald-900/40">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-stone-100 truncate">{ch.title}</p>
                    <button
                      type="button"
                      onClick={() => handleAddPage(ch.id)}
                      aria-label={`Tambah halaman di ${ch.title}`}
                      className="p-1 rounded hover:bg-stone-100 dark:hover:bg-emerald-950 text-emerald-700 dark:text-emerald-400"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {chPages.map((pg) => {
                    const globalIdx = (detail?.pages || []).findIndex((x) => x.id === pg.id);
                    return (
                      <div
                        key={pg.id}
                        className={`flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-lg text-xs ${
                          activePageId === pg.id
                            ? 'bg-emerald-700 text-white'
                            : 'bg-stone-50 dark:bg-[#0B1412] text-slate-700 dark:text-stone-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectPage(pg)}
                          className="flex-1 text-left truncate"
                        >
                          {pg.title}
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReorderPage(globalIdx, -1)}
                            aria-label="Naikkan urutan halaman"
                            className="p-0.5 opacity-75 hover:opacity-100"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReorderPage(globalIdx, 1)}
                            aria-label="Turunkan urutan halaman"
                            className="p-0.5 opacity-75 hover:opacity-100"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="space-y-2 pt-2">
            <input
              type="text"
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              placeholder="Judul Bab Baru..."
              className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
            />
            <button
              type="button"
              onClick={handleAddChapter}
              className="w-full py-1.5 rounded-lg border border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
            >
              + Tambah Bab
            </button>
          </div>
        </div>

        {/* Center/Right: WYSIWYG Canvas or Live Preview */}
        <div className="lg:col-span-9 space-y-4">
          {previewMode === 'edit' ? (
            <>
              {/* Block Insertion Palette */}
              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 mr-1">Sisipkan Blok:</span>
                {BLOCK_PALETTE.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => addBlock(item.type)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-stone-200 dark:border-emerald-800 bg-stone-50 dark:bg-[#0B1412] hover:border-emerald-600 text-xs font-medium text-slate-700 dark:text-stone-200"
                    >
                      <Icon className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Page Meta Controls */}
              <div className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label htmlFor="ed-page-title" className="block text-xs font-medium text-slate-600 dark:text-stone-400 mb-1">
                      Judul Halaman
                    </label>
                    <input
                      id="ed-page-title"
                      type="text"
                      value={pageTitle}
                      onChange={(e) => { setPageTitle(e.target.value); setSaveStatus('dirty'); }}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label htmlFor="ed-layout" className="block text-xs font-medium text-slate-600 dark:text-stone-400 mb-1">
                      Tata Letak
                    </label>
                    <select
                      id="ed-layout"
                      value={layoutType}
                      onChange={(e) => { setLayoutType(e.target.value); setSaveStatus('dirty'); }}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
                    >
                      <option value="single">Satu Kolom Editorial</option>
                      <option value="two-column">Dua Kolom</option>
                      <option value="highlight">Sorotan Fokus</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="ed-narration" className="block text-xs font-medium text-slate-600 dark:text-stone-400 mb-1">
                    Naskah Audio Narasi (Text-to-Speech Bahasa Indonesia)
                  </label>
                  <input
                    id="ed-narration"
                    type="text"
                    value={narrationText}
                    onChange={(e) => { setNarrationText(e.target.value); setSaveStatus('dirty'); }}
                    placeholder="Teks yang akan dibacakan saat siswa menekan tombol Dengarkan Penjelasan..."
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#0B1412] text-xs"
                  />
                </div>

                {/* Editable Blocks Stack */}
                <div className="space-y-3 pt-2">
                  {blocks.map((blk, idx) => (
                    <div
                      key={blk.id}
                      className="p-4 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-[#FAF9F5] dark:bg-[#0B1412] space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-300 uppercase">
                          {blk.type.replace('_', ' ')}
                        </span>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveBlock(idx, -1)} aria-label="Pindah ke atas" className="p-1 hover:bg-stone-200 dark:hover:bg-emerald-950 rounded">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => moveBlock(idx, 1)} aria-label="Pindah ke bawah" className="p-1 hover:bg-stone-200 dark:hover:bg-emerald-950 rounded">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => deleteBlock(blk.id)} aria-label="Hapus blok" className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {(blk.type === 'heading' || blk.type === 'paragraph') && (
                        <textarea
                          rows={blk.type === 'heading' ? 1 : 3}
                          value={blk.content.text || ''}
                          onChange={(e) => updateBlockContent(blk.id, { text: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-sm"
                        />
                      )}

                      {blk.type === 'formula' && (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={blk.content.expression || ''}
                            onChange={(e) => updateBlockContent(blk.id, { expression: e.target.value })}
                            placeholder="Rumus Matematika / Kimia"
                            className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] font-mono text-sm"
                          />
                          <input
                            type="text"
                            value={blk.content.caption || ''}
                            onChange={(e) => updateBlockContent(blk.id, { caption: e.target.value })}
                            placeholder="Keterangan rumus"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                        </div>
                      )}

                      {blk.type === 'quran_hadith' && (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={blk.content.arabic || ''}
                            onChange={(e) => updateBlockContent(blk.id, { arabic: e.target.value })}
                            placeholder="Teks Arab Ayat / Hadis"
                            className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] font-arabic text-lg text-right"
                          />
                          <textarea
                            rows={2}
                            value={blk.content.translation || ''}
                            onChange={(e) => updateBlockContent(blk.id, { translation: e.target.value })}
                            placeholder="Terjemahan Bahasa Indonesia"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                          <input
                            type="text"
                            value={blk.content.source || ''}
                            onChange={(e) => updateBlockContent(blk.id, { source: e.target.value })}
                            placeholder="Sumber Sahih (misal: QS. Al-Mujadilah (58): 11)"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                        </div>
                      )}

                      {(blk.type === 'image' || blk.type === 'youtube' || blk.type === 'audio' || blk.type === 'link') && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={blk.content.url || ''}
                            onChange={(e) => updateBlockContent(blk.id, { url: e.target.value })}
                            placeholder="URL Media / YouTube / Tautan"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                          <input
                            type="text"
                            value={blk.content.caption || blk.content.title || blk.content.label || ''}
                            onChange={(e) =>
                              updateBlockContent(blk.id, {
                                caption: e.target.value,
                                title: e.target.value,
                                label: e.target.value,
                              })
                            }
                            placeholder="Judul / Keterangan"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                        </div>
                      )}

                      {blk.type === 'flashcard' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={blk.content.front || ''}
                            onChange={(e) => updateBlockContent(blk.id, { front: e.target.value })}
                            placeholder="Sisi Depan (Istilah)"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                          <input
                            type="text"
                            value={blk.content.back || ''}
                            onChange={(e) => updateBlockContent(blk.id, { back: e.target.value })}
                            placeholder="Sisi Belakang (Penjelasan)"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                        </div>
                      )}

                      {blk.type === 'animation_callout' && (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={blk.content.title || ''}
                            onChange={(e) => updateBlockContent(blk.id, { title: e.target.value })}
                            placeholder="Judul Sorotan"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs font-semibold"
                          />
                          <textarea
                            rows={2}
                            value={blk.content.text || ''}
                            onChange={(e) => updateBlockContent(blk.id, { text: e.target.value })}
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] text-xs"
                          />
                        </div>
                      )}

                      {blk.type === 'table' && (
                        <p className="text-xs text-slate-500">
                          Tabel aktif ({(blk.content.headers || []).length} kolom, {(blk.content.rows || []).length} baris). Pratinjau tampilan di tab Desktop/HP.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            /* Live Desktop / Smartphone Preview */
            <div className="flex justify-center">
              <div
                className={`rounded-2xl border border-stone-300 dark:border-emerald-800 bg-white dark:bg-[#121F1C] p-6 sm:p-8 space-y-5 shadow-md transition-all ${
                  previewMode === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              >
                <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                  Pratinjau {previewMode === 'mobile' ? 'Smartphone (375px)' : 'Desktop'}
                </p>
                <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-stone-100">
                  {pageTitle}
                </h2>
                <div className="space-y-4 text-sm text-slate-800 dark:text-stone-200">
                  {blocks.map((b) => (
                    <BlockRenderer key={b.id} block={b} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
