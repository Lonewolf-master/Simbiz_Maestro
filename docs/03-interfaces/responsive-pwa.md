# Responsive PWA Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the Progressive Web App (PWA) capabilities for the Local Goods Discovery & Vendor Commerce Platform, covering installability, offline support, push notifications, and responsive behavior across device types.

### 1.1 PWA Goals

| Goal | Description |
|------|-------------|
| **Installable** | Add to Home Screen on iOS/Android/Desktop; standalone display mode |
| **Offline-First** | Core browsing (feeds, search, product detail) works offline; graceful degradation |
| **Fast** | <3s initial load on 3G; <1s subsequent navigations via Service Worker caching |
| **Engaging** | Push notifications for inquiries, verification updates, promotions |
| **Responsive** | Seamless experience from 320px mobile to 4K desktop |

### 1.2 PWA Scope (FR-0020, FR-0049, FR-0079)

| Feature | In Scope | Out of Scope |
|---------|----------|--------------|
| **Installation** | Web App Manifest, install prompt, standalone mode | App Store / Play Store packaging |
| **Offline** | Static assets, API caching (stale-while-revalidate), offline page | Full offline product creation/management |
| **Push** | Inquiries, verification status, order reports, promotions (post-pilot) | Rich push actions (reply inline) - Wa.me deep link only |
| **Background Sync** | Inquiry queue when offline | Complex background tasks |
| **Periodic Sync** | Feed refresh when online | Real-time feed updates |

---

## 2. Web App Manifest

### 2.1 Manifest Configuration

```json
{
  "name": "Simbiz Vitrigo - Local Goods Discovery",
  "short_name": "Simbiz",
  "description": "Discover local goods from verified vendors near you. Connect via WhatsApp.",
  "start_url": "/?source=pwa",
  "display": "standalone",
  "display_override": ["window-controls-overlay", "standalone", "minimal-ui"],
  "orientation": "portrait-primary",
  "theme_color": "#1A73E8",
  "background_color": "#FFFFFF",
  "scope": "/",
  "lang": "en",
  "dir": "ltr",
  "categories": ["shopping", "lifestyle", "business"],
  "icons": [
    {
      "src": "/icons/icon-72x72.png",
      "sizes": "72x72",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-96x96.png",
      "sizes": "96x96",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-128x128.png",
      "sizes": "128x128",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-144x144.png",
      "sizes": "144x144",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-152x152.png",
      "sizes": "152x152",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-192x192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-384x384.png",
      "sizes": "384x384",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/icons/icon-512x512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any maskable"
    }
  ],
  "screenshots": [
    {
      "src": "/screenshots/mobile-feed.png",
      "sizes": "390x844",
      "type": "image/png",
      "form_factor": "narrow",
      "label": "For You Feed"
    },
    {
      "src": "/screenshots/desktop-catalogue.png",
      "sizes": "1440x900",
      "type": "image/png",
      "form_factor": "wide",
      "label": "Desktop Catalogue"
    }
  ],
  "shortcuts": [
    {
      "name": "Search Products",
      "short_name": "Search",
      "description": "Search for local products",
      "url": "/search?source=pwa_shortcut",
      "icons": [{ "src": "/icons/search-96.png", "sizes": "96x96" }]
    },
    {
      "name": "My Inbox",
      "short_name": "Inbox",
      "description": "View WhatsApp inquiries",
      "url": "/inbox?source=pwa_shortcut",
      "icons": [{ "src": "/icons/inbox-96.png", "sizes": "96x96" }]
    },
    {
      "name": "Vendor Dashboard",
      "short_name": "Dashboard",
      "description": "Manage your store",
      "url": "/dashboard?source=pwa_shortcut",
      "icons": [{ "src": "/icons/dashboard-96.png", "sizes": "96x96" }]
    }
  ],
  "related_applications": [],
  "prefer_related_applications": false
}
```

### 2.2 Manifest Cross-References

| Element | Referenced In |
|---------|---------------|
| **theme_color** | `ux-ui.md` design tokens (color-primary) |
| **icons** | `media-content.md` (icon generation pipeline) |
| **screenshots** | App store listing (future), install prompt |
| **shortcuts** | `ux-ui.md` bottom tab bar / top nav items |

---

## 3. Service Worker Strategy

### 3.1 Caching Strategy by Resource Type

