import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Schema } from 'effect'

import { trackEvent } from '../lib/analytics'
import { translator } from '../lib/i18n'
import { Button } from './ui'

const ShareButtonMessage = UiSchema.TaggedEnum({
	ClickedShare: {},
	SucceededShare: { copied: Schema.Boolean },
	FailedShare: {},
	CancelledShare: {},
	CompletedNoticeDelay: {},
})
const ShareButtonProps = Schema.Struct({
	text: Schema.String,
	title: Schema.String,
	label: Schema.String,
	language: Schema.String,
	copyOnly: Schema.optional(Schema.Boolean),
	location: Schema.String,
})
const ShareContent = Command.make(
	'ShareContent',
	{ args: ShareButtonProps.fields },
	(args) =>
		Effect.tryPromise(async () => {
			if (
				!args.copyOnly &&
				matchMedia('(max-width: 768px)').matches &&
				navigator.canShare?.({ text: args.text })
			) {
				try {
					await navigator.share({ title: args.title, text: args.text })
					trackEvent('data-shared', { location: args.location })
					return ShareButtonMessage.SucceededShare({ copied: false })
				} catch (error) {
					if (error instanceof Error && error.name === 'AbortError')
						return ShareButtonMessage.CancelledShare()
				}
			}
			await navigator.clipboard.writeText(args.text)
			if (!args.copyOnly) trackEvent('data-shared', { location: args.location })
			return ShareButtonMessage.SucceededShare({ copied: true })
		}).pipe(
			Effect.catch(() => Effect.succeed(ShareButtonMessage.FailedShare()))
		)
)
const WaitBeforeNoticeReset = Command.make(
	'WaitBeforeNoticeReset',
	{ mode: 'switch' },
	() =>
		Effect.sleep('2 seconds').pipe(
			Effect.as(ShareButtonMessage.CompletedNoticeDelay())
		)
)

export const ShareButton = Html.component({
	name: 'ShareButton',
	props: ShareButtonProps,
	model: Schema.Struct({
		busy: Schema.Boolean,
		notice: Schema.String,
		copied: Schema.Boolean,
	}),
	message: ShareButtonMessage,
}).make({
	init: () => ({ busy: false, notice: '', copied: false }),
	update: {
		ClickedShare: ($) =>
			$.model.busy
				? $.model
				: $.evolve({ busy: true, notice: '' }).run(ShareContent.make($.props)),
		SucceededShare: ($, { copied }) =>
			$.evolve({
				busy: false,
				copied,
				notice: translator($.props.language)(
					copied ? 'summary.shareCopied' : 'summary.shareSuccess'
				),
			}).run(WaitBeforeNoticeReset.make()),
		FailedShare: ($) =>
			$.evolve({
				busy: false,
				notice: translator($.props.language)('summary.shareErrorDescription'),
			}),
		CancelledShare: ($) => $.evolve({ busy: false }),
		CompletedNoticeDelay: ($) => $.evolve({ notice: '', copied: false }),
	},
	view: (h, model) =>
		h.div.class('space-y-2').children(
			Button(h, 'secondary')
				.disabled(model.busy)
				.on('click', ShareButtonMessage.ClickedShare())
				.children(
					model.copied
						? translator(h.props.language)('pix.copied')
						: h.props.label
				),
			h.p
				.attr('role', 'status')
				.class('text-sm text-muted-foreground')
				.children(model.notice)
		),
})
