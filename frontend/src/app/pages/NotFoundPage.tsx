import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'

export function NotFoundPage() {
  return (
    <div className="not-found">
      <span className="empty__icon"><Icon name="compass" size={28} /></span>
      <h1>Page not found</h1>
      <p>This page does not exist on SiMBBiZ. It may have moved, or the link may be outdated.</p>
      <div className="not-found__actions">
        <Link to="/" className="btn btn--primary btn--md">Back to home</Link>
        <Link to="/explore" className="btn btn--secondary btn--md">Explore products</Link>
      </div>
    </div>
  )
}
