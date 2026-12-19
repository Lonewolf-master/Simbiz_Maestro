'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Bell, Bookmark, Check, ChevronDown, ChevronRight,
  Compass, Heart, Home, Image as ImageIcon, MessageCircle, Plus, Search,
  Send, Settings, ShieldCheck, ShoppingBag, SlidersHorizontal, Store, User,
  X, Play, MapPin, Sparkles, Menu, CircleHelp, LayoutGrid, Share2,
} from 'lucide-react'

type Product = {
  id: number
  name: string
  price: string
  oldPrice?: string
  category: string
  store: string
  handle: string
  image: string
  rating: string
  likes: string
  location: string
  verified?: boolean
}

const products: Product[] = [
  {
    id: 1,
    name: 'Winter Hoodie Dress',
    price: 'FCFA 34,990',
    oldPrice: 'FCFA 49,990',
    category: 'Fashion',
    store: 'Mode Chic',
    handle: '@modechic',
    image: '/products/winter-hoodie.png',
    rating: '4.7',
    likes: '2.3K',
    location: 'Douala',
    verified: true,
  },
  {
    id: 2,
    name: 'Classy Purple Suit',
    price: 'FCFA 59,990',
    category: 'Fashion',
    store: 'Vitrigo Fashion',
    handle: '@vitrigofashion',
    image: '/products/purple-suit.png',
    rating: '4.9',
    likes: '1.8K',
    location: 'Yaoundé',
    verified: true,
  },
  {
    id: 3,
    name: 'Trendy Sneakers',
    price: 'FCFA 79,990',
    category: 'Fashion',
    store: 'TechZone',
    handle: '@techzone',
    image: '/products/sneakers.png',
    rating: '4.8',
    likes: '1.2K',
    location: 'Bamenda',
    verified: true,
  },
  {
    id: 4,
    name: 'Wireless Headphones',
    price: 'FCFA 45,000',
    category: 'Electronics',
    store: 'TechZone Cameroon',
    handle: '@techzone',
    image: '/products/headphones.png',
    rating: '4.8',
    likes: '987',
    location: 'Douala',
    verified: true,
  },
  {
    id: 5,
    name: 'Men’s Street Jacket',
    price: 'FCFA 49,990',
    category: 'Fashion',
    store: 'Home Decor Plus',
    handle: '@homedecorplus',
    image: '/products/street-jacket.png',
    rating: '4.6',
    likes: '674',
    location: 'Yaoundé',
    verified: true,
  },
  {
    id: 6,
    name: 'Modern Home Set',
    price: 'FCFA 88,000',
    category: 'Home & Living',
    store: 'Home Decor Plus',
    handle: '@homedecorplus',
    image: '/products/home-decor.png',
    rating: '4.9',
    likes: '731',
    location: 'Buea',
    verified: true,
  },
]

const stories = [
  { name: 'Your status', image: '', add: true },
  { name: 'Vitrigo', image: '/products/purple-suit.png' },
  { name: 'TechZone', image: '/products/headphones.png' },
  { name: 'Home Decor', image: '/products/home-decor.png' },
  { name: 'Mode Chic', image: '/products/winter-hoodie.png' },
]

const updates = [
  { name: 'Vitrigo Official', text: 'Hello! Thanks for visiting our platform.', time: '7:05 PM', unread: '2', image: 'V', verified: true },
  { name: 'TechZone Cameroon', text: 'Check out our latest deals on laptops!', time: '5:32 PM', unread: '1', image: 'T', verified: true },
  { name: 'Mode Chic', text: 'Thanks for your interest! New arrivals are here.', time: 'Yesterday', unread: '1', image: 'M', verified: true },
  { name: 'Home Decor Plus', text: 'New arrivals for your home!', time: 'Yesterday', unread: '1', image: 'H', verified: true },
  { name: 'Deal Express', text: 'Big discounts this weekend!', time: 'Mon', unread: '3', image: 'D', verified: true },
  { name: 'ElectroMarket', text: 'Power up with our best offers.', time: 'Sun', unread: '1', image: 'E', verified: true },
]

const categories = ['All', 'Fashion', 'Electronics', 'Home & Living', 'Beauty']
type Tab = 'Home' | 'Explore' | 'Updates' | 'Profile'
type ProductCardProps = { product: Product; saved: boolean; liked: boolean; onSave: () => void; onLike: () => void; onOpen: () => void }

