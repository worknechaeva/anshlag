import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate, compareOffers, example, parseRubles, validate } from '../src/calculation.ts'

test('full house with 20% discount leaves 2,000 rubles less and needs 12 guests', () => {
  const result = calculate(example)
  assert.deepEqual(result, {
    baseline: 1200000, revenue: 2000000, costs: 1000000, projected: 1000000,
    difference: -200000, requiredGuests: 12, maxDiscount: 12, discountedNetPerGuest: 100000,
  })
})

test('discount reaches the same margin at 12% with ten people', () => {
  assert.equal(calculate({ ...example, discount: 12 }).difference, 0)
  assert.equal(calculate({ ...example, discount: 13 }).difference, -25000)
})

test('eight at full price break even and nine allow only a whole 6% discount', () => {
  assert.equal(calculate({ ...example, expectedGuests: 8, discount: 0 }).difference, 0)
  const result = calculate({ ...example, expectedGuests: 9 })
  assert.equal(result.difference, -300000)
  assert.equal(result.maxDiscount, 6)
})

test('a money-losing ticket cannot cover a positive baseline', () => {
  assert.equal(calculate({ ...example, discount: 60 }).requiredGuests, null)
  assert.equal(calculate({ ...example, discount: 100 }).requiredGuests, null)
})

test('zero expected guests and a group below the normal size allow no discount', () => {
  assert.equal(calculate({ ...example, expectedGuests: 0 }).projected, 0)
  assert.equal(calculate({ ...example, expectedGuests: 0 }).maxDiscount, null)
  assert.equal(calculate({ ...example, expectedGuests: 7 }).maxDiscount, null)
})

test('fractional prices are rounded in kopecks before multiplication', () => {
  const result = calculate({ ...example, price: 1.99, cost: 0.49, discount: 10, usualGuests: 0 })
  assert.equal(result.revenue, 1790)
  assert.equal(result.projected, 1300)
})

test('invalid input is identified by field', () => {
  assert.deepEqual(validate(example), {})
  for (const [key, value] of [
    ['price', 0], ['cost', -1], ['cost', 2500], ['capacity', 0],
    ['usualGuests', 1.5], ['expectedGuests', 11], ['discount', 110], ['price', NaN],
  ]) assert.ok(validate({ ...example, [key]: value })[key])
})

test('no normal visitors means zero seats are needed to match the baseline', () => {
  assert.equal(calculate({ ...example, usualGuests: 0, discount: 100 }).requiredGuests, 0)
})

test('gift and remaining seat offers use the requested attendance and validate inputs', () => {
  assert.deepEqual(compareOffers(example, 200, 8), { gift: 1300000, remainingSeats: 1400000 })
  const smallerGroup = { ...example, expectedGuests: 9 }
  assert.equal(compareOffers(smallerGroup, 200, 8).gift, 1170000)
  assert.deepEqual(compareOffers(smallerGroup, -100, 10), { gift: null, remainingSeats: null })
})

test('money fields accept either decimal separator without changing the order of magnitude', () => {
  assert.equal(parseRubles('2500,5'), 2500.5)
  assert.equal(parseRubles('2500.50'), 2500.5)
  assert.ok(Number.isNaN(parseRubles('2500,500')))
  assert.ok(Number.isNaN(parseRubles('')))
})

test('grouped money input accepts standard and nonbreaking spaces', () => {
  assert.equal(parseRubles('2 500'), 2500)
  assert.equal(parseRubles('2\u00a0500,50'), 2500.5)
  assert.equal(parseRubles('1\u202f000\u202f000.10'), 1000000.1)
  assert.ok(Number.isNaN(parseRubles('25 00')))
})
