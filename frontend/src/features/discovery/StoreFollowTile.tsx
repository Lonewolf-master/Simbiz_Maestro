/**
 * Home → Popular stores tile: logo, name, @handle and a Follow button
 * (product owner request, 2026-12-29). The Explore directory keeps StoreCard.
 */

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useIsOwnStore } from '../../app/ownership.ts'
import { useEngagementToggle } from '../social/engagement.ts'
import type { StoreListItem } from '../types.ts'

export function StoreFollowTile({ store, following }: { store: StoreListItem; following: boolean }) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status } = useAuth()
  const toggle = useEngagementToggle()
  const isOwner = useIsOwnStore({ id: store.id, slug: store.slug })
  const [logoFailed, setLogoFailed] = useState(false)
  const href = `/store/${store.slug}`
  const handle = `@${store.slug}`

  const onFollow = () => {
    if (status !== 'authenticated') {
      navigate(`/auth/sign-in?from=${encodeURIComponent(window.location.pathname)}`)
      return
    }
    toggle.mutate({ kind: 'follow-store', id: store.id, on: !following }, {
      onError: (error) => toast(error instanceof ApiError ? error.message : 'Could not update. Try again.', 'error'),
    })
  }

  return (
    <article className="stile">
      <Link to={href} className="stile__link">
        <span className="stile__logo" aria-hidden="true">
          {store.logo_url !== null && !logoFailed ? (
            <img src={store.logo_url} alt="" loading="lazy" decoding="async" onError={() => setLogoFailed(true)} />
          ) : (
            <Icon name="store" size={40} filled />
          )}
        </span>
        <span className="stile__name">{store.name}</span>
        <span className="stile__handle">{handle}</span>
      </Link>
      {isOwner ? (
        <Link to={href} className="stile__btn stile__btn--quiet">Your store</Link>
      ) : (
        <button
          type="button"
          className={`stile__btn${following ? ' stile__btn--quiet' : ''}`}
          onClick={onFollow}
          disabled={toggle.isPending}
          aria-pressed={following}
          aria-label={`${following ? 'Following' : 'Follow'} ${store.name}`}
        >
          {following ? <><Icon name="check" size={18} /> Following</> : 'Follow'}
        </button>
      )}
    </article>
  )
}
