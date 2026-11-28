import type { Html } from '@effect/ui/html'

import { translator } from '../lib/i18n'

export function InstructionsPanel<M>(
	h: Html.H<M>,
	language: string | undefined
) {
	const t = translator(language)
	return h.div.class('space-y-4').children(
		[
			'createGroups',
			'addPeople',
			'paymentGroups',
			'addExpenses',
			'setTips',
			'viewSummary',
			'shareSummary',
			'generatePix',
			'exportImport',
		].map((key) =>
			h.div
				.key(key)
				.class('space-y-2 rounded-xl border p-4')
				.children(
					h.h3
						.class('font-semibold')
						.children(t(`instructions.features.${key}.title`)),
					h.p
						.class('text-sm text-muted-foreground')
						.children(t(`instructions.features.${key}.description`))
				)
		),
		h.div
			.class('space-y-2 rounded-xl bg-primary/10 p-4')
			.children(
				h.h3.class('font-semibold').children(t('instructions.privacy.title')),
				h.p
					.class('text-sm text-muted-foreground')
					.children(t('instructions.privacy.description'))
			)
	)
}