| Resource Type | Strategy | Cache Name | Max Age | Notes |
|---------------|----------|------------|---------|-------|
| **HTML (navigations)** | Network-first, fallback to cache | `pages-v1` | 5 min | SPA shell; index.html always fresh |
| **Static Assets (JS, CSS, fonts)** | Cache-first, immutable | `assets-v1` | 1 year | Hashed filenames; purge on version change |
| **Images (product, avatar, media)** | Stale-while-revalidate | `images-v1` | 30 days | CDN-backed; Service Worker as edge cache |
| **API: Feed (For You, Following)** | Stale-while-revalidate | `api-feed-v1` | 2 min | Short TTL for freshness; background refresh |
| **API: Search Results** | Network-first, cache fallback | `api-search-v1` | 5 min | Query-dependent; cache by normalized query |
| **API: Product Detail** | Stale-while-revalidate | `api-product-v1` | 10 min | Longer TTL; invalidated on vendor update |
| **API: Vendor Dashboard** | Network-only | — | — | Authenticated; never cache private data |
| **API: Auth/Session** | Network-only | — | — | Never cache |
| **WhatsApp Deep Links** | Network-only | — | — | Pass through to OS |

### 3.2 Service Worker Lifecycle

```javascript
// sw.js - Key lifecycle events
self.addEventListener('install', (event) => {
  // Precache critical assets (shell, offline page)
  event.waitUntil(
    caches.open('assets-v1').then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Clean old caches
  event.waitUntil(
    caches.keys().then((keys) => 
      Promise.all(keys.filter(k => !CURRENT_CACHES.includes(k)).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Skip non-GET
  if (request.method !== 'GET') return;
  
  // Skip cross-origin (CDN, WhatsApp, etc.)
  if (url.origin !== location.origin) return;
  
  // Route to appropriate strategy
  if (isNavigation(request)) {
    event.respondWith(networkFirst(request, 'pages-v1'));
  } else if (isStaticAsset(request)) {
    event.respondWith(cacheFirst(request, 'assets-v1'));
  } else if (isImage(request)) {
    event.respondWith(staleWhileRevalidate(request, 'images-v1', 30*24*60*60*1000));
  } else if (isApiRequest(request)) {
    const strategy = getApiStrategy(url.pathname);
    event.respondWith(strategy(request));
  }
});
```

### 3.3 Offline Page

```html
<!-- /offline.html - Cached during install -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Offline - Simbiz Vitrigo</title>
  <link rel="manifest" href="/manifest.json">
  <style>
    /* Inline critical CSS for offline page */
    body { font-family: system-ui; text-align: center; padding: 2rem; }
    .offline-icon { font-size: 4rem; margin-bottom: 1rem; }
    .retry-btn { background: #1A73E8; color: white; padding: 0.75rem 1.5rem; border: none; border-radius: 8px; }
  </style>
</head>
<body>
  <div class="offline-icon">📶</div>
  <h1>You're Offline</h1>
  <p>Check your connection and try again. Cached content may still be available.</p>
  <button class="retry-btn" onclick="window.location.reload()">Retry</button>
  <p style="margin-top: 1rem; font-size: 0.875rem; color: #666;">
    Previously viewed products and stores may still be accessible.
  </p>
</body>
</html>
```

---

## 4. Push Notifications

### 4.1 Notification Channels

| Channel | Trigger | Template | Deep Link | Opt-in Required |
|---------|---------|----------|-----------|-----------------|
| **Inquiry Received** | New WhatsApp inquiry for vendor's product/store | "💬 New inquiry from [customer] about [product]" | `/inbox?inquiry={id}` | Yes (vendor) |
| **Inquiry Status** | Inquiry marked resolved/closed | "✅ Inquiry about [product] marked resolved" | `/inbox?inquiry={id}` | Yes (customer) |
| **Verification Status** | Verification approved/rejected | "🏷️ Your business verification: [status]" | `/dashboard/verification` | Yes (vendor) |
| **Certification Status** | Course completed/certified | "🎓 Congratulations! You're now a Certified Vendor" | `/dashboard/certification` | Yes (vendor) |
| **Promotion** | Featured product, platform announcement | "✨ [Title] - [short description]" | `/product/{id}` or `/search?q={term}` | Yes (all) |
| **AI Content Ready** | Generated content available for review | "🤖 Your [poster/script/video] is ready to review" | `/dashboard/ai-studio?content={id}` | Yes (vendor) |

### 4.2 Push Implementation

