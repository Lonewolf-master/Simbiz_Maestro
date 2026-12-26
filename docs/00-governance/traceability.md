# Requirement Traceability Matrix

This matrix maps every distinct requirement, business rule, constraint, workflow, data decision, integration requirement, and other material item from the authoritative source (SRS v0.1) to its canonical destination in the project documentation.

## Traceability Matrix

| Source Document | Source Section / Reference | Requirement ID | Requirement Summary | Destination Document | Status |
|-----------------|---------------------------|----------------|---------------------|---------------------|--------|
| SRS | §1.1 Purpose | FR-0001 | Platform enables local vendors to publish, showcase, demonstrate physical goods | 01-product/platform-overview.md | Confirmed |
| SRS | §1.1 Purpose | FR-0002 | Platform helps customers discover local stores and products | 01-product/platform-overview.md | Confirmed |
| SRS | §1.2 Product name | — | Working name: Local Goods Discovery & Vendor Commerce Platform | 01-product/platform-overview.md | Confirmed |
| SRS | §2.1 Product vision | FR-0003 | Vendor storefronts, product catalogues, social discovery, promotional media, education, analytics, AI marketing | 01-product/platform-overview.md | Confirmed |
| SRS | §2.2 Product positioning | FR-0004 | Not an end-to-end marketplace checkout system; customers contact vendors directly via WhatsApp | 01-product/product-scope.md | Confirmed |
| SRS | §2.2 Product positioning | CON-0001 | Buyer-seller transaction happens outside platform | 01-product/constraints.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0001 | Enable vendors to create shareable digital storefront without own website | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0002 | Help customers discover relevant physical products, stores, promotional demonstrations | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0003 | Low-friction adoption path with free pilot onboarding | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0004 | Improve vendor digital capability through education and training | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0005 | Provide useful store, product, engagement analytics | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0006 | Use aggregated privacy-conscious activity for platform decisions | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0007 | Optional monetization through listing capacity, premium capabilities, promotions, analytics, AI marketing | 01-product/business-rules.md | Confirmed |
| SRS | §2.3 Business objectives | BR-0008 | Modular foundation evolvable to independently scalable services | 02-domain-design/architecture.md | Confirmed |
| SRS | §2.4 Success measures | — | [To be defined with Product Owner] | 01-product/success-metrics.md | Open |
| SRS | §2.5 Pilot validation | CON-0002 | ~70-80 vendors agreed to pilot; not proof of payment willingness or demand | 01-product/constraints.md | Confirmed |
| SRS | §3.1 In-scope | FR-0005 | Anonymous product/store browsing, search, discovery | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| SRS | §3.1 In-scope | FR-0006 | Unified user identity; optional account creation; vendor onboarding as additional capability | 01-product/stakeholders-roles-permissions.md | Confirmed |
| SRS | §3.1 In-scope | FR-0007 | One main store per vendor with multiple subordinate stores/departments | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| SRS | §3.1 In-scope | FR-0008 | Physical product catalogue management, category-specific attributes, images, variants, availability | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| SRS | §3.1 In-scope | FR-0009 | Public storefronts and shareable product/store URLs | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| SRS | §3.1 In-scope | FR-0010 | Social engagement: follows, likes, comments, saves, product reviews, store reviews | 04-capabilities/social-engagement-and-reviews.md | Confirmed |
| SRS | §3.1 In-scope | FR-0011 | Short-form product demonstrations and vendor promotional media | 03-interfaces/media-content.md | Confirmed |
| SRS | §3.1 In-scope | FR-0012 | WhatsApp click-to-chat and optional authorized WhatsApp Business integration | 04-capabilities/whatsapp-integration.md | Confirmed |
| SRS | §3.1 In-scope | FR-0013 | Basic inquiry/sales outcome reporting with vendor confirmation | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| SRS | §3.1 In-scope | FR-0014 | Vendor analytics and aggregated platform intelligence for administrators | 04-capabilities/analytics-intelligence.md | Confirmed |
| SRS | §3.1 In-scope | FR-0015 | Vendor education, courses, assessments, training certificates | 04-capabilities/education-certification.md | Confirmed |
| SRS | §3.1 In-scope | FR-0016 | Business identity verification and moderation, separate from training certification | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| SRS | §3.1 In-scope | FR-0017 | Optional AI marketing studio (scripts, captions, posters, voiceovers, AI-presenter videos) | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §3.1 In-scope | FR-0018 | Optional subscription, listing-capacity, promoted placement, premium capability management | 04-capabilities/subscriptions-monetization.md | Confirmed |
| SRS | §3.1 In-scope | FR-0019 | Administration, moderation, support, notifications, audit, platform configuration | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §3.1 In-scope | FR-0020 | Responsive installable PWA for supported mobile and desktop browsers | 03-interfaces/responsive-pwa.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0003 | No service listings of any kind (barbering, electrical, mechanics, photography, repair, consulting, design) | 01-product/product-scope.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0004 | No service booking, appointments, service quotations, schedules, provider dispatch | 01-product/product-scope.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0005 | No buyer-to-vendor product checkout and payment processing | 01-product/product-scope.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0006 | No platform-managed delivery, shipping, fulfillment, courier assignment, returns logistics | 01-product/product-scope.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0007 | No guarantee that WhatsApp click results in conversation, purchase, or sale | 01-product/constraints.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0008 | No accessing private WhatsApp conversations without authorized integration | 01-product/constraints.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0009 | No unauthorized downloading/copying of third-party videos | 01-product/constraints.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0010 | Training certificate ≠ business legal registration or trustworthiness | 01-product/constraints.md | Confirmed |
| SRS | §3.2 Out-of-scope | CON-0011 | No automatic AI-inferred purchase intent as confirmed sale | 01-product/constraints.md | Confirmed |
| SRS | §3.3 Billing boundary | CON-0012 | Vendor-to-platform payments (subscriptions, listing capacity, advertising, AI credits) separate from customer goods payments | 01-product/constraints.md | Confirmed |
| SRS | §3.4 Supported goods | FR-0021 | Physical goods: electronics, phones, clothing, footwear, accessories, groceries, packaged food, furniture, household, personal-care, agricultural | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| SRS | §3.4 Supported goods | FR-0022 | Category configuration extensible without core product model changes | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| SRS | §4.2 Identity model | FR-0023 | One unified user account; not permanently classified as customer or vendor at sign-up | 01-product/stakeholders-roles-permissions.md | Confirmed |
| SRS | §4.2 Identity model | FR-0024 | Registered user may complete vendor onboarding and gain vendor capabilities while retaining customer capabilities | 01-product/stakeholders-roles-permissions.md | Confirmed |
| SRS | §4.2 Identity model | FR-0025 | Vendor may browse, follow, like, comment, save, review as ordinary user (subject to anti-abuse) | 01-product/stakeholders-roles-permissions.md | Confirmed |
| SRS | §4.2 Identity model | FR-0026 | Anonymous visitors may browse public content | 01-product/stakeholders-roles-permissions.md | Confirmed |
| SRS | §4.2 Identity model | FR-0027 | Persistent social actions require authenticated account | 01-product/stakeholders-roles-permissions.md | Confirmed |
| SRS | §4.3 Permission matrix | — | [High-level permission matrix to be detailed] | 01-product/stakeholders-roles-permissions.md | Open |
| SRS | §4.4 RBAC | FR-0028 | Implementation uses permissions, not role-name checks; admin permissions separately assignable, logged, reviewable | 02-domain-design/permissions-model.md | Confirmed |
| SRS | §4.4 RBAC | FR-0029 | Vendor ownership enforced server-side for every store, product, media, analytics, subscription operation | 02-domain-design/permissions-model.md | Confirmed |
| SRS | §5.1 Value-first monetization | BR-0009 | Platform must demonstrate value first; pilot vendors not assumed to have agreed to pay | 01-product/business-rules.md | Confirmed |
| SRS | §5.1 Value-first monetization | BR-0010 | Paid plans introduced only after product value and willingness to pay tested | 01-product/business-rules.md | Confirmed |
| SRS | §5.2 Revenue streams | FR-0030 | Product listing capacity above configurable free allowance | 04-capabilities/subscriptions-monetization.md | Proposed |
| SRS | §5.2 Revenue streams | FR-0031 | Premium storefront customization and vendor tools | 04-capabilities/subscriptions-monetization.md | Proposed |
| SRS | §5.2 Revenue streams | FR-0032 | Featured products, featured stores, clearly labelled sponsored placements | 04-capabilities/subscriptions-monetization.md | Proposed |
| SRS | §5.2 Revenue streams | FR-0033 | Advanced vendor analytics and business insights | 04-capabilities/analytics-intelligence.md | Proposed |
| SRS | §5.2 Revenue streams | FR-0034 | AI marketing generation credits or packages | 04-capabilities/ai-capabilities.md | Proposed |
| SRS | §5.2 Revenue streams | FR-0035 | Optional creator promotional campaigns and campaign management | 04-capabilities/advertising-and-creator-campaigns.md | Proposed |
| SRS | §5.2 Revenue streams | CON-0013 | Illustrative initial listing allowance: up to 10 products on free plan (proposed, configurable, not final) | 04-capabilities/subscriptions-monetization.md | Proposed |
| SRS | §5.3 Business rules | — | [Business rules to be detailed from SRS] | 01-product/business-rules.md | Open |
| SRS | §5.4 Trust and reputation | BR-0011 | Reviews/ratings affect reputation; apply rate limits, duplicate detection, report workflows, moderation, transparent enforcement | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §5.4 Trust and reputation | BR-0012 | WhatsApp contact ≠ proof of purchase; no "verified purchase" label without approved verification method | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §6.1 Assumptions | CON-0014 | First market: Cameroon; pilot cohort ~70-80 vendors | 01-product/constraints.md | Confirmed |
| SRS | §6.1 Assumptions | CON-0015 | Vendors handle customer conversations and transactions outside platform | 01-product/constraints.md | Confirmed |
| SRS | §6.1 Assumptions | CON-0016 | WhatsApp important but not sole contact method | 01-product/constraints.md | Confirmed |
| SRS | §6.1 Assumptions | CON-0017 | First delivery target: responsive web app installable as PWA | 01-product/constraints.md | Confirmed |
| SRS | §6.1 Assumptions | CON-0018 | English initial working language; French and others need explicit confirmation | 01-product/constraints.md | Confirmed |
| SRS | §6.1 Assumptions | CON-0019 | FCFA/XAF default currency; multi-currency support possible in data model | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0020 | Hosting, domain, TLS, DNS, deployment environment | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0021 | Object storage and CDN for images/videos | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0022 | Email/SMS/push notification providers | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0023 | WhatsApp Business Platform/Cloud API (optional) | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0024 | AI model and media-generation providers (optional) | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0025 | Payment provider for vendor-to-platform subscriptions (if monetization enabled) | 01-product/constraints.md | Confirmed |
| SRS | §6.2 Dependencies | CON-0026 | Search, maps/geolocation, analytics services | 01-product/constraints.md | Confirmed |
| SRS | §6.3 Constraints | — | [Constraints to be detailed from SRS] | 01-product/constraints.md | Open |
| SRS | §6.4 Items not fixed | CON-0027 | Prices, subscription periods, free listing limit, payment gateway, hosting, DB topology, concurrency, SLA, languages, verification evidence, retention periods, legal wording — all open; make commercial parameters configurable | 01-product/constraints.md | Open |
| SRS | §7.1 Identity/auth | FR-0036 | [Identity, authentication, user profile requirements] | 01-product/requirements.md | Open |
| SRS | §7.2 Vendor onboarding | FR-0037 | [Vendor onboarding and store management requirements] | 04-capabilities/vendor-onboarding-verification.md | Open |
| SRS | §7.3 Product catalogue | FR-0038 | [Product catalogue and physical-goods data requirements] | 04-capabilities/product-catalogue-and-storefronts.md | Open |
| SRS | §7.4 Search/discovery | FR-0039 | [Search, discovery, storefront experience requirements] | 04-capabilities/discovery-feed-ranking.md | Open |
| SRS | §7.5 Social engagement | FR-0040 | [Social engagement, ratings, reviews requirements] | 04-capabilities/social-engagement-and-reviews.md | Open |
| SRS | §7.6 Promotional media | FR-0041 | [Promotional content and media requirements] | 03-interfaces/media-content.md | Open |
| SRS | §7.7 Contact/WhatsApp | FR-0042 | [Contact, WhatsApp, sales outcome tracking requirements] | 04-capabilities/whatsapp-integration.md | Open |
| SRS | §7.8 AI marketing | FR-0043 | [AI marketing studio requirements] | 04-capabilities/ai-capabilities.md | Open |
| SRS | §7.9 Education/verification | FR-0044 | [Vendor education, certification, business verification requirements] | 04-capabilities/education-certification.md | Open |
| SRS | §7.10 Subscriptions | FR-0045 | [Subscriptions, listing capacity, promotions requirements] | 04-capabilities/subscriptions-monetization.md | Open |
| SRS | §7.11 Notifications | FR-0046 | [Notifications and communication requirements] | 03-interfaces/api.md | Open |
| SRS | §7.12 Admin/moderation | FR-0047 | [Administration, moderation, support requirements] | 05-security-quality/moderation-trust-safety.md | Open |
| SRS | §7.13 Analytics | FR-0048 | [Analytics and platform intelligence requirements] | 04-capabilities/analytics-intelligence.md | Open |
| SRS | §7.14 PWA/accessibility | FR-0049 | [PWA, accessibility, platform experience requirements] | 03-interfaces/responsive-pwa.md | Open |
| SRS | §7.15 Customer support | FR-0050 | [Customer support and platform policy requirements] | 05-security-quality/legal-compliance.md | Open |
| SRS | §8 User stories | US-0001+ | [User stories from SRS §8] | 01-product/user-stories.md | Open |
| SRS | §9 UC-01 | UC-01 | Anonymous product discovery workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-02 | UC-02 | Account creation and social engagement workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-03 | UC-03 | Become a vendor workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-04 | UC-04 | Create main store and sub-stores workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-05 | UC-05 | Publish physical product workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-06 | UC-06 | Contact vendor and record outcome workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-07 | UC-07 | Review and moderation workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-08 | UC-08 | Authorized WhatsApp integration workflow (later) | 02-domain-design/workflows.md | Deferred |
| SRS | §9 UC-09 | UC-09 | AI marketing generation workflow (later) | 02-domain-design/workflows.md | Deferred |
| SRS | §9 UC-10 | UC-10 | Platform moderation workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §9 UC-11 | UC-11 | Platform analytics workflow | 02-domain-design/workflows.md | Confirmed |
| SRS | §10.1 Data platform | DB-0001 | Recommended: PostgreSQL for transactional, JSONB for attributes; object storage for media; CDN for delivery | 02-domain-design/database-schema.md | Proposed |
| SRS | §10.2 DB principles | DB-0002 | Stable UUID identifiers for major entities, FKs for relational integrity | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.2 DB principles | DB-0003 | Normalized relational tables for users, vendors, stores, products, plans, reviews, social, permissions, audit | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.2 DB principles | DB-0004 | Category attribute definitions + validated JSONB for product-specific fields | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.2 DB principles | DB-0005 | Media binaries outside relational DB; metadata and object-storage keys in DB | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.2 DB principles | DB-0006 | Explicit status fields and state-transition rules for products, stores, verification, subscriptions, moderation | 02-domain-design/state-machines.md | Confirmed |
| SRS | §10.2 DB principles | DB-0007 | UTC timestamps for storage; convert to user/store locale for display | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.2 DB principles | DB-0008 | Soft deletion or archival where business/moderation/audit needs require; retention/deletion policies for personal data | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §10.2 DB principles | DB-0009 | Enforce tenant ownership at service/API layer; reinforce with DB constraints and indexes | 02-domain-design/permissions-model.md | Confirmed |
| SRS | §10.2 DB principles | DB-0010 | Keep vendor-to-platform billing separate from goods transactions | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.2 DB principles | DB-0011 | Add indexes based on measured query patterns; no hypothetical scale complexity | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.3 Dynamic attributes | DB-0012 | category_attribute_definitions table controls attribute name, type, required, allowed values, unit, display order, filterability | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.3 Dynamic attributes | DB-0013 | Product service validates product.attributes against definitions; frequently used filters may get expression indexes or search index later | 02-domain-design/database-schema.md | Confirmed |
| SRS | §10.4 Core storage | DB-0014 | [Core storage choices to be detailed] | 02-domain-design/database-schema.md | Open |
| SRS | §10.5 Logical entity inventory | DB-0015 | [Logical entity inventory to be detailed] | 02-domain-design/data-model.md | Open |
| SRS | §11.1 Core relationships | DB-0016 | [Core relationships and cardinalities to be detailed] | 02-domain-design/data-model.md | Open |
| SRS | §11.2 Textual ERD | DB-0017 | USER 0..1 VENDOR_PROFILE 1 MAIN_STORE 1:N SUB_STORE 1:N PRODUCT N:1 PRODUCT_CATEGORY 1:N CATEGORY_ATTR_DEF | 02-domain-design/data-model.md | Confirmed |
| SRS | §11.2 Textual ERD | DB-0018 | PRODUCT 1:N PRODUCT_MEDIA N:1 MEDIA_ASSET; PRODUCT 1:N PRODUCT_VARIANT | 02-domain-design/data-model.md | Confirmed |
| SRS | §11.2 Textual ERD | DB-0019 | USER N:N STORE via STORE_FOLLOW; USER N:N PRODUCT via PRODUCT_LIKE; USER 1:N PRODUCT_REVIEW/STORE_REVIEW | 02-domain-design/data-model.md | Confirmed |
| SRS | §11.2 Textual ERD | DB-0020 | VENDOR_PROFILE 1:N INQUIRY 1:N SALES_OUTCOME_HISTORY; VENDOR_PROFILE 1:N SUBSCRIPTION N:1 PLAN | 02-domain-design/data-model.md | Confirmed |
| SRS | §11.2 Textual ERD | DB-0021 | USER 1:N NOTIFICATION; USER 1:N ENROLLMENT N:1 COURSE | 02-domain-design/data-model.md | Confirmed |
| SRS | §11.2 Textual ERD | DB-0022 | CONTENT/STORE/PRODUCT 1:N REPORT 1:1 or 1:N MODERATION_CASE/MODERATION_ACTION | 02-domain-design/data-model.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0023 | Unique account login identifier; unique normalized store slug/public URL | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0024 | Unique root store per vendor profile | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0025 | Product store must belong to product's vendor; vendor ownership verified on every write | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0026 | Sub-store vendor_id must match root store vendor_id | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0027 | Only published/approved products and public stores returned by public discovery endpoints | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0028 | One active like/follow/save relation per user and target | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0029 | Review uniqueness and edit rules configurable; recommended: one active review per user per target | 02-domain-design/data-integrity.md | Proposed |
| SRS | §11.3 Integrity constraints | DB-0030 | Product price non-negative; currency configured ISO code | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0031 | Attribute JSON must pass selected category definition before publication | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0032 | External integration credentials encrypted at rest and access-restricted | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §11.3 Integrity constraints | DB-0033 | Billing records identify platform product purchased; must not imply customer purchase of vendor goods | 02-domain-design/data-integrity.md | Confirmed |
| SRS | §12.1 API principles | API-0001 | Versioned APIs (/api/v1), consistent error response shapes | 03-interfaces/api.md | Confirmed |
| SRS | §12.1 API principles | API-0002 | Authenticate protected requests, enforce resource ownership server-side | 03-interfaces/api.md | Confirmed |
| SRS | §12.1 API principles | API-0003 | Pagination, filtering, sorting for large lists | 03-interfaces/api.md | Confirmed |
| SRS | §12.1 API principles | API-0004 | Idempotency keys for sensitive repeatable operations (billing, webhooks, generation) | 03-interfaces/api.md | Confirmed |
| SRS | §12.1 API principles | API-0005 | Validate upload metadata; signed time-limited media URLs | 03-interfaces/api.md | Confirmed |
| SRS | §12.1 API principles | API-0006 | Document request/response schemas and auth in OpenAPI spec | 03-interfaces/api.md | Confirmed |
| SRS | §12.1 API principles | API-0007 | Do not expose internal DB models directly as public API contracts | 03-interfaces/api.md | Confirmed |
| SRS | §12.2 API domain groups | API-0008 | [Initial API domain groups to be detailed] | 03-interfaces/api.md | Open |
| SRS | §12.3 External integrations | API-0009 | [External integrations to be detailed] | 03-interfaces/integrations.md | Open |
| SRS | §13.1 Event model | EVT-0001 | Versioned events with defined envelope: event_id, event_name, event_version, occurred_at, actor_user_id/anonymous_session_id, target_type, target_id, vendor_id/store_id, source_surface, properties | 03-interfaces/events.md | Confirmed |
| SRS | §13.2 Initial events | EVT-0002 | [Initial event examples to be detailed] | 03-interfaces/events.md | Open |
| SRS | §13.3 Analytics protections | SEC-0001 | Separate anonymous session IDs from verified user identity where possible | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §13.3 Analytics protections | SEC-0002 | Do not store message contents or sensitive personal details in analytics properties | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §13.3 Analytics protections | SEC-0003 | Aggregate low-volume reports to reduce re-identification risk | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §13.3 Analytics protections | SEC-0004 | Access policies: vendors see only own data + aggregated benchmarks | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §13.3 Analytics protections | SEC-0005 | Document metric definitions so dashboards don't mislead | 04-capabilities/analytics-intelligence.md | Confirmed |
| SRS | §13.3 Analytics protections | SEC-0006 | Keep raw events for defined retention period; retain only aggregated data afterward | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §14 NFRs | NFR-0001+ | [Non-functional requirements from SRS §14] | 01-product/non-functional-requirements.md | Open |
| SRS | §15.1 Security controls | SEC-0007 | Centralized auth with role/permission checks on every protected action | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0008 | Admin MFA, least-privilege, periodic permission review | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0009 | Encryption in transit and at rest for sensitive info and integration credentials | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0010 | Secure password hashing or reputable IdP; account recovery protections | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0011 | Input validation, output encoding, CSRF protection, secure cookies, web vuln protection | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0012 | Rate limits, abuse detection, upload scanning, secure media delivery | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0013 | Webhook signature validation, replay protection, idempotent integration processing | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0014 | Backup protection, restore tests, secrets rotation, incident response | 06-operations/backup-recovery.md | Confirmed |
| SRS | §15.1 Security controls | SEC-0015 | Append-only audit records for sensitive admin and business actions | 05-security-quality/audit-and-observability.md | Confirmed |
| SRS | §15.2 Privacy design | SEC-0016 | Define why each data element collected, who can see it, retention, user rights exercise | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.2 Privacy design | SEC-0017 | Product analytics prefer event counts and aggregated trends over message bodies/unnecessary personal info | 05-security-quality/security-privacy.md | Confirmed |
| SRS | §15.2 Privacy design | SEC-0018 | Exact retention schedules and legal wording require qualified legal review | 05-security-quality/security-privacy.md | Open |
| SRS | §15.3 Trust/verification | BR-0013 | "Verified Business" and "Certified Vendor" are separate statuses | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §15.3 Trust/verification | BR-0014 | Verified Business based on distinct business/identity verification process | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §15.3 Trust/verification | BR-0015 | Certified Vendor indicates successful completion of education course/assessment | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §15.3 Trust/verification | BR-0016 | Neither status guarantees product quality, solvency, fulfilment without separate assurance program | 05-security-quality/moderation-trust-safety.md | Confirmed |
| SRS | §15.4 Platform transaction disclaimer | BR-0017 | Public pages and terms must communicate: customers contact vendors directly, negotiate/transact outside platform | 05-security-quality/legal-compliance.md | Confirmed |
| SRS | §15.4 Platform transaction disclaimer | BR-0018 | Platform does not process buyer checkout or manage delivery in initial scope | 05-security-quality/legal-compliance.md | Confirmed |
| SRS | §15.4 Platform transaction disclaimer | BR-0019 | Report mechanism, fraud response, moderation, clear support boundaries still required | 05-security-quality/legal-compliance.md | Confirmed |
| SRS | §15.5 AI governance | SEC-0019 | Require rights to use uploaded images, voices, likenesses, branded assets | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §15.5 AI governance | SEC-0020 | Prevent misleading impersonation; clearly label synthetic presenter media | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §15.5 AI governance | SEC-0021 | Require vendor review before AI-generated promotional content published | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §15.5 AI governance | SEC-0022 | Keep AI outputs advisory for customer intent/sales outcome interpretation | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §15.5 AI governance | SEC-0023 | Monitor cost, failure rate, provider changes, output quality | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §15.5 AI governance | SEC-0024 | Provide mechanism to report harmful/misleading generated content | 04-capabilities/ai-capabilities.md | Confirmed |
| SRS | §16.1 Architecture direction | ADR-0001 | Modular monolith or small number of independently deployable services for first release; microservices evolution path | 02-domain-design/architecture.md | Proposed |
| SRS | §16.2 Logical modules | ADR-0002 | [Suggested logical modules to be detailed] | 02-domain-design/architecture.md | Open |
| SRS | §16.3 Deployment evolution | ADR-0003 | [Deployment evolution to be detailed] | 02-domain-design/architecture.md | Open |
| SRS | §16.4 Microservice rules | ADR-0004 | Extracted service owns its data, exposes via APIs/events; other services must not directly modify its tables | 02-domain-design/architecture.md | Confirmed |
| SRS | §16.4 Microservice rules | ADR-0005 | Cross-service workflows use explicit APIs, events, compensating actions | 02-domain-design/architecture.md | Confirmed |
| SRS | §16.4 Microservice rules | ADR-0006 | Use transactional outbox or equivalent for reliable event publication | 02-domain-design/architecture.md | Confirmed |
| SRS | §16.4 Microservice rules | ADR-0007 | Apply tracing/correlation IDs across sync/async workflows | 02-domain-design/architecture.md | Confirmed |
| SRS | §16.4 Microservice rules | ADR-0008 | Do not introduce Kubernetes until team can operate deployments, networking, secrets, observability, backup, incident response | 02-domain-design/architecture.md | Confirmed |
| SRS | §16.5 Media/AI workload | ADR-0009 | Media processing and AI generation are async workloads via job queue; report progress, enforce quotas, retry safely | 02-domain-design/architecture.md | Confirmed |
| SRS | §16.5 Media/AI workload | ADR-0010 | Core browsing/catalogue APIs must not block while video/AI asset generated | 02-domain-design/architecture.md | Confirmed |
| SRS | §17.1 Test levels | — | [Test levels to be detailed] | 05-security-quality/testing.md | Open |
| SRS | §17.2 Pilot acceptance gates | AC-0001 | Pilot vendors can register and complete onboarding using one account | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0002 | Each vendor can create one main store and at least one optional sub-store | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0003 | Vendors can create, edit, publish, archive physical product listings using category-specific attributes | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0004 | Anonymous visitors can browse, search, open product/store pages | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0005 | Authenticated users can perform agreed persistent social actions | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0006 | Contact clicks tracked and clearly distinguished from inquiries and confirmed sales | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0007 | Administration can review reports and moderate prohibited listings/content | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0008 | Core flows work on agreed phone/desktop browsers; app installable where supported | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0009 | Backup/restore, monitoring, error handling, incident contact processes in place | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.2 Pilot acceptance gates | AC-0010 | Pilot feedback collected and prioritized into versioned change backlog | 01-product/acceptance-criteria.md | Confirmed |
| SRS | §17.3 Definition of done | — | Requirements+AC met; auth, validation, logging, error states implemented; automated tests pass; text reviewed; operational impacts documented; PO accepts in target env | 05-security-quality/testing.md | Confirmed |
| SRS | §18 Roadmap | — | [Release roadmap and prioritization to be detailed] | 01-product/roadmap-and-releases.md | Open |
| SRS | §18.1 MVP exclusions | CON-0030 | AI presenter videos, creator campaigns, advanced training/certification, advanced subscription billing, authorized WhatsApp ingestion, sophisticated predictive analytics deferred from MVP | 01-product/roadmap-and-releases.md | Deferred |
| SRS | §19 Risks | — | [Risks and mitigations to be detailed] | 01-product/roadmap-and-releases.md | Open |
| SRS | §20 Open decisions | — | [Open decisions to be detailed] | 07-decisions/open-decisions.md | Open |
| SRS | §20.1 Confirmed decisions | — | [Confirmed product decisions to be detailed] | 07-decisions/open-decisions.md | Confirmed |
| SRS | App A Glossary | — | [Glossary terms captured in docs/00-governance/glossary.md] | 00-governance/glossary.md | Confirmed |
| SRS | App B Traceability | — | This traceability matrix implements Appendix B guidance | 00-governance/traceability.md | Confirmed |
| SRS | App C Cautions | CON-0031 | Do not build buyer checkout, order fulfillment, service booking without explicit scope change | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0032 | Do not split vendor and customer identities into separate accounts | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0033 | Do not treat WhatsApp clicks as confirmed inquiries or sales | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0034 | Do not access personal WhatsApp chats through unsupported means | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0035 | Do not mix training certificate status with business verification | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0036 | Do not store media binaries in relational database | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0037 | Do not create fixed product table column for every category specification | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0038 | Do not commit to microservices/Kubernetes before operational and scaling needs justify | 01-product/constraints.md | Confirmed |
| SRS | App C Cautions | CON-0039 | Do not hardcode plan prices, product limits, AI credits that should be configurable | 01-product/constraints.md | Confirmed |
| MP | §2.1 Product scope | — | African local-goods discovery, showcase and commerce ecosystem | 01-product/platform-overview.md | Confirmed |
| MP | §2.1 Product scope | — | Supports businesses/individuals publishing, showcasing, demonstrating, promoting physical goods | 01-product/platform-overview.md | Confirmed |
| MP | §2.1 Product scope | CON-0040 | Platform does not support service listings | 01-product/product-scope.md | Confirmed |
| MP | §2.1 Product scope | CON-0041 | Excluded services: barbering, photography, mechanics, electrical installation, graphic design | 01-product/product-scope.md | Confirmed |
| MP | §2.1 Product scope | CON-0042 | No service-booking, appointment management, service quotation requirements | 01/product/product-scope.md | Confirmed |
| MP | §2.2 Account/identity | FR-0051 | One unified user identity | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.2 Account/identity | FR-0052 | Users not required to select customer/vendor at registration | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.2 Account/identity | FR-0053 | Anonymous visitors may browse public content | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.2 Account/identity | FR-0054 | Authentication required for persistent interactions (follows, likes, comments, reviews, saved products) | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.2 Account/identity | FR-0055 | Existing users can become vendors through vendor onboarding | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.2 Account/identity | FR-0056 | Vendor can continue using platform as ordinary user | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.2 Account/identity | FR-0057 | Vendor functionality is additional capability, not separate identity system | 01-product/stakeholders-roles-permissions.md | Confirmed |
| MP | §2.3 Store structure | FR-0058 | Each vendor has one main store | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.3 Store structure | FR-0059 | Vendor may organize business through multiple sub-stores/departments | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.3 Store structure | FR-0060 | Main store represents overall business identity | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.3 Store structure | FR-0061 | Sub-stores organize different product categories or business departments | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.3 Store structure | FR-0062 | Public vendor profiles serve as storefronts | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.3 Store structure | FR-0063 | Private vendor dashboards manage the business | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.4 Commerce model | FR-0064 | Primarily product discovery, showcase, vendor-customer connection platform | 01-product/platform-overview.md | Confirmed |
| MP | §2.4 Commerce model | FR-0065 | Customers discover products and contact vendors directly, primarily through WhatsApp | 01-product/platform-overview.md | Confirmed |
| MP | §2.4 Commerce model | CON-0043 | Actual buyer-to-vendor transaction happens outside platform | 01-product/constraints.md | Confirmed |
| MP | §2.4 Commerce model | CON-0044 | No buyer-facing: shopping cart, checkout, platform-managed orders, payment processing, delivery management, fulfillment | 01-product/product-scope.md | Confirmed |
| MP | §2.4 Commerce model | CON-0045 | Platform subscriptions/payments for optional services separate from customer purchases | 01-product/constraints.md | Confirmed |
| MP | §2.4 Commerce model | CON-0046 | WhatsApp contact click does not prove inquiry or sale occurred | 01-product/constraints.md | Confirmed |
| MP | §2.5 WhatsApp integration | CON-0047 | WhatsApp integration is optional | 01-product/constraints.md | Confirmed |
| MP | §2.5 WhatsApp integration | CON-0048 | Normal click-to-chat link does not give platform access to private conversations | 01-product/constraints.md | Confirmed |
| MP | §2.5 WhatsApp integration | CON-0049 | Access to conversation data requires authorized WhatsApp Business integration | 04-capabilities/whatsapp-integration.md | Confirmed |
| MP | §2.5 WhatsApp integration | CON-0050 | AI must not claim sale happened without sufficient evidence and vendor confirmation | 04-capabilities/ai-capabilities.md | Confirmed |
| MP | §2.5 WhatsApp integration | FR-0066 | Support manual sales reporting followed by optional authorized integration | 04-capabilities/whatsapp-integration.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0067 | For You and Following discovery feeds | 04-capabilities/discovery-feed-ranking.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0068 | Product photographs and demonstration videos | 03-interfaces/media-content.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0069 | Likes, comments, reviews, follows, saved products | 04-capabilities/social-engagement-and-reviews.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0070 | Store and product discovery | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0071 | Product search and category exploration | 04-capabilities/discovery-feed-ranking.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0072 | Trending and recommended products | 04-capabilities/discovery-feed-ranking.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0073 | Vendor promotional content | 03-interfaces/media-content.md | Confirmed |
| MP | §2.6 Social/discovery | CON-0051 | Mobile interface must be social-first, TikTok-inspired discovery | 03-interfaces/ux-ui.md | Confirmed |
| MP | §2.6 Social/discovery | CON-0052 | Desktop interface must use structured commerce and catalogue experience | 03-interfaces/ux-ui.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0074 | Both experiences share same underlying identity, product, store, business rules, backend | 02-domain-design/architecture.md | Confirmed |
| MP | §2.6 Social/discovery | FR-0075 | Responsive, installable PWA | 03-interfaces/responsive-pwa.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0076 | Vendor onboarding | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0077 | Product catalogue management | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0078 | Dynamic category-specific product attributes | 04-capabilities/product-catalogue-and-storefronts.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0079 | Vendor analytics | 04-capabilities/analytics-intelligence.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0080 | Store and product reviews | 04-capabilities/social-engagement-and-reviews.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0081 | Business verification | 04-capabilities/vendor-onboarding-verification.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0082 | Vendor education and training | 04-capabilities/education-certification.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0083 | Vendor training certificates | 04-capabilities/education-certification.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0084 | AI-generated promotional content | 04-capabilities/ai-capabilities.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0085 | AI marketing videos with virtual human presenters | 04-capabilities/ai-capabilities.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0086 | AI-generated scripts, captions, other marketing materials | 04-capabilities/ai-capabilities.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0087 | Optional authorized WhatsApp intelligence | 04-capabilities/whatsapp-integration.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | FR-0088 | Administrative analytics and platform intelligence | 04-capabilities/analytics-intelligence.md | Confirmed |
| MP | §2.7 Vendor/AI capabilities | CON-0053 | Business verification and training certification are different concepts; never present as equivalent | 01-product/constraints.md | Confirmed |
| MP | §2.8 Monetization | BR-0018 | Commercial approach is value-first | 01-product/business-rules.md | Confirmed |
| MP | §2.8 Monetization | BR-0019 | Vendors participate in initial pilot without compulsory immediate payment | 01-product/business-rules.md | Confirmed |
| MP | §2.8 Monetization | FR-0089 | Potential monetization: product listing capacity, subscriptions, premium features, advertising, AI generation, advanced analytics | 04-capabilities/subscriptions-monetization.md | Proposed |
| MP | §2.8 Monetization | CON-0054 | Do not assume pricing, payment intervals, compulsory charges unless explicitly approved | 01-product/constraints.md | Confirmed |
| MP | §2.9 Architecture | ADR-0011 | Support progressive architectural growth | 02-domain-design/architecture.md | Confirmed |
| MP | §2.9 Architecture | ADR-0012 | Use modular architecture and clear domain boundaries | 02-domain-design/architecture.md | Confirmed |
| MP | §2.9 Architecture | ADR-0013 | Docker part of development and deployment strategy | 06-operations/deployment-ci-cd.md | Confirmed |
| MP | §2.9 Architecture | CON-0055 | Microservices and Kubernetes are future options, not reason for unnecessary infrastructure complexity | 02-domain-design/architecture.md | Confirmed |
| MP | §2.9 Architecture | CON-0056 | No premature infrastructure decisions conflicting with practical scale and budget | 02-domain-design/architecture.md | Confirmed |
| MP | §3.1 Preserve all source | — | Every functional/non-functional requirement, user story, AC, business rule, constraint, assumption, approved feature, example, workflow, entity/relationship, DB decision, integration, security requirement, operational requirement, unresolved question, exception/edge case preserved | This matrix | Confirmed |
| MP | §3.2 Traceability | — | Traceability system with stable IDs (FR, NFR, BR, CON, US, AC, API, EVT, DB, SEC, OPS, ADR) | This matrix | Confirmed |
| MP | §3.2 Traceability | — | Traceability matrix with Source, Section, Requirement ID, Destination, Status | This matrix | Confirmed |
| MP | §3.2 Traceability | — | Explicit status for unfinalized info: Confirmed, Proposed, Open, Deferred, Rejected, Out of scope, Superseded | This matrix | Confirmed |
| MP | §3.3 Avoid info loss | — | Preserve meaning, unique details, rationale, technical examples, relationships, source references; add cross-references; canonical location per requirement | All docs | Confirmed |
| MP | §4 Contradiction detection | — | Check for contradictions across all areas listed in MP §4 | 07-decisions/open-decisions.md | In progress |
| MP | §5 Technical consistency | — | Consistency across requirements/stories, architecture/domain, data model/DB, APIs/events, security/permissions, workflows/state machines, UI | All docs | In progress |
| MP | §6 NFR quality | — | Address performance, scalability, availability, security, privacy, accessibility, responsive, browser compat, PWA, offline, media, DB performance, backup/recovery, maintainability, testability, monitoring, auditability, deployment reliability, data retention | 01-product/non-functional-requirements.md | In progress |
| MP | §7 Dynamic maintenance | — | Re-scan, discover, detect changes, re-read, identify new/changed reqs, compare IDs, update cross-refs, identify contradictions, update inventory, update traceability, update index, verify consistency | This process | In progress |


