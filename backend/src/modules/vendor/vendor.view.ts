import type {
  AdminStoreItem,
  PublicStoreRecord,
  StoreListItem,
  StoreRecord,
  VendorRecord,
} from './vendor.repository.ts'

function iso(date: Date): string {
  return date.toISOString()
}

function isoOrNull(date: Date | null): string | null {
  return date === null ? null : date.toISOString()
}

export function vendorView(vendor: VendorRecord) {
  return {
    id: vendor.id,
    status: vendor.status,
    business_name: vendor.business_name,
    business_description: vendor.business_description,
    verification_status: vendor.verification_status,
    certification_status: vendor.certification_status,
    created_at: iso(vendor.created_at),
    updated_at: iso(vendor.updated_at),
  }
}

export function storeView(store: StoreRecord | StoreListItem) {
  const base = {
    id: store.id,
    vendor_id: store.vendor_id,
    parent_store_id: store.parent_store_id,
    is_main: store.is_main,
    name: store.name,
    slug: store.slug,
    description: store.description,
    category_id: store.category_id,
    status: store.status,
    visibility: store.visibility,
    // Shown to the public only when approved (active) and published (DEC-0034).
    is_public: store.status === 'active' && store.visibility === 'published',
    suspended_at: isoOrNull(store.suspended_at),
    suspended_until: isoOrNull(store.suspended_until),
    closed_at: isoOrNull(store.closed_at),
    status_reason: store.status_reason,
    whatsapp_e164: store.whatsapp_e164,
    phone: store.phone,
    email: store.email,
    website: store.website,
    country: store.country,
    city: store.city,
    area: store.area,
    latitude: store.latitude,
    longitude: store.longitude,
    logo_media_id: store.logo_media_id,
    banner_media_id: store.banner_media_id,
    opening_hours: store.opening_hours,
    logo_url: store.logo_url ?? null,
    banner_url: store.banner_url ?? null,
    created_at: iso(store.created_at),
    updated_at: iso(store.updated_at),
  }
  if ('published_product_count' in store) {
    return {
      ...base,
      published_product_count: store.published_product_count,
      child_store_count: 'child_store_count' in store ? store.child_store_count : 0,
      ...('follower_count' in store
        ? {
            follower_count: store.follower_count,
            total_product_count: store.total_product_count,
            draft_product_count: store.draft_product_count,
            pending_product_count: store.pending_product_count,
          }
        : {}),
    }
  }
  return base
}

/** Public projection: no vendor_id, no internal ids beyond store id/slug. */
export function publicStoreView(store: PublicStoreRecord) {
  return {
    id: store.id,
    name: store.name,
    slug: store.slug,
    description: store.description,
    is_main: store.is_main,
    status: store.status,
    category: store.category_id === null
      ? null
      : {
          id: store.category_id,
          slug: store.category_slug,
          names: store.category_names,
        },
    location: {
      country: store.country,
      city: store.city,
      area: store.area,
      latitude: store.latitude,
      longitude: store.longitude,
    },
    branding: {
      logo_url: store.logo_url,
      banner_url: store.banner_url,
    },
    contact: {
      whatsapp_e164: store.whatsapp_e164,
    },
    vendor: {
      business_name: store.business_name,
    },
    // DEC-0007 / TP-0804: the two trust concepts stay separate keys so
    // clients can never conflate business verification with training
    // certification. Raw statuses are exposed; display rules (which states
    // earn a badge, disclaimers) live in moderation-trust-safety.md.
    trust: {
      verification_status: store.verification_status,
      certification_status: store.certification_status,
    },
    published_product_count: store.published_product_count,
  }
}

export function vendorDashboardView(input: {
  vendor: VendorRecord
  stores: StoreListItem[]
}) {
  const { vendor, stores } = input
  return {
    vendor: vendorView(vendor),
    stores: stores.map(storeView),
    totals: {
      stores: stores.length,
      main_stores: stores.filter((s) => s.is_main).length,
      sub_stores: stores.filter((s) => !s.is_main).length,
      published_products: stores.reduce((sum, s) => sum + s.published_product_count, 0),
      products: stores.reduce((sum, s) => sum + s.total_product_count, 0),
      draft_products: stores.reduce((sum, s) => sum + s.draft_product_count, 0),
      pending_products: stores.reduce((sum, s) => sum + s.pending_product_count, 0),
      followers: stores.reduce((sum, s) => sum + s.follower_count, 0),
    },
  }
}

/** Administrator projection: the store plus its owner and counts. */
export function adminStoreView(store: AdminStoreItem) {
  return {
    ...storeView(store),
    vendor: {
      id: store.vendor_id,
      status: store.vendor_status,
      business_name: store.business_name,
    },
    owner: {
      id: store.owner_user_id,
      display_name: store.owner_display_name,
      email: store.owner_email,
    },
    published_product_count: store.published_product_count,
    total_product_count: store.total_product_count,
    follower_count: store.follower_count,
  }
}
