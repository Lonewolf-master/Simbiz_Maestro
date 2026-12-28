# Glossary

Authoritative term definitions and abbreviations for the Local Goods Discovery & Vendor Commerce Platform.

---

## Terms

| Term | Definition | Source |
|------|------------|--------|
| **Anonymous Visitor** | A user who browses public content without an authenticated account. Can view products, stores, and categories but cannot perform persistent social actions. | SRS §4.2, MP §2.2 |
| **Attribute Definition** | A schema entry defining a product attribute: name, data type, required flag, allowed values, unit, display order, and filterability. Stored in `category_attribute_definitions`. | SRS §10.3 |
| **Business Verification** | A distinct process confirming a business's legal identity and registration. Separate from and not equivalent to training certification. | SRS §7.9, MP §2.7, §3.2 |
| **Category** | A classification for physical goods (e.g., Electronics, Clothing, Groceries). Controls which attribute definitions apply to products. Extensible without core model changes. | SRS §3.4, §10.3 |
| **Click-to-Chat** | A WhatsApp deep link (`wa.me/...`) that opens a chat with the vendor. Does not give platform access to conversation content. | SRS §3.2, §7.7, MP §2.5 |
| **Confirmed Sale** | A sales outcome explicitly reported and confirmed by the vendor, distinct from a contact click or inquiry. | SRS §7.7, MP §2.4, §2.5 |
| **Course** | A structured learning module in vendor education, comprising lessons, assessments, and optionally a certificate upon completion. | SRS §7.9 |
| **Creator Campaign** | A coordinated promotional activity involving creators/influencers to showcase vendor products. Optional, later capability. | SRS §7.8, §18.1 |
| **Customer** | A person who discovers and inquires about products. Not a separate identity — any registered user can act as a customer. | MP §2.2 |
| **Dynamic Attributes** | Product-specific attributes stored as validated JSONB, defined per category via attribute definitions. Allows category-specific fields without schema changes. | SRS §10.3 |
| **Enrollment** | A user's registration in a course, tracking progress, assessment results, and certificate eligibility. | SRS §11.2 |
| **FCFA / XAF** | Central African CFA Franc (ISO 4217: XAF). Default currency for the initial Cameroon market. | SRS §6.1 |
| **For You Feed** | Algorithmic discovery feed showing personalized product recommendations. Mobile-first, TikTok-inspired experience. | SRS §2.6, MP §2.6 |
| **Following Feed** | Chronological feed showing products from stores the user follows. | SRS §2.6, MP §2.6 |
| **Inquiry** | A customer's expression of interest in a product, initiated via contact action (WhatsApp click, other channel). Recorded as an event. | SRS §7.7, §11.2 |
| **Main Store** | The primary storefront representing a vendor's overall business identity. One per vendor. Has a canonical public URL. | SRS §3.1, §4.2, MP §2.3 |
| **Marketplace** | **Not used** — the platform is explicitly not a marketplace with checkout, orders, or fulfillment. Avoid this term. | MP §2.1, §2.4 |
| **Merchant** | **Synonym: Vendor**. Use "Vendor" consistently. | MP §2.2 |
| **Moderation Case** | A record created when content or behavior is reported, tracking assessment, action, notification, and appeal. | SRS §7.12, §11.2 |
| **MVP / Pilot** | Minimum Viable Product for the initial pilot cohort (~70–80 vendors). Validates core proposition; not full feature set. | SRS §1.4, §2.5 |
| **Notification** | A system-generated message to a user (in-app, email, SMS, push) about relevant events (follows, likes, reviews, moderation, etc.). | SRS §7.11 |
| **Pilot Cohort** | The initial group of ~70–80 vendors who agreed to register, upload products, actively participate, and provide feedback. | SRS §2.5 |
| **Platform** | The Local Goods Discovery & Vendor Commerce Platform (working name: SiMBBiZ Vitrigo). | SRS §1.2 |
| **Product** | A physical good listed by a vendor in a store, with name, description, price, dynamic attributes, media, variants, and availability status. | SRS §3.1, §7.3 |
| **Product Media** | Images and demonstration videos attached to a product. Stored in object storage; metadata in database. | SRS §3.1, §7.6 |
| **Product Variant** | A distinct version of a product (e.g., size, color) with its own price, attributes, availability, and media. | SRS §7.3, §11.2 |
| **Promotional Media** | Vendor-created or AI-generated content (posters, scripts, captions, voiceovers, presenter videos) for marketing products. | SRS §7.6, §7.8 |
| **PWA (Progressive Web App)** | A responsive, installable web application supporting offline caching, home screen installation, and app-like experience on mobile and desktop. | SRS §3.1, §16.1, MP §2.6 |
| **Sponsored Placement** | A clearly labelled paid promotional position for a product or store in discovery feeds or search results. | SRS §5.2, §7.10 |
| **Sub-store** | A named department or category organization under a vendor's main store. Multiple allowed per vendor. | SRS §3.1, §4.2, MP §2.3 |
| **Subscription** | A vendor-to-platform payment for listing capacity, premium features, AI credits, or analytics. Separate from customer product purchases. | SRS §3.3, §7.10, MP §2.8 |
| **Training Certificate** | Awarded upon successful completion of a vendor education course/assessment. Indicates digital capability, not business legal status. | SRS §7.9, MP §2.7 |
| **Unified User Identity** | One account per person. Not classified as customer or vendor at registration. Vendor capability is added via onboarding. | SRS §4.2, MP §2.2 |
| **Vendor** | A registered user who has completed vendor onboarding. Can create stores, list products, access analytics. Retains ordinary user capabilities. | SRS §4.2, MP §2.2 |
| **Vendor Onboarding** | The process by which a registered user submits business details, acknowledges policies, and gains vendor capabilities. | SRS §7.2, MP §2.2 |
| **Verified Business** | Status granted after a distinct business/identity verification process. Separate from training certification. | SRS §15.3, MP §2.7 |
| **WhatsApp Business API** | Optional authorized integration (Meta Cloud API or Business Platform) enabling message ingestion, template messaging, and conversation analytics. Requires vendor consent and provider authorization. | SRS §3.1, §7.7, §12.3, MP §2.5 |