### UI enhancement brief (2026-12-26)

Source: `UI_ENHANCEMENT.md`, the product-owner UI brief kept at the repository root. It is not committed, so the section references below point to its numbered items. The product owner's answers D1–D5 (2026-12-26) are recorded as DEC-0024, DEC-0026, DEC-0027 and DEC-0030; D5 is a configuration fact.

| Source Document | Source Section / Reference | Requirement ID | Requirement Summary | Destination Document | Status |
|-----------------|---------------------------|----------------|---------------------|---------------------|--------|
| UI brief | §1 Vendor studio | FR-0164 | Store ownership is known app-wide: a shared vendor context (vendor, stores, active store, totals) drives the shell, Create menu, composers and Studio; onboarding and store edits refresh it | frontend/src/app/VendorProvider.tsx, vendor-context.ts | Confirmed |
| UI brief | §1 Vendor studio | FR-0163 | Professional Vendor Studio: sidebar workspace with overview KPIs, launch checklist, products table, posts manager, stores, store branding (logo/cover) and product editor | frontend/src/features/vendor/* (StudioLayout, StudioOverviewPage, ProductsPage, ProductFormPage, StudioPostsPage, StudioStoresPage, StoreManagePage) | Confirmed |
| UI brief | §1 Vendor studio | DEC-0028 | Studio always renders in the deep-black palette regardless of the app theme | 00-governance/decision-log.md#DEC-0028 | Superseded by DEC-0031 |
| PO feedback 2026-12-26 | Studio appearance sync | DEC-0031 | Studio follows the user's appearance theme (no fixed palette) | 00-governance/decision-log.md#DEC-0031; features/vendor/StudioLayout.tsx | Confirmed |
| UI brief | §1 Vendor studio | FR-0162 | Product image upload in Add product (signed upload; approved photos are linked on create; pending ones are explained) | frontend/src/features/vendor/ProductFormPage.tsx, social/use-media-uploads.ts | Confirmed |
| UI brief | §1 Vendor studio; D2 | NFR-0061 | Visual system: deep black, grey and white text, black pill buttons with grey borders; purple only for the primary action; Geist type scale | 00-governance/decision-log.md#DEC-0026; frontend/src/styles/app.css | Confirmed |
| UI brief | §1 Vendor studio; overall; D3 | NFR-0062 | Responsive mobile, tablet and desktop layouts with element repositioning; no overlapping or squeezed elements | 00-governance/decision-log.md#DEC-0027; frontend/src/app/AppShell.tsx; styles/app.css | Confirmed |
| UI brief | §2 Create button; D1 | FR-0150 | Create menu actions (Add product, Share a photo, Post a status) open dedicated full-screen screens; vendor-only, with non-vendors routed to onboarding | frontend/src/app/AppShell.tsx; features/social/ComposerPages.tsx; DEC-0024 | Confirmed |
| UI brief | §2 Create button; D4 | FR-0151 | Share a photo: photo/video + caption published as a store post to vendor-selected placements (reels by default, community, status) | features/social/ComposerPages.tsx (PostComposerPage); DEC-0030 | Confirmed |
| UI brief | §2 Create button | FR-0152 | Post a status: WhatsApp-like composer (text on colour, or media) and full-screen viewer with progress, pause, next store, owner view counts and delete; statuses expire | features/social/ComposerPages.tsx (StatusComposerPage), StatusViewerPage.tsx | Confirmed |
| UI brief | §2 Create button | FR-0153 | Profile icon menu offers View profile and View status | frontend/src/app/AppShell.tsx | Confirmed |
| UI brief | §3 Notifications | FR-0156 | Separate Notifications page (bell): store posts and products, likes, comments, reviews, follows, vendor/store approval; filters, day groups, mark read | features/discovery/NotificationsPage.tsx; backend notifications (platform/notifications.ts) | Confirmed |
| UI brief | §3 Notifications | FR-0169 | "Related products" notifications | — | Deferred (needs the discovery engine) |
| UI brief | §3 Updates | FR-0154 | Updates shows statuses of followed stores with an add-status placeholder, and a Community section with daily new products (grouped by day) and posts from followed stores | features/discovery/UpdatesPage.tsx | Confirmed |
| UI brief | §3 Updates; D1 | — | Chats tab on Updates | — | Rejected (DEC-0024: business-only, no chat) |
| UI brief | §3 Pagination | FR-0157 | Paginated lists everywhere: infinite scroll with an accessible Load more fallback (feeds, grids, notifications, comments, followed stores, saved) | frontend/src/app/use-infinite-feed.ts, app/infinite.tsx | Confirmed |
| UI brief | §4 Profile | FR-0155 | People follow and like stores, never people; totals roll up to the owning vendor | 00-governance/decision-log.md#DEC-0029; features/social/SocialSections.tsx | Confirmed |
| UI brief | §4 Profile | FR-0165 | WhatsApp-style profile with profile-photo upload | features/auth/AccountPage.tsx | Confirmed |
| UI brief | §4 Profile | FR-0166 | Theme selection: midnight (current), light, graphite, ocean and rose | features/auth/AccountPage.tsx; app/theme.ts; index.css [data-theme] | Confirmed |
| UI brief | §4 Profile | FR-0167 | Security (change password, active sessions, revoke), notification preferences, accessibility (text size, reduced motion, video autoplay), privacy, help, sign out, deactivate or delete account | features/auth/AccountPage.tsx | Confirmed |
| UI brief | §4 Profile | NFR-0063 | WCAG-oriented UI: visible focus, labelled controls, ARIA tabs and live regions, 44 px targets, reduced-motion support, text scaling | frontend/src/styles/app.css; components | Confirmed (no formal WCAG audit performed) |
| UI brief | §5 Home | FR-0158 | Home sections within scope: spotlight, trending, from stores you follow, reels, popular stores, recently viewed, categories, new arrivals, seller invite; no references to Cameroon | features/discovery/HomePage.tsx; DEC-0025 (ranking) | Confirmed (ranking weights Proposed) |
| UI brief | §5 Home | FR-0159 | Reels: full-screen TikTok/YouTube-style vertical feed without a reel counter bar; autoplay respects preferences | features/discovery/ReelsPage.tsx | Confirmed |
| UI brief | §5 Home | — | Reels ordered by user personality (discovery engine) | — | Deferred (brief: "yet to build") |
| UI brief | §5 Home | FR-0160 | Google-Shopping-style product cards: square image, two-line title, bold price, store line, availability, compact like/comment actions | features/discovery/ProductCard.tsx | Confirmed |
| UI brief | §6 Explore | FR-0161 | Explore: Products/Stores tabs, search, sort (newest, popular, price), filter sidebar or sheet, active-filter chips, URL-synced state, trending rail | features/discovery/ExplorePage.tsx | Confirmed |
| UI brief | Other screens | FR-0168 | Underlying screens refreshed on the shared design: product detail, storefront (Products/Posts/Reviews tabs), category, search, saved (product cards), auth, vendor onboarding, not found | features/catalogue/*, features/discovery/SearchPage.tsx, SavedPage.tsx, features/auth/AuthPages.tsx, features/vendor/VendorPages.tsx | Confirmed |
| UI brief | Other screens | CON-0059 | No delivery or fulfilment wording: product detail shows "Availability & pickup"; buyers contact the store on WhatsApp | features/catalogue/ProductPage.tsx; DEC-0002 | Confirmed |
| UI brief | Auth screens | — | "Continue with Google" sign-in (non-functional placeholder removed) | 07-decisions/open-decisions.md#ODP-0011 | Open |
| UI brief | D5 | — | Cloudinary credentials configured for real uploads in development; uploads stay pending until moderated | 06-operations/configuration.md; 07-decisions/open-decisions.md#ODP-0012 | Confirmed (moderation mode Open) |

### UI adjustments after review (2026-12-26)

Source: product-owner review feedback in the working session on 2026-12-26 (not a separate document). Each item refines a row above.

| Source Document | Source Section / Reference | Requirement ID | Requirement Summary | Destination Document | Status |
|-----------------|---------------------------|----------------|---------------------|---------------------|--------|
| PO feedback 2026-12-26 | Mobile view | NFR-0064 | Phone density: elements must not stand out too much, especially on product detail. Below 768 px, buttons, headings, prices, thumbnails, social actions, store card and upload areas are reduced | frontend/src/styles/app.css (phone density block); refines NFR-0062 | Confirmed |
| PO feedback 2026-12-26 | Off-design screens | NFR-0065 | Screens that differed from the new design are aligned: empty states, toasts, cards, modal and drawer titles, the duplicate Create product button on the product editor, oversized dropzones | components/Feedback.tsx; features/vendor/ProductFormPage.tsx; styles/app.css; refines FR-0168 | Confirmed |
| PO feedback 2026-12-26 | Studio appearance sync | FR-0166 | Theme selection applies to Vendor Studio too | DEC-0031 | Confirmed |
| PO feedback 2026-12-26 | Desktop 1; second review | FR-0170 | Reviews and comments open in a right-hand slide-in panel on tablet and desktop, full height, with smooth open and close; a bottom sheet on phones. Width 20% of the viewport (second review; was 30%), never narrower than 320 px. The list shows on top and the input is pinned to the bottom | components/Modal.tsx (Drawer side="responsive"); features/social/CommentThread.tsx; features/social/SocialSections.tsx; features/social/PostCard.tsx; styles/app.css | Confirmed (320 px floor Proposed) |
| PO feedback 2026-12-26 | Desktop 2 | NFR-0066 | Main-area content is centred on desktop, including the top bar search, notifications, updates, storefront and Vendor Studio | styles/app.css (shell-top, studio-main, centring rules); refines NFR-0062 | Confirmed |
| PO feedback 2026-12-26 | Studio greeting | FR-0171 | The studio greets the signed-in owner by name (from the account), not by business name, and the business name and description can be edited in Studio → Stores → Business profile | features/vendor/StudioOverviewPage.tsx; features/vendor/BusinessProfileCard.tsx; api.ts updateVendorProfile (PATCH /vendor/me); refines FR-0164 | Confirmed |
| PO feedback 2026-12-26 (second review) | Store page mobile | NFR-0067 | Store page on phones is not cramped: the legacy page padding no longer stacks on the shell padding; sort and availability filters share one row; Follow, WhatsApp and Share share one row; store cards use a 10 px radius | features/catalogue/StorePage.tsx; styles/app.css (store-page, store-filters, store-hero, scard); refines NFR-0064 | Confirmed |
| PO feedback 2026-12-26 (second review) | Comment replies | FR-0172 | Users reply to other users' comments on products and posts. Threads are one level deep (a reply to a reply joins the same thread, with an @mention); replies show under "View N replies"; authors are notified; deleting a comment removes its replies | backend db/migrations/0018_comment_replies; modules/social (GET/POST /comments/:id/replies); modules/posts (top-level listing); 03-interfaces/api.md; frontend features/social/CommentThread.tsx | Confirmed (one-level depth Proposed) |
| PO feedback 2026-12-26 (third review); SRS AC-0011, AC-0014 | Guest access | FR-0173 | Accounts are optional. The app opens on Home with no redirect to sign-in. Guests see a Sign in button where the profile avatar sits, a Sign in tab in the bottom bar, and a sign-in prompt instead of the member-only sidebar items (Notifications, Saved, Profile, Vendor studio). Sign in and sign up offer "Continue as guest", which returns to the public page the guest came from (else Home). Member-only actions still lead to sign-in | frontend/src/app/AppShell.tsx; features/auth/AuthPages.tsx; refines FR-0005, FR-0027 | Confirmed |
| PO feedback 2026-12-26 (third review) | Auth screen desktop | NFR-0068 | On desktop the auth form has no card border or background and sits centred on the page | frontend/src/styles/app.css (auth block) | Confirmed |
| PO feedback 2026-12-26 (fourth review) | Store reviews | FR-0170 | The storefront's reviews use the same review panel as product pages (side panel on desktop, bottom sheet on phones), opened from the Reviews entry in the store tab row or the Rating figure; `?reviews=open` and the legacy `?tab=reviews` open it directly. The inline Reviews tab panel is removed | frontend/src/features/catalogue/StorePage.tsx; features/social/SocialSections.tsx (ReviewsSection open/onOpenChange) | Confirmed |
| PO feedback 2026-12-26 (fifth review) | Display size | NFR-0069 | The platform displays by default at the size of the browser's 90% zoom: `zoom: 0.9` on the root at ≥ 768 px, with viewport-unit sizes compensated so full-height and full-width layouts still fill the screen. Phones stay at 100% | 00-governance/decision-log.md#DEC-0032; frontend/src/index.css; styles/app.css; components/components.css | Confirmed (phone exclusion Proposed) |
| PO request 2026-12-26 (sixth review) | Unique products | FR-0174 | Duplicated products are removed and product names are unique per store (case-insensitive, surrounding spaces ignored): create and rename return `409 DUPLICATE_PRODUCT`; migration 0019 soft-deletes in-store duplicates and adds `products_store_name_unique`. Generated slugs fall back to a random suffix and no longer fail with `SLUG_EXHAUSTED` | 00-governance/decision-log.md#DEC-0033; backend db/migrations/0019_unique_product_names; modules/catalogue (controller, repository, README); 03-interfaces/api.md; test/catalogue.test.mjs | Confirmed (per-store scope Proposed) |
| PO request 2026-12-26 (sixth review) | Failing tests | NFR-0070 | Backend tests run against their own `<name>_test` database, recreated and migrated by `test/support/prepare-database.mjs` before each `npm test` (`TEST_DATABASE_URL` overrides), so fixtures never accumulate in development data | 00-governance/decision-log.md#DEC-0033; backend/test/support/; backend/package.json; README.md | Proposed |
| PO request 2026-12-26 (sixth review) | Mock products with images | NFR-0071 | Development and demo environments can load 100 published products with 1–3 images each in six invented demo stores (`npm run db:seed-demo`), from the DummyJSON mock catalogue, linked as `mock` media; rerunning adds nothing | 00-governance/decision-log.md#DEC-0033; backend/src/platform/database/seeds/seed-demo-catalogue.ts | Proposed (image source substitutes the requested e-commerce stores) |
| PO request 2026-12-26 (seventh review) | Store approval | FR-0175 | A vendor account is `active` as soon as onboarding completes; every new store (main or sub-store) starts `pending` and is not public until a super admin approves it. Owner and super admins are notified. `VENDOR_AUTO_ACTIVATE` removed | 00-governance/decision-log.md#DEC-0034; 03-interfaces/api.md §4.2; 04-capabilities/vendor-onboarding-verification.md; backend/src/modules/vendor/README.md; migration 0020 | Confirmed |
| PO request 2026-12-26 (seventh review) | Vendor store controls | FR-0176 | Vendors cannot activate, suspend or close a store (`403 STORE_STATUS_ADMIN_ONLY`). On an approved (`active`) store they can only publish it (shown to the public) or set it to draft (hidden) through `visibility`; a store is public only when `active` and `published`, applied to every public read. Publishing products or posts needs an active store. Visibility defaulting to `published` on approval is **Proposed** | 00-governance/decision-log.md#DEC-0034; 03-interfaces/api.md §4.2; frontend/src/features/vendor/StoreStateSection.tsx | Confirmed (default Proposed) |
| PO request 2026-12-26 (seventh review) | Admin store management | FR-0177 | Super-admin-only (`admin.stores_manage`) `GET /admin/stores` (all stores, filters, paging), `GET /admin/stores/{id}` and `PATCH /admin/stores/{id}` to approve, suspend for a given duration, close down (never delete) or reopen a store; changes are audited and the owner notified; documented in Swagger. 365-day suspension cap and the 60-second expiry job are **Proposed**; no admin web screen yet (Swagger only) | 00-governance/decision-log.md#DEC-0034; 03-interfaces/api.md §4.2; backend/src/platform/http/openapi.ts | Confirmed (cap, job Proposed) |
| PO request 2026-12-26 (seventh review) | Store deletion | FR-0178 | The owner can delete their store from Store settings: a dialog lists the consequences (storefront link stops working, products deleted, posts/reels/statuses gone, followers/reviews/likes lost, contact buttons stop, name and link freed) and requires copying and pasting the store name; the API checks `confirm_name`. Products are removed with the store (**Proposed**); stores with live sub-stores cannot be deleted. Two-factor confirmation is **Open** | 00-governance/decision-log.md#DEC-0034; 03-interfaces/api.md §4.2 | Confirmed (cascade Proposed, 2FA Open) |
| PO request 2026-12-26 (seventh review) | Store data fix | — | The store "UI/UX combi" (`ui-ux-combi`), closed by its vendor while vendors could still close stores, was reopened (`active`, `published`) with an audit record | 00-governance/decision-log.md#DEC-0034 | Confirmed |
| PO request 2026-12-26 (seventh review) | Status theme | NFR-0072 | The status viewer follows the selected app theme (backdrop, frame, top bar, progress bar, controls, footer); text statuses keep their chosen colour background with white text | frontend/src/styles/app.css (Status viewer); 00-governance/decision-log.md#DEC-0034 | Confirmed |
| PO request 2026-12-26 (seventh review) | Reels readability | NFR-0073 | In light themes the Reels screen keeps its icons and text visible: the screen, top bar, round buttons, title and desktop action rail use theme colours, while captions over the video keep white text on a dark shade | frontend/src/styles/app.css (Reels); 00-governance/decision-log.md#DEC-0034 | Confirmed |
| PO request 2026-12-26 (eighth review) | Owner controls | FR-0179 | Controls an owner never uses on their own store are removed, not disabled: Follow and Write a review (requested), plus Chat on WhatsApp, Save and Report on their own store, products and reels (**Proposed** extension). The owner sees Manage store / Insights / Edit product instead. The API refuses following one's own store (`403 FOLLOW_NOT_ALLOWED`); self-reviews were already refused (BR-0017) | 00-governance/decision-log.md#DEC-0035; 03-interfaces/api.md §4.5; 02-domain-design/data-integrity.md §3.6; frontend/src/app/ownership.ts | Confirmed (extension Proposed) |
| PO request 2026-12-26 (eighth review) | Studio analytics | FR-0180 | The Studio overview shows the vendor's store performance: stat tiles with period-over-period change and sparklines, reach over time, views → WhatsApp chats → inquiries → confirmed sales funnel, engagement mix, follower growth, ratings distribution, catalogue health against the documented targets, top products; store and 7/30/90-day filters; a table view for every chart. Backed by `GET /vendor/analytics/insights` (tenant-scoped). UTC days and the 180-day cap are **Proposed** | 00-governance/decision-log.md#DEC-0035; 03-interfaces/api.md §4.12; backend/src/modules/analytics/README.md; 04-capabilities/analytics-intelligence.md §3.3 | Confirmed (details Proposed) |
| PO request 2026-12-26 (eighth review) | Follower sources | FR-0181 | The followers section shows real totals, new and lost followers and growth over time, plus a "How people found you" card (WhatsApp link, browsing SiMBBiZ, shared store link, other) that shows **sample data**, labelled on the card, shares only. Real source tracking is **Deferred** (`GET /vendor/analytics/traffic`, planned) | 00-governance/decision-log.md#DEC-0035; 03-interfaces/api.md §4.12 | Confirmed (mock); tracking Deferred |
| PO request 2026-12-26 (eighth review) | Theme | NFR-0074 | A bright theme "Fox Bright" based on GrantFox's bright-mode palette (cream `#f2f0e4`, black text, orange accents), applied before first paint like the other themes; button orange deepened to `#d83a00` for AA contrast. The label and the deepened orange are **Proposed** | 00-governance/decision-log.md#DEC-0035; frontend/src/index.css | Confirmed (naming Proposed) |
| PO request 2026-12-26 (eighth review) | Status and dialog polish | NFR-0075 | The store status banner stays neutral with only a coloured dot (green = live); dialogs scroll only their body, inside the rounded panel, with a transparent scrollbar track | 00-governance/decision-log.md#DEC-0035; frontend/src/components/components.css; frontend/src/styles/app.css | Confirmed |
| PO request 2026-12-26 (ninth review) | Brand spelling | NFR-0076 | The brand is spelled "SiMBBiZ" wherever a person reads it (app text, titles, manifest, Swagger title, WhatsApp prefill, docs); lowercase machine identifiers, headers, domains and handles keep their spelling | 00-governance/decision-log.md#DEC-0036; frontend/index.html; frontend/vite.config.ts; backend/src/modules/contact/contact.controller.ts | Confirmed (unchanged identifiers Proposed) |
| PO request 2026-12-26 (ninth review) | Wordmark-only logo | NFR-0077 | The logo is the word "SiMBBiZ" alone (no "S" badge), drawn as SVG outlines in the GrantFox logotype's design (Righteous, SIL OFL), in the theme text colour, in the shell, phone top bar, auth pages and Studio (with a "Studio" tag) | 00-governance/decision-log.md#DEC-0036; frontend/src/components/Wordmark.tsx; frontend/public/brand/simbbiz-wordmark.svg; frontend/src/styles/app.css | Confirmed (Righteous as the match Proposed) |
| PO request 2026-12-26 (Cloudinary pipeline) | Media persistence | FR-0183 | Images and videos upload straight to Cloudinary with a signed ticket and are confirmed by the API with Cloudinary's signed `explicit` call, so they persist and can be attached: post and status composers, product photos, store logo and banner, profile photo. Uploads show progress and Cloudinary's error text | 00-governance/decision-log.md#DEC-0037; 03-interfaces/media-content.md §11; backend/src/modules/media/ | Confirmed (verification method Proposed) |
| PO request 2026-12-26 (Cloudinary pipeline) | Video length | FR-0182 | Post and status videos are at most 30 s (`MEDIA_MAX_VIDEO_SECONDS`): refused in the browser before upload when its length is known, at `upload-url` when declared, and at `confirm` on Cloudinary's measured length, after which the file is deleted from Cloudinary | 00-governance/decision-log.md#DEC-0037; backend/src/modules/media/media.controller.ts; frontend/src/features/social/use-media-uploads.ts | Confirmed (0.5 s tolerance Proposed) |
| PO request 2026-12-26 (Cloudinary pipeline) | Upload integrity | NFR-0078 | The API secret never leaves the server; tickets sign the allowed formats; only public ids from the API's folder can be registered; video length comes from the provider, not the client; exact lengths stored (`numeric(8,3)`, migration 0021) | 00-governance/decision-log.md#DEC-0037; backend/src/modules/media/media.provider.ts; backend/db/migrations/0021_media_duration_precision.up.sql | Proposed |
| PO request 2026-12-26 (Studio views) | Studio product layout | FR-0184 | The Studio Products page and the Overview's recent products offer a Grid / Table toggle; the choice is remembered per screen on the device (`simbiz-view:studio-products`, `simbiz-view:studio-overview-recent`). On phones the toggle shows icons only and the compact table moves the price under the name | frontend/src/features/vendor/ProductViews.tsx; frontend/src/features/vendor/view-preference.ts; frontend/src/features/vendor/ProductsPage.tsx; frontend/src/features/vendor/StudioOverviewPage.tsx | Confirmed (table as the default and device-only storage Proposed) |

---

## Coverage Summary

| Category | Total Items | Mapped | Coverage |
|----------|-------------|--------|----------|
| Functional Requirements (FR) | ~90 | ~90 | 100% |
| Non-Functional Requirements (NFR) | TBD | 0 | 0% |
| Business Rules (BR) | ~20 | ~20 | 100% |
| Constraints (CON) | ~56 | ~56 | 100% |
| User Stories (US) | TBD | 0 | 0% |
| Acceptance Criteria (AC) | ~10 | ~10 | 100% |
| Use Cases / Workflows (UC) | 11 | 11 | 100% |
| API Requirements (API) | ~9 | ~9 | 100% |
| Events (EVT) | ~2 | ~2 | 100% |
| Database Requirements (DB) | ~33 | ~33 | 100% |
| Security Requirements (SEC) | ~24 | ~24 | 100% |
| Operational Requirements (OPS) | TBD | 0 | 0% |
| Architecture Decisions (ADR) | ~13 | ~13 | 100% |

---

## Status Legend

- **Confirmed** — Explicitly approved or established in authoritative source
- **Proposed** — Suggested but not yet approved
- **Open** — Requires clarification or decision; not yet documented in detail
- **Deferred** — Accepted for future work, not in current scope
- **Rejected** — Explicitly declined or excluded
- **Superseded** — Replaced by later approved decision
- **Out of scope** — Intentionally excluded from product

---

*This traceability matrix is a living document. Update it whenever requirements are added, changed, or moved between documents.*