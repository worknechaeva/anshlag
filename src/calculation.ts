export type Inputs = {
  price: number
  cost: number
  capacity: number
  usualGuests: number
  expectedGuests: number
  discount: number
}

export const example: Inputs = {
  price: 2500, cost: 1000, capacity: 10, usualGuests: 8, expectedGuests: 10, discount: 20,
}

export function parseRubles(value: string): number {
  const trimmed = value.trim()
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{0,2})?$/.test(trimmed)) return NaN
  return Number(trimmed.replace(/[ \u00a0\u202f]/g, '').replace(',', '.'))
}

export function validate(input: Inputs): Partial<Record<keyof Inputs, string>> {
  const errors: Partial<Record<keyof Inputs, string>> = {}
  if (!Number.isFinite(input.price)) {
    errors.price = 'Введи цену в рублях, например 2 500 или 2 500,50.'
  } else if (input.price < 0.01 || input.price > 1e7) {
    errors.price = 'Укажи цену от 0,01 до 10 млн ₽.'
  }
  if (!Number.isFinite(input.cost)) {
    errors.cost = 'Введи расход в рублях, например 700 или 700,50.'
  } else if (input.cost < 0) {
    errors.cost = 'Укажи расход от 0 ₽.'
  } else if (!errors.price && cents(input.cost) >= cents(input.price)) {
    errors.cost = 'Расход на гостя должен быть меньше цены билета.'
  }
  if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 10000) {
    errors.capacity = 'Укажи целое число от 1 до 10 000.'
  }
  for (const key of ['usualGuests', 'expectedGuests'] as const) {
    if (!Number.isInteger(input[key]) || input[key] < 0) errors[key] = 'Укажи целое число от 0.'
    else if (!errors.capacity && input[key] > input.capacity) errors[key] = 'Гостей больше, чем мест.'
  }
  if (!Number.isInteger(input.discount) || input.discount < 0 || input.discount > 100) {
    errors.discount = 'Укажи целый процент от 0 до 100.'
  }
  return errors
}

function cents(amount: number): number {
  return Math.round(amount * 100)
}

export function calculate(input: Inputs) {
  const price = cents(input.price)
  const cost = cents(input.cost)
  const netPerGuest = price - cost
  const discountedPrice = Math.round(price * (100 - input.discount) / 100)
  const discountedNetPerGuest = discountedPrice - cost
  const baseline = input.usualGuests * netPerGuest
  const revenue = input.expectedGuests * discountedPrice
  const costs = input.expectedGuests * cost
  const projected = revenue - costs
  const fullPriceMargin = input.expectedGuests * netPerGuest
  const requiredGuests = baseline === 0 ? 0
    : discountedNetPerGuest > 0 ? Math.ceil(baseline / discountedNetPerGuest) : null

  // Find the highest supported whole discount using the same kopeck rounding as the quote.
  let maxDiscount: number | null = null
  if (input.expectedGuests > 0 && fullPriceMargin >= baseline) {
    const minimumTicket = cost + Math.ceil(baseline / input.expectedGuests)
    for (let discount = 0; discount <= 100; discount += 1) {
      if (Math.round(price * (100 - discount) / 100) < minimumTicket) break
      maxDiscount = discount
    }
  }
  return {
    baseline, revenue, costs, projected, difference: projected - baseline,
    requiredGuests, maxDiscount, discountedNetPerGuest,
  }
}

export function compareOffers(input: Inputs, giftCost: number, soldAtFullPrice: number) {
  const price = cents(input.price)
  const cost = cents(input.cost)
  const discountedPrice = Math.round(price * (100 - input.discount) / 100)
  const gift = Number.isFinite(giftCost) && giftCost >= 0 && giftCost <= 1e7
    ? input.expectedGuests * (price - cost - cents(giftCost)) : null
  const remainingSeats = Number.isInteger(soldAtFullPrice) && soldAtFullPrice >= 0 && soldAtFullPrice <= input.expectedGuests
    ? soldAtFullPrice * (price - cost) + (input.expectedGuests - soldAtFullPrice) * (discountedPrice - cost)
    : null
  return { gift, remainingSeats }
}