---

## Abbreviations

| Abbreviation | Expansion |
|--------------|-----------|
| AC | Acceptance Criteria |
| ADR | Architecture Decision Record |
| API | Application Programming Interface |
| BR | Business Rule |
| CDN | Content Delivery Network |
| CON | Constraint |
| CRUD | Create, Read, Update, Delete |
| DB | Database |
| ERD | Entity Relationship Diagram |
| EVT | Event |
| FCFA | Francs CFA (XAF) |
| FR | Functional Requirement |
| ID | Identifier |
| JSONB | Binary JSON (PostgreSQL) |
| KPI | Key Performance Indicator |
| MFA | Multi-Factor Authentication |
| MVP | Minimum Viable Product |
| NFR | Non-Functional Requirement |
| OPS | Operational Requirement |
| PWA | Progressive Web App |
| RBAC | Role-Based Access Control |
| REST | Representational State Transfer |
| RFC | Request for Comments |
| RLS | Row Level Security |
| SLA | Service Level Agreement |
| SRS | Software Requirements Specification |
| SSL/TLS | Secure Sockets Layer / Transport Layer Security |
| UC | Use Case |
| UI | User Interface |
| UX | User Experience |
| UUID | Universally Unique Identifier |
| XAF | ISO 4217 code for Central African CFA Franc |

---

## Status Values (for requirements and decisions)

| Status | Meaning |
|--------|---------|
| **Confirmed** | Explicitly approved by Product Owner or established in authoritative decision |
| **Proposed** | Suggested but not yet approved |
| **Open** | Requires clarification or decision |
| **Deferred** | Accepted for future work, not in current scope |
| **Rejected** | Explicitly declined or excluded |
| **Superseded** | Replaced by later approved decision; retain history and reference |
| **Out of scope** | Intentionally excluded from product |

---

## Document References

- **SRS** — Software Requirements Specification (Local_Goods_Platform_SRS_v0.1.docx)
- **MP** — Master Prompt (master.prompt.md)
- **AGENTS** — AGENTS.md (Documentation Integrity Rules)

---

*This glossary is the authoritative source for terminology. All documentation must use these definitions consistently. Propose additions or changes via the decision log.*