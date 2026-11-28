import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Match, Schema } from 'effect'
import { translator } from '../lib/i18n'
import { exportData, importData, SettingsSchema } from '../services/storage'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { ExpenseGroupSchema } from '../types'
import { ShareButton } from './ShareButton'
import { Button, Field, Input, Modal, Select, Textarea } from './ui'

const Message = UiSchema.TaggedEnum({
	Opened: {},
	Closed: {},
	ChangedSetting: {
		field: Schema.Literals(['currency', 'language', 'theme', 'pixKey']),
		value: Schema.String,
	},
	RequestedExport: {},
	Exported: { text: Schema.String },
	ChangedImport: { text: Schema.String },
	RequestedImport: {},
	CancelledImport: {},
	ConfirmedImport: {},
	Imported: {
		groups: Schema.Array(ExpenseGroupSchema),
		settings: SettingsSchema,
	},
	Failed: { operation: Schema.Literals(['export', 'import']) },
})
const Export = Command.make(
	'Export',
	{
		args: {
			groups: Schema.Array(ExpenseGroupSchema),
			settings: SettingsSchema,
		},
	},
	({ groups, settings }) =>
		exportData(groups, settings).pipe(
			Effect.match({
				onSuccess: (text) => Message.Exported({ text }),
				onFailure: () => Message.Failed({ operation: 'export' }),
			})
		)
)
const Import = Command.make(
	'Import',
	{ args: { text: Schema.String, settings: SettingsSchema } },
	({ text, settings }) =>
		importData(text, settings).pipe(
			Effect.match({
				onSuccess: (data) => Message.Imported(data),
				onFailure: () => Message.Failed({ operation: 'import' }),
			})
		)
)
const currencies = [
	'USD',
	'BRL',
	'EUR',
	'GBP',
	'JPY',
	'CAD',
	'AUD',
	'CHF',
	'CNY',
	'INR',
	'MXN',
	'SGD',
]

