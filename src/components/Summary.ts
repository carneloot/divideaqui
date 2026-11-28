import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'

import { currencyFormatter } from '../lib/currency'
import { calculateGroup, personItems } from '../lib/expenses'
import { translator } from '../lib/i18n'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { PixExportDialog } from './PixExportDialog'
import { ShareButton } from './ShareButton'
import { Button, Empty, Modal, Panel } from './ui'

const Message = UiSchema.TaggedEnum({
	Toggled: {},
	ViewedPerson: { id: Schema.String },
	ClosedPerson: {},
	RequestedPix: { id: Schema.String },
	ClosedPix: {},
})

export const Summary = Html.component({
	name: 'Summary',
	model: Schema.Struct({
		personId: Schema.NullOr(Schema.String),
		pixId: Schema.NullOr(Schema.String),
	}),
	message: Message,
	reads: { provider: AppProvider },
}).make({
	init: () => ({ personId: null, pixId: null }),
	update: {
		Toggled: ($) =>
			$.send(
				AppProvider,
				AppProviderMessage.ToggledPanel({ panel: 'summary' })
			),
		ViewedPerson: ($, { id }) => $.evolve({ personId: id }),
		ClosedPerson: ($) => $.evolve({ personId: null }),
		RequestedPix: ($, { id }) => $.evolve({ pixId: id }),
		ClosedPix: ($) => $.evolve({ pixId: null }),
	},
	view: (h, model) => {
		const { group, settings, accordion } = h.reads.provider
		if (!group) return h.div()
		const t = translator(settings.language)
		const money = currencyFormatter(settings)
		const result = calculateGroup(group)
		const person = group.people.find((p) => p.id === model.personId)
		const pixPerson = group.people.find((p) => p.id === model.pixId)
		const rows = [
			[t('summary.expenses'), result.totalExpenses],
			[t('summary.discounts'), -result.totalDiscounts],
			[t('summary.netBeforeTip'), result.netTotal],
			[t('summary.tipsAdded'), result.totalTips],
			[t('summary.grandTotal'), result.netTotal + result.totalTips],
		] as const
		const summaryText = [
			group.name,
			...rows.map(([label, value]) => `${label}: ${money.format(value)}`),
			'',
			...group.people.map(
				(p) => `${p.name}: ${money.format(result.totalsWithTips[p.id])}`
			),
			...(group.paymentGroups ?? [])
				.filter((members) => members.length > 1)
				.map(
					(members) =>
						`${group.people
							.filter((p) => members.includes(p.id))
							.map((p) => p.name)
							.join(
								' + '
							)}: ${money.format(members.reduce((sum, id) => sum + (result.totalsWithTips[id] ?? 0), 0))}`
				),
		].join('\n')
		const details = person ? personItems(group, person.id) : []
		const personText = person
			? [
					t('personDetail.title', { name: person.name }),
					group.name,
					...details.map(
						({ item, perPerson }) => `${item.name}: ${money.format(perPerson)}`
					),
					`${t('summary.base')}: ${money.format(result.totals[person.id])}`,
					`${t('summary.tip')}: ${money.format(result.tips[person.id])}`,
					`${t('personDetail.totalAmount')}: ${money.format(result.totalsWithTips[person.id])}`,
					...(result.personGroupMembers[person.id].length > 0
						? [
								`${t('summary.groupedTotal')}: ${money.format(result.groupedTotalsWithTips[person.id])}`,
							]
						: []),
				].join('\n')
			: ''
		return h.div.children(
			Panel(h, {
				id: 'summary-panel',
				title: t('summary.title'),
				subtitle: t('summary.subtitle'),
				open: accordion.summary,
				toggle: Message.Toggled(),
				children:
					group.people.length === 0
						? Empty(h, t('summary.addPeople'))
						: group.items.length === 0
							? Empty(h, t('summary.addItems'))
							: h.div.class('space-y-5').children(
									h.dl
										.class('grid gap-3 sm:grid-cols-2 lg:grid-cols-5')
										.children(
											rows.map(([label, value]) =>
												h.div
													.key(label)
													.class('rounded-xl bg-muted p-4')
													.children(
														h.dt
															.class('text-xs text-muted-foreground')
															.children(label),
														h.dd
															.class('mt-2 text-lg font-semibold tabular-nums')
															.children(money.format(value))
													)
											)
										),
									!result.isValid &&
										h.p
											.attr('role', 'alert')
											.class('text-sm text-destructive')
											.children(t('summary.calculationMismatch')),
									h.div.class('divide-y rounded-xl border').children(
										[...group.people]
											.sort((a, b) => a.name.localeCompare(b.name))
											.map((p) =>
												h.div
													.key(p.id)
													.class(
														'flex flex-wrap items-center justify-between gap-4 p-4'
													)
													.children(
														h.div.class('min-w-0 space-y-1').children(
															h.h3
																.class('break-words font-semibold')
																.children(p.name),
															h.p
																.class('text-sm text-muted-foreground')
																.children(
																	`${t('summary.base')}: ${money.format(result.totals[p.id])} · ${t('summary.tip')}: ${money.format(result.tips[p.id])}`
																),
															result.personGroupMembers[p.id].length > 0 &&
																h.p
																	.class('text-sm text-muted-foreground')
																	.children(
																		`${t('summary.inGroupWith')} ${group.people
																			.filter((member) =>
																				result.personGroupMembers[
																					p.id
																				].includes(member.id)
																			)
																			.map((member) => member.name)
																			.join(
																				', '
																			)} · ${t('summary.groupedTotal')}: ${money.format(result.groupedTotalsWithTips[p.id])}`
																	)
														),
														h.div
															.class('flex flex-wrap items-center gap-2')
															.children(
																h.strong
																	.class('mr-2 tabular-nums')
																	.children(
																		money.format(result.totalsWithTips[p.id]),
																		result.totalsWithTips[p.id] < 0
																			? ` ${t('summary.credit')}`
																			: ''
																	),
																Button(h, 'secondary')
																	.attr(
																		'aria-label',
																		t('summary.viewDetails', { name: p.name })
																	)
																	.on(
																		'click',
																		Message.ViewedPerson({ id: p.id })
																	)
																	.children(t('personDetail.itemsBreakdown')),
																settings.currency === 'BRL' &&
																	result.groupedTotalsWithTips[p.id] > 0 &&
																	Button(h, 'secondary')
																		.attr(
																			'aria-label',
																			t('summary.generatePix', { name: p.name })
																		)
																		.on(
																			'click',
																			Message.RequestedPix({ id: p.id })
																		)
																		.children('PIX')
															)
													)
											)
									),
									ShareButton(h, {
										props: {
											text: summaryText,
											title: group.name,
											label: t('summary.share'),
											language: settings.language ?? 'pt-BR',
											location: 'summary',
										},
									})
								),
			}),
			Modal(h, {
				key: 'person',
				open: !!person,
				title: t('personDetail.title', { name: person?.name ?? '' }),
				close: Message.ClosedPerson(),
				children:
					person &&
					h.div.class('space-y-4').children(
						details.length === 0
							? Empty(h, t('personDetail.noItems', { name: person.name }))
							: details.map(({ item, applicablePeople, perPerson }) =>
									h.div
										.key(item.id)
										.class('space-y-2 rounded-xl border bg-muted p-4')
										.children(
											h.h3.class('font-semibold').children(item.name),
											h.p
												.class('text-sm')
												.children(
													`${item.amount} × ${money.format(item.price)} · ${t(applicablePeople.length === 1 ? 'personDetail.splitAmong' : 'personDetail.splitAmongPlural', { count: applicablePeople.length })}`
												),
											h.p
												.class('text-sm text-muted-foreground')
												.children(
													applicablePeople.map((p) => p.name).join(', ')
												),
											h.strong
												.class('tabular-nums')
												.children(money.format(perPerson))
										)
								),
						h.dl.class('space-y-2 rounded-xl bg-muted p-4').children(
							[
								[t('personDetail.baseTotal'), result.totals[person.id]],
								[
									t('personDetail.tipLabel', {
										percentage: group.tipPercentage ?? 0,
									}),
									result.tips[person.id],
								],
								[
									t('personDetail.totalAmount'),
									result.totalsWithTips[person.id],
								],
							].map(([label, value]) =>
								h.div
									.key(String(label))
									.class('flex justify-between gap-3')
									.children(
										h.dt.children(String(label)),
										h.dd
											.class('font-semibold tabular-nums')
											.children(money.format(Number(value)))
									)
							)
						),
						ShareButton(h, {
							props: {
								text: personText,
								title: t('personDetail.title', { name: person.name }),
								label: t('personDetail.share'),
								language: settings.language ?? 'pt-BR',
								location: 'person-detail',
							},
						})
					),
			}),
			pixPerson &&
				PixExportDialog(h, {
					key: `${pixPerson.id}:${result.groupedTotalsWithTips[pixPerson.id]}`,
					props: {
						name: pixPerson.name,
						amount: result.groupedTotalsWithTips[pixPerson.id],
						groupName: group.name,
						pixKey: settings.pixKey ?? '',
						language: settings.language ?? 'pt-BR',
					},
					onEmit: { Closed: () => Message.ClosedPix() },
				})
		)
	},
})