function ProductCard({ product, saved, liked, onSave, onLike, onOpen }: ProductCardProps) {
  return (
    <article className="product-card">
      <button className="product-photo" onClick={onOpen} aria-label={`View ${product.name}`}>
        <img src={product.image} alt={product.name} />
        <span className="photo-shade" />
        <span className="product-open"><ArrowRight size={16} /></span>
      </button>
      <button className={`save-chip ${saved ? 'is-saved' : ''}`} onClick={onSave} aria-label={saved ? 'Remove saved item' : 'Save item'}>
        <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /> Save
      </button>
      <div className="product-info">
        <button className="product-title" onClick={onOpen}>{product.name}</button>
        <p className="product-price">{product.price}</p>
        <div className="product-meta">
          <button className="store-mini" onClick={onOpen}>
            <span className="store-avatar">{product.store.slice(0, 1)}</span>
            <span className="store-name">{product.store}</span>
            {product.verified && <ShieldCheck size={15} className="verified" fill="currentColor" />}
          </button>
          <button className={`like-button ${liked ? 'liked' : ''}`} onClick={onLike} aria-label={liked ? 'Unlike product' : 'Like product'}>
            <Heart size={18} fill={liked ? 'currentColor' : 'none'} /><span>{product.likes}</span>
          </button>
        </div>
      </div>
    </article>
  )
}

function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><span>S</span></span>
}

function TopBar({ onSearch, onNotifications }: { onSearch: () => void; onNotifications: () => void }) {
  return (
    <header className="topbar">
      <div className="brand-lockup"><BrandMark /><div><strong>Simbiz</strong><span>maestro</span></div></div>
      <div className="top-actions">
        <button className="icon-button" aria-label="Search" onClick={onSearch}><Search size={21} /></button>
        <button className="icon-button notification-button" aria-label="Notifications" onClick={onNotifications}><Bell size={21} /><i /></button>
        <button className="profile-avatar" aria-label="Open profile">AM</button>
      </div>
    </header>
  )
}

function BottomNav({ active, onChange, onCreate }: { active: Tab; onChange: (tab: Tab) => void; onCreate: () => void }) {
  const items: { label: Tab; icon: typeof Home }[] = [
    { label: 'Home', icon: Home }, { label: 'Explore', icon: Compass },
    { label: 'Updates', icon: MessageCircle }, { label: 'Profile', icon: User },
  ]
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {items.slice(0, 2).map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${active === label ? 'active' : ''}`} onClick={() => onChange(label)}><Icon size={21} /><span>{label}</span></button>)}
      <button className="create-button" aria-label="Create" onClick={onCreate}><Plus size={28} /></button>
      {items.slice(2).map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${active === label ? 'active' : ''}`} onClick={() => onChange(label)}><span className="nav-dot" /> <Icon size={21} /><span>{label}</span></button>)}
    </nav>
  )
}

function StoryRail({ onPost }: { onPost: () => void }) {
  return <section className="story-section">
    <div className="section-heading"><h2>Fresh from local</h2><button className="text-link">See all <ArrowRight size={16} /></button></div>
    <div className="story-rail">
      {stories.map((story) => <button className={`story-item ${story.add ? 'add-story' : ''}`} key={story.name} onClick={story.add ? onPost : undefined}>
        <span className="story-ring">{story.add ? <Plus size={24} /> : <img src={story.image} alt="" />}</span><span>{story.name}</span>
      </button>)}
    </div>
  </section>
}

function SearchBar({ value, onChange, onFilter }: { value: string; onChange: (value: string) => void; onFilter: () => void }) {
  return <div className="search-bar"><Search size={19} /><input aria-label="Search products and stores" placeholder="Search products, stores or keywords..." value={value} onChange={(event) => onChange(event.target.value)} /><button aria-label="Filter results" onClick={onFilter}><SlidersHorizontal size={19} /></button></div>
}

