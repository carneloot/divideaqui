import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Match, Schema } from 'effect'

import { translator } from '../lib/i18n'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { ItemSchema, ItemTypeSchema } from '../types'
import { Button, Field, Input, Panel } from './ui'

const ItemFormMessage = UiSchema.TaggedEnum({
	UpdatedField: {
		field: Schema.Literals(['name', 'price', 'amount']),
		value: Schema.String,
	},
	PickedSplit: { everyone: Schema.Boolean },
	ToggledPerson: { id: Schema.String },
	SubmittedItem: { type: ItemTypeSchema },
	CompletedCreateItem: { item: ItemSchema },
	ToggledItem: {},
})
const ItemDraft = Schema.Struct({
	name: Schema.String,
	price: Schema.String,
	amount: Schema.String,
	everyone: Schema.Boolean,
	selected: Schema.Array(Schema.String),
	error: Schema.String,
	isAdding: Schema.Boolean,
	notice: Schema.String,
})
const emptyDraft = {
	name: '',
	price: '',
	amount: '',
	everyone: true,
	selected: [],
	error: '',
	isAdding: false,
	notice: '',
}
const CreateItem = Command.make(
	'CreateItem',
	{ args: { item: ItemSchema } },
	({ item }) =>
		Effect.sync(() =>
			ItemFormMessage.CompletedCreateItem({
				item: { ...item, id: crypto.randomUUID() },
			})
		)
)

