import React, { useState, useMemo } from 'react';
import { RotateCcw, Sun, Wind, Thermometer, Calculator, Sparkles, Compass } from 'lucide-react';

interface InteractiveSimulationsProps {
  type?: 'fotosintesis' | 'zakat' | 'optik' | 'geometri';
}

export const InteractiveSimulations: React.FC<InteractiveSimulationsProps> = ({
  type = 'fotosintesis',
}) => {
  const [activeSim, setActiveSim] = useState<'fotosintesis' | 'zakat' | 'optik' | 'geometri'>(type);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 dark:border-emerald-900/50 pb-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-stone-100">
            Laboratorium Simulasi Interaktif
          </h2>
          <p className="text-sm text-slate-600 dark:text-stone-400 mt-1">
            Ubah parameter eksperimen secara langsung untuk mengamati hukum sains dan perhitungan syariah.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-[#0B1412] rounded-lg border border-stone-200 dark:border-emerald-900/50">
          {[
            { id: 'fotosintesis', label: 'Biologi: Fotosintesis' },
            { id: 'zakat', label: 'Fiqih: Kalkulator Zakat' },
            { id: 'optik', label: 'Fisika: Pembiasan Optik' },
            { id: 'geometri', label: 'Matematika: Simetri Islami' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSim(item.id as any)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeSim === item.id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-stone-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {activeSim === 'fotosintesis' && <FotosintesisLab />}
      {activeSim === 'zakat' && <ZakatSimulator />}
      {activeSim === 'optik' && <OptikSimulator />}
      {activeSim === 'geometri' && <GeometriSimulator />}
    </div>
  );
};

// 1. BIOLOGI: Lab Laju Fotosintesis
const FotosintesisLab: React.FC = () => {
  const [light, setLight] = useState(70); // % intensitas cahaya
  const [co2, setCo2] = useState(500); // ppm
  const [temp, setTemp] = useState(28); // °C

  const result = useMemo(() => {
    const lightFactor = Math.min(1, light / 85);
    const co2Factor = Math.min(1, co2 / 700);
    // Bell curve peaking at 30°C, denaturing above 45°C
    let tempFactor = 0;
    if (temp >= 5 && temp <= 48) {
      tempFactor = Math.max(0, 1 - Math.pow((temp - 30) / 18, 2));
    }
    const rate = Math.round(lightFactor * co2Factor * tempFactor * 100);
    const bubblesPerMin = Math.round(rate * 0.65);

    let diagnosis = 'Kondisi fotosintesis optimal — reaksi terang dan Siklus Calvin berjalan seimbang.';
    let statusLabel = 'OPTIMAL';
    let statusColor = 'text-emerald-700 dark:text-emerald-300';

    if (temp > 44) {
      diagnosis = 'Suhu terlalu tinggi (>44°C)! Enzim RuBisCO mengalami denaturasi sehingga laju fotosintesis turun drastis.';
      statusLabel = 'DENATURASI ENZIM';
      statusColor = 'text-red-700 dark:text-red-400';
    } else if (temp < 12) {
      diagnosis = 'Suhu terlalu rendah — energi kinetik enzim lambat sehingga fiksasi CO₂ terhambat.';
      statusLabel = 'SUHU RENDAH';
      statusColor = 'text-amber-700 dark:text-amber-300';
    } else if (light < 25) {
      diagnosis = 'Faktor pembatas: Intensitas cahaya terlalu redup untuk menghasilkan cukup ATP dan NADPH di tilakoid.';
      statusLabel = 'TERBATAS CAHAYA';
      statusColor = 'text-amber-700 dark:text-amber-300';
    } else if (co2 < 250) {
      diagnosis = 'Faktor pembatas: Konsentrasi CO₂ rendah menghambat fiksasi karbon pada Siklus Calvin di stroma.';
      statusLabel = 'TERBATAS CO₂';
      statusColor = 'text-amber-700 dark:text-amber-300';
    }

    return { rate, bubblesPerMin, diagnosis, statusLabel, statusColor };
  }, [light, co2, temp]);

  const bubblePositions = [22, 34, 48, 60, 72, 41, 55, 66];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Interactive Stage */}
      <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-stone-400">
              Simulasi Percobaan Ingenhousz · Hydrilla verticillata
            </p>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-stone-100">
              Laju Pelepasan Oksigen (O₂)
            </h3>
          </div>
          <div className="text-right">
            <p className={`text-xs font-semibold ${result.statusColor}`}>{result.statusLabel}</p>
            <p className="text-2xl font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {result.bubblesPerMin} <span className="text-xs font-normal text-slate-500">gelembung/mnt</span>
            </p>
          </div>
        </div>

        {/* SVG Apparatus */}
        <svg viewBox="0 0 500 260" className="w-full h-60 rounded-lg bg-[#F4F8F5] dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50">
          {/* Sun Rays proportional to light */}
          <g opacity={Math.max(0.15, light / 100)}>
            <circle cx="70" cy="52" r={18 + light * 0.14} fill="#D97706" opacity="0.25" />
            <circle cx="70" cy="52" r="16" fill="#F59E0B" />
            <line x1="92" y1="62" x2="215" y2="128" stroke="#F59E0B" strokeWidth="2" strokeDasharray="5 4" />
            <line x1="96" y1="52" x2="225" y2="108" stroke="#F59E0B" strokeWidth="2" strokeDasharray="5 4" />
            <line x1="88" y1="74" x2="205" y2="152" stroke="#F59E0B" strokeWidth="2" strokeDasharray="5 4" />
          </g>

          {/* Glass Beaker */}
          <rect x="175" y="75" width="160" height="160" rx="8" fill="#0EA5E9" fillOpacity="0.14" stroke="#047857" strokeWidth="2.5" />
          <line x1="175" y1="98" x2="335" y2="98" stroke="#0284C7" strokeWidth="1.5" strokeDasharray="4 3" />

          {/* Inverted Funnel & Test Tube */}
          <polygon points="210,220 300,220 266,145 244,145" fill="none" stroke="#64748B" strokeWidth="2" />
          <rect x="242" y="42" width="26" height="104" rx="10" fill="#FFFFFF" fillOpacity="0.35" stroke="#64748B" strokeWidth="2" />

          {/* Collected O2 gas pocket at top of test tube */}
          <rect
            x="244"
            y="44"
            width="22"
            height={Math.max(6, Math.round((result.rate / 100) * 44))}
            rx="8"
            fill="#10B981"
            fillOpacity="0.35"
          />

          {/* Plant Leaves inside funnel */}
          <path d="M235 215 Q245 178 255 162 Q264 182 276 215" fill="none" stroke="#047857" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="243" cy="195" rx="10" ry="4" transform="rotate(-30 243 195)" fill="#059669" />
          <ellipse cx="268" cy="195" rx="10" ry="4" transform="rotate(30 268 195)" fill="#059669" />
          <ellipse cx="255" cy="178" rx="9" ry="4" fill="#10B981" />

          {/* Dynamic O2 Bubbles */}
          {bubblePositions.slice(0, Math.ceil((result.rate / 100) * bubblePositions.length)).map((x, idx) => (
            <circle
              key={idx}
              cx={248 + (idx % 3) * 6}
              cy={140 - idx * 10}
              r={2.5 + (idx % 2)}
              fill="#059669"
              opacity={0.75}
            />
          ))}

          {/* Readout Labels */}
          <text x="355" y="105" fontSize="11" fill="#64748B" fontFamily="monospace">CO₂: {co2} ppm</text>
          <text x="355" y="128" fontSize="11" fill="#64748B" fontFamily="monospace">Suhu: {temp}°C</text>
          <text x="355" y="151" fontSize="11" fill="#64748B" fontFamily="monospace">Cahaya: {light}%</text>
          <text x="355" y="182" fontSize="12" fontWeight="700" fill="#047857" fontFamily="monospace">Efisiensi: {result.rate}%</text>
        </svg>

        <div className="mt-4 p-3.5 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 text-xs leading-relaxed text-slate-700 dark:text-stone-300">
          <strong className="text-slate-900 dark:text-white">Analisis Ilmiah: </strong>
          {result.diagnosis}
        </div>
      </div>

      {/* Right Control Deck */}
      <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 flex flex-col justify-between space-y-5">
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-stone-100">Panel Kontrol Variabel</h4>
            <button
              type="button"
              onClick={() => { setLight(70); setCo2(500); setTemp(28); }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Default
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium mb-1.5">
              <label htmlFor="sim-light" className="flex items-center gap-1.5 text-slate-700 dark:text-stone-300">
                <Sun className="w-4 h-4 text-amber-500" /> Intensitas Cahaya
              </label>
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">{light}%</span>
            </div>
            <input
              id="sim-light"
              type="range"
              min={0}
              max={100}
              value={light}
              onChange={(e) => setLight(Number(e.target.value))}
              className="w-full accent-emerald-700"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium mb-1.5">
              <label htmlFor="sim-co2" className="flex items-center gap-1.5 text-slate-700 dark:text-stone-300">
                <Wind className="w-4 h-4 text-sky-600" /> Konsentrasi CO₂
              </label>
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">{co2} ppm</span>
            </div>
            <input
              id="sim-co2"
              type="range"
              min={50}
              max={1000}
              step={25}
              value={co2}
              onChange={(e) => setCo2(Number(e.target.value))}
              className="w-full accent-emerald-700"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium mb-1.5">
              <label htmlFor="sim-temp" className="flex items-center gap-1.5 text-slate-700 dark:text-stone-300">
                <Thermometer className="w-4 h-4 text-rose-600" /> Suhu Lingkungan
              </label>
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">{temp}°C</span>
            </div>
            <input
              id="sim-temp"
              type="range"
              min={5}
              max={55}
              value={temp}
              onChange={(e) => setTemp(Number(e.target.value))}
              className="w-full accent-emerald-700"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-stone-200 dark:border-emerald-900/50 space-y-2">
          <p className="text-xs font-semibold text-slate-800 dark:text-stone-200">Skenario Cepat:</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setLight(90); setCo2(750); setTemp(30); }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-left"
            >
              Pagi Cerah Optimal
            </button>
            <button
              type="button"
              onClick={() => { setLight(95); setCo2(600); setTemp(49); }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-stone-200 dark:border-emerald-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-left"
            >
              Gelombang Panas 49°C
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// 2. FIQIH: Simulasi & Kalkulator Zakat Syariah
const ZakatSimulator: React.FC = () => {
  const [jenis, setJenis] = useState<'mal' | 'pertanian_hujan' | 'pertanian_irigasi'>('mal');
  const [hargaEmas, setHargaEmas] = useState(1400000);
  const [hartaJuta, setHartaJuta] = useState(150);
  const [panenKg, setPanenKg] = useState(1200);

  const calc = useMemo(() => {
    if (jenis === 'mal') {
      const nishab = 85 * hargaEmas;
      const totalHarta = hartaJuta * 1_000_000;
      const wajib = totalHarta >= nishab;
      const zakat = wajib ? Math.round(totalHarta * 0.025) : 0;
      return {
        wajib,
        nishabLabel: `Rp${nishab.toLocaleString('id-ID')} (85 gr emas)`,
        hasilLabel: `Rp${zakat.toLocaleString('id-ID')}`,
        kadar: '2,5% (Haul 1 Tahun)',
        note: wajib
          ? 'Harta telah melampaui nishab. Wajib menunaikan zakat 2,5% untuk menyucikan harta (QS. At-Taubah: 103).'
          : 'Harta belum mencapai nishab 85 gram emas. Belum wajib zakat mal, namun dianjurkan berinfak/sedekah.',
      };
    } else {
      const nishabKg = 653;
      const wajib = panenKg >= nishabKg;
      const rate = jenis === 'pertanian_hujan' ? 0.1 : 0.05;
      const zakatKg = wajib ? Math.round(panenKg * rate * 10) / 10 : 0;
      return {
        wajib,
        nishabLabel: '653 kg gabah kering (5 wasaq)',
        hasilLabel: `${zakatKg} kg gabah`,
        kadar: jenis === 'pertanian_hujan' ? '10% (Tadah Hujan / Alami)' : '5% (Irigasi Berbiaya)',
        note: wajib
          ? 'Hasil panen mencapai nishab dan langsung wajib dizakati saat panen tanpa menunggu haul 1 tahun.'
          : 'Hasil panen di bawah 653 kg gabah sehingga belum terkena kewajiban zakat pertanian.',
      };
    }
  }, [jenis, hargaEmas, hartaJuta, panenKg]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-6 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-stone-100">Simulasi Perhitungan Zakat</h3>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-100 dark:bg-[#0B1412] rounded-lg">
          {[
            { id: 'mal', label: 'Zakat Mal' },
            { id: 'pertanian_hujan', label: 'Tadah Hujan' },
            { id: 'pertanian_irigasi', label: 'Irigasi Pompa' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setJenis(t.id as any)}
              className={`px-2 py-2 text-xs font-medium rounded-md transition-colors ${
                jenis === t.id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-stone-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {jenis === 'mal' ? (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <label htmlFor="zakat-harta">Total Harta Bersih (Tabungan/Emas/Dagang)</label>
                <span className="font-mono tabular-nums">Rp{hartaJuta} Juta</span>
              </div>
              <input
                id="zakat-harta"
                type="range"
                min={20}
                max={500}
                step={5}
                value={hartaJuta}
                onChange={(e) => setHartaJuta(Number(e.target.value))}
                className="w-full accent-emerald-700"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium mb-1">
                <label htmlFor="zakat-emas">Acuan Harga Emas per Gram</label>
                <span className="font-mono tabular-nums">Rp{hargaEmas.toLocaleString('id-ID')}</span>
              </div>
              <input
                id="zakat-emas"
                type="range"
                min={1000000}
                max={1800000}
                step={50000}
                value={hargaEmas}
                onChange={(e) => setHargaEmas(Number(e.target.value))}
                className="w-full accent-emerald-700"
              />
            </div>
          </div>
        ) : (
          <div>
            <div className="flex justify-between text-xs font-medium mb-1">
              <label htmlFor="zakat-panen">Total Hasil Panen Gabah Kering</label>
              <span className="font-mono tabular-nums">{panenKg} kg</span>
            </div>
            <input
              id="zakat-panen"
              type="range"
              min={200}
              max={5000}
              step={50}
              value={panenKg}
              onChange={(e) => setPanenKg(Number(e.target.value))}
              className="w-full accent-emerald-700"
            />
          </div>
        )}
      </div>

      <div className="lg:col-span-6 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-stone-400">Status Kewajiban</span>
            <span className={`font-semibold ${calc.wajib ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
              {calc.wajib ? 'WAJIB ZAKAT' : 'BELUM MENCAPAI NISHAB'}
            </span>
          </div>
          <div className="py-4 border-y border-stone-200 dark:border-emerald-900/50">
            <p className="text-xs text-slate-500 dark:text-stone-400">Besaran Zakat yang Dikeluarkan</p>
            <p className="text-3xl font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300 mt-1">
              {calc.hasilLabel}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-500 dark:text-stone-400 block">Batas Nishab</span>
              <span className="font-medium text-slate-900 dark:text-stone-100">{calc.nishabLabel}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-stone-400 block">Kadar Syariah</span>
              <span className="font-medium text-slate-900 dark:text-stone-100">{calc.kadar}</span>
            </div>
          </div>
        </div>
        <p className="text-xs leading-relaxed p-3 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 text-slate-700 dark:text-stone-300">
          {calc.note}
        </p>
      </div>
    </div>
  );
};

// 3. FISIKA: Simulator Hukum Snellius & Pemantulan Sempurna
const OptikSimulator: React.FC = () => {
  const [angle1, setAngle1] = useState(40);
  const [n1, setN1] = useState(1.0);
  const [n2, setN2] = useState(1.5);

  const optics = useMemo(() => {
    const rad1 = (angle1 * Math.PI) / 180;
    const sin2 = (n1 / n2) * Math.sin(rad1);
    const isTIR = sin2 > 1;
    const rad2 = isTIR ? rad1 : Math.asin(Math.min(1, Math.max(-1, sin2)));
    const angle2 = Math.round((rad2 * 180) / Math.PI * 10) / 10;
    const criticalAngle = n1 > n2 ? Math.round((Math.asin(n2 / n1) * 180) / Math.PI * 10) / 10 : null;
    return { rad1, rad2, angle2, isTIR, criticalAngle };
  }, [angle1, n1, n2]);

  const cx = 240;
  const cy = 130;
  const len = 105;
  const incX = cx - Math.sin(optics.rad1) * len;
  const incY = cy - Math.cos(optics.rad1) * len;
  const refX = cx + Math.sin(optics.rad2) * len;
  const refY = optics.isTIR ? cy - Math.cos(optics.rad2) * len : cy + Math.cos(optics.rad2) * len;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-600" />
            <h3 className="text-lg font-semibold text-slate-900 dark:text-stone-100">Simulasi Pembiasan Hukum Snellius</h3>
          </div>
          <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-300">
            {optics.isTIR ? 'PEMANTULAN SEMPURNA (TIR)' : `θ₂ = ${optics.angle2}°`}
          </span>
        </div>

        <svg viewBox="0 0 480 260" className="w-full h-60 rounded-lg border border-stone-200 dark:border-emerald-900/50 bg-white dark:bg-[#0B1412]">
          {/* Medium 1 & Medium 2 */}
          <rect x="0" y="0" width="480" height="130" fill="#FAF9F5" fillOpacity="0.4" />
          <rect x="0" y="130" width="480" height="130" fill="#047857" fillOpacity="0.14" />
          <line x1="0" y1="130" x2="480" y2="130" stroke="#047857" strokeWidth="1.5" />
          {/* Normal Line */}
          <line x1={cx} y1="15" x2={cx} y2="245" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="5 4" />
          {/* Incident Ray */}
          <line x1={incX} y1={incY} x2={cx} y2={cy} stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
          {/* Refracted or TIR Ray */}
          <line
            x1={cx}
            y1={cy}
            x2={refX}
            y2={refY}
            stroke={optics.isTIR ? '#DC2626' : '#059669'}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="4" fill="#0F172A" />
          <text x="16" y="28" fontSize="11" fill="#64748B" fontFamily="monospace">Medium 1 (n₁ = {n1.toFixed(2)})</text>
          <text x="16" y="152" fontSize="11" fill="#047857" fontFamily="monospace">Medium 2 (n₂ = {n2.toFixed(2)})</text>
        </svg>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-5">
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <label htmlFor="opt-angle">Sudut Datang (θ₁)</label>
            <span className="font-mono tabular-nums">{angle1}°</span>
          </div>
          <input id="opt-angle" type="range" min={5} max={85} value={angle1} onChange={(e) => setAngle1(Number(e.target.value))} className="w-full accent-emerald-700" />
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <label htmlFor="opt-n1">Indeks Bias Medium 1 (n₁)</label>
            <span className="font-mono tabular-nums">{n1.toFixed(2)}</span>
          </div>
          <input id="opt-n1" type="range" min={1.0} max={2.0} step={0.05} value={n1} onChange={(e) => setN1(Number(e.target.value))} className="w-full accent-emerald-700" />
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <label htmlFor="opt-n2">Indeks Bias Medium 2 (n₂)</label>
            <span className="font-mono tabular-nums">{n2.toFixed(2)}</span>
          </div>
          <input id="opt-n2" type="range" min={1.0} max={2.0} step={0.05} value={n2} onChange={(e) => setN2(Number(e.target.value))} className="w-full accent-emerald-700" />
        </div>
        <div className="p-3 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 text-xs text-slate-700 dark:text-stone-300 space-y-1">
          <p className="font-mono">n₁·sin(θ₁) = n₂·sin(θ₂)</p>
          {optics.criticalAngle && <p>Sudut kritis sistem ini: <strong>{optics.criticalAngle}°</strong></p>}
          <p>{optics.isTIR ? 'Sudut datang melampaui sudut kritis! Cahaya memantul sempurna (prinsip kabel fiber optic).' : 'Berkas sinar diteruskan dan dibelokkan sesuai perbandingan indeks bias.'}</p>
        </div>
      </div>
    </div>
  );
};

// 4. MATEMATIKA: Eksplorasi Geometri Transformasi & Ornamen Islami
const GeometriSimulator: React.FC = () => {
  const [rotation, setRotation] = useState(45);
  const [folds, setFolds] = useState(4);
  const [scale, setScale] = useState(1.0);

  const squares = Array.from({ length: folds }, (_, i) => (i * (90 / folds) + rotation) % 360);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 flex flex-col items-center">
        <div className="w-full flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-lg font-semibold text-slate-900 dark:text-stone-100">Explorer Rotasi & Dilatasi Ornamen</h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-300">
            Luas = {(scale * scale).toFixed(2)}× L₀
          </span>
        </div>
        <svg viewBox="0 0 320 240" className="w-full h-60 rounded-lg bg-[#064E3B] border border-amber-500/40">
          <line x1="160" y1="10" x2="160" y2="230" stroke="#D4AF37" strokeOpacity="0.2" strokeDasharray="4 4" />
          <line x1="20" y1="120" x2="300" y2="120" stroke="#D4AF37" strokeOpacity="0.2" strokeDasharray="4 4" />
          {squares.map((deg, idx) => (
            <rect
              key={idx}
              x={160 - 52 * scale}
              y={120 - 52 * scale}
              width={104 * scale}
              height={104 * scale}
              fill="none"
              stroke={idx % 2 === 0 ? '#E5C158' : '#6EE7B7'}
              strokeWidth="2"
              transform={`rotate(${deg} 160 120)`}
            />
          ))}
          <circle cx="160" cy="120" r={12 * scale} fill="#E5C158" fillOpacity="0.25" stroke="#E5C158" strokeWidth="1.5" />
        </svg>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-emerald-900/60 bg-white dark:bg-[#121F1C] p-6 space-y-5">
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <label htmlFor="geo-rot">Sudut Rotasi Awal (θ)</label>
            <span className="font-mono tabular-nums">{rotation}°</span>
          </div>
          <input id="geo-rot" type="range" min={0} max={90} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="w-full accent-emerald-700" />
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <label htmlFor="geo-folds">Jumlah Persegi Simetri</label>
            <span className="font-mono tabular-nums">{folds} lapis ({folds * 4} sudut)</span>
          </div>
          <input id="geo-folds" type="range" min={2} max={6} value={folds} onChange={(e) => setFolds(Number(e.target.value))} className="w-full accent-emerald-700" />
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium mb-1">
            <label htmlFor="geo-scale">Faktor Dilatasi (k)</label>
            <span className="font-mono tabular-nums">k = {scale.toFixed(2)}</span>
          </div>
          <input id="geo-scale" type="range" min={0.5} max={1.4} step={0.05} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-emerald-700" />
        </div>
        <p className="text-xs leading-relaxed p-3 rounded-lg bg-stone-50 dark:bg-[#0B1412] border border-stone-200 dark:border-emerald-900/50 text-slate-700 dark:text-stone-300">
          Rotasi mempertahankan bentuk dan panjang sisi (isometri), sedangkan dilatasi dengan faktor skala <strong>k</strong> mengubah luas bangun sebesar <strong>k²</strong>.
        </p>
      </div>
    </div>
  );
};
