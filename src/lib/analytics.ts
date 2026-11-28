import { init, track } from '@plausible-analytics/tracker'

export function initializeAnalytics() {
	const domain = import.meta.env.VITE_PLAUSIBLE_DOMAIN
	const endpoint = import.meta.env.VITE_PLAUSIBLE_ENDPOINT
	if (domain && endpoint) init({ domain, endpoint })
}

export function trackEvent(name: string, props?: Record<string, string>) {
	if (import.meta.env.VITE_PLAUSIBLE_DOMAIN) track(name, props ? { props } : {})
}