export const ItemForm = Html.component({
	name: 'ItemForm',
	model: ItemDraft,
	message: ItemFormMessage,
	reads: { provider: AppProvider },
}).make({
	init: () => emptyDraft,
	update: ($, message) => {
		const { group, settings } = $.reads.provider
		if (!group) return $.model
		return Match.value(message).pipe(
			Match.tagsExhaustive({
				UpdatedField: (message) =>
					$.set({
						...$.model,
						[message.field]: message.value,
						error: '',
						notice: '',
					}),
				PickedSplit: (message) =>
					$.evolve({ everyone: message.everyone, error: '' }),
				ToggledPerson: (message) =>
					$.evolve({
						selected: $.model.selected.includes(message.id)
							? $.model.selected.filter((id) => id !== message.id)
							: [...$.model.selected, message.id],
						error: '',
					}),
				ToggledItem: () =>
					$.send(
						AppProvider,
						AppProviderMessage.ToggledPanel({ panel: 'item' })
					),
				SubmittedItem: (message) => {
					if ($.model.isAdding) return $.model
					const price = Number($.model.price.replace(',', '.'))
					const amount =
						$.model.amount.trim() === ''
							? 1
							: Number($.model.amount.replace(',', '.'))
					if (
						!$.model.name.trim() ||
						!Number.isFinite(price) ||
						price <= 0 ||
						!Number.isFinite(amount) ||
						amount <= 0
					)
						return $.model
					const selectedPeople = $.model.selected.filter((id) =>
						group.people.some((person) => person.id === id)
					)
					if (!$.model.everyone && selectedPeople.length === 0)
						return $.evolve({
							error: translator(settings.language)('item.selectPerson'),
						})
					return $.set({ ...emptyDraft, isAdding: true }).run(
						CreateItem.make({
							item: {
								id: '',
								name: $.model.name.trim(),
								amount,
								price,
								type: message.type,
								appliesToEveryone: $.model.everyone,
								selectedPeople: $.model.everyone ? [] : selectedPeople,
							},
						})
					)
				},
				CompletedCreateItem: (message) =>
					$.evolve({
						isAdding: false,
						notice: translator(settings.language)(
							message.item.type === 'expense'
								? 'item.expenseAdded'
								: 'item.discountAdded'
						),
					}).send(
						AppProvider,
						AppProviderMessage.RequestedAddItem({
							groupId: group.id,
							item: message.item,
						})
					),
			})
		)
	},
	view: (h, model) => {
		const { group, settings, accordion } = h.reads.provider
		if (!group) return h.div()
		const t = translator(settings.language)
		return Panel(h, {
			id: 'item-panel',
			title: t('item.title'),
			subtitle: t('item.subtitle'),
			open: accordion.item,
			toggle: ItemFormMessage.ToggledItem(),
			children: h.form
				.class('space-y-5')
				.on('submit', ({ fields }) =>
					ItemFormMessage.SubmittedItem({
						type: fields.itemType === 'discount' ? 'discount' : 'expense',
					})
				)
				.children(
					Field(
						h,
						t('item.name'),
						Input(h)
							.id('item-name')
							.attrs({ required: '', placeholder: t('item.namePlaceholder') })
							.value(model.name)
							.on('input', ({ value }) =>
								ItemFormMessage.UpdatedField({ field: 'name', value })
							)
					),
					h.div.class('grid gap-4 sm:grid-cols-2').children(
						Field(
							h,
							`${t('item.unitPrice')} (${settings.currency})`,
							Input(h)
								.id('price')
								.attrs({
									type: 'number',
									inputmode: 'decimal',
									min: '0.01',
									step: '0.01',
									required: '',
									placeholder: '12.50',
								})
								.value(model.price)
								.on('input', ({ value }) =>
									ItemFormMessage.UpdatedField({ field: 'price', value })
								)
						),
						Field(
							h,
							t('item.quantity'),
							Input(h)
								.id('amount')
								.attrs({
									type: 'number',
									inputmode: 'decimal',
									min: '0.001',
									step: 'any',
									placeholder: '1',
								})
								.value(model.amount)
								.on('input', ({ value }) =>
									ItemFormMessage.UpdatedField({ field: 'amount', value })
								)
						)
					),
					h.fieldset.class('space-y-3').children(
						h.legend
							.class('mb-2 text-sm font-medium')
							.children(t('item.whoShouldPay')),
						h.div.class('flex flex-wrap gap-3').children(
							h.label
								.class(
									'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4'
								)
								.children(
									h.input
										.attrs({ type: 'radio', name: 'split', value: 'everyone' })
										.checked(model.everyone)
										.on(
											'change',
											ItemFormMessage.PickedSplit({ everyone: true })
										),
									t('item.everyone')
								),
							h.label
								.class(
									'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4'
								)
								.children(
									h.input
										.attrs({ type: 'radio', name: 'split', value: 'custom' })
										.checked(!model.everyone)
										.on(
											'change',
											ItemFormMessage.PickedSplit({ everyone: false })
										),
									t('item.choosePeople')
								)
						),
						!model.everyone &&
							h.div
								.class('grid gap-2 rounded-xl bg-muted p-4 sm:grid-cols-2')
								.children(
									group.people.length === 0
										? h.p.class('text-sm').children(t('item.customSplitHint'))
										: [...group.people]
												.sort((a, b) => a.name.localeCompare(b.name))
												.map((person) =>
													h.label
														.key(person.id)
														.class(
															'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-background px-3'
														)
														.children(
															h.input
																.attrs({
																	type: 'checkbox',
																	'aria-describedby': model.error
																		? 'split-error'
																		: undefined,
																})
																.checked(model.selected.includes(person.id))
																.on(
																	'change',
																	ItemFormMessage.ToggledPerson({
																		id: person.id,
																	})
																),
															person.name
														)
												)
								),
						model.error &&
							h.p
								.id('split-error')
								.attr('role', 'alert')
								.class('text-sm text-destructive')
								.children(model.error)
					),
					h.div
						.class('flex flex-wrap gap-3')
						.children(
							Button(h, 'danger')
								.attr('type', 'submit')
								.attrs({ name: 'itemType', value: 'expense' })
								.disabled(model.isAdding)
								.children(t('item.addExpense')),
							Button(h, 'secondary')
								.attr('type', 'submit')
								.attrs({ name: 'itemType', value: 'discount' })
								.disabled(model.isAdding)
								.children(t('item.addDiscount'))
						),
					h.p
						.attr('role', 'status')
						.class('text-sm text-muted-foreground')
						.children(model.notice)
				),
		})
	},
})
