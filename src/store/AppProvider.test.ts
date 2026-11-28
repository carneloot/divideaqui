import { Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing'
import { TestHost } from '@effect/ui/testing'
import { Deferred, Effect, Layer, Schema } from 'effect'
import { describe, expect, it, vi } from 'vitest'

import {
	defaultStorageData,
	Storage,
	type StorageData,
	StorageError,
} from '../services/storage'
import { AppProvider, AppProviderMessage, AppServices } from './AppProvider'

// The analytics tracker only ships a browser entry point.
vi.mock('../lib/analytics', () => ({ trackEvent: () => {} }))

const Controls = Html.component({
	name: 'Controls',
	model: Schema.Null,
	message: AppProvider.receives,
	reads: { provider: AppProvider },
}).make({
	init: () => null,
	update: ($, message) => $.send(AppProvider, message),
	view: (h) =>
		h.div.children(
			h.output.children(JSON.stringify(h.reads.provider)),
			h.button
				.on('click', AppProviderMessage.RequestedCreateGroup())
				.children('Create'),
			['EUR', 'USD'].map((currency) =>
				h.button
					.on(
						'click',
						AppProviderMessage.RequestedSettings({
							settings: { ...h.reads.provider.settings, currency },
						})
					)
					.children(currency)
			)
		),
})

const Harness = Html.component({
	name: 'Harness',
	model: Schema.Null,
	message: Schema.Never,
}).make({
	init: () => null,
	update: ($) => $.model,
	view: (h) => AppProvider(h, { view: () => Controls(h, {}) }),
})

const initial: StorageData = {
	...defaultStorageData,
	settings: {
		currency: 'BRL',
		language: 'en',
		theme: 'dark',
		pixKey: 'device',
	},
}
const status = HtmlLocator.role('status')

describe('AppProvider message flows', () => {
	it('keeps a failed startup unloaded and refuses to create or save defaults', async () => {
		await Effect.gen(function* () {
			const storage = Storage.of({
				load: Effect.fail(
					new StorageError({ operation: 'load settings', cause: 'corrupt' })
				),
				save: () => Effect.die('A failed startup must not write defaults'),
			})
			const play = yield* HtmlPlay.make(
				Harness.pipe(
					Component.provide(
						AppServices.pipe(Layer.provide(Layer.succeed(Storage, storage)))
					)
				),
				{}
			)
			yield* play.click('Create')
			yield* play.expect(status).toHaveText(
				JSON.stringify({
					...defaultStorageData,
					selectedGroupId: null,
					isLoaded: false,
					error: 'StorageError',
					group: null,
				})
			)
			expect(play.root.pending()).toEqual([])
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer()), Effect.runPromise)
	})

	it('persists queued edits in order when an earlier save is delayed', async () => {
		await Effect.gen(function* () {
			const release = yield* Deferred.make<void>()
			let saved = initial
			const storage = Storage.of({
				load: Effect.succeed(initial),
				save: (data) =>
					Effect.gen(function* () {
						if (data.settings.currency === 'EUR') yield* Deferred.await(release)
						saved = data
					}),
			})
			const play = yield* HtmlPlay.make(
				Harness.pipe(
					Component.provide(
						AppServices.pipe(Layer.provide(Layer.succeed(Storage, storage)))
					)
				),
				{}
			)
			yield* play.click('EUR')
			yield* play.click('USD')
			expect(saved).toEqual(initial)
			yield* Deferred.succeed(release, undefined)
			yield* TestHost.settle
			const latest = {
				...initial,
				settings: { ...initial.settings, currency: 'USD' },
			}
			expect(saved).toEqual(latest)
			yield* play.expect(status).toHaveText(
				JSON.stringify({
					...latest,
					selectedGroupId: null,
					isLoaded: true,
					error: '',
					group: null,
				})
			)
			expect(play.root.pending()).toEqual([])
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer()), Effect.runPromise)
	})

	it('completes group creation, selects the new group, and persists it', async () => {
		await Effect.gen(function* () {
			let saved = initial
			const storage = Storage.of({
				load: Effect.succeed(initial),
				save: (data) =>
					Effect.sync(() => {
						saved = data
					}),
			})
			const play = yield* HtmlPlay.make(
				Harness.pipe(
					Component.provide(
						AppServices.pipe(Layer.provide(Layer.succeed(Storage, storage)))
					)
				),
				{}
			)
			yield* play.click('Create')
			expect(saved.groups).toEqual([
				{ id: expect.any(String), name: 'New Group', people: [], items: [] },
			])
			const group = saved.groups[0]
			yield* play.expect(status).toHaveText(
				JSON.stringify({
					...saved,
					selectedGroupId: group?.id,
					isLoaded: true,
					error: '',
					group,
				})
			)
			expect(play.root.pending()).toEqual([])
		}).pipe(Effect.scoped, Effect.provide(TestHost.layer()), Effect.runPromise)
	})
})
