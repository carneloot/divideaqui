import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Match, Schema } from 'effect'

import { currencyFormatter } from '../lib/currency'
import { calculateGroup } from '../lib/expenses'
import { translator } from '../lib/i18n'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { ItemForm } from './ItemForm'
import { ItemsList } from './ItemsList'
import { PeopleManager } from './PeopleManager'
import { Summary } from './Summary'
import { Button, Field, Input, Modal, Panel } from './ui'

const GroupManagerMessage = UiSchema.TaggedEnum({
	UpdatedName: { value: Schema.String },
	SubmittedName: {},
	UpdatedTip: { value: Schema.String },
	SubmittedTip: {},
	ClickedDelete: {},
	RequestedCloseDelete: {},
	ConfirmedDelete: {},
	ToggledTip: {},
})

export const GroupManager = Html.component({
	name: 'GroupManager',
	model: Schema.Struct({
		name: Schema.NullOr(Schema.String),
		tip: Schema.NullOr(Schema.String),
		showDelete: Schema.Boolean,
	}),
	message: GroupManagerMessage,
	reads: { provider: AppProvider },
}).make({
	init: () => ({ name: null, tip: null, showDelete: false }),
	update: ($, message) => {
		const group = $.reads.provider.group
		if (!group) return $.model
		return Match.value(message).pipe(
			Match.tagsExhaustive({
				UpdatedName: (message) => $.evolve({ name: message.value }),
				SubmittedName: () =>
					$.evolve({ name: null }).send(
						AppProvider,
						AppProviderMessage.RequestedRenameGroup({
							id: group.id,
							name: $.model.name ?? group.name,
						})
					),
				UpdatedTip: (message) => $.evolve({ tip: message.value }),
				SubmittedTip: () => {
					const value = Number($.model.tip ?? group.tipPercentage ?? 0)
					return Number.isFinite(value) && value >= 0
						? $.evolve({ tip: null }).send(
								AppProvider,
								AppProviderMessage.RequestedTip({ groupId: group.id, value })
							)
						: $.evolve({ tip: null })
				},
				ClickedDelete: () => $.evolve({ showDelete: true }),
				RequestedCloseDelete: () => $.evolve({ showDelete: false }),
				ConfirmedDelete: () =>
					$.evolve({ showDelete: false }).send(
						AppProvider,
						AppProviderMessage.RequestedDeleteGroup({ id: group.id })
					),
				ToggledTip: () =>
					$.send(
						AppProvider,
						AppProviderMessage.ToggledPanel({ panel: 'tip' })
					),
			})
		)
	},
	view: (h, model) => {
		const { group, settings, accordion } = h.reads.provider
		if (!group) return h.div()
		const t = translator(settings.language)
		const money = currencyFormatter(settings)
		const totals = calculateGroup(group)
		const stats = [
			[t('stats.people'), String(group.people.length)],
			[t('stats.itemsTracked'), String(group.items.length)],
			[t('stats.netTotal'), money.format(totals.netTotal)],
			[
				t('stats.tipSetting'),
				group.tipPercentage
					? `${group.tipPercentage}% · ${money.format(totals.totalTips)}`
					: t('stats.noTip'),
			],
		]
		return h.div
			.class('overflow-hidden rounded-xl bg-card shadow-xl ring-1 ring-ring')
			.children(
				h.div
					.class(
						'flex flex-col gap-5 bg-linear-to-br from-ring/70 to-primary p-6 text-primary-foreground sm:flex-row sm:items-end sm:justify-between'
					)
					.children(
						h.form
							.class('w-full max-w-xl space-y-3')
							.on('submit', GroupManagerMessage.SubmittedName())
							.children(
								Field(
									h,
									t('group.name'),
									Input(h)
										.id('group-name')
										.class(
											'border-white/30 bg-white/15 text-lg font-semibold text-white'
										)
										.value(model.name ?? group.name)
										.on('input', ({ value }) =>
											GroupManagerMessage.UpdatedName({ value })
										)
										.on('blur', GroupManagerMessage.SubmittedName())
								),
								h.p
									.class('text-sm text-white/80')
									.children(t('group.renameHint'))
							),
						Button(h, 'secondary')
							.on('click', GroupManagerMessage.ClickedDelete())
							.children(t('group.deleteGroup'))
					),
				h.dl
					.class('grid gap-3 bg-muted px-6 py-5 sm:grid-cols-2 lg:grid-cols-4')
					.children(
						stats.map(([label, value]) =>
							h.div
								.key(label)
								.class('rounded-xl border bg-background p-4')
								.children(
									h.dt
										.class(
											'text-xs font-semibold uppercase tracking-widest text-muted-foreground'
										)
										.children(label),
									h.dd
										.class(
											'mt-2 break-words text-base font-semibold tabular-nums'
										)
										.children(value)
								)
						)
					),
				h.div.class('space-y-6 p-4 sm:p-6').children(
					PeopleManager(h, {}),
					Panel(h, {
						id: 'tip-panel',
						title: t('tip.title'),
						subtitle: t('tip.subtitle'),
						open: accordion.tip,
						toggle: GroupManagerMessage.ToggledTip(),
						children: h.form
							.class('space-y-3')
							.on('submit', GroupManagerMessage.SubmittedTip())
							.children(
								Field(
									h,
									t('tip.percentage'),
									Input(h)
										.id('tip-percentage')
										.attrs({
											type: 'number',
											min: '0',
											step: 'any',
											placeholder: t('tip.placeholder'),
										})
										.value(
											model.tip ??
												(group.tipPercentage ? String(group.tipPercentage) : '')
										)
										.on('input', ({ value }) =>
											GroupManagerMessage.UpdatedTip({ value })
										)
										.on('blur', GroupManagerMessage.SubmittedTip())
								),
								h.p
									.class('text-sm text-muted-foreground')
									.children(t('tip.calculationHint')),
								totals.totalTips > 0 &&
									h.p
										.class('text-sm')
										.children(
											t('tip.adds', { amount: money.format(totals.totalTips) })
										)
							),
					}),
					ItemForm(h, {}),
					ItemsList(h, {}),
					Summary(h, {})
				),
				Modal(h, {
					key: 'delete',
					open: model.showDelete,
					title: t('group.confirmDelete'),
					close: GroupManagerMessage.RequestedCloseDelete(),
					children: [
						h.p
							.class('mb-6 text-sm text-muted-foreground')
							.children(t('group.confirmDeleteMessage', { name: group.name })),
						h.div
							.class('flex justify-end gap-3')
							.children(
								Button(h, 'secondary')
									.on('click', GroupManagerMessage.RequestedCloseDelete())
									.children(t('group.cancel')),
								Button(h, 'danger')
									.on('click', GroupManagerMessage.ConfirmedDelete())
									.children(t('group.delete'))
							),
					],
				})
			)
	},
})
