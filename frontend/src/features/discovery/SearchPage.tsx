/**
 * Search page (T11): `/search?q=`.
 * Debounced input → GET /search?type=all (products + stores envelopes).
 * Recent searches kept in sessionStorage for the browser session.
 * Query text is only sent to the API for matching — the backend never logs
 * or stores it (DEC-0011).
 */

import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { searchAll } from '../api.ts'
import type { SearchAllResult } from '../types.ts'
import { ErrorBlock, ProductGrid, StoreGrid } from '../catalogue/components.tsx'

const COPY = {
  eyebrow: 'FIND YOUR FAVOURITE',
  title: 'Search',
  placeholder: 'Search products, stores or keywords...',
  recentTitle: 'RECENT SEARCHES',
  clearRecent: 'Clear',
  productsTitle: 'Products',
  storesTitle: 'Stores',
  noResultsTitle: 'No results for',
  noResultsDescription: 'Try a different spelling, a category name, or browse the explore page.',
  browseExplore: 'Browse explore',
  promptTitle: 'Search Simbiz',
  promptDescription: 'Find products and stores from vendors across Cameroon.',
  searching: 'Searching…',
} as const

const RECENT_KEY = 'lgp_recent_searches'
const RECENT_MAX = 8

function loadRecent(): string[] {
  try {
    const raw = window.sessionStorage.getItem(RECENT_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

function saveRecent(term: string) {
  const next = [term, ...loadRecent().filter((t) => t !== term)].slice(0, RECENT_MAX)
  try {
    window.sessionStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch { /* storage full/blocked — recents are a nicety */ }
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(t)
  }, [value, delayMs])
  return debounced
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  const [input, setInput] = useState(urlQuery)
  const debounced = useDebounced(input.trim(), 400)
  const [recent, setRecent] = useState<string[]>(loadRecent)
  const [reloadKey, setReloadKey] = useState(0)
  // Tagged-state pattern: the result carries the query+reload key it belongs
  // to, so stale results are derived-away instead of reset in the effect
  // (react-hooks/set-state-in-effect).
  const [searchState, setSearchState] = useState<{
    key: string
    data?: SearchAllResult
    error?: unknown
  } | null>(null)

  // Keep the input in sync when navigating with ?q= (e.g. from a shared
  // link). Adjust-state-during-render is the React-endorsed alternative to
  // syncing inside an effect.
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery)
  if (prevUrlQuery !== urlQuery) {
    setPrevUrlQuery(urlQuery)
    setInput(urlQuery)
  }

  const searchKey = `${debounced}#${reloadKey}`
  useEffect(() => {
    if (debounced === '') return
    let cancelled = false
    searchAll(debounced, 1, 20)
      .then((data) => {
        if (cancelled) return
        setSearchState({ key: searchKey, data })
        saveRecent(debounced)
        setRecent(loadRecent())
      })
      .catch((err: unknown) => { if (!cancelled) setSearchState({ key: searchKey, error: err }) })
    return () => { cancelled = true }
  }, [debounced, searchKey])

  const current = searchState !== null && searchState.key === searchKey ? searchState : null
  const result = debounced === '' ? null : current?.data ?? null
  const loading = debounced !== '' && current === null
  const error = debounced === '' || current === null || !('error' in current) ? null : current.error

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const term = input.trim()
    if (term === '') return
    setParams({ q: term })
    setInput(term)
  }

  const clearRecent = () => {
    window.sessionStorage.removeItem(RECENT_KEY)
    setRecent([])
  }

  const hasResults =
    result !== null && (result.products.items.length > 0 || result.stores.items.length > 0)
  const showPrompt = debounced === ''

  return (
    <div>
      <div className="page-heading">
        <p className="eyebrow">{COPY.eyebrow}</p>
        <h1>{COPY.title}</h1>
      </div>

      <form role="search" onSubmit={submit}>
        <div className="search-bar">
          <Icon name="search" size={19} />
          <input
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={COPY.placeholder}
            aria-label={COPY.placeholder}
          />
          {input !== '' ? (
            <button type="button" onClick={() => { setInput(''); setParams({}) }} aria-label="Clear search">
              <Icon name="x" size={16} />
            </button>
          ) : null}
        </div>
      </form>

      {showPrompt ? (
        <div>
          <EmptyState icon="search" title={COPY.promptTitle} description={COPY.promptDescription} />
          {recent.length > 0 ? (
            <div className="quick-search">
              <span>{COPY.recentTitle}</span>
              {recent.map((term) => (
                <button key={term} type="button" onClick={() => { setInput(term); setParams({ q: term }) }}>
                  {term}
                  <Icon name="arrow-right" size={15} />
                </button>
              ))}
              <button type="button" onClick={clearRecent} style={{ justifyContent: 'flex-start' }}>
                {COPY.clearRecent}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {!showPrompt && loading ? (
        <div className="stack" style={{ gap: '1.5rem' }}>
          <p className="muted small" role="status">{COPY.searching}</p>
          <ProductGridSkeleton count={6} />
        </div>
      ) : null}

      {!showPrompt && !loading && error ? <ErrorBlock error={error} onRetry={() => setReloadKey((k) => k + 1)} /> : null}

      {!showPrompt && !loading && !error && result && !hasResults ? (
        <EmptyState
          icon="search"
          title={`${COPY.noResultsTitle} “${debounced}”`}
          description={COPY.noResultsDescription}
          action={<Link to="/explore" className="btn btn--primary btn--md">{COPY.browseExplore}</Link>}
        />
      ) : null}

      {!showPrompt && !loading && !error && result && hasResults ? (
        <div className="stack" style={{ gap: '2rem' }}>
          {result.products.items.length > 0 ? (
            <section aria-label={COPY.productsTitle}>
              <div className="section-heading" style={{ marginBottom: 10 }}>
                <h2>{COPY.productsTitle}</h2>
                <span className="muted small">{result.products.total} found</span>
              </div>
              <ProductGrid items={result.products.items} />
            </section>
          ) : null}
          {result.stores.items.length > 0 ? (
            <section aria-label={COPY.storesTitle}>
              <div className="section-heading" style={{ marginBottom: 10 }}>
                <h2>{COPY.storesTitle}</h2>
                <span className="muted small">{result.stores.total} found</span>
              </div>
              <StoreGrid items={result.stores.items} />
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
