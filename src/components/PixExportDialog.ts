import { Command, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Schema } from 'effect'
import { createStaticPix, hasError } from 'pix-utils'

import { trackEvent } from '../lib/analytics'
import { translator } from '../lib/i18n'
import { ShareButton } from './ShareButton'
import { Field, Modal, Textarea } from './ui'

const Props = Schema.Struct({
	name: Schema.String,
	amount: Schema.Number,
	groupName: Schema.String,
	pixKey: Schema.String,
	language: Schema.String,
})
const Message = UiSchema.TaggedEnum({
	Generated: { code: Schema.String, image: Schema.String },
	Failed: {},
	Closed: {},
})
const Generate = Command.make('GeneratePix', { args: Props.fields }, (args) =>
	Effect.tryPromise(async () => {
		trackEvent('pix-opened')
		const pix = createStaticPix({
			merchantName: args.groupName,
			merchantCity: 'Sao Paulo',
			pixKey: args.pixKey,
			transactionAmount: args.amount,
			infoAdicional: args.groupName,
		})
		if (hasError(pix)) throw new Error('Invalid PIX key')
		return Message.Generated({
			code: pix.toBRCode(),
			image: await pix.toImage(),
		})
	}).pipe(Effect.catch(() => Effect.succeed(Message.Failed())))
)

export const PixExportDialog = Html.component({
	name: 'PixExportDialog',
	props: Props,
	model: Schema.Struct({
		code: Schema.String,
		image: Schema.String,
		error: Schema.Boolean,
	}),
	message: Message,
	events: UiSchema.TaggedEnum({ Closed: {} }),
}).make({
	init: ($) =>
		$.set({ code: '', image: '', error: false }).run(Generate.make($.props)),
	update: {
		Generated: ($, { code, image }) => $.evolve({ code, image }),
		Failed: ($) => $.evolve({ error: true }),
		Closed: ($) => $.emit({ _tag: 'Closed' }),
	},
	view: (h, model) => {
		const t = translator(h.props.language)
		return Modal(h, {
			key: 'pix',
			open: true,
			title: t('pix.paymentFor', { name: h.props.name }),
			close: Message.Closed(),
			children: h.div.class('space-y-4').children(
				h.p.children(
					`${t('pix.amount')}: ${new Intl.NumberFormat(h.props.language, { style: 'currency', currency: 'BRL' }).format(h.props.amount)}`
				),
				model.error
					? h.p
							.attr('role', 'alert')
							.class('text-destructive')
							.children(
								t(
									h.props.pixKey ? 'pix.errorGenerating' : 'pix.configurePixKey'
								)
							)
					: model.code
						? h.div.class('space-y-4').children(
								Field(
									h,
									t('pix.copyAndPaste'),
									Textarea(h).attr('readonly', '').value(model.code)
								),
								ShareButton(h, {
									props: {
										text: model.code,
										title: 'PIX',
										label: t('pix.copy'),
										copyOnly: true,
										language: h.props.language,
										location: 'pix',
									},
								}),
								h.img
									.attrs({
										src: model.image,
										alt: t('pix.qrCode'),
										width: '256',
										height: '256',
									})
									.class('mx-auto rounded-lg bg-white p-3'),
								h.a
									.attrs({
										href: model.image,
										download: `pix-${h.props.name}-${h.props.amount}.png`,
									})
									.class(
										'inline-flex min-h-11 items-center rounded-xl border px-4 text-sm underline'
									)
									.children(t('pix.download'))
							)
						: h.p.attr('role', 'status').children(t('pix.generatingQrCode'))
			),
		})
	},
})
