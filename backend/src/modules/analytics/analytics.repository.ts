import type { Pool } from 'pg'

/**
 * Data access for the analytics module (T9 / Wave J).
 *
 * Owns writes against `events` (via platform/events.ts insertEvent — this
 * repository does not write events directly) and read-only aggregate queries
 * over `events`, `contact_clicks`, `inquiries`, `follows`, `product_reviews`,
 * `store_reviews`, `products`, `stores`, `vendors`, `categories`,
 * `daily_discovery_metrics`, `moderation_cases`, `reports`, and `users`.
 * Same documented cross-module read-only pattern as discovery/social.
 *
 * Tenant isolation (SRS §13.3): every vendor-facing query is scoped through
 * `vendors.user_id = $1` → owned stores. Events carry server-resolved
 * `store_id`/`vendor_id` (see platform/events.ts), so a vendor can never see
 * another tenant's rows. Admin queries return aggregates only — never raw
 * event rows or per-user data.
 */

export interface OwnedScope {
  vendorIds: string[]
  storeIds: string[]
}

export interface VendorOverview {
  scope: { vendor_count: number; store_count: number }
  window_days: number
  product_views: number
  store_views: number
  /** All rows in contact_clicks are WhatsApp click-to-chat events (DEC-0005). */
  contact_clicks: number
  inquiries: {
    total: number
    by_status: Record<string, number>
  }
  confirmed_sales: number
  followers: number
  reviews: {
    count: number
    average: number | null
  }
}

export interface VendorProductRow {
  product_id: string
  slug: string
  name: string
  status: string
  store_id: string
  store_slug: string | null
  views: number
  contact_clicks: number
  inquiries: number
  confirmed_sales: number
  review_count: number
  review_average: number | null
}

export interface VendorStoreRow {
  store_id: string
  slug: string
  name: string
  status: string
  is_main: boolean
  product_views: number
  store_views: number
  contact_clicks: number
  inquiries: number
  confirmed_sales: number
  followers: number
  review_count: number
  review_average: number | null
}

export interface AdminPlatformAnalytics {
  window_days: number
  totals: {
    users: number
    vendors: number
    stores: number
    products_published: number
  }
  /** Aggregate counts per day per event name — no raw rows, no identities. */
  daily_events: Array<{ day: string; event_name: string; count: number }>
  top_categories: Array<{ slug: string; name: Record<string, unknown> | null; product_count: number }>
  search_trend: Array<{ day: string; requests: number; no_result: number }>
  moderation: {
    open_cases: number
    assigned_cases: number
    open_reports: number
  }
}


/** One UTC day of activity for the vendor insights dashboard. */
export interface InsightsDay {
  day: string
  store_views: number
  product_views: number
  contact_clicks: number
  likes: number
  saves: number
  comments: number
  reviews: number
  inquiries: number
  new_followers: number
  lost_followers: number
  /** Active followers at the end of the day. */
  followers: number
}

export interface InsightsTotals {
  store_views: number
  product_views: number
  contact_clicks: number
  likes: number
  saves: number
  comments: number
  reviews: number
  inquiries: number
  new_followers: number
  lost_followers: number
}

export interface VendorInsights {
  window_days: number
  /** Null when the figures cover every store the vendor owns. */
  store_id: string | null
  window_start: string
  generated_at: string
  series: InsightsDay[]
  totals: InsightsTotals
  /** The same totals for the window of equal length just before this one. */
  previous: InsightsTotals
  followers: { total: number; at_window_start: number }
  funnel: { views: number; contact_clicks: number; inquiries: number; confirmed_sales: number }
  inquiries_by_status: Record<string, number>
  ratings: { count: number; average: number | null; distribution: Record<'1' | '2' | '3' | '4' | '5', number> }
  catalogue: {
    total: number
    published: number
    draft: number
    pending_review: number
    other: number
    available: number
    with_three_images: number
    with_long_description: number
    with_variants: number
  }
}

const INQUIRY_STATUSES = ['new', 'in_discussion', 'confirmed_sale', 'not_sold', 'unknown'] as const

