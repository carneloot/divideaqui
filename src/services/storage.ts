import { Context, Effect, Layer, Schema } from 'effect'

import { type ExpenseGroup, ExpenseGroupSchema } from '../types'

export const SettingsSchema = Schema.Struct({
	currency: Schema.String,
	pixKey: Schema.optional(Schema.String),
	language: Schema.optional(Schema.String),
	theme: Schema.Literals(['system', 'dark', 'light']),
})
export type Settings = Schema.Schema.Type<typeof SettingsSchema>

export const AccordionStateSchema = Schema.Struct({
	people: Schema.Boolean,
	tip: Schema.Boolean,
	item: Schema.Boolean,
	items: Schema.Boolean,
	summary: Schema.Boolean,
})
export type AccordionState = Schema.Schema.Type<typeof AccordionStateSchema>

export const StorageDataSchema = Schema.Struct({
	groups: Schema.Array(ExpenseGroupSchema),
	settings: SettingsSchema,
	accordion: AccordionStateSchema,
})
export type StorageData = Schema.Schema.Type<typeof StorageDataSchema>

export const defaultStorageData: StorageData = {
	groups: [],
	settings: { currency: 'BRL', theme: 'system' },
	accordion: {
		people: true,
		tip: true,
		item: true,
		items: true,
		summary: true,
	},
}

const SharedSettingsSchema = Schema.Struct({
	currency: SettingsSchema.fields.currency,
	language: SettingsSchema.fields.language,
	theme: SettingsSchema.fields.theme,
})
const ExportDataSchema = Schema.Struct({
	groups: Schema.Array(ExpenseGroupSchema),
	settings: SharedSettingsSchema,
	version: Schema.Literal('1.0.0'),
})

/** Pure codec effect: no storage access and no PIX key in the wire data. */
export const exportData = Effect.fn('Storage.exportData')(
	function* (groups: readonly ExpenseGroup[], settings: Settings) {
		const json = yield* Schema.encodeEffect(
			Schema.fromJsonString(ExportDataSchema)
		)({
			groups,
			settings: {
				currency: settings.currency,
				language: settings.language,
				theme: settings.theme,
			},
			version: '1.0.0',
		})
		return yield* Effect.tryPromise({
			try: async () => {
				const stream = new Blob([json])
					.stream()
					.pipeThrough(new CompressionStream('deflate'))
				const compressed = new Uint8Array(
					await new Response(stream).arrayBuffer()
				)
				let binary = ''
				for (let i = 0; i < compressed.length; i += 8192) {
					binary += String.fromCharCode(...compressed.subarray(i, i + 8192))
				}
				return btoa(binary)
			},
			catch: (cause) => cause,
		})
	},
	Effect.mapError((cause) => new StorageError({ operation: 'export', cause }))
)

/** Import replaces shareable settings, but only local settings supply PIX. */
export const importData = Effect.fn('Storage.importData')(
	function* (dataString: string, currentSettings: Settings) {
		const json = yield* Effect.tryPromise({
			try: async () => {
				const bytes = Uint8Array.from(atob(dataString), (char) =>
					char.charCodeAt(0)
				)
				const stream = new Blob([bytes])
					.stream()
					.pipeThrough(new DecompressionStream('deflate'))
				return new Response(stream).text()
			},
			catch: (cause) => cause,
		})
		const data = yield* Schema.decodeUnknownEffect(
			Schema.fromJsonString(ExportDataSchema)
		)(json)
		const settings = yield* Schema.decodeUnknownEffect(SettingsSchema)({
			...data.settings,
			pixKey: currentSettings.pixKey,
		})
		return { groups: data.groups, settings }
	},
	Effect.mapError((cause) => new StorageError({ operation: 'import', cause }))
)

export class StorageError extends Schema.TaggedError<StorageError>()(
	'StorageError',
	{
		operation: Schema.String,
		cause: Schema.Defect(),
	}
) {}

export class Storage extends Context.Service<
	Storage,
	{
		readonly load: Effect.Effect<StorageData, StorageError>
		readonly save: (data: StorageData) => Effect.Effect<void, StorageError>
	}
>()('divideaqui/Storage') {
	static get layer(): Layer.Layer<Storage> {
		return StorageLive
	}
}

const StorageLive: Layer.Layer<Storage> = Layer.sync(Storage, () => {
	const load = Effect.fn('Storage.load')(function* () {
		const raw = yield* Effect.try({
			try: () => ({
				groups: localStorage.getItem('expense-groups'),
				settings: localStorage.getItem('settings'),
				accordion: localStorage.getItem('accordion-states'),
			}),
			catch: (cause) => new StorageError({ operation: 'load', cause }),
		})
		const groups =
			raw.groups === null
				? defaultStorageData.groups
				: yield* Schema.decodeUnknownEffect(
						Schema.fromJsonString(StorageDataSchema.fields.groups)
					)(raw.groups).pipe(
						Effect.mapError(
							(cause) =>
								new StorageError({ operation: 'load expense-groups', cause })
						)
					)
		const settings =
			raw.settings === null
				? defaultStorageData.settings
				: yield* Schema.decodeUnknownEffect(
						Schema.fromJsonString(SettingsSchema)
					)(raw.settings).pipe(
						Effect.mapError(
							(cause) => new StorageError({ operation: 'load settings', cause })
						)
					)
		const accordion =
			raw.accordion === null
				? defaultStorageData.accordion
				: yield* Schema.decodeUnknownEffect(
						Schema.fromJsonString(AccordionStateSchema)
					)(raw.accordion).pipe(
						Effect.mapError(
							(cause) =>
								new StorageError({ operation: 'load accordion-states', cause })
						)
					)
		return { groups, settings, accordion }
	})
	const save = Effect.fn('Storage.save')(function* (data: StorageData) {
		// Refuse to overwrite corrupt existing storage with initial/default state.
		yield* load()
		const validated = yield* Schema.decodeUnknownEffect(StorageDataSchema)(
			data
		).pipe(
			Effect.mapError((cause) => new StorageError({ operation: 'save', cause }))
		)
		yield* Effect.try({
			try: () => {
				const groups = JSON.stringify(validated.groups)
				const settings = JSON.stringify(validated.settings)
				const accordion = JSON.stringify(validated.accordion)
				localStorage.setItem('expense-groups', groups)
				localStorage.setItem('settings', settings)
				localStorage.setItem('accordion-states', accordion)
			},
			catch: (cause) => new StorageError({ operation: 'save', cause }),
		})
	})
	return Storage.of({ load: load(), save })
})
