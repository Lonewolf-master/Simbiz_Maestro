/**
 * Shared helpers for the vendor catalogue UI: flattening the public category
 * tree and resolving the *effective* attribute definitions for a category.
 *
 * The backend validates product attributes against the category plus its
 * ancestors (nearest definition wins — catalogue.repository
 * `listEffectiveAttributeDefinitions`). The public endpoints expose only
 * direct definitions, so the client walks the tree, collects the ancestor
 * chain, and merges root→leaf with child precedence.
 */

import { getCategoryAttributes, listCategories } from '../api.ts'
import { localizedName, type AttributeDefinition, type CategoryNode } from '../types.ts'

export interface FlatCategory {
  id: string
  slug: string
  label: string
  depth: number
}

export function flattenCategories(nodes: CategoryNode[], depth = 0): FlatCategory[] {
  return nodes.flatMap((node) => [
    { id: node.id, slug: node.slug, label: localizedName(node.names, node.slug), depth },
    ...flattenCategories(node.children ?? [], depth + 1),
  ])
}

/** Finds a node and its ancestor chain (root→node order) by category id. */
export function categoryChain(nodes: CategoryNode[], targetId: string): CategoryNode[] | null {
  const walk = (node: CategoryNode, trail: CategoryNode[]): CategoryNode[] | null => {
    const next = [...trail, node]
    if (node.id === targetId) return next
    for (const child of node.children ?? []) {
      const found = walk(child, next)
      if (found !== null) return found
    }
    return null
  }
  for (const root of nodes) {
    const found = walk(root, [])
    if (found !== null) return found
  }
  return null
}

/**
 * Fetches and merges attribute definitions for a category: ancestors first,
 * then descendants — child definitions override ancestors on key conflicts,
 * matching the backend's nearest-wins semantics.
 */
export async function fetchEffectiveAttributes(categoryId: string, tree: CategoryNode[]): Promise<AttributeDefinition[]> {
  const chain = categoryChain(tree, categoryId)
  if (chain === null || chain.length === 0) return []
  const perLevel = await Promise.all(chain.map((node) => getCategoryAttributes(node.slug)))
  const merged = new Map<string, AttributeDefinition>()
  for (const { items } of perLevel) {
    for (const def of items) merged.set(def.key, def)
  }
  return [...merged.values()].sort((a, b) => a.sort_order - b.sort_order || a.key.localeCompare(b.key))
}

let treeCache: Promise<CategoryNode[]> | null = null

/** Shared cached fetch of the public category tree (small, stable data). */
export function loadCategoryTree(): Promise<CategoryNode[]> {
  if (treeCache === null) {
    treeCache = listCategories().then((res) => res.items)
  }
  return treeCache
}

export function resetCategoryTreeCache(): void {
  treeCache = null
}
