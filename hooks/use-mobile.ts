import * as React from "react"

const MOBILE_QUERY = "(max-width: 767px)"

function subscribeToViewport(onChange: () => void) {
  const query = window.matchMedia(MOBILE_QUERY)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches
}

function getServerSnapshot() {
  return false
}

export function useIsMobile() {
  return React.useSyncExternalStore(subscribeToViewport, getMobileSnapshot, getServerSnapshot)
}
