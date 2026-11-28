import { Effect, Schema } from 'effect'
import { deflateSync, inflateSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ExpenseGroupSchema } from '../types'
import {
	defaultStorageData,
	exportData,
	importData,
	Storage,
	StorageDataSchema,
	StorageError,
} from './storage'

const legacyGroup = {
	id: 'legacy',
	name: 'Almoço 🍽️',
	people: [{ id: 'ana', name: 'Ana' }],
	items: [
		{
			id: 'meal',
			name: 'Refeição',
			amount: 2,
			price: 12.5,
			type: 'expense',
			appliesToEveryone: false,
			selectedPeople: ['ana'],
		},
	],
	tipPercentage: 10,
	paymentGroups: [['ana']],
}
const legacySettings = {
	currency: 'EUR',
	language: 'pt-BR',
	theme: 'dark',
}
const legacyExport = {
	groups: [legacyGroup],
	settings: legacySettings,
	version: '1.0.0',
}
const localSettings = {
	...defaultStorageData.settings,
	pixKey: 'local-private-key',
}

function legacyEncode(data: unknown) {
	return deflateSync(JSON.stringify(data)).toString('base64')
}

function runStorage<A, E>(effect: Effect.Effect<A, E, Storage>) {
	return Effect.runPromise(effect.pipe(Effect.provide(Storage.layer)))
}

describe('export/import compatibility and privacy', () => {
	it('emits legacy version 1.0.0 zlib+base64 with explicit PIX omission', async () => {
		const group = Schema.decodeUnknownSync(ExpenseGroupSchema)(legacyGroup)
		const encoded = await Effect.runPromise(
			exportData([group], { ...localSettings, language: 'pt-BR' })
		)
		const json = inflateSync(Buffer.from(encoded, 'base64')).toString('utf8')
		expect(JSON.parse(json)).toEqual({
			groups: [legacyGroup],
			settings: { currency: 'BRL', theme: 'system', language: 'pt-BR' },
			version: '1.0.0',
		})
		expect(json).not.toContain('pixKey')
		expect(json).not.toContain(localSettings.pixKey)
		expect(json).not.toContain('accordion')
	})

	it.each([
		legacyEncode(legacyExport),
		// Fixed export generated with pako 2.1.0 before switching to native APIs.
		'eJxNkD1Ow0AQha+CpjaWEymNO5Ai2igKVZRiZL+YFfun3TXCsnwExBEoKHIFGiofCI7A2CJKynnv27dvpqcmuNZHKvc9qZpK0mi46igjywYy32njxpO7+f14+/75ehfDw3mNywu2fIXLMBwyUgnmKtWA9QXa4gg1nsZPJxob19pE5VKSg6rEXyzzVUap8xOLVw8bMYHea4W4c+sXhM5ZcY+sIzKK0KgS6s252dzpMPVIym8QKtjEzRRdyC/cGZkfzov/0zMekZKyjcg9VW0IsHKLktaPWymg2TbtHEM+3d5PUnrCvFHN4ZmGjKRZVM6KssiLvKDhDz14d0Y=',
	])(
		'reads legacy exports and preserves the local PIX key',
		async (encoded) => {
			const result = await Effect.runPromise(importData(encoded, localSettings))
			expect(result).toEqual({
				groups: [legacyGroup],
				settings: { ...legacySettings, pixKey: localSettings.pixKey },
			})
		}
	)

	it.each(['injected-key', { malicious: true }, null])(
		'never accepts an imported PIX value (%j)',
		async (pixKey) => {
			const encoded = legacyEncode({
				...legacyExport,
				settings: { ...legacySettings, pixKey },
			})
			const result = await Effect.runPromise(importData(encoded, localSettings))
			expect(result.settings.pixKey).toBe(localSettings.pixKey)
			const withoutLocalKey = await Effect.runPromise(
				importData(encoded, defaultStorageData.settings)
			)
			expect(withoutLocalKey.settings.pixKey).toBeUndefined()
		}
	)

	it('round-trips optional fields without requiring new wire fields', async () => {
		const group = Schema.decodeUnknownSync(ExpenseGroupSchema)({
			id: 'minimal',
			name: '',
			people: [],
			items: [],
		})
		const encoded = await Effect.runPromise(exportData([group], localSettings))
		const decoded = await Effect.runPromise(importData(encoded, localSettings))
		expect(decoded).toEqual({ groups: [group], settings: localSettings })
	})

	it('round-trips large Unicode exports across stream and base64 chunks', async () => {
		const group = Schema.decodeUnknownSync(ExpenseGroupSchema)({
			...legacyGroup,
			name: Array.from(
				{ length: 20_000 },
				(_, index) => `${index.toString(36)}:Almoço 🍽️`
			).join('|'),
		})
		const encoded = await Effect.runPromise(exportData([group], localSettings))
		const bytes = Buffer.from(encoded, 'base64')
		expect(bytes.length).toBeGreaterThan(8192)
		expect(JSON.parse(inflateSync(bytes).toString('utf8'))).toEqual({
			groups: [group],
			settings: { currency: 'BRL', theme: 'system' },
			version: '1.0.0',
		})
		const decoded = await Effect.runPromise(importData(encoded, localSettings))
		expect(decoded).toEqual({ groups: [group], settings: localSettings })
	})

	it.each([
		'not base64!',
		btoa('not zlib'),
		deflateSync('not json').toString('base64'),
		deflateSync(JSON.stringify(legacyExport))
			.subarray(0, -1)
			.toString('base64'),
		legacyEncode({ ...legacyExport, version: '2.0.0' }),
		legacyEncode({ ...legacyExport, groups: [{ id: 123 }] }),
		legacyEncode({
			...legacyExport,
			settings: { currency: 'USD', theme: 'invalid' },
		}),
	])(
		'reports malformed or incompatible imports through the error channel',
		async (encoded) => {
			const error = await Effect.runPromise(
				importData(encoded, localSettings).pipe(Effect.flip)
			)
			expect(error).toBeInstanceOf(StorageError)
			expect(error.operation).toBe('import')
		}
	)
})

