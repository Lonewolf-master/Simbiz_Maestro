import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'

export function NotFoundPage() {
  return (
    <div className="page--bare" style={{ display: 'grid', placeItems: 'center', minHeight: '55vh' }}>
      <div className="stack center" style={{ alignItems: 'center', gap: '1rem' }}>
        <span style={{ color: 'var(--color-primary)' }}>
          <Icon name="compass" size={48} strokeWidth={1.4} />
        </span>
        <h1>Page not found</h1>
        <p className="muted" style={{ maxWidth: '26rem' }}>
          This route does not exist on Simbingiz. It may have moved, or the link may be outdated.
        </p>
        <Link to="/" className="btn btn--primary btn--md">Back to home</Link>
      </div>
    </div>
  )
}
