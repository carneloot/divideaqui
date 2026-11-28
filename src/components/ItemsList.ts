import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'

import { currencyFormatter } from '../lib/currency'
import { translator } from '../lib/i18n'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { Button, Empty, Panel } from './ui'

const ItemsListMessage = UiSchema.TaggedEnum({
	ClickedRemove: { id: Schema.String },
	ToggledItems: {},
})

export const ItemsList = Html.component({
	name: 'ItemsList',
	model: Schema.Null,
	message: ItemsListMessage,
	reads: { provider: AppProvider },
}).make({
	init: () => null,
	update: ($, message) =>
		message._tag === 'ToggledItems'
			? $.send(AppProvider, AppProviderMessage.ToggledPanel({ panel: 'items' }))
			: $.reads.provider.group
				? $.send(
						AppProvider,
						AppProviderMessage.RequestedRemoveItem({
							groupId: $.reads.provider.group.id,
							id: message.id,
						})
					)
				: $.model,
	view: (h) => {
		const { group, settings, accordion } = h.reads.provider
		if (!group) return h.div()
		const t = translator(settings.language)
		const money = currencyFormatter(settings)
		return Panel(h, {
			id: 'items-panel',
			title: t('itemsList.title'),
			subtitle: t('itemsList.subtitle'),
			open: accordion.items,
			toggle: ItemsListMessage.ToggledItems(),
			children:
				group.items.length === 0
					? Empty(h, t('itemsList.empty'))
					: h.ul.class('grid gap-4 lg:grid-cols-2').children(
							group.items.map((item) =>
								h.li
									.key(item.id)
									.class(
										`space-y-3 rounded-xl border p-5 ${item.type === 'expense' ? 'border-primary/30 bg-primary/10' : 'border-accent bg-accent/50'}`
									)
									.children(
										h.div
											.class('flex items-start justify-between gap-3')
											.children(
												h.div.children(
													h.p
														.class(
															'text-xs font-semibold uppercase tracking-widest text-muted-foreground'
														)
														.children(
															t(
																item.type === 'expense'
																	? 'itemsList.expense'
																	: 'itemsList.discount'
															)
														),
													h.h3
														.class('mt-1 break-words text-lg font-semibold')
														.children(item.name)
												),
												Button(h, 'secondary')
													.attr(
														'aria-label',
														t('itemsList.remove', { name: item.name })
													)
													.on(
														'click',
														ItemsListMessage.ClickedRemove({ id: item.id })
													)
													.children('×')
											),
										h.p
											.class('text-2xl font-semibold tabular-nums')
											.children(
												`${item.type === 'discount' ? '−' : ''}${money.format(item.amount * item.price)}`
											),
										h.p
											.class('text-sm text-muted-foreground')
											.children(`${item.amount} × ${money.format(item.price)}`),
										h.p.class('text-sm text-muted-foreground').children(
											item.appliesToEveryone
												? t('itemsList.splitsEvenly')
												: t('itemsList.sharedWith', {
														people: group.people
															.filter((person) =>
																item.selectedPeople.includes(person.id)
															)
															.map((person) => person.name)
															.sort()
															.join(', '),
													})
										)
									)
							)
						),
		})
	},
})
