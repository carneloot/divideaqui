import { Subscription, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Schema, Stream } from 'effect'

import { GroupManager } from './components/GroupManager'
import { InstructionsPanel } from './components/InstructionsPanel'
import { SettingsModal } from './components/SettingsModal'
import { Button, Card, Field, Modal, Select } from './components/ui'
import { translator } from './lib/i18n'
import { AppProvider, AppProviderMessage } from './store/AppProvider'

const currentYear = new Date().getFullYear()

const Message = UiSchema.TaggedEnum({
	Created: {},
	Picked: { id: Schema.String },
	OpenedHelp: {},
	ClosedHelp: {},
})

const Preferences = Html.component({
	name: 'Preferences',
	props: Schema.Struct({ theme: Schema.String, language: Schema.String }),
	model: Schema.Null,
	message: Schema.Never,
}).make({
	init: () => null,
	update: ($) => $.model,
	subscriptions: ({ props }) => [
		Subscription.make(
			'preferences',
			[props.theme, props.language],
			([theme, language]) =>
				Stream.fromEffect(
					Effect.acquireRelease(
						Effect.sync(() => {
							const media = matchMedia('(prefers-color-scheme: dark)')
							const apply = () =>
								document.documentElement.classList.toggle(
									'dark',
									theme === 'dark' || (theme === 'system' && media.matches)
								)
							apply()
							document.documentElement.lang = String(language)
							media.addEventListener('change', apply)
							return () => media.removeEventListener('change', apply)
						}),
						(cleanup) => Effect.sync(cleanup)
					).pipe(Effect.andThen(Effect.never))
				).pipe(Stream.scoped)
		),
	],
	view: (h) => h.span,
})

const AppContent = Html.component({
	name: 'AppContent',
	model: Schema.Struct({ help: Schema.Boolean }),
	message: Message,
	reads: { provider: AppProvider },
}).make({
	init: () => ({ help: false }),
	update: {
		Created: ($) =>
			$.send(AppProvider, AppProviderMessage.RequestedCreateGroup()),
		Picked: ($, { id }) =>
			$.send(AppProvider, AppProviderMessage.PickedGroup({ id })),
		OpenedHelp: ($) => $.evolve({ help: true }),
		ClosedHelp: ($) => $.evolve({ help: false }),
	},
	view: (h, model) => {
		const { groups, group, selectedGroupId, settings, isLoaded, error } =
			h.reads.provider
		const t = translator(settings.language)
		return h.div
			.class('flex min-h-dvh flex-col bg-muted/30 text-foreground')
			.children(
				Preferences(h, {
					props: {
						theme: settings.theme,
						language: settings.language ?? 'pt-BR',
					},
				}),
				h.header
					.class(
						'mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6'
					)
					.children(
						h.h1
							.class('text-3xl font-semibold tracking-tight')
							.children('💸 ', t('app.title')),
						h.div
							.class('flex items-center gap-2')
							.children(
								Button(h, 'secondary')
									.on('click', Message.OpenedHelp())
									.children(t('instructions.help')),
								SettingsModal(h, {})
							)
					),
				h.main.class('mx-auto w-full max-w-6xl flex-1 space-y-8 p-4').children(
					error &&
						h.p
							.attr('role', 'alert')
							.class(
								'rounded-xl border border-destructive bg-card p-4 text-destructive'
							)
							.children(t('settings.storageError')),
					groups.length > 0 &&
						Card(h)
							.class(
								'flex flex-col gap-4 md:flex-row md:items-center md:justify-between'
							)
							.children(
								h.div
									.class('space-y-1')
									.children(
										h.p
											.class(
												'text-xs font-semibold uppercase tracking-widest text-muted-foreground'
											)
											.children(t('group.activeGroup')),
										h.h2
											.class('text-xl font-semibold')
											.children(t('group.chooseWork'))
									),
								h.div
									.class(
										'flex w-full flex-col gap-3 sm:flex-row sm:items-end md:max-w-lg'
									)
									.children(
										Field(
											h,
											t('group.selectGroup'),
											Select(h)
												.id('group-select')
												.value(selectedGroupId ?? '')
												.on('change', ({ value }) =>
													Message.Picked({ id: value })
												)
												.children(
													groups.map((g) =>
														h.option
															.key(g.id)
															.attr('value', g.id)
															.children(g.name)
													)
												)
										),
										Button(h)
											.on('click', Message.Created())
											.children('+ ', t('group.newGroup'))
									)
							),
					group
						? GroupManager(h, { key: group.id })
						: Card(h)
								.class('space-y-5 py-10 text-center')
								.children(
									h.h2
										.class('text-3xl font-semibold')
										.children(t('welcome.title')),
									h.p
										.class('text-lg text-muted-foreground')
										.children(t('welcome.subtitle')),
									Button(h)
										.disabled(!isLoaded)
										.on('click', Message.Created())
										.children(t('welcome.button')),
									h.p
										.class('text-sm text-muted-foreground')
										.children(t('welcome.hint'))
								),
					!group &&
						h.details
							.class('rounded-xl bg-card p-6 shadow-md ring-1 ring-ring')
							.children(
								h.summary
									.class('min-h-11 cursor-pointer text-xl font-semibold')
									.children(t('instructions.title')),
								InstructionsPanel(h, settings.language)
							)
				),
				h.footer.class('mt-8 border-t bg-muted/50').children(
					h.div
						.class(
							'mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row'
						)
						.children(
							h.div.children(
								h.p.children(`© ${currentYear} `, t('footer.copyright')),
								h.p.class('text-xs').children(t('footer.license'))
							),
							h.a
								.attrs({
									href: 'https://github.com/carneloot/divideaqui',
									target: '_blank',
									rel: 'noopener noreferrer',
								})
								.class(
									'inline-flex min-h-11 items-center underline underline-offset-4'
								)
								.children(t('footer.viewOnGitHub'))
						)
				),
				Modal(h, {
					key: 'help',
					open: model.help,
					title: t('instructions.title'),
					close: Message.ClosedHelp(),
					children: InstructionsPanel(h, settings.language),
				})
			)
	},
})

export const App = Html.component({
	name: 'App',
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) => AppProvider(h, { view: () => AppContent(h, {}) }),
})
