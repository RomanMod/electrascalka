import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle, Zap, BookOpen, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

interface KExcTooltipProps {
  kExc?: number;
  fPos?: number;
  fWidth?: number;
  harmonic?: number | string;
  onOpenWiki?: (articleId: string) => void;
  children?: React.ReactNode;
  inline?: boolean;
  className?: string;
}

export const KExcTooltip: React.FC<KExcTooltipProps> = ({
  kExc,
  fPos,
  fWidth,
  harmonic,
  onOpenWiki,
  children,
  inline = true,
  className = ''
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<number | null>(null);

  const showTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const tooltipWidth = 320;
      let left = rect.left + rect.width / 2 - tooltipWidth / 2;
      // Ensure tooltip doesn't go off screen
      if (left < 10) left = 10;
      if (left + tooltipWidth > window.innerWidth - 10) {
        left = window.innerWidth - tooltipWidth - 10;
      }
      
      let top = rect.bottom + 8;
      // If bottom overflows screen, show above
      if (top + 280 > window.innerHeight) {
        top = Math.max(10, rect.top - 280);
      }

      setCoords({ top, left });
    }
    setIsOpen(true);
  };

  const hideTooltip = () => {
    timeoutRef.current = window.setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const getEfficiencyColor = (val?: number) => {
    if (val === undefined || isNaN(val)) return 'text-[#abb2bf]';
    if (val >= 60) return 'text-green-400';
    if (val >= 20) return 'text-yellow-400';
    return 'text-red-400';
  };

  const getEfficiencyBg = (val?: number) => {
    if (val === undefined || isNaN(val)) return 'bg-[#21252b] border-[#3e4451]';
    if (val >= 60) return 'bg-green-500/15 border-green-500/40 text-green-300';
    if (val >= 20) return 'bg-yellow-500/15 border-yellow-500/40 text-yellow-300';
    return 'bg-red-500/15 border-red-500/40 text-red-300';
  };

  return (
    <div
      ref={triggerRef}
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onClick={(e) => {
        // Toggle on click for mobile devices
        e.stopPropagation();
        if (!isOpen) showTooltip();
      }}
      className={`${inline ? 'inline-flex items-center' : 'flex items-center'} cursor-help ${className}`}
    >
      {children || (
        <span className="inline-flex items-center gap-1 font-semibold border-b border-dotted border-amber-400/60 hover:border-amber-300 hover:text-amber-300 transition">
          <span>K_exc</span>
          <HelpCircle className="w-3 h-3 text-amber-400/80" />
        </span>
      )}

      {isOpen && coords && (
        <div
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            zIndex: 99999
          }}
          onMouseEnter={() => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
          }}
          onMouseLeave={hideTooltip}
          className="w-80 bg-[#1e2227] border border-amber-500/50 rounded-xl shadow-2xl p-3.5 text-xs text-[#abb2bf] backdrop-blur-md animate-in fade-in zoom-in-95 duration-150 text-left pointer-events-auto"
        >
          {/* Заголовок тултипа */}
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#3e4451]">
            <div className="flex items-center gap-1.5 text-amber-400 font-bold">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Коэффициент возбуждения K_exc</span>
            </div>
            {kExc !== undefined && (
              <span className={`px-2 py-0.5 rounded text-[11px] font-bold border ${getEfficiencyBg(kExc)}`}>
                {kExc}%
              </span>
            )}
          </div>

          {/* Простое физическое объяснение */}
          <p className="text-[11px] text-[#e6edf3] leading-relaxed mb-2.5">
            <strong>K_exc (Excitation Factor)</strong> — это электроакустический КПД катушки: показывает, насколько эффективно магнитное поле возбуждает механическую стоячую волну в данной моде <em>n</em>.
          </p>

          {/* Формула расчета */}
          <div className="bg-[#171a1f] p-2 rounded-lg border border-[#3e4451] mb-2.5 flex flex-col gap-1">
            <span className="text-[10px] text-[#7d8590] uppercase font-bold tracking-wider">
              Формула перекрытия поля и деформации:
            </span>
            <code className="text-amber-300 font-mono text-[11px] font-bold">
              K_exc = F_pos × F_width
            </code>
            <div className="text-[10px] text-[#7d8590] space-y-0.5 mt-0.5">
              <div>• <strong>F_pos</strong>: попадание центра x₀ в пучность деформации σ(x)</div>
              <div>• <strong>F_width</strong>: пространственная фильтрация шириной намотки w</div>
            </div>
          </div>

          {/* Текущие значения (если переданы) */}
          {(fPos !== undefined || fWidth !== undefined || harmonic !== undefined) && (
            <div className="bg-[#282c34] p-2 rounded border border-[#3e4451] mb-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
              {harmonic !== undefined && (
                <div className="col-span-2 text-white font-medium pb-1 border-b border-[#3e4451]/60">
                  Мода: <span className="text-blue-400 font-mono font-bold">n = {harmonic}</span>
                </div>
              )}
              {fPos !== undefined && (
                <div>
                  <span className="text-[#7d8590]">Позиция F_pos:</span>{' '}
                  <strong className="text-[#61afef]">{fPos}%</strong>
                </div>
              )}
              {fWidth !== undefined && (
                <div>
                  <span className="text-[#7d8590]">Ширина F_width:</span>{' '}
                  <strong className="text-[#98c379]">{fWidth}%</strong>
                </div>
              )}
            </div>
          )}

          {/* Градации качества */}
          <div className="space-y-1 text-[10px] mb-3">
            <div className="flex items-center gap-1.5 text-green-400">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span><strong>&gt; 60%</strong> — отличная раскачка, минимум нагрева</span>
            </div>
            <div className="flex items-center gap-1.5 text-yellow-400">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span><strong>20–60%</strong> — средняя эффективность</span>
            </div>
            <div className="flex items-center gap-1.5 text-red-400">
              <XCircle className="w-3 h-3 shrink-0" />
              <span><strong>&lt; 20%</strong> — узел деформации (мода не раскачается!)</span>
            </div>
          </div>

          {/* Кнопка перехода в Википедию */}
          {onOpenWiki && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onOpenWiki('coil-placement');
              }}
              className="w-full py-1 px-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 hover:text-amber-200 border border-amber-500/40 rounded-lg flex items-center justify-center gap-1.5 transition text-[11px] font-medium cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Читать полную статью о K_exc в Вики</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