```javascript
// Service Worker push handler
self.addEventListener('push', (event) => {
  if (!event.data) return;
  
  const payload = event.data.json();
  const options = {
    body: payload.body,
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    vibrate: [100, 50, 100],
    data: {
      url: payload.deepLink,
      inquiryId: payload.inquiryId,
      type: payload.type
    },
    actions: [
      { action: 'open', title: 'View' },
      { action: 'dismiss', title: 'Dismiss' }
    ],
    requireInteraction: payload.type === 'inquiry', // Persist until dismissed
    tag: payload.tag // Deduplicate same-type notifications
  };
  
  event.waitUntil(
    self.registration.showNotification(payload.title, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  if (event.action === 'open' || !event.action) {
    const url = event.notification.data?.url || '/';
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          // Focus existing window if open
          for (const client of clientList) {
            if (client.url.includes(url) && 'focus' in client) {
              return client.focus();
            }
          }
          // Open new window
          return clients.openWindow(url);
        })
    );
  }
});
```

### 4.3 Permission Flow

```
User visits site
       ↓
Soft prompt: "Enable notifications for inquiries & updates?" (after 2+ sessions)
       ↓
User clicks "Allow"
       ↓
Request Notification.permission via browser API
       ↓
If granted: subscribe to push (VAPID key)
       ↓
Send subscription to backend (FR-0079)
       ↓
Backend stores subscription per user
       ↓
Server sends push via Web Push Protocol
       ↓
Service Worker receives, shows notification
       ↓
User clicks → deep link opens in PWA
```

### 4.4 VAPID Keys

| Environment | VAPID Public Key | VAPID Private Key | Notes |
|-------------|------------------|-------------------|-------|
| Development | Generated locally | Generated locally | `web-push` CLI |
| Staging | Stored in secrets manager | Stored in secrets manager | Rotated quarterly |
| Production | Stored in secrets manager | Stored in secrets manager | Rotated quarterly; monitored |

---

## 5. Background Sync (Future)

### 5.1 Inquiry Queue When Offline

```javascript
// Queue WhatsApp inquiry when offline
async function queueInquiry(inquiryData) {
  const db = await openDB('offline-queue', 1, {
    upgrade(db) {
      db.createObjectStore('inquiries', { keyPath: 'id', autoIncrement: true });
    }
  });
  
  await db.add('inquiries', {
    ...inquiryData,
    queuedAt: Date.now(),
    retries: 0
  });
  
  // Register sync if supported
  if ('serviceWorker' in navigator && 'sync' in navigator.serviceWorker) {
    const registration = await navigator.serviceWorker.ready;
    await registration.sync.register('send-inquiry');
  }
}

// Service Worker sync handler
self.addEventListener('sync', (event) => {
  if (event.tag === 'send-inquiry') {
    event.waitUntil(processInquiryQueue());
  }
});
```

---

## 6. Responsive Behavior

### 6.1 Breakpoint-Specific PWA Behavior

| Breakpoint | Install Prompt | Offline Indicator | Push Permission |
|------------|----------------|-------------------|-----------------|
| **Mobile (<768px)** | Native mini-infobar (iOS) / bottom sheet (Android) | Top banner (subtle) | After 2 sessions, contextual |
| **Tablet (768-1024px)** | Desktop-style install button in header | Top-right toast | Same as mobile |
| **Desktop (>1024px)** | Install button in address bar + header CTA | Top-right toast | After 3 sessions, less aggressive |

### 6.2 Layout Adaptation

| Component | Mobile | Tablet | Desktop |
|-----------|--------|--------|---------|
| **Navigation** | Bottom tab bar (5 items) | Top tabs + collapsible sidebar | Top nav + left sidebar |
| **Feed** | Full-width cards, vertical scroll | 2-col grid option | Sidebar + 4-col grid |
| **Product Detail** | Full-screen modal | Side panel (520px) | Side panel (520px) |
| **Vendor Dashboard** | Stacked cards, bottom nav | Two-pane (nav + content) | Full sidebar + content |
| **Search** | Full-screen overlay | Modal + results panel | Inline + results grid |
| **Install Prompt** | Native mini-infobar | Custom banner | Address bar + header |

---

## 7. Performance Budgets

### 7.1 PWA Performance Targets

| Metric | Target (3G) | Target (WiFi) | Measurement |
|--------|-------------|---------------|-------------|
| **First Contentful Paint** | < 2.5s | < 1s | Lighthouse / Web Vitals |
| **Largest Contentful Paint** | < 4s | < 2s | Lighthouse / Web Vitals |
| **Time to Interactive** | < 5s | < 3s | Lighthouse |
| **Total Bundle Size (gzipped)** | < 150 KB | < 150 KB | Webpack Bundle Analyzer |
| **Initial JS (gzipped)** | < 80 KB | < 80 KB | Code splitting |
| **Initial CSS (gzipped)** | < 20 KB | < 20 KB | Critical CSS extraction |
| **Service Worker Install** | < 500ms | < 200ms | DevTools Application tab |
| **Offline Page Load** | < 500ms | < 200ms | Simulated offline |

