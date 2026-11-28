import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Dialog } from '@effect/ui-kit'

export function Button<M>(h: Html.H<M>, variant = 'primary') {
	const colors =
		variant === 'danger'
			? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
			: variant === 'primary'
				? 'bg-primary text-primary-foreground hover:bg-primary/90'
				: 'border border-border bg-background text-foreground hover:bg-accent'
	return h.button
		.attr('type', 'button')
		.class(
			`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:bg-muted disabled:text-muted-foreground ${colors}`
		)
}

export function Input<M>(h: Html.H<M>) {
	return h.input.class(
		'h-12 w-full min-w-0 rounded-xl border border-input bg-background px-4 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
	)
}

export function Select<M>(h: Html.H<M>) {
	return h.select.class(
		'h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
	)
}

export function Textarea<M>(h: Html.H<M>) {
	return h.textarea.class(
		'min-h-28 w-full rounded-xl border border-input bg-background p-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
	)
}

export function Card<M>(h: Html.H<M>) {
	return h.section.class(
		'min-w-0 rounded-xl bg-card p-6 text-card-foreground shadow-md ring-1 ring-ring'
	)
}

export function Field<M, C extends View.Content<M, unknown>>(
	h: Html.H<M>,
	label: string,
	children: C
) {
	return h.label
		.class('flex min-w-0 flex-col gap-2 text-sm font-medium')
		.children(label, children)
}

export function Empty<M>(h: Html.H<M>, text: string) {
	return h.p
		.class(
			'rounded-xl border border-dashed bg-muted px-4 py-6 text-center text-sm text-muted-foreground'
		)
		.children(text)
}

export function Panel<M, C extends View.Content<M, unknown> | View.Children<M>>(
	h: Html.H<M>,
	options: {
		id: string
		title: string
		subtitle: string
		open: boolean
		toggle: M
		children: C
	}
) {
	return Card(h).children(
		h.h2.children(
			h.button
				.attr('type', 'button')
				.attrs({
					'aria-expanded': String(options.open),
					'aria-controls': options.id,
				})
				.class(
					'flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 text-left focus-visible:outline-2 focus-visible:outline-ring'
				)
				.on('click', options.toggle)
				.children(
					h.span.children(
						h.span.class('block text-xl font-semibold').children(options.title),
						h.span
							.class('mt-1 block text-sm font-normal text-muted-foreground')
							.children(options.subtitle)
					),
					h.span.attr('aria-hidden', 'true').children(options.open ? '⌃' : '⌄')
				)
		),
		h.div
			.id(options.id)
			.attr('hidden', options.open ? undefined : '')
			.class('mt-5 space-y-4')
			.children(options.children)
	)
}

export function Modal<
	M,
	C extends View.Content<M, unknown> | View.Children<M> | false | undefined,
>(
	h: Html.H<M>,
	options: {
		key: string
		open: boolean
		title: string
		close: M
		children: C
	}
) {
	return Dialog(h, {
		key: options.key,
		props: { open: options.open },
		onEmit: {
			RequestedOpen: () => undefined,
			RequestedClose: () => options.close,
			Settled: () => undefined,
		},
		view: (dialog) =>
			h.div.children(
				dialog
					.portal(h.dialog)
					?.children(
						dialog.backdrop(h.div.class('fixed inset-0 bg-black/50')),
						dialog
							.viewport(
								h.div.class(
									'pointer-events-none fixed inset-0 grid place-items-center p-4'
								)
							)
							.children(
								dialog
									.popup(
										h.div.class(
											'pointer-events-auto max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-xl bg-card p-6 text-foreground shadow-xl ring-1 ring-ring'
										)
									)
									.children(
										h.div
											.class('mb-5 flex items-center justify-between gap-4')
											.children(
												dialog
													.title(h.h2.class('text-xl font-semibold'))
													.children(options.title),
												dialog
													.close(
														Button(h, 'secondary').attr('aria-label', 'Close')
													)
													.children('×')
											),
										options.children
									)
							)
					)
			),
	})
}
