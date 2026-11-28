import { Component } from '@effect/ui'
import { BrowserHost } from '@effect/ui/html'
import { Effect, Layer } from 'effect'
import { App } from './App'
import { initializeAnalytics } from './lib/analytics'
import { AppServices } from './store/AppProvider'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing root element')
initializeAnalytics()
const fiber = Effect.runFork(
	Layer.launch(
		BrowserHost.mount(App.pipe(Component.provide(AppServices)), {}, root)
	)
)
if (import.meta.hot) import.meta.hot.dispose(() => fiber.interruptUnsafe())
