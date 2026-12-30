import type { Pool } from 'pg'

type Queryable = Pick<Pool, 'query'>

/**
 * Ends the activity on stores and products that are being deleted (DEC-0062):
 * follows and reviews of the stores, their posts, and the likes, saves,
 * comments and reviews on their products and posts. Counts across the
 * platform then show only activity on items that still exist.
 *
 * A soft delete (DEC-0014), like the deletion that triggers it. Pass the ids of
 * the deleted stores (their products and posts are found here) and of any
 * products deleted on their own. Run it in the same transaction as the delete
 * where there is one.
 */
export async function endActivityOn(db: Queryable, target: { storeIds?: string[]; productIds?: string[] }): Promise<void> {
  const storeIds = target.storeIds ?? []
  const productIds = target.productIds ?? []
  if (storeIds.length === 0 && productIds.length === 0) return

  const products = `(SELECT id FROM products WHERE store_id = ANY($1::uuid[]) UNION SELECT unnest($2::uuid[]))`
  const posts = `(SELECT id FROM posts WHERE store_id = ANY($1::uuid[]))`
  const params = [storeIds, productIds]

  await db.query(`UPDATE follows SET deleted_at = now() WHERE deleted_at IS NULL AND store_id = ANY($1::uuid[])`, [storeIds])
  await db.query(`UPDATE store_reviews SET deleted_at = now() WHERE deleted_at IS NULL AND store_id = ANY($1::uuid[])`, [storeIds])
  await db.query(`UPDATE product_reviews SET deleted_at = now() WHERE deleted_at IS NULL AND product_id IN ${products}`, params)
  for (const table of ['likes', 'saves', 'comments']) {
    await db.query(
      `UPDATE ${table} SET deleted_at = now()
       WHERE deleted_at IS NULL
         AND ((target_type = 'product' AND target_id IN ${products}) OR (target_type = 'post' AND target_id IN ${posts}))`,
      params,
    )
  }
  await db.query(`UPDATE posts SET deleted_at = now() WHERE deleted_at IS NULL AND store_id = ANY($1::uuid[])`, [storeIds])
}
