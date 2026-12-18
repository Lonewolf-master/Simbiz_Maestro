export function liveView() {
  return { status: 'live' as const }
}

export function readyView() {
  return { status: 'ready' as const }
}

export function unavailableView() {
  return {
    status: 'unavailable' as const,
    error: {
      code: 'DEPENDENCY_UNAVAILABLE',
      message: 'A required service is not ready.',
    },
  }
}
