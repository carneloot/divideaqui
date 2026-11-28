import { describe, expect, it } from 'vitest'

import type { ExpenseGroup, Item } from '../types'
import { calculateGroup, personItems } from './expenses'

function item(id: string, fields: Partial<Item> = {}): Item {
	return {
		id,
		name: id,
		amount: 1,
		price: 0,
		type: 'expense',
		appliesToEveryone: true,
		selectedPeople: [],
		...fields,
	}
}

const group: ExpenseGroup = {
	id: 'dinner',
	name: 'Dinner',
	people: ['a', 'b', 'c'].map((id) => ({ id, name: id })),
	items: [
		item('shared', { amount: 3, price: 10 }),
		item('selected', {
			amount: 2,
			price: 30,
			appliesToEveryone: false,
			selectedPeople: ['a', 'b', 'missing', 'a'],
		}),
		item('discount', {
			amount: 2,
			price: 10,
			type: 'discount',
			appliesToEveryone: false,
			selectedPeople: ['c'],
		}),
	],
	tipPercentage: 10,
	paymentGroups: [['a', 'c']],
}

describe('calculateGroup', () => {
	it('splits quantities and discounts asymmetrically, tips only positive shares, and groups payments', () => {
		expect(calculateGroup(group)).toEqual({
			totals: { a: 40, b: 40, c: -10 },
			tips: { a: 4, b: 4, c: 0 },
			totalsWithTips: { a: 44, b: 44, c: -10 },
			groupedTotalsWithTips: { a: 34, b: 44, c: 34 },
			personGroupMembers: { a: ['c'], b: [], c: ['a'] },
			totalExpenses: 90,
			totalDiscounts: 20,
			netTotal: 70,
			totalTips: 8,
			sumOfSharesWithTips: 78,
			isValid: true,
		})
	})

	it.each([0, -10])(
		'does not tip positive shares when net total is %s',
		(net) => {
			const result = calculateGroup({
				...group,
				items: [
					group.items[0],
					item('credit', {
						price: 30 - net,
						type: 'discount',
						appliesToEveryone: false,
						selectedPeople: ['c'],
					}),
				],
			})
			expect(result.totals.a).toBe(10)
			expect(result.totalTips).toBe(0)
			expect(result.totalsWithTips).toEqual(result.totals)
			expect(result.sumOfSharesWithTips).toBe(net)
		}
	)

	it('counts unassigned items in the bill but not in person shares', () => {
		const result = calculateGroup({
			...group,
			items: [
				...group.items,
				item('unassigned', {
					price: 10,
					appliesToEveryone: false,
					selectedPeople: ['missing'],
				}),
			],
		})
		expect(result.totalExpenses).toBe(100)
		expect(result.totals).toEqual({ a: 40, b: 40, c: -10 })
		expect(result.isValid).toBe(false)
	})

	it('handles empty groups and floating-point thirds', () => {
		expect(calculateGroup({ ...group, people: [], items: [] }).isValid).toBe(
			true
		)
		const thirds = calculateGroup({
			...group,
			items: [item('thirds', { price: 1 })],
		})
		expect(thirds.isValid).toBe(true)
		expect(thirds.totals.a).toBeCloseTo(1 / 3)
		expect(calculateGroup({ ...group, people: [] }).isValid).toBe(false)
	})

	it('retains last-group membership semantics and ignores unknown members in sums', () => {
		const result = calculateGroup({
			...group,
			paymentGroups: [
				['a', 'b'],
				['a', 'c', 'missing'],
			],
		})
		expect(result.personGroupMembers.a).toEqual(['c', 'missing'])
		expect(result.groupedTotalsWithTips).toEqual({ a: 34, b: 88, c: 34 })
	})
})

describe('personItems', () => {
	it('returns applicable entries in source order, with signed shares and unsigned line values', () => {
		const entries = personItems(group, 'c')
		expect(entries.map((entry) => entry.item.id)).toEqual([
			'shared',
			'discount',
		])
		expect(entries.map((entry) => entry.perPerson)).toEqual([10, -20])
		expect(entries.map((entry) => entry.totalValue)).toEqual([30, 20])
		expect(entries[1].applicablePeople.map((person) => person.id)).toEqual([
			'c',
		])
		expect(personItems(group, 'a')[1].perPerson).toBe(30)
		expect(personItems(group, 'missing')).toEqual([])
	})
})