function HomeView({
  query, setQuery, category, setCategory, filteredProducts, savedIds, likedIds, onSave, onLike, onOpen, onSearch, onPost, onWatchReels,
}: {
  query: string; setQuery: (value: string) => void; category: string; setCategory: (value: string) => void;
  filteredProducts: Product[]; savedIds: number[]; likedIds: number[]; onSave: (id: number) => void;
  onLike: (id: number) => void; onOpen: (product: Product) => void; onSearch: () => void; onPost: () => void; onWatchReels: () => void;
}) {
  return <>
    <TopBar onSearch={onSearch} onNotifications={() => window.dispatchEvent(new CustomEvent('open-updates'))} />
    <div className="home-content">
      <div className="welcome-line"><div><p className="eyebrow">Good evening, Amara</p><h1>Find your next <span>favourite.</span></h1></div><span className="location-pill"><MapPin size={13} /> Yaoundé</span></div>
      <SearchBar value={query} onChange={setQuery} onFilter={() => setCategory('All')} />
      <StoryRail onPost={onPost} />
      <section className="hero-reel">
        <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Vitrigo%20Reels_%20Power%20Your%20Creativity-9Z1IEWl2J37Z2ODGOxlYRHZs810uSO.png" alt="A creator's purple-lit laptop setup" />
        <div className="reel-overlay"><span className="live-label"><i /> Vitrigo spotlight</span><div><p>MADE FOR YOUR NEXT BIG FIND</p><h2>Local finds.<br /><em>Big energy.</em></h2><button className="reel-cta" onClick={onWatchReels}><Play size={14} fill="currentColor" /> Watch the reel</button></div></div>
        <div className="reel-counter">01 <span>/</span> 04</div>
      </section>
      <section className="discovery-section">
        <div className="section-heading"><div><p className="eyebrow">Curated for you</p><h2>Discover goods</h2></div><button className="round-action" onClick={() => window.dispatchEvent(new CustomEvent('navigate-explore'))} aria-label="See all products"><ArrowRight size={19} /></button></div>
        <div className="category-rail" role="tablist" aria-label="Product categories">
          {categories.map((item) => <button key={item} role="tab" aria-selected={category === item} className={`category-chip ${category === item ? 'selected' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <div className="product-grid">
          {filteredProducts.slice(0, 4).map((product) => <ProductCard key={product.id} product={product} saved={savedIds.includes(product.id)} liked={likedIds.includes(product.id)} onSave={() => onSave(product.id)} onLike={() => onLike(product.id)} onOpen={() => onOpen(product)} />)}
          {filteredProducts.length === 0 && <div className="empty-state"><Search size={22} /><p>No finds match that search yet.</p><button onClick={() => { setQuery(''); setCategory('All') }}>Clear filters</button></div>}
        </div>
      </section>
      <section className="vendor-banner"><div className="vendor-orb"><Store size={21} /></div><div><strong>Have goods to share?</strong><span>Put your local store on the map.</span></div><button aria-label="Explore vendor tools" onClick={() => window.dispatchEvent(new CustomEvent('navigate-profile'))}><ArrowRight size={18} /></button></section>
    </div>
  </>
}

function ExploreView({ query, setQuery, category, setCategory, filteredProducts, savedIds, likedIds, onSave, onLike, onOpen }: {
  query: string; setQuery: (value: string) => void; category: string; setCategory: (value: string) => void;
  filteredProducts: Product[]; savedIds: number[]; likedIds: number[]; onSave: (id: number) => void;
  onLike: (id: number) => void; onOpen: (product: Product) => void;
}) {
  return <><TopBar onSearch={() => document.querySelector<HTMLInputElement>('.search-bar input')?.focus()} onNotifications={() => window.dispatchEvent(new CustomEvent('open-updates'))} />
    <div className="page-content"><div className="page-heading"><p className="eyebrow">THE LOCAL GOODS EDIT</p><h1>Explore</h1><p>Good things, made close to home.</p></div>
      <SearchBar value={query} onChange={setQuery} onFilter={() => setCategory('All')} />
      <div className="category-rail explore-categories">{categories.map((item) => <button key={item} className={`category-chip ${category === item ? 'selected' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
      <div className="explore-feature"><div><Sparkles size={17} /><span>MAESTRO’S PICK</span></div><strong>Discover a little closer.</strong><p>Thoughtful finds from independent Cameroonian stores.</p></div>
      <div className="section-heading explore-title"><h2>{category === 'All' ? 'Trending near you' : category}</h2><span>{filteredProducts.length} items</span></div>
      <div className="product-grid">{filteredProducts.map((product) => <ProductCard key={product.id} product={product} saved={savedIds.includes(product.id)} liked={likedIds.includes(product.id)} onSave={() => onSave(product.id)} onLike={() => onLike(product.id)} onOpen={() => onOpen(product)} />)}</div>
    </div></>
}

function UpdatesView({ onOpenStore }: { onOpenStore: () => void }) {
  const [mode, setMode] = useState<'Status' | 'Chats'>('Status')
  const [search, setSearch] = useState('')
  const visibleUpdates = updates.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()))
  return <><TopBar onSearch={() => document.querySelector<HTMLInputElement>('.updates-search')?.focus()} onNotifications={() => setMode('Chats')} />
    <div className="page-content updates-page"><div className="page-heading updates-title"><div><p className="eyebrow">YOUR COMMUNITY</p><h1>Updates</h1></div><div className="segmented"><button className={mode === 'Status' ? 'active' : ''} onClick={() => setMode('Status')}>Status</button><button className={mode === 'Chats' ? 'active' : ''} onClick={() => setMode('Chats')}>Chats</button></div></div>
      {mode === 'Status' && <section className="status-section"><div className="section-heading"><h2>My Status</h2><button className="text-link">See all <ArrowRight size={15} /></button></div><div className="status-rail">{stories.map((story, index) => <button key={story.name} className="status-item" onClick={index === 0 ? onOpenStore : undefined}><span className={`status-ring ${index === 0 ? 'status-add' : ''}`}>{index === 0 ? <Plus size={23} /> : <img src={story.image} alt="" />}</span><span>{index === 0 ? 'Post status' : story.name}</span></button>)}</div></section>}
      <section className="stores-section"><div className="stores-heading"><h2>{mode === 'Chats' ? 'Conversations' : 'Stores'}</h2><div className="search-bar updates-searchbar"><Search size={18} /><input className="updates-search" aria-label="Search stores" placeholder="Search your stores..." value={search} onChange={(event) => setSearch(event.target.value)} /></div></div>
        <div className="updates-list">{visibleUpdates.map((item) => <button className="update-row" key={item.name} onClick={onOpenStore}><span className="update-avatar">{item.image}<i /></span><span className="update-copy"><strong>{item.name}{item.verified && <ShieldCheck size={15} className="verified" fill="currentColor" />}</strong><span>{item.text}</span></span><span className="update-trailing"><small>{item.time}</small><b>{item.unread}</b></span><ChevronRight size={19} className="update-chevron" /></button>)}</div>
      </section>
      <button className="follow-more" onClick={() => window.dispatchEvent(new CustomEvent('navigate-explore'))}><span className="follow-icon"><LayoutGrid size={22} /></span><span><strong>Follow more stores</strong><small>Discover amazing products and deals</small></span><span className="follow-link">Explore <ArrowRight size={15} /></span></button>
    </div></>
}

function ProfileView({ savedCount, onOpenSettings, onShowSaved }: { savedCount: number; onOpenSettings: () => void; onShowSaved: () => void }) {
  return <><TopBar onSearch={() => window.dispatchEvent(new CustomEvent('navigate-explore'))} onNotifications={() => window.dispatchEvent(new CustomEvent('open-updates'))} />
    <div className="page-content profile-page"><div className="profile-cover"><div className="cover-glow" /><button className="settings-button" aria-label="Settings" onClick={onOpenSettings}><Settings size={20} /></button><div className="profile-identity"><div className="large-avatar">AM<span className="verified-stamp"><Check size={11} /></span></div><div><span className="member-label">MAESTRO MEMBER</span><h1>Amara M.</h1><p>@amara.makes · Yaoundé</p></div></div><p className="profile-bio">Finding the good stuff, one local store at a time.</p></div>
      <div className="profile-stats"><div><strong>12</strong><span>Following</span></div><i /><div><strong>{savedCount}</strong><span>Saved finds</span></div><i /><div><strong>04</strong><span>Collections</span></div></div>
      <section className="profile-menu-section"><div className="section-heading"><h2>Your space</h2><span>PERSONAL</span></div><div className="profile-menu"><button onClick={onShowSaved}><span className="menu-icon"><Bookmark size={18} /></span><span><strong>Saved finds</strong><small>{savedCount} items tucked away</small></span><ChevronRight size={18} /></button><button onClick={onOpenSettings}><span className="menu-icon"><Store size={18} /></span><span><strong>My store</strong><small>Set up your vendor space</small></span><ChevronRight size={18} /></button><button onClick={onOpenSettings}><span className="menu-icon"><CircleHelp size={18} /></span><span><strong>Help & support</strong><small>We’re here to help</small></span><ChevronRight size={18} /></button></div></section>
      <div className="profile-promo"><Sparkles size={18} /><span><strong>Make your business move.</strong><small>Explore tools for local vendors.</small></span><ArrowRight size={17} /></div>
      <p className="app-version">SIMBIZ MAESTRO · VERSION 1.0</p>
    </div></>
}

function ReelsView({ index, liked, onBack, onNext, onLike, onShop }: { index: number; liked: boolean; onBack: () => void; onNext: () => void; onLike: () => void; onShop: () => void }) {
  const reel = products[[0, 1, 2][index]]
  return <section className="reels-screen" aria-label="Local reels">
    <img className="reel-background" src={reel.image} alt={`${reel.name} featured by ${reel.store}`} />
    <div className="reels-shade" />
    <div className="reels-top"><button className="reels-back" onClick={onBack} aria-label="Back to home"><ArrowLeft size={21} /></button><div className="reels-progress" aria-label={`Reel ${index + 1} of 3`}>{[0, 1, 2].map((step) => <span key={step} className={step <= index ? 'complete' : ''} />)}</div><span className="reels-label">REELS</span></div>
    <div className="reels-actions"><button onClick={onLike} aria-label={liked ? 'Unlike reel' : 'Like reel'} className={liked ? 'reel-liked' : ''}><Heart size={25} fill={liked ? 'currentColor' : 'none'} /><small>{liked ? '1.3K' : reel.likes}</small></button><button onClick={() => onNext()} aria-label="Next reel"><MessageCircle size={24} /><small>Discuss</small></button><button onClick={() => onNext()} aria-label="Share reel"><Share2 size={23} /><small>Share</small></button></div>
    <div className="reels-caption"><div className="reels-store"><span className="reels-avatar">{reel.store.slice(0, 1)}</span><strong>{reel.handle}</strong>{reel.verified && <ShieldCheck size={15} className="verified" fill="currentColor" />}<button onClick={onNext}>Follow</button></div><h1>{reel.name}</h1><p>Find your next favourite, made close to home. Discover this local pick from {reel.location}.</p><button className="reels-shop" onClick={onShop}><ShoppingBag size={17} /> Shop this find <ArrowRight size={16} /></button></div>
    <button className="reels-next" onClick={onNext} aria-label="Watch next reel"><span>Next reel</span><ArrowRight size={17} /></button>
  </section>
}

function ProductDetail({ product, saved, onSave, onBack }: { product: Product; saved: boolean; onSave: () => void; onBack: () => void }) {
  const [open, setOpen] = useState('About this product')
  return <div className="detail-page"><div className="detail-image"><img src={product.image} alt={product.name} /><button className="detail-back" aria-label="Back" onClick={onBack}><ArrowLeft size={20} /></button><button className={`detail-save ${saved ? 'is-saved' : ''}`} onClick={onSave}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save'}</button><span className="image-count"><ImageIcon size={15} /> 1 / 4</span></div>
    <div className="detail-content"><div className="detail-store"><div className="store-avatar big">{product.store.slice(0, 1)}</div><div><strong>{product.store} <ShieldCheck size={15} className="verified" fill="currentColor" /></strong><span>{product.category} · 12.5K followers</span></div><button className="visit-store" onClick={onBack}><Store size={16} /> Visit store</button></div>
      <h1>{product.name}</h1><div className="detail-pricing"><strong>{product.price}</strong>{product.oldPrice && <del>{product.oldPrice}</del>}<span>-30%</span></div><div className="rating-line"><span>★</span> {product.rating} <small>(842 reviews)</small></div>
      <div className="detail-accordions">{['About this product', 'Specifications', 'Shipping & Availability', 'Store information'].map((label) => <div className="detail-accordion" key={label}><button onClick={() => setOpen(open === label ? '' : label)}><span>{label}</span>{label === 'Specifications' && <small>Tap to view</small>}<ChevronDown size={18} className={open === label ? 'turned' : ''} /></button>{open === label && <p>{label === 'About this product' ? 'A carefully selected local find. Reach out to the store to learn more about its materials, sizing and availability.' : label === 'Shipping & Availability' ? `Available in ${product.location}. Contact the vendor for delivery options.` : label === 'Specifications' ? 'Details are provided by the seller. Contact the store for product specifications and variants.' : `${product.store} is a verified local goods store on Simbiz Maestro.`}</p>}</div>)}</div>
      <div className="detail-actions"><button className="contact-button" onClick={() => {}}><MessageCircle size={18} /> Contact vendor</button><button className="outline-action" onClick={onBack}><Store size={17} /> Visit store</button></div>
      <div className="detail-related"><div className="section-heading"><h2>Related finds</h2><button className="text-link" onClick={onBack}>See all <ArrowRight size={15} /></button></div><div className="related-list">{products.filter((item) => item.id !== product.id).slice(0, 3).map((item) => <div key={item.id} className="related-card"><img src={item.image} alt={item.name} /><strong>{item.name}</strong><span>{item.price}</span></div>)}</div></div>
    </div>
  </div>
}

function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="overlay" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}><section className="modal-sheet" role="dialog" aria-modal="true" aria-label={title}><div className="sheet-handle" /><div className="sheet-heading"><h2>{title}</h2><button onClick={onClose} aria-label="Close"><X size={20} /></button></div>{children}</section></div>
}

