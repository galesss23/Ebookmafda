import React, { useState } from 'react';
import { RotateCw, CheckCircle2, XCircle, Shuffle, ArrowRight } from 'lucide-react';

interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  category: string;
}

export const FlashcardDeck: React.FC<{ cards: FlashcardItem[] }> = ({ cards }) => {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState<string[]>([]);

  if (!cards || cards.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-stone-400">
        Belum ada kartu flashcard untuk e-book ini.
      </p>
    );
  }

  const card = cards[index % cards.length];
  const isMastered = mastered.includes(card.id);

  const toggleMastered = () => {
    setMastered((prev) =>
      prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-stone-400">
        <span>
          Kartu {index + 1} dari {cards.length} · {card.category}
        </span>
        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
          Dikuasai: {mastered.length}/{cards.length}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-label={`Balik kartu flashcard: ${card.front}`}
        className="w-full min-h-[190px] p-8 rounded-xl border border-stone-200 dark:border-emerald-800/70 bg-gradient-to-br from-white to-[#F7F4EA] dark:from-[#121F1C] dark:to-[#0E1917] text-center flex flex-col items-center justify-center gap-3 hover:border-emerald-600/60 transition-colors cursor-pointer"
      >
        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
          {flipped ? 'Penjelasan Konsep (Klik untuk kembali)' : 'Istilah Kunci (Klik untuk membalik)'}
        </span>
        <p
          className={
            flipped
              ? 'text-base leading-relaxed text-slate-800 dark:text-stone-100 max-w-xl'
              : 'text-2xl font-display font-semibold text-emerald-900 dark:text-emerald-200'
          }
        >
          {flipped ? card.back : card.front}
        </p>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-stone-400 mt-1">
          <RotateCw className="w-3.5 h-3.5" /> Balik Kartu
        </span>
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFlipped(false);
              setIndex((prev) => (prev - 1 + cards.length) % cards.length);
            }}
            className="px-3.5 py-2 rounded-lg border border-stone-300 dark:border-emerald-800 text-xs font-medium text-slate-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-emerald-950/60"
          >
            Kartu Sebelumnya
          </button>
          <button
            type="button"
            onClick={() => {
              setFlipped(false);
              setIndex((prev) => (prev + 1) % cards.length);
            }}
            className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            Kartu Berikutnya <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={toggleMastered}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
            isMastered
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-600 text-emerald-800 dark:text-emerald-300'
              : 'border-stone-300 dark:border-emerald-800 text-slate-700 dark:text-stone-300'
          }`}
        >
          {isMastered ? 'Sudah Dikuasai ✓' : 'Tandai Sudah Paham'}
        </button>
      </div>
    </div>
  );
};

interface DragDropProps {
  instruction: string;
  categories: string[];
  items: { id: string; text: string; category: string }[];
}

export const DragDropActivity: React.FC<DragDropProps> = ({
  instruction,
  categories,
  items,
}) => {
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  const assignToCategory = (itemId: string, category: string) => {
    setAssignments((prev) => ({ ...prev, [itemId]: category }));
    setSelectedItemId(null);
    setChecked(false);
  };

  const unassignedItems = items.filter((item) => !assignments[item.id]);
  const correctCount = items.filter((item) => assignments[item.id] === item.category).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-700 dark:text-stone-300">{instruction}</p>
        <button
          type="button"
          onClick={() => {
            setAssignments({});
            setChecked(false);
            setSelectedItemId(null);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
        >
          <Shuffle className="w-3.5 h-3.5" /> Ulangi Aktivitas
        </button>
      </div>

      {/* Bank of draggable / clickable cards */}
      <div className="p-4 rounded-xl border border-dashed border-stone-300 dark:border-emerald-800 bg-stone-50/70 dark:bg-[#0B1412]">
        <p className="text-xs text-slate-500 dark:text-stone-400 mb-2.5">
          Seret kartu ke kotak kategori (atau klik kartu lalu klik kotak kategori tujuan):
        </p>
        {unassignedItems.length === 0 ? (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Semua kartu sudah ditempatkan. Klik "Periksa Klasifikasi" untuk melihat hasil!
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {unassignedItems.map((item) => (
              <button
                key={item.id}
                type="button"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', item.id)}
                onClick={() => setSelectedItemId((cur) => (cur === item.id ? null : item.id))}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border text-left transition-colors cursor-grab ${
                  selectedItemId === item.id
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white dark:bg-[#121F1C] border-stone-300 dark:border-emerald-800 text-slate-800 dark:text-stone-100 hover:border-emerald-600'
                }`}
              >
                {item.text}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Drop Zones */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          categories.length <= 1
            ? 'md:grid-cols-1'
            : categories.length === 2
              ? 'md:grid-cols-2'
              : 'md:grid-cols-3'
        }`}
      >
        {categories.map((cat) => {
          const placed = items.filter((item) => assignments[item.id] === cat);
          return (
            <div
              key={cat}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData('text/plain');
                if (droppedId) assignToCategory(droppedId, cat);
              }}
              className="rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-4 flex flex-col justify-between min-h-[150px]"
            >
              <div>
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-stone-200 dark:border-emerald-900/50">
                  <h4 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">{cat}</h4>
                  {selectedItemId && (
                    <button
                      type="button"
                      onClick={() => assignToCategory(selectedItemId, cat)}
                      className="px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-700 text-white"
                    >
                      Taruh Sini
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {placed.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-stone-500 italic">
                      Belum ada kartu ditempatkan
                    </p>
                  ) : (
                    placed.map((item) => {
                      const isRight = item.category === cat;
                      return (
                        <div
                          key={item.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs border ${
                            checked
                              ? isRight
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                                : 'bg-red-50 dark:bg-red-950/50 border-red-400 text-red-900 dark:text-red-200'
                              : 'bg-stone-50 dark:bg-[#0B1412] border-stone-200 dark:border-emerald-900/60 text-slate-800 dark:text-stone-200'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            {checked &&
                              (isRight ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                              ))}
                            {item.text}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignments((prev) => {
                                const next = { ...prev };
                                delete next[item.id];
                                return next;
                              });
                              setChecked(false);
                            }}
                            aria-label={`Keluarkan ${item.text}`}
                            className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={() => setChecked(true)}
          disabled={Object.keys(assignments).length === 0}
          className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50"
        >
          Periksa Klasifikasi
        </button>
        {checked && (
          <p className="text-sm font-medium text-slate-800 dark:text-stone-100 tabular-nums">
            Ketepatan: <strong className="text-emerald-700 dark:text-emerald-300">{correctCount} / {items.length}</strong> kartu benar.
          </p>
        )}
      </div>
    </div>
  );
};
