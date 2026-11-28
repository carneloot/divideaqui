import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Match, Schema } from 'effect'

import { translator } from '../lib/i18n'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { PersonSchema } from '../types'
import { Button, Empty, Field, Input, Panel, Select } from './ui'

const PeopleManagerMessage = UiSchema.TaggedEnum({
	UpdatedName: { value: Schema.String },
	SubmittedPerson: {},
	CompletedCreatePerson: { person: PersonSchema },
	ClickedRemove: { id: Schema.String },
	ToggledPeople: {},
	ToggledPaymentGroups: {},
	ClickedCreatePaymentGroup: {},
	ClickedRemovePaymentGroup: { index: Schema.Number },
	PickedPaymentGroup: { id: Schema.String, value: Schema.String },
})

const CreatePerson = Command.make(
	'CreatePerson',
	{ args: { name: Schema.String } },
	({ name }) =>
		Effect.sync(() =>
			PeopleManagerMessage.CompletedCreatePerson({
				person: { id: crypto.randomUUID(), name },
			})
		)
)

export const PeopleManager = Html.component({
	name: 'PeopleManager',
	model: Schema.Struct({
		name: Schema.String,
		showPaymentGroups: Schema.Boolean,
		isAdding: Schema.Boolean,
	}),
	message: PeopleManagerMessage,
	reads: { provider: AppProvider },
}).make({
	init: () => ({ name: '', showPaymentGroups: false, isAdding: false }),
	update: ($, message) => {
		const group = $.reads.provider.group
		if (!group) return $.model
		return Match.value(message).pipe(
			Match.tagsExhaustive({
				UpdatedName: (message) => $.evolve({ name: message.value }),
				SubmittedPerson: () =>
					$.model.name.trim() && !$.model.isAdding
						? $.evolve({ name: '', isAdding: true }).run(
								CreatePerson.make({ name: $.model.name.trim() })
							)
						: $.model,
				CompletedCreatePerson: (message) =>
					$.evolve({ isAdding: false }).send(
						AppProvider,
						AppProviderMessage.RequestedAddPerson({
							groupId: group.id,
							person: message.person,
						})
					),
				ClickedRemove: (message) =>
					$.send(
						AppProvider,
						AppProviderMessage.RequestedRemovePerson({
							groupId: group.id,
							id: message.id,
						})
					),
				ToggledPeople: () =>
					$.send(
						AppProvider,
						AppProviderMessage.ToggledPanel({ panel: 'people' })
					),
				ToggledPaymentGroups: () =>
					$.evolve({ showPaymentGroups: !$.model.showPaymentGroups }),
				ClickedCreatePaymentGroup: () =>
					$.send(
						AppProvider,
						AppProviderMessage.RequestedPaymentGroups({
							groupId: group.id,
							groups: [...(group.paymentGroups ?? []), []],
						})
					),
				ClickedRemovePaymentGroup: (message) =>
					$.send(
						AppProvider,
						AppProviderMessage.RequestedPaymentGroups({
							groupId: group.id,
							groups: (group.paymentGroups ?? []).filter(
								(_, index) => index !== message.index
							),
						})
					),
				PickedPaymentGroup: (message) => {
					if (!group.people.some((person) => person.id === message.id))
						return $.model
					const groups = (group.paymentGroups ?? []).map((members) =>
						members.filter((id) => id !== message.id)
					)
					if (message.value !== '') {
						const index = Number(message.value)
						if (!Number.isInteger(index) || index < 0 || index >= groups.length)
							return $.model
						groups[index] = [...groups[index], message.id]
					}
					return $.send(
						AppProvider,
						AppProviderMessage.RequestedPaymentGroups({
							groupId: group.id,
							groups,
						})
					)
				},
			})
		)
	},
	view: (h, model) => {
		const { group, groups, settings, accordion } = h.reads.provider
		if (!group) return h.div()
		const t = translator(settings.language)
		const suggestions = [
			...new Set(
				groups
					.filter((other) => other.id !== group.id)
					.flatMap((other) => other.people.map((person) => person.name))
			),
		]
			.filter(
				(name) =>
					!group.people.some(
						(person) => person.name.toLowerCase() === name.toLowerCase()
					)
			)
			.sort()
		const paymentGroups = group.paymentGroups ?? []
		return Panel(h, {
			id: 'people-panel',
			title: t('people.title'),
			subtitle: t('people.subtitle'),
			open: accordion.people,
			toggle: PeopleManagerMessage.ToggledPeople(),
			children: [
				h.form
					.class('flex flex-col items-end gap-3 sm:flex-row')
					.on('submit', PeopleManagerMessage.SubmittedPerson())
					.children(
						h.div.class('w-full flex-1').children(
							Field(
								h,
								t('summary.person'),
								Input(h)
									.id('person-name')
									.attrs({
										placeholder: t('people.placeholder'),
										list: 'previous-people',
										required: '',
									})
									.value(model.name)
									.on('input', ({ value }) =>
										PeopleManagerMessage.UpdatedName({ value })
									)
							),
							h.datalist
								.id('previous-people')
								.children(
									suggestions.map((name) => h.option.attr('value', name))
								)
						),
						Button(h)
							.attr('type', 'submit')
							.disabled(model.isAdding || !model.name.trim())
							.children(t('people.addPerson'))
					),
				group.people.length === 0
					? Empty(h, t('people.empty'))
					: h.ul.class('space-y-2').children(
							[...group.people]
								.sort((a, b) => a.name.localeCompare(b.name))
								.map((person) =>
									h.li
										.key(person.id)
										.class(
											'flex items-center justify-between gap-3 rounded-xl border bg-background px-4 py-2'
										)
										.children(
											h.span
												.class('min-w-0 break-words font-medium')
												.children(person.name),
											Button(h, 'secondary')
												.attr(
													'aria-label',
													t('people.remove', { name: person.name })
												)
												.on(
													'click',
													PeopleManagerMessage.ClickedRemove({ id: person.id })
												)
												.children('×')
										)
								)
						),
				group.people.length > 1 &&
					h.div.class('space-y-4').children(
						Button(h, 'secondary')
							.attr('aria-expanded', String(model.showPaymentGroups))
							.on('click', PeopleManagerMessage.ToggledPaymentGroups())
							.children(t('people.paymentGroups.title')),
						model.showPaymentGroups &&
							h.div.class('space-y-4 rounded-xl border bg-muted p-4').children(
								h.p
									.class('text-sm text-muted-foreground')
									.children(t('people.paymentGroups.subtitle')),
								paymentGroups.map((members, index) =>
									h.div
										.key(String(index))
										.class(
											'space-y-2 rounded-xl border-2 border-dashed border-primary/30 bg-background p-3'
										)
										.dropTarget({ accepts: ['text/plain'], dropEffect: 'move' })
										.on('drop', ({ data }) =>
											PeopleManagerMessage.PickedPaymentGroup({
												id: data['text/plain'] ?? '',
												value: String(index),
											})
										)
										.children(
											h.div.class('flex items-center justify-between').children(
												h.h3
													.class('font-medium')
													.children(
														`${t('people.paymentGroups.group')} ${index + 1}`
													),
												Button(h, 'secondary')
													.attr(
														'aria-label',
														`${t('group.delete')} ${t('people.paymentGroups.group')} ${index + 1}`
													)
													.on(
														'click',
														PeopleManagerMessage.ClickedRemovePaymentGroup({
															index,
														})
													)
													.children('×')
											),
											h.div.class('flex flex-wrap gap-2').children(
												members.map((id) =>
													h.span
														.key(id)
														.class('rounded-lg border bg-muted p-3')
														.draggable({ 'text/plain': id })
														.children(
															group.people.find((person) => person.id === id)
																?.name ?? ''
														)
												)
											)
										)
								),
								h.div
									.class('space-y-3')
									.dropTarget({ accepts: ['text/plain'], dropEffect: 'move' })
									.on('drop', ({ data }) =>
										PeopleManagerMessage.PickedPaymentGroup({
											id: data['text/plain'] ?? '',
											value: '',
										})
									)
									.children(
										h.h3.class('font-medium').children(t('people.title')),
										group.people.map((person) =>
											h.div
												.key(person.id)
												.class('grid gap-2 sm:grid-cols-2 sm:items-center')
												.children(
													h.span
														.class(
															'cursor-grab rounded-lg border bg-background p-3'
														)
														.draggable({ 'text/plain': person.id })
														.children(person.name),
													Select(h)
														.attr(
															'aria-label',
															`${t('people.paymentGroups.title')}: ${person.name}`
														)
														.value(
															String(
																paymentGroups.findIndex((members) =>
																	members.includes(person.id)
																)
															).replace('-1', '')
														)
														.on('change', ({ value }) =>
															PeopleManagerMessage.PickedPaymentGroup({
																id: person.id,
																value,
															})
														)
														.children(
															h.option
																.attr('value', '')
																.children(t('people.paymentGroups.unassigned')),
															paymentGroups.map((_, index) =>
																h.option
																	.attr('value', String(index))
																	.children(
																		`${t('people.paymentGroups.group')} ${index + 1}`
																	)
															)
														)
												)
										)
									),
								Button(h, 'secondary')
									.on('click', PeopleManagerMessage.ClickedCreatePaymentGroup())
									.children(t('people.paymentGroups.createGroup'))
							)
					),
			],
		})
	},
})