export default function SimbizApp() {
  const [tab, setTab] = useState<Tab>('Home')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [savedIds, setSavedIds] = useState<number[]>([])
  const [likedIds, setLikedIds] = useState<number[]>([])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [reelsOpen, setReelsOpen] = useState(false)
  const [reelIndex, setReelIndex] = useState(0)
  const [reelLiked, setReelLiked] = useState(false)
  const [overlay, setOverlay] = useState<'search' | 'create' | 'settings' | 'filters' | 'notifications' | null>(null)
  const [toast, setToast] = useState('')
  const filteredProducts = useMemo(() => products.filter((product) => (category === 'All' || product.category === category) && `${product.name} ${product.store} ${product.category}`.toLowerCase().includes(query.toLowerCase())), [category, query])
  const announce = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2200) }
  const toggleSave = (id: number) => setSavedIds((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])
  const toggleLike = (id: number) => setLikedIds((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])

  useEffect(() => {
    const openUpdates = () => setTab('Updates')
    const openExplore = () => setTab('Explore')
    const openProfile = () => setTab('Profile')
    window.addEventListener('open-updates', openUpdates)
    window.addEventListener('navigate-explore', openExplore)
    window.addEventListener('navigate-profile', openProfile)
    return () => {
      window.removeEventListener('open-updates', openUpdates)
      window.removeEventListener('navigate-explore', openExplore)
      window.removeEventListener('navigate-profile', openProfile)
    }
  }, [])

  const navTo = (nextTab: Tab) => { setTab(nextTab); setSelectedProduct(null) }
  const handleSearch = () => { setTab('Explore'); window.setTimeout(() => document.querySelector<HTMLInputElement>('.search-bar input')?.focus(), 0) }
  const openProduct = (product: Product) => { setSelectedProduct(product); setTab('Explore') }
  const createAction = () => setOverlay('create')

  return <main className="app-shell">
    <div className="mobile-frame">
      {!reelsOpen && <div className="status-bar"><span>9:41</span><span className="status-indicators"><i /><i /><b>24</b></span></div>}
      {reelsOpen ? <ReelsView index={reelIndex} liked={reelLiked} onBack={() => setReelsOpen(false)} onNext={() => { setReelIndex((current) => (current + 1) % 3); setReelLiked(false) }} onLike={() => setReelLiked((current) => !current)} onShop={() => { setSelectedProduct(products[[0, 1, 2][reelIndex]]); setReelsOpen(false) }} /> : selectedProduct ? <ProductDetail product={selectedProduct} saved={savedIds.includes(selectedProduct.id)} onSave={() => toggleSave(selectedProduct.id)} onBack={() => setSelectedProduct(null)} /> : <div className="screen-content" key={tab}>
        {tab === 'Home' && <HomeView query={query} setQuery={setQuery} category={category} setCategory={setCategory} filteredProducts={filteredProducts} savedIds={savedIds} likedIds={likedIds} onSave={toggleSave} onLike={toggleLike} onOpen={openProduct} onSearch={handleSearch} onPost={createAction} onWatchReels={() => { setReelIndex(0); setReelsOpen(true) }} />}
        {tab === 'Explore' && <ExploreView query={query} setQuery={setQuery} category={category} setCategory={setCategory} filteredProducts={filteredProducts} savedIds={savedIds} likedIds={likedIds} onSave={toggleSave} onLike={toggleLike} onOpen={openProduct} />}
        {tab === 'Updates' && <UpdatesView onOpenStore={() => announce('Store conversation opened')} />}
        {tab === 'Profile' && <ProfileView savedCount={savedIds.length} onOpenSettings={() => setOverlay('settings')} onShowSaved={() => { setCategory('All'); setQuery(''); setTab('Explore'); announce(`${savedIds.length} saved finds`) }} />}
      </div>}
      {!selectedProduct && !reelsOpen && <BottomNav active={tab} onChange={navTo} onCreate={createAction} />}
      <div className="home-indicator" />
      {toast && <div className="toast" role="status"><Check size={15} />{toast}</div>}
      {overlay === 'search' && <Overlay title="Search Simbiz" onClose={() => setOverlay(null)}><SearchBar value={query} onChange={setQuery} onFilter={() => setOverlay('filters')} /><div className="quick-search"><span>POPULAR SEARCHES</span>{['Winter fashion', 'Phones & tech', 'Home decor', 'Made in Cameroon'].map((term) => <button key={term} onClick={() => { setQuery(term.split(' ')[0]); setOverlay(null); setTab('Explore') }}>{term}<ArrowRight size={15} /></button>)}</div></Overlay>}
      {overlay === 'create' && <Overlay title="Create something" onClose={() => setOverlay(null)}><p className="sheet-intro">Share a moment or add a product to the community.</p><div className="create-options"><button onClick={() => { setOverlay(null); announce('Status composer ready') }}><span><Play size={20} /></span><strong>Post a status</strong><small>Share what’s happening today</small><ChevronRight size={18} /></button><button onClick={() => { setOverlay(null); announce('Product form ready') }}><span><ShoppingBag size={20} /></span><strong>Add a product</strong><small>Showcase a new local find</small><ChevronRight size={18} /></button><button onClick={() => { setOverlay(null); announce('Photo picker ready') }}><span><ImageIcon size={20} /></span><strong>Share a photo</strong><small>Capture a moment worth sharing</small><ChevronRight size={18} /></button></div></Overlay>}
      {overlay === 'settings' && <Overlay title="Settings" onClose={() => setOverlay(null)}><div className="settings-profile"><div className="large-avatar small">AM</div><div><strong>Amara M.</strong><span>@amara.makes</span></div><ChevronRight size={18} /></div><div className="settings-list"><p>ACCOUNT</p>{['Personal information', 'Privacy & security', 'Notifications', 'WhatsApp integration'].map((item) => <button key={item} onClick={() => announce(`${item} settings`)}><span>{item}</span><ChevronRight size={17} /></button>)}<p>LEARNING & SUPPORT</p>{['Vendor academy', 'Help & support', 'About Simbiz Maestro'].map((item) => <button key={item} onClick={() => announce(item)}><span>{item}</span><ChevronRight size={17} /></button>)}</div></Overlay>}
      {overlay === 'filters' && <Overlay title="Filter products" onClose={() => setOverlay(null)}><p className="sheet-intro">Browse a category that feels right.</p><div className="filter-options">{categories.map((item) => <button className={category === item ? 'selected' : ''} key={item} onClick={() => setCategory(item)}>{item}{category === item && <Check size={17} />}</button>)}</div><button className="apply-filters" onClick={() => { setOverlay(null); setTab('Explore') }}>Show {filteredProducts.length} finds</button></Overlay>}
      {overlay === 'notifications' && <Overlay title="Notifications" onClose={() => setOverlay(null)}><p className="sheet-intro">You’re all caught up. New updates from stores you follow will show up here.</p></Overlay>}
    </div>
  </main>
}