### 7.2 Optimization Techniques

| Technique | Implementation |
|-----------|----------------|
| **Code Splitting** | Route-level chunks (feed, search, dashboard, auth) + vendor chunks |
| **Critical CSS** | Inline above-fold CSS; load rest asynchronously |
| **Font Optimization** | `font-display: swap`; subset fonts; preload key fonts |
| **Image Optimization** | WebP/AVIF via CDN; responsive images (srcset); lazy loading |
| **Resource Hints** | `preconnect` for CDN/API; `prefetch` for likely next pages |
| **Compression** | Brotli (preferred) + Gzip fallback; configured at CDN |
| **Caching Headers** | Immutable assets: `Cache-Control: public, max-age=31536000, immutable` |

---

## 8. Installation & Update Flow

### 8.1 Install Prompt Strategy

```javascript
// Custom install prompt (shown after criteria met)
let deferredPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  // Prevent default mini-infobar (we show custom)
  e.preventDefault();
  deferredPrompt = e;
  
  // Show custom prompt after engagement signals
  if (shouldShowInstallPrompt()) {
    showCustomInstallPrompt();
  }
});

async function showCustomInstallPrompt() {
  const result = await showModal({
    title: 'Install Simbiz Vitrigo',
    body: 'Add to home screen for faster access and offline browsing.',
    primaryAction: { label: 'Install', action: 'install' },
    secondaryAction: { label: 'Later', action: 'dismiss' }
  });
  
  if (result === 'install' && deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    trackEvent('pwa_install_prompt', { outcome });
    deferredPrompt = null;
  }
}

function shouldShowInstallPrompt() {
  // Heuristics: 2+ sessions, 3+ page views, not dismissed recently
  const sessions = getSessionCount();
  const pageViews = getPageViewCount();
  const lastDismissed = getLastDismissedTime();
  return sessions >= 2 && pageViews >= 3 && !recentlyDismissed(lastDismissed);
}
```

### 8.2 Update Flow

```
User has PWA installed
       ↓
New service worker registered (on navigation or periodic sync)
       ↓
New SW installs, waits (skipWaiting: false)
       ↓
Old SW still controls pages
       ↓
User closes all tabs OR waits for navigation
       ↓
New SW activates (clients.claim())
       ↓
Show "Update Available" toast (non-intrusive)
       ↓
User clicks "Refresh" → hard reload (cache bypass)
       ↓
New version loaded
```

---

## 9. Analytics & Monitoring

### 9.1 PWA-Specific Events

| Event | Properties | Purpose |
|-------|------------|---------|
| `pwa_install_prompt_shown` | `trigger`, `session_count` | Track prompt effectiveness |
| `pwa_install_prompt_outcome` | `outcome` (accepted/dismissed) | Measure install rate |
| `pwa_installed` | `platform`, `version` | Confirm installation |
| `pwa_offline_access` | `page`, `cached_resources` | Understand offline usage |
| `pwa_push_permission_requested` | `context` | Track opt-in funnel |
| `pwa_push_permission_granted` | — | Measure permission rate |
| `pwa_push_received` | `type`, `channel` | Delivery verification |
| `pwa_push_clicked` | `type`, `deep_link` | Engagement measurement |
| `pwa_update_available` | `version` | Update adoption tracking |
| `pwa_update_applied` | `version` | Confirm update success |

### 9.2 Health Checks

| Check | Frequency | Alert Threshold |
|-------|-----------|-----------------|
| **Service Worker Registration Rate** | Per session | < 95% |
| **Install Prompt Conversion** | Daily | < 5% |
| **Push Delivery Rate** | Per campaign | < 90% |
| **Offline Page Hits** | Hourly | > 10% of sessions |
| **Update Adoption (7 days)** | Daily | < 50% |

---

## 10. Cross-References

| Document | Purpose |
|----------|---------|
| [ux-ui.md](ux-ui.md) | Design tokens, responsive breakpoints, component library |
| [media-content.md](media-content.md) | Image optimization, CDN, icon generation |
| [api.md](api.md) | API endpoints for push subscription, offline queue |
| [../04-capabilities/discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md) | Feed caching strategy |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0020 (PWA), FR-0049 (responsive), FR-0079 (push) |
| [../01-product/non-functional-requirements.md](../01-product/non-functional-requirements.md) | NFR-0001–NFR-0010 (performance) |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0001 (i18n), ODP-0004 (hosting/CDN) |

---

*Responsive PWA specification evolves with browser capabilities and approved decisions. Update when Service Worker APIs, push protocols, or install criteria change.*