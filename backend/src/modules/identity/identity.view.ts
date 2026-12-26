import type {
  ProfileRecord,
  PublicProfileRecord,
  SessionSummary,
  UserRecord,
  VendorSummary,
} from './identity.repository.ts'

export interface TokenPairView {
  access_token: string
  refresh_token: string
  token_type: 'Bearer'
  expires_in: number
}

export function tokenPairView(
  accessToken: string,
  refreshToken: string,
  expiresInSeconds: number,
): TokenPairView {
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: expiresInSeconds,
  }
}

export function userView(user: UserRecord, profile?: ProfileRecord | null) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    display_name: user.display_name,
    avatar_media_id: user.avatar_media_id,
    status: user.status,
    locale: user.locale,
    email_verified: user.email_verified,
    phone_verified: user.phone_verified,
    preferred_currency: profile?.preferred_currency ?? 'XAF',
    privacy: profile?.privacy ?? {},
    created_at: user.created_at.toISOString(),
    last_login_at: user.last_login_at?.toISOString() ?? null,
  }
}

export function meView(
  user: UserRecord,
  profile: ProfileRecord | null,
  vendor: VendorSummary,
  permissions: string[],
  avatarUrl: string | null = null,
) {
  return {
    ...userView(user, profile),
    avatar_url: avatarUrl,
    is_vendor: vendor.is_vendor,
    vendor_status: vendor.vendor_status,
    permissions,
  }
}

export function publicProfileView(profile: PublicProfileRecord) {
  return {
    id: profile.id,
    display_name: profile.display_name,
    avatar_url: profile.avatar_url,
    locale: profile.locale,
    is_vendor: profile.is_vendor,
  }
}

export function authResponseView(user: UserRecord, profile: ProfileRecord | null, tokens: TokenPairView) {
  return { user: userView(user, profile), tokens }
}

export function sessionView(session: SessionSummary, currentFamilyId: string | null) {
  return {
    id: session.id,
    user_agent: session.user_agent,
    created_at: session.created_at.toISOString(),
    expires_at: session.expires_at.toISOString(),
    current: currentFamilyId !== null && session.family_id === currentFamilyId,
  }
}
