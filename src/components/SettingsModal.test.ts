import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { expect, it, vi } from 'vitest'

import { defaultStorageData } from '../services/storage'
import { AppProvider, AppProviderMessage } from '../store/AppProvider'
import { SettingsModal } from './SettingsModal'

vi.mock('../lib/analytics', () => ({ trackEvent: () => {} }))

it('ignores invalid themes and sends valid settings without losing the device PIX key', async () => {
	await Effect.gen(function* () {
		const settings = { ...defaultStorageData.settings, pixKey: 'device-key' }
		const story = yield* Story.make(SettingsModal, {})
		story.shared(AppProvider, {
			...defaultStorageData,
			settings,
			selectedGroupId: null,
			isLoaded: true,
			error: '',
			group: null,
		})
		const before = story.model
		story.send({ _tag: 'ChangedSetting', field: 'theme', value: 'invalid' })
		expect(story.model).toEqual(before)
		for (const theme of ['dark', 'light', 'system'] as const) {
			story.send({ _tag: 'ChangedSetting', field: 'theme', value: theme }).sent(
				AppProvider,
				AppProviderMessage.RequestedSettings({
					settings: { ...settings, theme },
				})
			)
		}
	}).pipe(Effect.scoped, Effect.runPromise)
})
