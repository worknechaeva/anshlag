import './style.css'
import { calculate, compareOffers, example, parseRubles, validate, type Inputs } from './calculation.ts'

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const target = document.getElementById(id)
  if (!target) throw new Error(`Missing element: ${id}`)
  return target as T
}

const currency = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2,
})
const currencyWithKopecks = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' })
const rubles = (cents: number) => (cents % 100 ? currencyWithKopecks : currency).format(cents / 100)
const signedRubles = (cents: number) => (cents > 0 ? '+' : '') + rubles(cents)

const scene = element('scene')
for (const [rowIndex, row] of Array.from(scene.querySelectorAll('.seat-row')).entries()) {
  for (let index = 0; index < 6; index += 1) {
    const seat = document.createElement('span')
    seat.className = 'seat'
    if (index === 5) {
      seat.classList.add('beyond')
      seat.textContent = String(11 + rowIndex)
    }
    else if (index === (rowIndex === 0 ? 4 : 2)) seat.classList.add('spare')
    row.append(seat)
  }
}

const quiz = calculate(example)
element('quiz-baseline').textContent = rubles(quiz.baseline)
element('quiz-sale').textContent = rubles(quiz.projected)

const answers = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-answer]'))
for (const button of answers) {
  button.addEventListener('click', () => {
    for (const answer of answers) answer.setAttribute('aria-pressed', String(answer === button))
    const reveal = element('reveal')
    const firstAnswer = reveal.hidden
    reveal.hidden = false
    element('answer-feedback').textContent = button.dataset.answer === 'usual'
      ? 'Верно. Выгоднее принять восемь гостей без скидки.'
      : 'В этом примере выгоднее принять восемь гостей без скидки.'
    scene.classList.add('full')
    scene.setAttribute('aria-label', 'Десять занятых мест и еще два контурных места за пределами стола')
    element('scene-caption').textContent = 'В зале 10 мест. Чтобы сохранить сумму, нужны 12.'
    if (firstAnswer) {
      element('reveal-title').focus({ preventScroll: true })
      const workshop = scene.closest('figure')
      const bounds = workshop?.getBoundingClientRect()
      const answerBottom = element('reveal-title').getBoundingClientRect().bottom
      if (bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight || answerBottom > window.innerHeight)) {
        workshop?.scrollIntoView({ block: 'start', behavior: 'instant' })
      }
    }
  })
}

element('share').addEventListener('click', async () => {
  const url = new URL(window.location.pathname, window.location.origin).toString()
  const fallback = element<HTMLInputElement>('share-fallback')
  fallback.hidden = true
  element('share-status').textContent = ''
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Аншлаг', text: 'Что выгоднее для мастерской: 8 гостей без скидки или 10 со скидкой?', url })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
    element('share-status').textContent = 'Ссылка скопирована.'
  } catch {
    fallback.value = url
    fallback.hidden = false
    fallback.select()
    element('share-status').textContent = 'Выдели и скопируй ссылку.'
  }
})

const fields: Array<{ key: keyof Inputs; label: string; unit: string; step: string; slider?: boolean }> = [
  { key: 'price', label: 'Цена билета', unit: '₽', step: '0.01' },
  { key: 'cost', label: 'Расходы на гостя', unit: '₽', step: '0.01' },
  { key: 'capacity', label: 'Всего мест', unit: 'мест', step: '1' },
  { key: 'usualGuests', label: 'Обычно приходит', unit: 'чел.', step: '1' },
  { key: 'expectedGuests', label: 'Ожидается на акции', unit: 'чел.', step: '1', slider: true },
  { key: 'discount', label: 'Скидка всем', unit: '%', step: '1', slider: true },
]

const form = element<HTMLFormElement>('inputs')
const fieldGrid = element('field-grid')
let soldEdited = false
for (const { key, label, unit, step, slider } of fields) {
  const wrapper = document.createElement('div')
  wrapper.className = 'field'
  wrapper.innerHTML = `
    <label for="${key}">${label}</label>
    <div class="number-control">
      <input id="${key}" ${step === '1' ? 'type="number" min="0" step="1"' : 'type="text"'} value="${example[key]}"
        inputmode="${step === '1' ? 'numeric' : 'decimal'}" aria-describedby="${key}-error">
      <span aria-hidden="true">${unit}</span>
    </div>
    ${slider ? `<input id="${key}-range" type="range" min="0" max="${key === 'discount' ? 100 : example.capacity}"
      value="${example[key]}" aria-label="${label}, ползунок">` : ''}
    <div class="field-error" id="${key}-error" hidden></div>`
  fieldGrid.append(wrapper)
  wrapper.querySelector('.number-control span')?.addEventListener('click', () => {
    element<HTMLInputElement>(key).focus()
  })
  if (slider) {
    element<HTMLInputElement>(`${key}-range`).addEventListener('input', (event) => {
      element<HTMLInputElement>(key).value = (event.currentTarget as HTMLInputElement).value
    })
  }
}

