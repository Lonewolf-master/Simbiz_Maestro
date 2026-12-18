/**
 * Search page (T11): `/search?q=`.
 * Debounced input → GET /search?type=all (products + stores envelopes).
 * Recent searches kept in sessionStorage for the browser session.
 * Query text is only sent to the API for matching — the backend never logs
 * or stores it (DEC-0011).
 */

import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SearchInput } from '../../components/FormControls.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { SectionHeader } from '../../components/Navigation.tsx'
import { Icon } from '../../components/icons.tsx'
import { searchAll } from '../api.ts'
import type { SearchAllResult } from '../types.ts'
import { ErrorBlock, ProductGrid, StoreGrid } from '../catalogue/components.tsx'

const COPY = {
  title: 'Search',
  placeholder: 'Search Cameroon goods…',
  recentTitle: 'Recent searches',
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
  const [result, setResult] = useState<SearchAllResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [recent, setRecent] = useState<string[]>(loadRecent)
  const [searchedTerm, setSearchedTerm] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  // Keep the input in sync when navigating with ?q= (e.g. from a shared link).
  useEffect(() => {
    setInput(urlQuery)
  }, [urlQuery])

  useEffect(() => {
    if (debounced === '') {
      setResult(null)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    searchAll(debounced, 1, 20)
      .then((data) => {
        if (cancelled) return
        setResult(data)
        setSearchedTerm(debounced)
        saveRecent(debounced)
        setRecent(loadRecent())
      })
      .catch((err: unknown) => { if (!cancelled) setError(err) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [debounced, reloadKey])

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
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header className="row" style={{ gap: '0.75rem' }}>
        <Link to="/explore" className="icon-btn" aria-label="Back to explore" style={{ textDecoration: 'none', color: 'inherit' }}>
          <Icon name="chevron-left" size={22} />
        </Link>
        <h1 style={{ fontSize: 'var(--text-xl)' }}>{COPY.title}</h1>
      </header>

      <form role="search" onSubmit={submit} className="stack" style={{ gap: '1rem' }}>
        <SearchInput
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onClear={() => { setInput(''); setParams({}); }}
          placeholder={COPY.placeholder}
        />
      </form>

      {showPrompt ? (
        <div className="stack" style={{ gap: '1.5rem' }}>
          <EmptyState icon="search" title={COPY.promptTitle} description={COPY.promptDescription} />
          {recent.length > 0 ? (
            <section aria-label={COPY.recentTitle}>
              <SectionHeader
                title={COPY.recentTitle}
                action={
                  <button type="button" className="btn btn--ghost btn--sm" onClick={clearRecent}>
                    {COPY.clearRecent}
                  </button>
                }
              />
              <div className="row row--wrap" style={{ gap: '0.5rem' }}>
                {recent.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="chip"
                    onClick={() => { setInput(term); setParams({ q: term }) }}
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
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
          title={`${COPY.noResultsTitle} “${searchedTerm}”`}
          description={COPY.noResultsDescription}
          action={<Link to="/explore" className="btn btn--primary btn--md">{COPY.browseExplore}</Link>}
        />
      ) : null}

      {!showPrompt && !loading && !error && result && hasResults ? (
        <div className="stack" style={{ gap: '2rem' }}>
          {result.products.items.length > 0 ? (
            <section aria-label={COPY.productsTitle}>
              <SectionHeader title={COPY.productsTitle} subtitle={`${result.products.total} found`} />
              <ProductGrid items={result.products.items} />
            </section>
          ) : null}
          {result.stores.items.length > 0 ? (
            <section aria-label={COPY.storesTitle}>
              <SectionHeader title={COPY.storesTitle} subtitle={`${result.stores.total} found`} />
              <StoreGrid items={result.stores.items} />
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
