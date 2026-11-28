import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Layer, Match, Schema } from 'effect'
import { trackEvent } from '../lib/analytics'
import { translator } from '../lib/i18n'
import {
	defaultStorageData,
	SettingsSchema,
	Storage,
	StorageDataSchema,
} from '../services/storage'
import {
	type ExpenseGroup,
	ExpenseGroupSchema,
	ItemSchema,
	PersonSchema,
} from '../types'

export const AppProviderMessage = UiSchema.TaggedEnum({
	SucceededLoad: { data: StorageDataSchema },
	SucceededSave: {},
	FailedStorage: { reason: Schema.String },
	RequestedCreateGroup: {},
	CompletedCreateGroup: { group: ExpenseGroupSchema },
	PickedGroup: { id: Schema.String },
	RequestedRenameGroup: { id: Schema.String, name: Schema.String },
	RequestedDeleteGroup: { id: Schema.String },
	RequestedAddPerson: { groupId: Schema.String, person: PersonSchema },
	RequestedRemovePerson: { groupId: Schema.String, id: Schema.String },
	RequestedAddItem: { groupId: Schema.String, item: ItemSchema },
	RequestedRemoveItem: { groupId: Schema.String, id: Schema.String },
	RequestedTip: { groupId: Schema.String, value: Schema.Number },
	RequestedPaymentGroups: {
		groupId: Schema.String,
		groups: Schema.Array(Schema.Array(Schema.String)),
	},
	RequestedSettings: { settings: SettingsSchema },
	ToggledPanel: {
		panel: Schema.Literals(['people', 'tip', 'item', 'items', 'summary']),
	},
	RequestedImport: {
		groups: Schema.Array(ExpenseGroupSchema),
		settings: SettingsSchema,
	},
})

const AppProviderModel = Schema.Struct({
	...StorageDataSchema.fields,
	selectedGroupId: Schema.NullOr(Schema.String),
	isLoaded: Schema.Boolean,
	error: Schema.String,
})
type AppProviderModel = typeof AppProviderModel.Type

class LoadData extends Command.Service<LoadData>()('app/LoadData', {
	success: AppProviderMessage,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const storage = yield* Storage
			return () =>
				storage.load.pipe(
					Effect.match({
						onSuccess: (data) => AppProviderMessage.SucceededLoad({ data }),
						onFailure: (error) =>
							AppProviderMessage.FailedStorage({ reason: String(error) }),
					})
				)
		})
	)
}

class SaveData extends Command.Service<SaveData>()('app/SaveData', {
	args: StorageDataSchema.fields,
	success: AppProviderMessage,
	mode: 'queue',
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const storage = yield* Storage
			return (data) =>
				storage.save(data).pipe(
					Effect.match({
						onSuccess: () => AppProviderMessage.SucceededSave(),
						onFailure: (error) =>
							AppProviderMessage.FailedStorage({ reason: String(error) }),
					})
				)
		})
	)
}

const CreateGroup = Command.make(
	'CreateGroup',
	{ args: { language: Schema.String, count: Schema.Number } },
	({ language, count }) =>
		Effect.sync(() => {
			trackEvent('group-created', { totalGroups: String(count + 1) })
			return AppProviderMessage.CompletedCreateGroup({
				group: {
					id: crypto.randomUUID(),
					name: translator(language)('group.newGroup'),
					people: [],
					items: [],
				},
			})
		})
)

function changeGroup(
	model: AppProviderModel,
	id: string,
	update: (group: ExpenseGroup) => ExpenseGroup
): AppProviderModel {
	return {
		...model,
		groups: model.groups.map((group) =>
			group.id === id ? update(group) : group
		),
	}
}

