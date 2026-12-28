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
  title: 'Search',
  placeholder: 'Search products, stores or keywords',
  recentTitle: 'Recent searches',
  clearRecent: 'Clear',
  productsTitle: 'Products',
  storesTitle: 'Stores',
  noResultsTitle: 'No results for',
  noResultsDescription: 'Try a different spelling, a category name, or browse the explore page.',
  browseExplore: 'Browse Explore',
  seeAllProducts: 'See all in Explore',
  promptTitle: 'Search SiMBBiZ',
  promptDescription: 'Find products and stores from local vendors. Try a product name, a brand or a store.',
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
    <div className="search-page">
      <header className="page-head">
        <div>
          <h1>{COPY.title}</h1>
        </div>
      </header>

      <form role="search" onSubmit={submit} className="search-field search-page__field">
        <Icon name="search" size={18} />
        <input
          type="search"
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={COPY.placeholder}
          aria-label={COPY.placeholder}
          enterKeyHint="search"
        />
        {input !== '' ? (
          <button type="button" className="search-field__action" onClick={() => { setInput(''); setParams({}) }} aria-label="Clear search">
            <Icon name="x" size={16} />
          </button>
        ) : null}
      </form>

      {showPrompt ? (
        <>
          {recent.length > 0 ? (
            <section className="section" aria-labelledby="recent-searches">
              <div className="section-head">
                <div><h2 id="recent-searches">{COPY.recentTitle}</h2></div>
                <button type="button" className="section-link text-btn" onClick={clearRecent}>{COPY.clearRecent}</button>
              </div>
              <ul className="settings-list">
                {recent.map((term) => (
                  <li key={term}>
                    <button type="button" className="settings-row" onClick={() => { setInput(term); setParams({ q: term }) }}>
                      <span className="settings-row__icon"><Icon name="clock" size={18} /></span>
                      <span className="settings-row__text"><strong>{term}</strong></span>
                      <Icon name="arrow-right" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <EmptyState icon="search" title={COPY.promptTitle} description={COPY.promptDescription} />
          )}
        </>
      ) : null}

      {!showPrompt && loading ? (
        <div role="status" aria-label={COPY.searching}>
          <ProductGridSkeleton count={6} />
        </div>
      ) : null}

      {!showPrompt && !loading && error ? <ErrorBlock error={error} onRetry={() => setReloadKey((k) => k + 1)} /> : null}

      {!showPrompt && !loading && !error && result && !hasResults ? (
        <EmptyState
          icon="search"
          title={`${COPY.noResultsTitle} “${debounced}”`}
          description={COPY.noResultsDescription}
          action={<Link to="/explore" className="btn btn--secondary btn--md">{COPY.browseExplore}</Link>}
        />
      ) : null}

      {!showPrompt && !loading && !error && result && hasResults ? (
        <>
          {result.stores.items.length > 0 ? (
            <section className="section" aria-labelledby="search-stores">
              <div className="section-head">
                <div>
                  <h2 id="search-stores">{COPY.storesTitle}</h2>
                  <p>{result.stores.total} found</p>
                </div>
              </div>
              <StoreGrid items={result.stores.items.slice(0, 4)} />
            </section>
          ) : null}
          {result.products.items.length > 0 ? (
            <section className="section" aria-labelledby="search-products">
              <div className="section-head">
                <div>
                  <h2 id="search-products">{COPY.productsTitle}</h2>
                  <p aria-live="polite">{result.products.total} found</p>
                </div>
                <Link to={`/explore?q=${encodeURIComponent(debounced)}`} className="section-link">
                  {COPY.seeAllProducts} <Icon name="chevron-right" size={16} />
                </Link>
              </div>
              <ProductGrid items={result.products.items} />
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
