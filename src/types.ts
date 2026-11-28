import { Schema } from 'effect'

export const ItemTypeSchema = Schema.Literals(['expense', 'discount'])

export const PersonSchema = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
})

export const ItemSchema = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	amount: Schema.Number, // Quantity
	price: Schema.Number, // Unit price
	type: ItemTypeSchema,
	appliesToEveryone: Schema.Boolean,
	selectedPeople: Schema.Array(Schema.String), // Person IDs
})

export const ExpenseGroupSchema = Schema.Struct({
	id: Schema.String,
	name: Schema.String,
	people: Schema.Array(PersonSchema),
	items: Schema.Array(ItemSchema),
	tipPercentage: Schema.optional(Schema.Number),
	paymentGroups: Schema.optional(Schema.Array(Schema.Array(Schema.String))),
})

export type ExpenseGroup = Schema.Schema.Type<typeof ExpenseGroupSchema>
export type Person = Schema.Schema.Type<typeof PersonSchema>
export type Item = Schema.Schema.Type<typeof ItemSchema>
export type ItemType = Schema.Schema.Type<typeof ItemTypeSchema>