export const SettingsModal = Html.component({
	name: 'SettingsModal',
	model: Schema.Struct({
		open: Schema.Boolean,
		confirm: Schema.Boolean,
		busy: Schema.Boolean,
		exportText: Schema.String,
		importText: Schema.String,
		notice: Schema.String,
	}),
	message: Message,
	reads: { provider: AppProvider },
}).make({
	init: () => ({
		open: false,
		confirm: false,
		busy: false,
		exportText: '',
		importText: '',
		notice: '',
	}),
	update: ($, message) => {
		const { settings, groups } = $.reads.provider
		const t = translator(settings.language)
		return Match.value(message).pipe(
			Match.tagsExhaustive({
				Opened: () => $.evolve({ open: true, notice: '' }),
				Closed: () =>
					$.model.busy
						? $.model
						: $.evolve({ open: false, confirm: false, exportText: '' }),
				ChangedSetting: (message) => {
					if (
						message.field === 'theme' &&
						!['light', 'dark', 'system'].includes(message.value)
					)
						return $.model
					const next = Schema.decodeUnknownOption(SettingsSchema)({
						...settings,
						[message.field]: message.value,
					})
					return next._tag === 'Some'
						? $.send(
								AppProvider,
								AppProviderMessage.RequestedSettings({ settings: next.value })
							)
						: $.model
				},
				RequestedExport: () =>
					$.model.busy
						? $.model
						: $.evolve({ busy: true, notice: '' }).run(
								Export.make({ groups, settings })
							),
				Exported: (message) =>
					$.evolve({
						exportText: message.text,
						busy: false,
						notice: t('settings.readyToCopy'),
					}),
				ChangedImport: (message) =>
					$.evolve({ importText: message.text, notice: '' }),
				RequestedImport: () =>
					$.evolve(
						$.model.importText.trim()
							? { confirm: true }
							: { notice: t('settings.pasteExportText') }
					),
				CancelledImport: () => $.evolve({ confirm: false }),
				ConfirmedImport: () =>
					$.model.busy
						? $.model
						: $.evolve({ busy: true }).run(
								Import.make({ text: $.model.importText.trim(), settings })
							),
				Imported: (message) =>
					$.evolve({
						busy: false,
						confirm: false,
						importText: '',
						exportText: '',
						notice: t('settings.importSuccess'),
					}).send(
						AppProvider,
						AppProviderMessage.RequestedImport({
							groups: message.groups,
							settings: message.settings,
						})
					),
				Failed: (message) =>
					$.evolve({
						busy: false,
						confirm: false,
						notice: t(
							message.operation === 'export'
								? 'settings.failedToExport'
								: 'settings.failedToImport'
						),
					}),
			})
		)
	},
	view: (h, model) => {
		const { settings, isLoaded } = h.reads.provider
		const t = translator(settings.language)
		return h.div.children(
			Button(h, 'secondary')
				.disabled(!isLoaded)
				.on('click', Message.Opened())
				.children(t('app.settings')),
			Modal(h, {
				key: 'settings',
				open: model.open,
				title: t('settings.title'),
				close: Message.Closed(),
				children: h.div.class('space-y-5').children(
					Field(
						h,
						t('app.language'),
						Select(h)
							.id('language')
							.value(settings.language ?? 'pt-BR')
							.on('change', ({ value }) =>
								Message.ChangedSetting({ field: 'language', value })
							)
							.children(
								h.option.attr('value', 'pt-BR').children('Português'),
								h.option.attr('value', 'en').children('English')
							)
					),
					Field(
						h,
						t('settings.theme'),
						Select(h)
							.id('theme')
							.value(settings.theme)
							.on('change', ({ value }) =>
								Message.ChangedSetting({ field: 'theme', value })
							)
							.children(
								['light', 'dark', 'system'].map((value) =>
									h.option
										.key(value)
										.attr('value', value)
										.children(
											t(
												`settings.theme${value[0].toUpperCase()}${value.slice(1)}`
											)
										)
								)
							)
					),
					Field(
						h,
						t('settings.currency'),
						Select(h)
							.id('currency')
							.value(settings.currency)
							.on('change', ({ value }) =>
								Message.ChangedSetting({ field: 'currency', value })
							)
							.children(
								currencies.map((value) =>
									h.option.key(value).attr('value', value).children(value)
								)
							)
					),
					Field(
						h,
						t('settings.pixKey'),
						Input(h)
							.id('pix-key')
							.attrs({
								placeholder: t('settings.pixKeyPlaceholder'),
								autocomplete: 'off',
							})
							.value(settings.pixKey ?? '')
							.on('input', ({ value }) =>
								Message.ChangedSetting({ field: 'pixKey', value })
							)
					),
					h.p
						.class('text-sm text-muted-foreground')
						.children(t('settings.pixKeyHint')),
					h.h3
						.class('border-t pt-4 text-lg font-semibold')
						.children(t('settings.dataManagement')),
					h.p
						.class('text-sm text-muted-foreground')
						.children(t('settings.dataManagementHint')),
					Button(h, 'secondary')
						.disabled(model.busy)
						.on('click', Message.RequestedExport())
						.children(t('settings.generateExport')),
					model.exportText &&
						h.div.class('space-y-3').children(
							Field(
								h,
								t('settings.exportText'),
								Textarea(h).attr('readonly', '').value(model.exportText)
							),
							ShareButton(h, {
								props: {
									text: model.exportText,
									title: 'Divide Aqui',
									label: t('pix.copy'),
									language: settings.language ?? 'pt-BR',
									copyOnly: true,
									location: 'export',
								},
							})
						),
					Field(
						h,
						t('settings.importText'),
						Textarea(h)
							.id('import-data')
							.attr('placeholder', t('settings.importTextPlaceholder'))
							.value(model.importText)
							.on('input', ({ value }) =>
								Message.ChangedImport({ text: value })
							)
					),
					model.confirm
						? h.div
								.class('space-y-3 rounded-xl border border-destructive p-4')
								.children(
									h.h4
										.class('font-semibold')
										.children(t('settings.confirmImport')),
									h.p
										.class('text-sm')
										.children(t('settings.confirmImportMessage')),
									h.div.class('flex gap-3').children(
										Button(h, 'secondary')
											.disabled(model.busy)
											.on('click', Message.CancelledImport())
											.children(t('group.cancel')),
										Button(h, 'danger')
											.disabled(model.busy)
											.on('click', Message.ConfirmedImport())
											.children(
												t(model.busy ? 'settings.importing' : 'settings.import')
											)
									)
								)
						: Button(h)
								.disabled(model.busy)
								.on('click', Message.RequestedImport())
								.children(t('settings.importData')),
					h.p.attr('role', 'status').class('text-sm').children(model.notice)
				),
			})
		)
	},
})