function updateCalculation() {
  const input = Object.fromEntries(fields.map(({ key, step }) => {
    const field = element<HTMLInputElement>(key)
    return [key, step === '1' ? field.valueAsNumber : parseRubles(field.value)]
  })) as Inputs
  const errors = validate(input)
  for (const { key, slider } of fields) {
    const message = errors[key]
    element<HTMLInputElement>(key).setAttribute('aria-invalid', String(Boolean(message)))
    const target = element(`${key}-error`)
    target.hidden = !message
    target.textContent = message || ''
    if (slider) {
      const range = element<HTMLInputElement>(`${key}-range`)
      if (key === 'expectedGuests' && !errors.capacity) range.max = String(input.capacity)
      if (!message) range.value = String(input[key])
    }
  }
  const invalid = Object.keys(errors).length > 0
  element('invalid-summary').hidden = !invalid
  element('report-content').hidden = invalid
  element('offers').hidden = invalid
  if (invalid) return

  const result = calculate(input)
  for (const id of ['baseline', 'projected', 'revenue', 'costs'] as const) {
    element(id).textContent = rubles(result[id])
  }
  const delta = element('delta')
  delta.textContent = signedRubles(result.difference)
  delta.dataset.tone = result.difference < 0 ? 'loss' : result.difference > 0 ? 'gain' : 'even'
  element('chosen-discount').textContent = input.discount === 0
    ? 'Без скидки:' : `При скидке ${input.discount}%:`
  element('capacity-message').textContent = result.requiredGuests === null
    ? result.discountedNetPerGuest === 0
      ? 'Билет ровно покрывает расходы на гостя. После расходов ничего не останется.'
      : 'Цена билета ниже расходов на гостя. С каждым гостем сумма после расходов уменьшается.'
    : result.requiredGuests > input.capacity
      ? `При скидке ${input.discount}% нужно мест: ${result.requiredGuests}. Доступно: ${input.capacity}.`
      : result.requiredGuests === 0
        ? 'Для сравнения с обычным днем указано 0 гостей.'
        : `При скидке ${input.discount}% для обычной суммы нужно мест: ${result.requiredGuests}.`
  const guestEnding = input.expectedGuests % 10 === 1 && input.expectedGuests % 100 !== 11 ? 'госте' : 'гостях'
  element('discount-message').textContent = result.maxDiscount === null
    ? input.expectedGuests === 0 ? 'На акции ожидается 0 гостей.'
      : 'При такой загрузке даже полная цена не даст обычного остатка.'
    : result.maxDiscount === 0 ? 'При такой загрузке нужна полная цена.'
      : `До ${result.maxDiscount}% скидки при ${input.expectedGuests}\u00a0${guestEnding}`

  const giftInput = element<HTMLInputElement>('gift-cost')
  const fullPriceInput = element<HTMLInputElement>('sold-full-price')
  fullPriceInput.max = String(input.expectedGuests)
  if (!soldEdited) fullPriceInput.value = String(Math.min(input.usualGuests, input.expectedGuests))
  const offers = compareOffers(input, parseRubles(giftInput.value), fullPriceInput.valueAsNumber)
  const discountedSeats = input.expectedGuests - fullPriceInput.valueAsNumber
  element('all-label').textContent = input.discount === 0 ? 'Все по полной цене' : `Всем скидка ${input.discount}%`
  element('remaining-label').textContent = offers.remainingSeats === null ? 'Скидка на свободные места'
    : discountedSeats === 0 ? 'Свободных билетов нет'
      : `Скидка ${input.discount}% на билеты: ${discountedSeats}`
  giftInput.setAttribute('aria-invalid', String(offers.gift === null))
  fullPriceInput.setAttribute('aria-invalid', String(offers.remainingSeats === null))
  element('gift-result').textContent = offers.gift === null
    ? 'Укажи сумму от 0 до 10 млн ₽, например 200 или 200,50.' : ''
  element('remaining-result').textContent = offers.remainingSeats === null
    ? `Укажи целое число от 0 до ${input.expectedGuests}.` : ''
  for (const [offer, total] of [
    ['all', result.projected], ['gift', offers.gift], ['remaining', offers.remainingSeats],
  ] as const) {
    element(offer + '-total').textContent = total === null ? 'Нет расчета' : rubles(total)
    element(offer + '-delta').textContent = total === null ? 'Нет расчета' : signedRubles(total - result.baseline)
  }
}

form.addEventListener('input', updateCalculation)
form.addEventListener('submit', (event) => event.preventDefault())
element('offers').addEventListener('input', updateCalculation)
element('sold-full-price').addEventListener('input', () => { soldEdited = true })
form.addEventListener('reset', (event) => {
  event.preventDefault()
  for (const { key } of fields) element<HTMLInputElement>(key).value = String(example[key])
  element<HTMLInputElement>('gift-cost').value = '200'
  soldEdited = false
  updateCalculation()
})
updateCalculation()
