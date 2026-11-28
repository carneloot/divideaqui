import type { ExpenseGroup, Item, Person } from '../types'

function applicablePeople(group: ExpenseGroup, item: Item) {
	return item.appliesToEveryone
		? group.people
		: group.people.filter((person) => item.selectedPeople.includes(person.id))
}

export function personItems(group: ExpenseGroup, personId: string) {
	const entries: {
		item: Item
		applicablePeople: readonly Person[]
		perPerson: number
		totalValue: number
	}[] = []
	for (const item of group.items) {
		const people = applicablePeople(group, item)
		if (!people.some((person) => person.id === personId)) continue
		const totalValue = item.amount * item.price
		entries.push({
			item,
			applicablePeople: people,
			totalValue,
			perPerson:
				(item.type === 'expense' ? totalValue : -totalValue) / people.length,
		})
	}
	return entries
}

export function calculateGroup(group: ExpenseGroup) {
	const totals: Record<string, number> = {}
	const tips: Record<string, number> = {}
	const totalsWithTips: Record<string, number> = {}
	const groupedTotalsWithTips: Record<string, number> = {}
	const personGroupMembers: Record<string, string[]> = {}
	let totalExpenses = 0
	let totalDiscounts = 0

	for (const person of group.people) totals[person.id] = 0
	for (const item of group.items) {
		const totalValue = item.amount * item.price
		if (item.type === 'expense') totalExpenses += totalValue
		else totalDiscounts += totalValue

		const people = applicablePeople(group, item)
		if (people.length === 0) continue
		const share =
			(item.type === 'expense' ? totalValue : -totalValue) / people.length
		for (const person of people) totals[person.id] += share
	}

	const netTotal = totalExpenses - totalDiscounts
	const tipPercentage = group.tipPercentage ?? 0
	for (const person of group.people) {
		const total = totals[person.id]
		tips[person.id] =
			netTotal > 0 && tipPercentage > 0 && total > 0
				? total * (tipPercentage / 100)
				: 0
		totalsWithTips[person.id] = total + tips[person.id]
	}

	// As in Summary, the last payment group containing a person wins.
	const personToGroup = new Map<string, readonly string[]>()
	for (const paymentGroup of group.paymentGroups ?? []) {
		for (const personId of paymentGroup) {
			personToGroup.set(personId, paymentGroup)
		}
	}
	for (const person of group.people) {
		const members = (personToGroup.get(person.id) ?? []).filter(
			(id) => id !== person.id
		)
		personGroupMembers[person.id] = members
		groupedTotalsWithTips[person.id] = members.reduce(
			(sum, id) => sum + (totalsWithTips[id] ?? 0),
			totalsWithTips[person.id]
		)
	}

	const sumOfShares = Object.values(totals).reduce(
		(sum, value) => sum + value,
		0
	)
	return {
		totals,
		tips,
		totalsWithTips,
		groupedTotalsWithTips,
		personGroupMembers,
		totalExpenses,
		totalDiscounts,
		netTotal,
		totalTips: Object.values(tips).reduce((sum, value) => sum + value, 0),
		sumOfSharesWithTips: Object.values(totalsWithTips).reduce(
			(sum, value) => sum + value,
			0
		),
		isValid: Math.abs(netTotal - sumOfShares) < 0.01,
	}
}