function reduce(
	model: AppProviderModel,
	message: typeof AppProviderMessage.Type
): AppProviderModel {
	return Match.value(message).pipe(
		Match.tagsExhaustive({
			SucceededLoad: (message) => ({
				...model,
				...message.data,
				isLoaded: true,
				selectedGroupId: message.data.groups[0]?.id ?? null,
			}),
			FailedStorage: (message) => ({ ...model, error: message.reason }),
			CompletedCreateGroup: (message) => ({
				...model,
				groups: [...model.groups, message.group],
				selectedGroupId: message.group.id,
			}),
			PickedGroup: (message) => ({ ...model, selectedGroupId: message.id }),
			RequestedRenameGroup: (message) =>
				message.name.trim()
					? changeGroup(model, message.id, (group) => ({
							...group,
							name: message.name.trim(),
						}))
					: model,
			RequestedDeleteGroup: (message) => {
				const groups = model.groups.filter((group) => group.id !== message.id)
				return {
					...model,
					groups,
					selectedGroupId:
						model.selectedGroupId === message.id
							? (groups[0]?.id ?? null)
							: model.selectedGroupId,
				}
			},
			RequestedAddPerson: (message) =>
				changeGroup(model, message.groupId, (group) => ({
					...group,
					people: [...group.people, message.person],
				})),
			RequestedRemovePerson: (message) =>
				changeGroup(model, message.groupId, (group) => ({
					...group,
					people: group.people.filter((person) => person.id !== message.id),
					items: group.items.map((item) => ({
						...item,
						selectedPeople: item.selectedPeople.filter(
							(id) => id !== message.id
						),
					})),
					paymentGroups: (group.paymentGroups ?? [])
						.map((members) => members.filter((id) => id !== message.id))
						.filter((members) => members.length > 0),
				})),
			RequestedAddItem: (message) =>
				changeGroup(model, message.groupId, (group) => ({
					...group,
					items: [...group.items, message.item],
				})),
			RequestedRemoveItem: (message) =>
				changeGroup(model, message.groupId, (group) => ({
					...group,
					items: group.items.filter((item) => item.id !== message.id),
				})),
			RequestedTip: (message) =>
				changeGroup(model, message.groupId, (group) => ({
					...group,
					tipPercentage: Math.max(0, message.value),
				})),
			RequestedPaymentGroups: (message) =>
				changeGroup(model, message.groupId, (group) => ({
					...group,
					paymentGroups: message.groups,
				})),
			RequestedSettings: (message) => ({
				...model,
				settings: message.settings,
			}),
			ToggledPanel: (message) => ({
				...model,
				accordion: {
					...model.accordion,
					[message.panel]: !model.accordion[message.panel],
				},
			}),
			RequestedImport: (message) => ({
				...model,
				groups: message.groups,
				settings: { ...message.settings, pixKey: model.settings.pixKey },
				selectedGroupId:
					message.groups.find((group) => group.id === model.selectedGroupId)
						?.id ??
					message.groups[0]?.id ??
					null,
			}),
			RequestedCreateGroup: () => model,
			SucceededSave: () => ({ ...model, error: '' }),
		})
	)
}

export const AppProvider = Html.component({
	name: 'AppProvider',
	model: AppProviderModel,
	message: AppProviderMessage,
	restore: false,
	shares: {
		value: ({ model }) => ({
			...model,
			group:
				model.groups.find((group) => group.id === model.selectedGroupId) ??
				null,
		}),
		receives: [
			'RequestedCreateGroup',
			'PickedGroup',
			'RequestedRenameGroup',
			'RequestedDeleteGroup',
			'RequestedAddPerson',
			'RequestedRemovePerson',
			'RequestedAddItem',
			'RequestedRemoveItem',
			'RequestedTip',
			'RequestedPaymentGroups',
			'RequestedSettings',
			'ToggledPanel',
			'RequestedImport',
		],
	},
}).make({
	init: ($) =>
		$.set({
			...defaultStorageData,
			selectedGroupId: null,
			isLoaded: false,
			error: '',
		}).run(LoadData.make()),
	update: ($, message) => {
		if (message._tag === 'RequestedCreateGroup')
			return $.model.isLoaded
				? $.run(
						CreateGroup.make({
							language: $.model.settings.language ?? 'pt-BR',
							count: $.model.groups.length,
						})
					)
				: $.model
		const next = reduce($.model, message)
		if (
			message._tag === 'SucceededSave' ||
			!next.isLoaded ||
			message._tag === 'SucceededLoad' ||
			message._tag === 'FailedStorage' ||
			message._tag === 'PickedGroup' ||
			next === $.model
		)
			return next
		return $.set(next).run(
			SaveData.make({
				groups: next.groups,
				settings: next.settings,
				accordion: next.accordion,
			})
		)
	},
})

export const AppServices = Layer.merge(LoadData.layer, SaveData.layer).pipe(
	Layer.provide(Storage.layer)
)
