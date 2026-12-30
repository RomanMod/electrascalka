import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Globe,
  HelpCircle,
  Lightbulb,
  Loader2,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  UNIFIED_WIKI_ARTICLES,
  WIKI_CALCULATOR_META,
  type UnifiedWikiArticle,
  type WikiCalculatorId,
  searchUnifiedWiki,
} from './wikiData';

const WEB_SEARCH_PREF_KEY = 'lab_wiki_web_enabled_v1';

interface WebSearchSource {
  url: string;
  title: string;
}

interface WebSearchResult {
  query: string;
  answer: string;
  sources: WebSearchSource[];
  model: string;
}

interface GlobalWikiModalProps {
  open: boolean;
  onClose: () => void;
  initialCalculatorFilter?: WikiCalculatorId | 'all';
  initialQuery?: string;
  initialArticleId?: string | null;
  apiBaseUrl?: string;
  onOpenCalculator: (calculatorId: WikiCalculatorId) => void;
}

function loadWebSearchPref(): boolean {
  try {
    return window.localStorage.getItem(WEB_SEARCH_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

function saveWebSearchPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(WEB_SEARCH_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function renderInlineFormatted(text: string) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="font-tech-mono rounded bg-slate-800/80 px-1 py-0.5 text-[11px] text-sky-300">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function GlobalWikiModal({
  open,
  onClose,
  initialCalculatorFilter = 'all',
  initialQuery = '',
  initialArticleId = null,
  apiBaseUrl = '',
  onOpenCalculator,
}: GlobalWikiModalProps) {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [calcFilter, setCalcFilter] = useState<WikiCalculatorId | 'all'>(initialCalculatorFilter);
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(initialArticleId);
  const [webEnabled, setWebEnabled] = useState<boolean>(() => loadWebSearchPref());
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webResult, setWebResult] = useState<WebSearchResult | null>(null);
  const [showWebPanel, setShowWebPanel] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setCalcFilter(initialCalculatorFilter);
    setSearchQuery(initialQuery);
    setSelectedArticleId(initialArticleId);
    setShowWebPanel(false);
    setWebError(null);
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open, initialCalculatorFilter, initialQuery, initialArticleId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const countsByCalc = useMemo(() => {
    const map = new Map<WikiCalculatorId, number>();
    for (const a of UNIFIED_WIKI_ARTICLES) {
      map.set(a.calculatorId, (map.get(a.calculatorId) ?? 0) + 1);
    }
    return map;
  }, []);

  const filteredArticles = useMemo(
    () => searchUnifiedWiki(searchQuery, calcFilter),
    [searchQuery, calcFilter]
  );

  const selectedArticle: UnifiedWikiArticle | null = useMemo(() => {
    if (selectedArticleId) {
      const hit = filteredArticles.find((a) => a.id === selectedArticleId);
      if (hit) return hit;
    }
    return filteredArticles[0] ?? null;
  }, [filteredArticles, selectedArticleId]);

  const toggleWebEnabled = () => {
    const next = !webEnabled;
    setWebEnabled(next);
    saveWebSearchPref(next);
    if (!next) {
      abortRef.current?.abort();
      setWebLoading(false);
      setShowWebPanel(false);
    }
  };

  const runWebSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? searchQuery).trim();
    if (!q || !webEnabled) return;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setShowWebPanel(true);
    setWebLoading(true);
    setWebError(null);

    try {
      const ctxLabel =
        calcFilter === 'all'
          ? 'Общая база знаний (LC-контуры, катушки Теслы, ВЧ-измерения, резонаторы)'
          : WIKI_CALCULATOR_META.find((m) => m.id === calcFilter)?.label || '';

      const targetUrl = apiBaseUrl ? `${apiBaseUrl}/api/wiki/search` : '/api/wiki/search';
      const res = await fetch(targetUrl, {
        method: 'POST',
        credentials: apiBaseUrl ? 'omit' : 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, context: ctxLabel }),
        signal: ctrl.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      const rawText = await res.text();
      const looksLikeHtml = contentType.includes('text/html') || /^\s*</.test(rawText);
      if (looksLikeHtml) {
        setWebError(
          'В автономном APK нет встроенного сервера для внешнего поиска. Укажите адрес сервера на главной странице («Сервер ИИ») или используйте внутреннюю Вики — она работает без сети.'
        );
        setWebResult(null);
        return;
      }

      const data = JSON.parse(rawText || '{}') as {
        answer?: string;
        sources?: WebSearchSource[];
        model?: string;
        error?: string;
      };

      if (!res.ok) {
        setWebError(data.error || 'Не удалось выполнить поиск в интернете.');
        setWebResult(null);
      } else {
        setWebResult({
          query: q,
          answer: data.answer || '',
          sources: Array.isArray(data.sources) ? data.sources.filter((s) => s && isSafeHttpUrl(s.url)) : [],
          model: data.model || 'gemini-helium',
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setWebError('Нет связи с сервером для внешнего поиска. Внутренняя база вики доступна автономно.');
      setWebResult(null);
    } finally {
      if (abortRef.current === ctrl) {
        setWebLoading(false);
      }
    }
  };

  if (!open) return null;

  const quickTags = [
    { label: 'Согласование нагрузки', query: 'согласование нагрузки' },
    { label: 'КСВ / SWR', query: 'КСВ' },
    { label: 'NanoVNA', query: 'NanoVNA' },
    { label: 'X_L = X_C', query: 'уравнивают' },
    { label: '200 кГц / 2,4 МГц', query: '2,4 МГц' },
    { label: 'K_exc', query: 'K_exc' },
    { label: 'Скин-слой', query: 'скин' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Общая Вики-база знаний"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0b1120] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0d1526] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-400">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-slate-50 sm:text-base">
                Общая Вики-база знаний
              </h2>
              <p className="text-[11px] text-slate-400">
                Объединяет справочники всех {WIKI_CALCULATOR_META.length} калькуляторов ({UNIFIED_WIKI_ARTICLES.length}{' '}
                статей)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleWebEnabled}
              title={
                webEnabled
                  ? 'Поиск в интернете включён (нажмите, чтобы оставить только внутреннюю базу)'
                  : 'Включить поиск по внешним данным в интернете (при отключении — только локальная база)'
              }
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                webEnabled
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#070b14] text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{webEnabled ? 'Внешний поиск: ВКЛ' : 'Внешний поиск: ВЫКЛ'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-800 text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100"
              title="Закрыть (Esc)"
              aria-label="Закрыть вики"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search + Calculator filters */}
        <div className="flex flex-col gap-2.5 border-b border-slate-800 bg-[#090f1d] px-4 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-sky-400" />
              <input
                ref={inputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && webEnabled && searchQuery.trim()) {
                    e.preventDefault();
                    runWebSearch();
                  }
                }}
                placeholder="Поиск по всем вики: согласование, КСВ, NanoVNA, Q, K_exc..."
                className="w-full rounded-lg border border-slate-700/80 bg-[#070b14] py-2 pr-9 pl-9 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setShowWebPanel(false);
                    setWebError(null);
                  }}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-100"
                  title="Очистить"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              disabled={!webEnabled || !searchQuery.trim() || webLoading}
              onClick={() => runWebSearch()}
              title={
                webEnabled
                  ? 'Выполнить дополнительный поиск в интернете'
                  : 'Сначала включите «Внешний поиск» в шапке'
              }
              className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                webEnabled
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                  : 'border-slate-800 bg-[#0d1526] text-slate-500'
              }`}
            >
              {webLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
              <span>Искать в интернете</span>
            </button>
          </div>

          {/* Calculator filter strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => {
                setCalcFilter('all');
                setShowWebPanel(false);
              }}
              className={`cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                calcFilter === 'all'
                  ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                  : 'border-slate-800 bg-[#0d1526] text-slate-400 hover:text-slate-200'
              }`}
            >
              Все базы ({UNIFIED_WIKI_ARTICLES.length})
            </button>
            {WIKI_CALCULATOR_META.map((meta) => {
              const cnt = countsByCalc.get(meta.id) ?? 0;
              if (cnt === 0) return null;
              const active = calcFilter === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => {
                    setCalcFilter(meta.id);
                    setShowWebPanel(false);
                  }}
                  className={`cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                      : 'border-slate-800 bg-[#0d1526] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {meta.shortLabel} ({cnt})
                </button>
              );
            })}
          </div>

          {/* Quick tags */}
          <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <span className="shrink-0 text-slate-500">Быстрый поиск:</span>
            {quickTags.map((tag) => (
              <button
                key={tag.query}
                type="button"
                onClick={() => {
                  setCalcFilter('all');
                  setSearchQuery(tag.query);
                  setShowWebPanel(false);
                  inputRef.current?.focus();
                }}
                className="cursor-pointer whitespace-nowrap rounded border border-slate-800 bg-[#070b14] px-2 py-0.5 text-[10.5px] text-slate-300 transition-colors hover:border-sky-500/60 hover:text-sky-300"
              >
                {tag.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content split */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          {/* Article list */}
          <div className="flex max-h-48 w-full shrink-0 flex-col gap-1.5 overflow-y-auto border-b border-slate-800 bg-[#080d18] p-2.5 md:max-h-none md:w-80 md:border-r md:border-b-0">
            <div className="flex items-center justify-between px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
              <span>Внутренняя база ({filteredArticles.length})</span>
              {webEnabled ? (
                <span className="text-emerald-400/90">+ интернет</span>
              ) : (
                <span>автономно</span>
              )}
            </div>

            {webEnabled && (webResult || webLoading || webError) ? (
              <button
                type="button"
                onClick={() => setShowWebPanel(true)}
                className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-2 text-left transition-colors ${
                  showWebPanel
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200'
                    : 'border-emerald-500/30 bg-[#0d1526] text-emerald-300 hover:border-emerald-500/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    Ответ из интернета
                  </span>
                  {webLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                </div>
                <span className="line-clamp-1 text-[10.5px] text-slate-400">
                  {webLoading ? 'Выполняю поиск...' : webError || webResult?.query}
                </span>
              </button>
            ) : null}

            {filteredArticles.length === 0 ? (
              <div className="flex flex-col items-center gap-2 p-4 text-center text-xs text-slate-400">
                <span>Во внутренней базе ничего не найдено.</span>
                {webEnabled && searchQuery.trim() ? (
                  <button
                    type="button"
                    onClick={() => runWebSearch()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-sky-500/50 bg-sky-500/15 px-3 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Искать «{searchQuery.trim()}» в интернете
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Включите «Внешний поиск» сверху, чтобы искать в интернете.
                  </span>
                )}
              </div>
            ) : (
              filteredArticles.map((art) => {
                const isSelected = !showWebPanel && selectedArticle?.id === art.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => {
                      setShowWebPanel(false);
                      setSelectedArticleId(art.id);
                    }}
                    className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-2.5 text-left transition-colors ${
                      isSelected
                        ? 'border-sky-500/60 bg-sky-500/10'
                        : 'border-slate-800/90 bg-[#0d1526] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-medium text-sky-400/90">{art.calculatorLabel}</span>
                      {isSelected ? <ArrowRight className="h-3 w-3 shrink-0 text-sky-400" /> : null}
                    </div>
                    <span className="text-xs font-semibold leading-snug text-slate-100">{art.title}</span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-slate-400">{art.shortDesc}</span>
                  </button>
                );
              })
            )}
          </div>

          {/* Detail reader */}
          <div className="flex-1 overflow-y-auto bg-[#0b1120] p-4 sm:p-5">
            {showWebPanel ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                  <Globe className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-slate-50 sm:text-base">
                    Поиск в интернете: «{webResult?.query || searchQuery.trim()}»
                  </h3>
                  {webResult ? (
                    <span className="font-tech-mono ml-auto text-[10px] text-emerald-400/90">
                      {webResult.model}
                    </span>
                  ) : null}
                </div>

                {webLoading ? (
                  <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0d1526] p-4 text-xs text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                    <span>Ищу информацию во внешних источниках…</span>
                  </div>
                ) : webError ? (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
                    {webError}
                  </div>
                ) : webResult ? (
                  <>
                    <div className="whitespace-pre-line rounded-lg border border-emerald-500/30 bg-[#0d1526] p-4 text-xs leading-relaxed text-slate-200">
                      {renderInlineFormatted(webResult.answer)}
                    </div>

                    {webResult.sources.length > 0 ? (
                      <div>
                        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Источники из сети
                        </h4>
                        <div className="flex flex-col gap-1.5">
                          {webResult.sources.map((src) => (
                            <a
                              key={src.url}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0d1526] px-3 py-2 text-xs text-sky-300 transition-colors hover:border-sky-500/60"
                            >
                              <span className="truncate">{src.title}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            </a>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            ) : selectedArticle ? (
              <div className="flex flex-col gap-4">
                {/* Article Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                  <div>
                    <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-medium text-sky-400">{selectedArticle.calculatorLabel}</span>
                      <span className="text-slate-600">·</span>
                      <span className="text-slate-400">{selectedArticle.categoryTitle}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-50 sm:text-lg">{selectedArticle.title}</h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedArticle.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-slate-800 bg-[#0d1526] px-2 py-0.5 text-[10.5px] text-slate-400"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenCalculator(selectedArticle.calculatorId);
                      onClose();
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-sky-500/50 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 transition-colors hover:bg-sky-500/25"
                  >
                    <span>Открыть калькулятор</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Definition */}
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3.5">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>Определение</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-100">{selectedArticle.content.definition}</p>
                </div>

                {/* Physical principle */}
                <div>
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    <span>Принцип работы и разбор</span>
                  </h4>
                  <p className="whitespace-pre-line text-xs leading-relaxed text-slate-300">
                    {selectedArticle.content.physicalPrinciple}
                  </p>
                </div>

                {/* Formula */}
                {selectedArticle.content.formula ? (
                  <div className="rounded-lg border border-slate-800 bg-[#0d1526] p-3">
                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Формулы
                    </div>
                    <code className="font-tech-mono block overflow-x-auto rounded border border-emerald-500/30 bg-[#070b14] px-2.5 py-2 text-xs font-semibold text-emerald-400">
                      {selectedArticle.content.formula}
                    </code>
                  </div>
                ) : null}

                {/* Why it matters */}
                <div className="rounded-lg border border-slate-800 bg-[#0d1526] p-3.5">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Zap className="h-3.5 w-3.5" />
                    <span>Зачем это важно на практике</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{selectedArticle.content.whyItMatters}</p>
                </div>

                {/* Key points */}
                <div>
                  <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Главные выводы</span>
                  </h4>
                  <div className="flex flex-col gap-1.5">
                    {selectedArticle.content.keyPoints.map((pt, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-md border border-slate-800/80 bg-[#0d1526] p-2.5 text-xs text-slate-300"
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-400">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{pt}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* FAQ */}
                {selectedArticle.content.faq && selectedArticle.content.faq.length > 0 ? (
                  <div>
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      <HelpCircle className="h-3.5 w-3.5 text-sky-400" />
                      <span>Частые вопросы</span>
                    </h4>
                    <div className="flex flex-col gap-2">
                      {selectedArticle.content.faq.map((faqItem, idx) => (
                        <div key={idx} className="rounded-lg border border-slate-800 bg-[#0d1526] p-3">
                          <div className="mb-1 text-xs font-semibold text-sky-300">{faqItem.q}</div>
                          <div className="text-xs leading-relaxed text-slate-300">{faqItem.a}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-xs text-slate-500">
                <BookOpen className="h-7 w-7 opacity-40" />
                <span>Выберите статью слева или введите поисковый запрос.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
