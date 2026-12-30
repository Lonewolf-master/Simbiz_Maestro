/** Category taxonomy (TP-0501; permission admin.catalogue_manage). */

import { api } from './api.ts'
import type { BulkDeleteResult, BulkTarget } from './endpoints.ts'

export type Names = Record<string, string | undefined> & { en?: string; fr?: string }

export function localizedName(names: Names | null | undefined, fallback = ''): string {
  if (!names) return fallback
  if (typeof names.en === 'string' && names.en.trim() !== '') return names.en
  for (const value of Object.values(names)) {
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return fallback
}

export interface AdminCategory {
  id: string
  parent_id: string | null
  slug: string
  names: Names
  description: string | null
  sort_order: number
  is_active: boolean
  is_physical_goods: boolean
  allows_services: boolean
}

export interface AttributeDefinition {
  id: string
  category_id: string
  key: string
  label: Names | null
  type: string
  required: boolean
  allowed_values: unknown[] | null
  unit: string | null
  sort_order: number
  is_filterable: boolean
  validation: Record<string, unknown> | null
}

export interface AdminCategoryDetail extends AdminCategory {
  attribute_definitions: AttributeDefinition[]
}

export interface CategoryInput {
  names?: { en: string; fr: string }
  slug?: string
  description?: string | null
  parent_id?: string | null
  sort_order?: number
  is_active?: boolean
  is_physical_goods?: boolean
  allows_services?: boolean
}

export interface AttributeInput {
  key?: string
  label?: { en: string; fr: string }
  type?: 'string' | 'integer' | 'decimal' | 'boolean' | 'enum' | 'list'
  required?: boolean
  allowed_values?: unknown[] | null
  unit?: string | null
  sort_order?: number
  is_filterable?: boolean
  validation?: Record<string, unknown>
}

const path = (id: string) => `/admin/categories/${encodeURIComponent(id)}`

export const listCategories = () => api<{ items: AdminCategory[] }>('/admin/categories')
export const getCategory = (id: string) => api<AdminCategoryDetail>(path(id))
export const createCategory = (input: CategoryInput) => api<AdminCategory>('/admin/categories', { method: 'POST', body: input })
export const updateCategory = (id: string, input: CategoryInput) => api<AdminCategory>(path(id), { method: 'PATCH', body: input })
export const createAttribute = (categoryId: string, input: AttributeInput) =>
  api<AttributeDefinition>(`${path(categoryId)}/attributes`, { method: 'POST', body: input })
export const updateAttribute = (categoryId: string, attributeId: string, input: AttributeInput) =>
  api<AttributeDefinition>(`${path(categoryId)}/attributes/${encodeURIComponent(attributeId)}`, { method: 'PATCH', body: input })
export const deleteAttribute = (categoryId: string, attributeId: string) =>
  api<{ id: string; deleted: boolean }>(`${path(categoryId)}/attributes/${encodeURIComponent(attributeId)}`, { method: 'DELETE' })

/** Deletes several categories (DEC-0055); used ones and parents of kept subcategories are skipped. */
export const deleteCategories = (target: BulkTarget, reason: string) =>
  api<BulkDeleteResult>('/admin/categories/delete', { method: 'POST', body: { ...target, reason } })
