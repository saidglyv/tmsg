import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Choice, Disclosure, ToggleSwitch } from './fields'

vi.mock('@/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: { common: { search: 'Search', close: 'Close' } } }),
}))

describe('editor fields', () => {
  it.each([
    [0, 'None'],
    ['', 'All'],
    ['42', 'Work'],
  ] as const)('displays the label for %j without submitting the enclosing form', (value, label) => {
    const html = renderToStaticMarkup(
      createElement(Choice, {
        label: 'Project',
        value,
        options: [
          [0, 'None'],
          ['', 'All'],
          [42, 'Work'],
        ],
        onChange: vi.fn(),
      })
    )
    expect(html).toContain('type="button"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('>' + label + '</span>')
  })

  it.each([true, false])('exposes the switch state when checked is %s', (checked) => {
    const html = renderToStaticMarkup(
      createElement(ToggleSwitch, {
        label: 'Pin',
        checked,
        disabled: true,
        onChange: vi.fn(),
      })
    )
    expect(html).toContain('role="switch"')
    expect(html).toContain('aria-checked="' + checked + '"')
    expect(html).toContain('aria-label="Pin"')
    expect(html).toContain('disabled=""')
  })

  it('keeps collapsed content mounted and links it to the trigger', () => {
    const html = renderToStaticMarkup(
      createElement(Disclosure, {
        title: 'Reminders',
        children: '10 min',
      })
    )
    const region = html.match(/aria-controls="([^"]+)"/)?.[1]
    expect(region).toBeTruthy()
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('id="' + region + '"')
    expect(html).toContain('hidden=""')
    expect(html).toContain('10 min')
  })
})