export interface AnalyticsRepository {
  /** Vendor + store ids owned by the user (all their vendor profiles). */
  ownedScope(userId: string): Promise<OwnedScope>

  vendorOverview(scope: OwnedScope, windowDays: number): Promise<VendorOverview>
  vendorProductBreakdown(scope: OwnedScope, windowDays: number): Promise<VendorProductRow[]>
  vendorStoreBreakdown(scope: OwnedScope, windowDays: number): Promise<VendorStoreRow[]>
  /**
   * Daily series, window-over-window totals, funnel, ratings and catalogue
   * health for the given owned stores (callers pass a subset of
   * `ownedScope().storeIds`, never foreign ids).
   */
  vendorInsights(storeIds: string[], windowDays: number): Promise<VendorInsights>

  adminPlatformAnalytics(windowDays: number): Promise<AdminPlatformAnalytics>
}

function mapInquiryStatusCounts(rows: Array<{ status: string; count: string }>): Record<string, number> {
  const byStatus: Record<string, number> = {}
  for (const status of INQUIRY_STATUSES) byStatus[status] = 0
  for (const row of rows) byStatus[row.status] = Number(row.count)
  return byStatus
}

export function createAnalyticsRepository(pool: Pick<Pool, 'query'>): AnalyticsRepository {
  return {
    async ownedScope(userId) {
      const result = await pool.query<{ vendor_id: string; store_id: string }>(
        `SELECT v.id AS vendor_id, s.id AS store_id
         FROM vendors v
         JOIN stores s ON s.vendor_id = v.id AND s.deleted_at IS NULL
         WHERE v.user_id = $1 AND v.deleted_at IS NULL`,
        [userId],
      )
      return {
        vendorIds: [...new Set(result.rows.map((row) => row.vendor_id))],
        storeIds: [...new Set(result.rows.map((row) => row.store_id))],
      }
    },

    async vendorOverview(scope, windowDays) {
      const empty: VendorOverview = {
        scope: { vendor_count: scope.vendorIds.length, store_count: scope.storeIds.length },
        window_days: windowDays,
        product_views: 0,
        store_views: 0,
        contact_clicks: 0,
        inquiries: { total: 0, by_status: mapInquiryStatusCounts([]) },
        confirmed_sales: 0,
        followers: 0,
        reviews: { count: 0, average: null },
      }
      if (scope.storeIds.length === 0) return empty

      const cutoff = `now() - ($2 || ' days')::interval`
      const params: unknown[] = [scope.storeIds, String(windowDays)]

      const [views, clicks, inquiries, followers, reviews] = await Promise.all([
        pool.query<{ product_views: string; store_views: string }>(
          `SELECT
             count(*) FILTER (WHERE event_name = 'USER_VIEWED_PRODUCT')::text AS product_views,
             count(*) FILTER (WHERE event_name = 'USER_VIEWED_STORE')::text AS store_views
           FROM events
           WHERE store_id = ANY($1::uuid[])
             AND occurred_at > ${cutoff}`,
          params,
        ),
        pool.query<{ total: string }>(
          `SELECT count(*)::text AS total
           FROM contact_clicks
           WHERE store_id = ANY($1::uuid[])
             AND created_at > ${cutoff}`,
          params,
        ),
        pool.query<{ status: string; count: string }>(
          `SELECT status, count(*)::text AS count
           FROM inquiries
           WHERE store_id = ANY($1::uuid[]) AND deleted_at IS NULL
           GROUP BY status`,
          [scope.storeIds],
        ),
        pool.query<{ count: string }>(
          `SELECT count(*)::text AS count
           FROM follows f
           JOIN stores s ON s.id = f.store_id
           WHERE s.id = ANY($1::uuid[]) AND f.deleted_at IS NULL`,
          [scope.storeIds],
        ),
        pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM (
             SELECT r.id FROM product_reviews r
               JOIN products p ON p.id = r.product_id
               JOIN stores s ON s.id = p.store_id
               WHERE s.id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL
             UNION ALL
             SELECT r.id FROM store_reviews r
               WHERE r.store_id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL
           ) review_ids`,
          [scope.storeIds],
        ),
      ])

      // Review average across both review tables (vendor-facing metric; the
      // public min-reviews threshold does not apply to a vendor's own data).
      const reviewAgg = await pool.query<{ avg: string | null }>(
        `SELECT round(avg(rating)::numeric, 1)::text AS avg FROM (
           SELECT r.rating FROM product_reviews r
             JOIN products p ON p.id = r.product_id
             JOIN stores s ON s.id = p.store_id
             WHERE s.id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL
           UNION ALL
           SELECT r.rating FROM store_reviews r
             WHERE r.store_id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL
         ) ratings`,
        [scope.storeIds],
      )

      const byStatus = mapInquiryStatusCounts(inquiries.rows)
      const reviewCount = Number(reviews.rows[0]?.count ?? 0)
      const reviewAverage = reviewAgg.rows[0]?.avg ?? null

      return {
        ...empty,
        product_views: Number(views.rows[0]?.product_views ?? 0),
        store_views: Number(views.rows[0]?.store_views ?? 0),
        contact_clicks: Number(clicks.rows[0]?.total ?? 0),
        inquiries: {
          total: inquiries.rows.reduce((sum, row) => sum + Number(row.count), 0),
          by_status: byStatus,
        },
        confirmed_sales: byStatus.confirmed_sale ?? 0,
        followers: Number(followers.rows[0]?.count ?? 0),
        reviews: {
          count: reviewCount,
          average: reviewCount > 0 && reviewAverage !== null ? Number(reviewAverage) : null,
        },
      }
    },

    async vendorProductBreakdown(scope, windowDays) {
      if (scope.storeIds.length === 0) return []
      const params: unknown[] = [scope.storeIds, String(windowDays)]
      const cutoff = `now() - ($2 || ' days')::interval`
      const result = await pool.query<Record<string, unknown>>(
        `SELECT p.id AS product_id, p.slug, p.name, p.status, p.store_id,
                s.slug AS store_slug,
                COALESCE(ev.views, 0) AS views,
                COALESCE(cc.clicks, 0) AS contact_clicks,
                COALESCE(inq.total, 0) AS inquiries,
                COALESCE(inq.confirmed, 0) AS confirmed_sales,
                COALESCE(rv.count, 0) AS review_count,
                rv.avg AS review_average
         FROM products p
         JOIN stores s ON s.id = p.store_id AND s.deleted_at IS NULL
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS views
           FROM events e
           WHERE e.event_name = 'USER_VIEWED_PRODUCT'
             AND e.target_type = 'product'
             AND e.target_id = p.id
             AND e.occurred_at > ${cutoff}
         ) ev ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS clicks
           FROM contact_clicks c
           WHERE c.target_type = 'product'
             AND c.target_id = p.id
             AND c.created_at > ${cutoff}
         ) cc ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS total,
                  count(*) FILTER (WHERE i.status = 'confirmed_sale')::int AS confirmed
           FROM inquiries i
           WHERE i.product_id = p.id AND i.deleted_at IS NULL
         ) inq ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS count, round(avg(r.rating)::numeric, 1)::text AS avg
           FROM product_reviews r
           WHERE r.product_id = p.id AND r.status = 'visible' AND r.deleted_at IS NULL
         ) rv ON true
         WHERE p.store_id = ANY($1::uuid[]) AND p.deleted_at IS NULL
         ORDER BY p.name ASC, p.id ASC`,
        params,
      )
      return result.rows.map((row) => ({
        product_id: row.product_id as string,
        slug: row.slug as string,
        name: row.name as string,
        status: row.status as string,
        store_id: row.store_id as string,
        store_slug: (row.store_slug as string | null) ?? null,
        views: Number(row.views ?? 0),
        contact_clicks: Number(row.contact_clicks ?? 0),
        inquiries: Number(row.inquiries ?? 0),
        confirmed_sales: Number(row.confirmed_sales ?? 0),
        review_count: Number(row.review_count ?? 0),
        review_average: row.review_average === null || row.review_average === undefined
          ? null
          : Number(row.review_average),
      }))
    },

    async vendorStoreBreakdown(scope, windowDays) {
      if (scope.storeIds.length === 0) return []
      const params: unknown[] = [scope.storeIds, String(windowDays)]
      const cutoff = `now() - ($2 || ' days')::interval`
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.id AS store_id, s.slug, s.name, s.status, s.is_main,
                COALESCE(ev.product_views, 0) AS product_views,
                COALESCE(ev.store_views, 0) AS store_views,
                COALESCE(cc.clicks, 0) AS contact_clicks,
                COALESCE(inq.total, 0) AS inquiries,
                COALESCE(inq.confirmed, 0) AS confirmed_sales,
                COALESCE(fol.followers, 0) AS followers,
                COALESCE(rv.count, 0) AS review_count,
                rv.avg AS review_average
         FROM stores s
         LEFT JOIN LATERAL (
           SELECT
             count(*) FILTER (WHERE e.event_name = 'USER_VIEWED_PRODUCT')::int AS product_views,
             count(*) FILTER (WHERE e.event_name = 'USER_VIEWED_STORE')::int AS store_views
           FROM events e
           WHERE e.store_id = s.id
             AND e.occurred_at > ${cutoff}
         ) ev ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS clicks
           FROM contact_clicks c
           WHERE c.store_id = s.id AND c.created_at > ${cutoff}
         ) cc ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS total,
                  count(*) FILTER (WHERE i.status = 'confirmed_sale')::int AS confirmed
           FROM inquiries i
           WHERE i.store_id = s.id AND i.deleted_at IS NULL
         ) inq ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS followers
           FROM follows f
           WHERE f.store_id = s.id AND f.deleted_at IS NULL
         ) fol ON true
         LEFT JOIN LATERAL (
           SELECT
             (SELECT count(*) FROM store_reviews r
               WHERE r.store_id = s.id AND r.status = 'visible' AND r.deleted_at IS NULL)
             +
             (SELECT count(*) FROM product_reviews r
               JOIN products p ON p.id = r.product_id
               WHERE p.store_id = s.id AND p.deleted_at IS NULL
                 AND r.status = 'visible' AND r.deleted_at IS NULL)
             AS count,
             (SELECT round(avg(rating)::numeric, 1)
              FROM (
                SELECT r.rating FROM store_reviews r
                  WHERE r.store_id = s.id AND r.status = 'visible' AND r.deleted_at IS NULL
                UNION ALL
                SELECT r.rating FROM product_reviews r
                  JOIN products p ON p.id = r.product_id
                  WHERE p.store_id = s.id AND p.deleted_at IS NULL
                    AND r.status = 'visible' AND r.deleted_at IS NULL
              ) ratings) AS avg
         ) rv ON true
         WHERE s.id = ANY($1::uuid[]) AND s.deleted_at IS NULL
         ORDER BY s.is_main DESC, s.name ASC, s.id ASC`,
        params,
      )
      return result.rows.map((row) => ({
        store_id: row.store_id as string,
        slug: row.slug as string,
        name: row.name as string,
        status: row.status as string,
        is_main: Boolean(row.is_main),
        product_views: Number(row.product_views ?? 0),
        store_views: Number(row.store_views ?? 0),
        contact_clicks: Number(row.contact_clicks ?? 0),
        inquiries: Number(row.inquiries ?? 0),
        confirmed_sales: Number(row.confirmed_sales ?? 0),
        followers: Number(row.followers ?? 0),
        review_count: Number(row.review_count ?? 0),
        review_average: row.review_average === null || row.review_average === undefined
          ? null
          : Number(row.review_average),
      }))
    },

    async vendorInsights(storeIds, windowDays) {
      // Window = the last `windowDays` UTC days including today; the
      // comparison window is the same number of days just before it.
      const bounds = await pool.query<{ start: string; prev_start: string; now: string }>(
        `SELECT (date_trunc('day', now() AT TIME ZONE 'UTC') - (($1::int - 1) || ' days')::interval) AT TIME ZONE 'UTC' AS start,
                (date_trunc('day', now() AT TIME ZONE 'UTC') - ((2 * $1::int - 1) || ' days')::interval) AT TIME ZONE 'UTC' AS prev_start,
                now() AS now`,
        [windowDays],
      )
      const bound = bounds.rows[0]!
      const start = new Date(bound.start)
      const prevStart = new Date(bound.prev_start)
      const generatedAt = new Date(bound.now)
      const params = [storeIds, prevStart.toISOString()]

      const dayExpr = (column: string) => `to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`
      const [events, clicks, follows, unfollows, reviews, inquiries, baseline, ratingRows, catalogueRows, inquiryRows] = await Promise.all([
        pool.query<{ day: string; store_views: string; product_views: string; likes: string; saves: string; comments: string }>(
          `SELECT ${dayExpr('occurred_at')} AS day,
             count(*) FILTER (WHERE event_name = 'USER_VIEWED_STORE')::text AS store_views,
             count(*) FILTER (WHERE event_name = 'USER_VIEWED_PRODUCT')::text AS product_views,
             count(*) FILTER (WHERE event_name IN ('USER_LIKED_PRODUCT', 'USER_LIKED_POST'))::text AS likes,
             count(*) FILTER (WHERE event_name IN ('USER_SAVED_PRODUCT', 'USER_SAVED_POST'))::text AS saves,
             count(*) FILTER (WHERE event_name = 'USER_COMMENTED')::text AS comments
           FROM events
           WHERE store_id = ANY($1::uuid[]) AND occurred_at >= $2
           GROUP BY 1`,
          params,
        ),
        pool.query<{ day: string; count: string }>(
          `SELECT ${dayExpr('created_at')} AS day, count(*)::text AS count
           FROM contact_clicks WHERE store_id = ANY($1::uuid[]) AND created_at >= $2 GROUP BY 1`,
          params,
        ),
        pool.query<{ day: string; count: string }>(
          `SELECT ${dayExpr('created_at')} AS day, count(*)::text AS count
           FROM follows WHERE store_id = ANY($1::uuid[]) AND created_at >= $2 GROUP BY 1`,
          params,
        ),
        pool.query<{ day: string; count: string }>(
          `SELECT ${dayExpr('deleted_at')} AS day, count(*)::text AS count
           FROM follows WHERE store_id = ANY($1::uuid[]) AND deleted_at >= $2 GROUP BY 1`,
          params,
        ),
        pool.query<{ day: string; count: string }>(
          `SELECT ${dayExpr('created_at')} AS day, count(*)::text AS count FROM (
             SELECT r.created_at FROM product_reviews r JOIN products p ON p.id = r.product_id
               WHERE p.store_id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL AND r.created_at >= $2
             UNION ALL
             SELECT r.created_at FROM store_reviews r
               WHERE r.store_id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL AND r.created_at >= $2
           ) reviews GROUP BY 1`,
          params,
        ),
        pool.query<{ day: string; count: string }>(
          `SELECT ${dayExpr('created_at')} AS day, count(*)::text AS count
           FROM inquiries WHERE store_id = ANY($1::uuid[]) AND deleted_at IS NULL AND created_at >= $2 GROUP BY 1`,
          params,
        ),
        pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM follows
           WHERE store_id = ANY($1::uuid[]) AND created_at < $2 AND (deleted_at IS NULL OR deleted_at >= $2)`,
          [storeIds, start.toISOString()],
        ),
        pool.query<{ rating: number; count: string }>(
          `SELECT rating, count(*)::text AS count FROM (
             SELECT r.rating FROM product_reviews r JOIN products p ON p.id = r.product_id
               WHERE p.store_id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL
             UNION ALL
             SELECT r.rating FROM store_reviews r
               WHERE r.store_id = ANY($1::uuid[]) AND r.status = 'visible' AND r.deleted_at IS NULL
           ) ratings GROUP BY rating`,
          [storeIds],
        ),
        pool.query<Record<string, string>>(
          `SELECT count(*)::text AS total,
             count(*) FILTER (WHERE p.status = 'published')::text AS published,
             count(*) FILTER (WHERE p.status = 'draft')::text AS draft,
             count(*) FILTER (WHERE p.status = 'pending_review')::text AS pending_review,
             count(*) FILTER (WHERE p.status = 'published' AND p.availability = 'available')::text AS available,
             count(*) FILTER (WHERE (SELECT count(*) FROM product_media pm WHERE pm.product_id = p.id) >= 3)::text AS with_three_images,
             count(*) FILTER (WHERE char_length(coalesce(p.description, '')) >= 100)::text AS with_long_description,
             count(*) FILTER (WHERE EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.deleted_at IS NULL))::text AS with_variants
           FROM products p
           WHERE p.store_id = ANY($1::uuid[]) AND p.deleted_at IS NULL`,
          [storeIds],
        ),
        pool.query<{ status: string; count: string }>(
          `SELECT status, count(*)::text AS count FROM inquiries
           WHERE store_id = ANY($1::uuid[]) AND deleted_at IS NULL AND created_at >= $2
           GROUP BY status`,
          [storeIds, start.toISOString()],
        ),
      ])

      // Build every day from prevStart to today so gaps are explicit zeros.
      const keys = ['store_views', 'product_views', 'contact_clicks', 'likes', 'saves', 'comments', 'reviews', 'inquiries', 'new_followers', 'lost_followers'] as const
      type Key = typeof keys[number]
      const byDay = new Map<string, Record<Key, number>>()
      const dayList: string[] = []
      for (let i = 0; i < windowDays * 2; i += 1) {
        const day = new Date(prevStart.getTime() + i * 86_400_000).toISOString().slice(0, 10)
        dayList.push(day)
        byDay.set(day, Object.fromEntries(keys.map((key) => [key, 0])) as Record<Key, number>)
      }
      const add = (day: string, key: Key, value: string | number) => {
        const row = byDay.get(day)
        if (row !== undefined) row[key] += Number(value)
      }
      for (const row of events.rows) {
        add(row.day, 'store_views', row.store_views)
        add(row.day, 'product_views', row.product_views)
        add(row.day, 'likes', row.likes)
        add(row.day, 'saves', row.saves)
        add(row.day, 'comments', row.comments)
      }
      for (const row of clicks.rows) add(row.day, 'contact_clicks', row.count)
      for (const row of follows.rows) add(row.day, 'new_followers', row.count)
      for (const row of unfollows.rows) add(row.day, 'lost_followers', row.count)
      for (const row of reviews.rows) add(row.day, 'reviews', row.count)
      for (const row of inquiries.rows) add(row.day, 'inquiries', row.count)

      const emptyTotals = (): InsightsTotals => Object.fromEntries(keys.map((key) => [key, 0])) as unknown as InsightsTotals
      const totals = emptyTotals()
      const previous = emptyTotals()
      const series: InsightsDay[] = []
      const atWindowStart = Number(baseline.rows[0]?.count ?? 0)
      let running = atWindowStart
      dayList.forEach((day, index) => {
        const row = byDay.get(day)!
        const target = index < windowDays ? previous : totals
        for (const key of keys) target[key] += row[key]
        if (index >= windowDays) {
          running += row.new_followers - row.lost_followers
          series.push({ day, ...row, followers: running })
        }
      })

      const distribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 } as Record<'1' | '2' | '3' | '4' | '5', number>
      let ratingCount = 0
      let ratingSum = 0
      for (const row of ratingRows.rows) {
        const key = String(row.rating) as '1' | '2' | '3' | '4' | '5'
        if (key in distribution) {
          distribution[key] = Number(row.count)
          ratingCount += Number(row.count)
          ratingSum += Number(row.count) * Number(row.rating)
        }
      }

      const cat = catalogueRows.rows[0] ?? {}
      const num = (value: string | undefined) => Number(value ?? 0)
      const catalogue = {
        total: num(cat.total),
        published: num(cat.published),
        draft: num(cat.draft),
        pending_review: num(cat.pending_review),
        other: 0,
        available: num(cat.available),
        with_three_images: num(cat.with_three_images),
        with_long_description: num(cat.with_long_description),
        with_variants: num(cat.with_variants),
      }
      catalogue.other = Math.max(0, catalogue.total - catalogue.published - catalogue.draft - catalogue.pending_review)

      const inquiriesByStatus = mapInquiryStatusCounts(inquiryRows.rows)
      return {
        window_days: windowDays,
        store_id: null,
        window_start: start.toISOString(),
        generated_at: generatedAt.toISOString(),
        series,
        totals,
        previous,
        followers: { total: running, at_window_start: atWindowStart },
        funnel: {
          views: totals.store_views + totals.product_views,
          contact_clicks: totals.contact_clicks,
          inquiries: totals.inquiries,
          confirmed_sales: inquiriesByStatus.confirmed_sale ?? 0,
        },
        inquiries_by_status: inquiriesByStatus,
        ratings: {
          count: ratingCount,
          average: ratingCount === 0 ? null : Math.round((ratingSum / ratingCount) * 10) / 10,
          distribution,
        },
        catalogue,
      }
    },

    async adminPlatformAnalytics(windowDays) {
      const params: unknown[] = [String(windowDays)]
      const [totals, dailyEvents, topCategories, searchTrend, moderation] = await Promise.all([
        pool.query<Record<string, unknown>>(
          `SELECT
             (SELECT count(*) FROM users WHERE deleted_at IS NULL)::text AS users,
             (SELECT count(*) FROM vendors WHERE deleted_at IS NULL AND status <> 'rejected')::text AS vendors,
             (SELECT count(*) FROM stores WHERE deleted_at IS NULL)::text AS stores,
             (SELECT count(*) FROM products WHERE deleted_at IS NULL AND status = 'published')::text AS products_published`,
        ),
        pool.query<{ day: string; event_name: string; count: string }>(
          `SELECT occurred_at::date::text AS day, event_name, count(*)::text AS count
           FROM events
           WHERE occurred_at > now() - ($1 || ' days')::interval
           GROUP BY 1, 2
           ORDER BY 1 DESC, 2 ASC`,
          params,
        ),
        pool.query<Record<string, unknown>>(
          `SELECT cat.slug, cat.names AS name, count(*)::text AS product_count
           FROM products p
           JOIN categories cat ON cat.id = p.category_id
           WHERE p.deleted_at IS NULL AND p.status = 'published'
           GROUP BY cat.id, cat.slug, cat.names
           ORDER BY count(*) DESC, cat.slug ASC
           LIMIT 10`,
        ),
        pool.query<{ day: string; requests: string; no_result: string }>(
          `SELECT metric_date::text AS day,
                  COALESCE(sum(requests), 0)::text AS requests,
                  COALESCE(sum(no_result), 0)::text AS no_result
           FROM daily_discovery_metrics
           WHERE metric_date > (CURRENT_DATE - ($1 || ' days')::interval)::date
           GROUP BY metric_date
           ORDER BY metric_date DESC`,
          params,
        ),
        pool.query<Record<string, unknown>>(
          `SELECT
             count(*) FILTER (WHERE state IN ('open', 'escalated'))::text AS open_cases,
             count(*) FILTER (WHERE state = 'assigned')::text AS assigned_cases,
             (SELECT count(*) FROM reports WHERE status = 'open' AND deleted_at IS NULL)::text AS open_reports
           FROM moderation_cases`,
        ),
      ])

      const t = totals.rows[0] ?? {}
      const m = moderation.rows[0] ?? {}
      return {
        window_days: windowDays,
        totals: {
          users: Number(t.users ?? 0),
          vendors: Number(t.vendors ?? 0),
          stores: Number(t.stores ?? 0),
          products_published: Number(t.products_published ?? 0),
        },
        daily_events: dailyEvents.rows.map((row) => ({
          day: row.day,
          event_name: row.event_name,
          count: Number(row.count),
        })),
        top_categories: topCategories.rows.map((row) => ({
          slug: row.slug as string,
          name: (row.name as Record<string, unknown> | null) ?? null,
          product_count: Number(row.product_count ?? 0),
        })),
        search_trend: searchTrend.rows.map((row) => ({
          day: row.day,
          requests: Number(row.requests),
          no_result: Number(row.no_result),
        })),
        moderation: {
          open_cases: Number(m.open_cases ?? 0),
          assigned_cases: Number(m.assigned_cases ?? 0),
          open_reports: Number(m.open_reports ?? 0),
        },
      }
    },
  }
}
