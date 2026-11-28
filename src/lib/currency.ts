import type { Settings } from '../services/storage'

export function currencyFormatter(settings: Settings) {
	return new Intl.NumberFormat(
		settings.language === 'en' ? 'en-US' : (settings.language ?? 'pt-BR'),
		{ style: 'currency', currency: settings.currency }
	)
}
