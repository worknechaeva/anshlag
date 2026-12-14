import './style.css'
import { calculate, compareOffers, example, validate, type Inputs } from './calculation.ts'

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const target = document.getElementById(id)
  if (!target) throw new Error(`Missing element: ${id}`)
  return target as T
}

const currency = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2,
})
const rubles = (cents: number) => currency.format(cents / 100)
const signedRubles = (cents: number) => (cents > 0 ? '+' : '') + rubles(cents)

const scene = element('scene')
for (const [rowIndex, row] of Array.from(scene.querySelectorAll('.seat-row')).entries()) {
  for (let index = 0; index < 6; index += 1) {
    const seat = document.createElement('span')
    seat.className = 'seat'
    if (index === 5) seat.classList.add('beyond')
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
    element('scene-caption').textContent = '10 занято · нужны еще 2 места'
    if (firstAnswer) element('reveal-title').focus()
  })
}

element('share').addEventListener('click', async () => {
  const url = new URL(window.location.pathname, window.location.origin).toString()
  const fallback = element<HTMLInputElement>('share-fallback')
  fallback.hidden = true
  element('share-status').textContent = ''
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Аншлаг', text: 'Когда мастерская заработает больше?', url })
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
for (const { key, label, unit, step, slider } of fields) {
  const wrapper = document.createElement('div')
  wrapper.className = 'field'
  wrapper.innerHTML = `
    <label for="${key}">${label}</label>
    <div class="number-control">
      <input id="${key}" type="number" min="0" step="${step}" value="${example[key]}"
        inputmode="${step === '1' ? 'numeric' : 'decimal'}" aria-describedby="${key}-error">
      <span aria-hidden="true">${unit}</span>
    </div>
    ${slider ? `<input id="${key}-range" type="range" min="0" max="${key === 'discount' ? 100 : example.capacity}"
      value="${example[key]}" aria-label="${label}, ползунок">` : ''}
    <div class="field-error" id="${key}-error" hidden></div>`
  fieldGrid.append(wrapper)
  if (slider) {
    element<HTMLInputElement>(`${key}-range`).addEventListener('input', (event) => {
      element<HTMLInputElement>(key).value = (event.currentTarget as HTMLInputElement).value
    })
  }
}

function updateCalculation() {
  const input = Object.fromEntries(fields.map(({ key }) => [key, element<HTMLInputElement>(key).valueAsNumber])) as Inputs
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
  element('capacity-message').textContent = result.requiredGuests === null
    ? 'При такой скидке билет не покрывает расходы с запасом. Прежний результат недостижим.'
    : result.requiredGuests > input.capacity
      ? `Чтобы сохранить прежний результат, нужно мест: ${result.requiredGuests}. Всего их ${input.capacity}.`
      : result.requiredGuests === 0
        ? 'Для сравнения с обычным днем указано 0 гостей.'
        : `При этой скидке для прежнего результата нужно мест: ${result.requiredGuests}.`
  element('discount-message').textContent = result.maxDiscount === null
    ? 'При такой ожидаемой загрузке скидка не позволит сохранить прежний результат.'
    : `Предельная скидка при ожидаемой загрузке – ${result.maxDiscount}%.`

  const giftInput = element<HTMLInputElement>('gift-cost')
  const fullPriceInput = element<HTMLInputElement>('sold-full-price')
  fullPriceInput.max = String(input.expectedGuests)
  const offers = compareOffers(input, giftInput.valueAsNumber, fullPriceInput.valueAsNumber)
  giftInput.setAttribute('aria-invalid', String(offers.gift === null))
  fullPriceInput.setAttribute('aria-invalid', String(offers.remainingSeats === null))
  element('gift-result').textContent = offers.gift === null
    ? 'Укажи себестоимость от 0 до 10 млн ₽.'
    : `Останется ${rubles(offers.gift)}. Разница ${signedRubles(offers.gift - result.baseline)}.`
  element('remaining-result').textContent = offers.remainingSeats === null
    ? `Укажи целое число от 0 до ${input.expectedGuests}.`
    : `Останется ${rubles(offers.remainingSeats)}. Разница ${signedRubles(offers.remainingSeats - result.baseline)}.`
}

form.addEventListener('input', updateCalculation)
form.addEventListener('submit', (event) => event.preventDefault())
element('offers').addEventListener('input', updateCalculation)
form.addEventListener('reset', (event) => {
  event.preventDefault()
  for (const { key } of fields) element<HTMLInputElement>(key).value = String(example[key])
  element<HTMLInputElement>('gift-cost').value = '200'
  element<HTMLInputElement>('sold-full-price').value = String(example.usualGuests)
  updateCalculation()
})
updateCalculation()