describe('localStorage service', () => {
	let stored: Map<string, string>
	beforeEach(() => {
		stored = new Map()
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => stored.get(key) ?? null,
			setItem: (key: string, value: string) => {
				stored.set(key, value)
			},
		})
	})
	afterEach(() => vi.unstubAllGlobals())

	it('loads defaults only when keys are absent, without writing them', async () => {
		const state = await runStorage(
			Effect.gen(function* () {
				return yield* (yield* Storage).load
			})
		)
		expect(state).toEqual(defaultStorageData)
		expect(stored.size).toBe(0)
	})

	it('loads existing raw JSON and saves the same wire keys, without selected group state', async () => {
		const state = Schema.decodeUnknownSync(StorageDataSchema)({
			groups: [legacyGroup],
			settings: { ...legacySettings, pixKey: 'local-key' },
			accordion: { ...defaultStorageData.accordion, tip: false },
		})
		stored.set('expense-groups', JSON.stringify(state.groups))
		stored.set('settings', JSON.stringify(state.settings))
		stored.set('accordion-states', JSON.stringify(state.accordion))
		const loaded = await runStorage(
			Effect.gen(function* () {
				const storage = yield* Storage
				const loaded = yield* storage.load
				yield* storage.save({ ...loaded, groups: [] })
				return loaded
			})
		)
		expect(loaded).toEqual(state)
		expect(JSON.parse(stored.get('expense-groups') ?? '')).toEqual([])
		expect(JSON.parse(stored.get('settings') ?? '')).toEqual(state.settings)
		expect(JSON.parse(stored.get('accordion-states') ?? '')).toEqual(
			state.accordion
		)
		expect([...stored.keys()].sort()).toEqual([
			'accordion-states',
			'expense-groups',
			'settings',
		])
	})

	it.each([
		['expense-groups', '{broken'],
		['expense-groups', '[{"id":3}]'],
		['settings', '{"currency":"BRL","theme":"invalid"}'],
		['settings', 'null'],
		['accordion-states', '{"people":true}'],
		['accordion-states', ''],
	])(
		'reports corrupt %s without overwriting it, even on a subsequent save',
		async (key, value) => {
			stored.set(key, value)
			const before = new Map(stored)
			const errors = await runStorage(
				Effect.gen(function* () {
					const storage = yield* Storage
					const loadError = yield* storage.load.pipe(Effect.flip)
					const saveError = yield* storage
						.save(defaultStorageData)
						.pipe(Effect.flip)
					return [loadError, saveError]
				})
			)
			for (const error of errors) {
				expect(error).toBeInstanceOf(StorageError)
				expect(error.operation).toContain(key)
			}
			expect(stored).toEqual(before)
		}
	)

	it('reports unavailable storage and quota failures', async () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('Storage denied')
			},
		})
		const loadError = await runStorage(
			Effect.gen(function* () {
				return yield* (yield* Storage).load.pipe(Effect.flip)
			})
		)
		expect(loadError.operation).toBe('load')
		vi.stubGlobal('localStorage', {
			getItem: () => null,
			setItem: () => {
				throw new Error('Quota exceeded')
			},
		})
		const saveError = await runStorage(
			Effect.gen(function* () {
				return yield* (yield* Storage)
					.save(defaultStorageData)
					.pipe(Effect.flip)
			})
		)
		expect(saveError.operation).toBe('save')
	})
})
