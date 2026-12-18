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

const INQUIRY_STATUSES = ['new', 'in_discussion', 'confirmed_sale', 'not_sold', 'unknown'] as const

export interface AnalyticsRepository {
  /** Vendor + store ids owned by the user (all their vendor profiles). */
  ownedScope(userId: string): Promise<OwnedScope>

  vendorOverview(scope: OwnedScope, windowDays: number): Promise<VendorOverview>
  vendorProductBreakdown(scope: OwnedScope, windowDays: number): Promise<VendorProductRow[]>
  vendorStoreBreakdown(scope: OwnedScope, windowDays: number): Promise<VendorStoreRow[]>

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
             (SELECT count(*) FROM reports WHERE status = 'open')::text AS open_reports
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
