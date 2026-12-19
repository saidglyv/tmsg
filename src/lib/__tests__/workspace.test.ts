import { describe, expect, it } from 'vitest'
import { getDictionary, loadDictionary, SUPPORTED_LANGUAGES } from '@/i18n'
import { moveToQuadrant, quadrantFor } from '@/lib/eisenhower'
import { resolveTaskInput } from '@/lib/task-input'
import { ACCENT_PRESETS, getContrastForeground } from '@/lib/theme-engine'
import { createDefaultCloudSettings } from '@/stores/useSettingsStore'

const today = '2026-12-30'

describe('Eisenhower matrix', () => {
  it('treats overdue and +2 days as urgent, independently of importance', () => {
    expect(quadrantFor({ priority: 2, due_date: '2026-01-01' }, today)).toBe('q1')
    expect(quadrantFor({ priority: 3, due_date: null }, today)).toBe('q2')
    expect(quadrantFor({ priority: 0, due_date: '2027-01-01' }, today)).toBe('q3')
    expect(quadrantFor({ priority: 1, due_date: '2027-01-02' }, today)).toBe('q4')
  })

  it('moves between all quadrants and preserves dates when urgency is unchanged', () => {
    for (const priority of [0, 1, 2, 3] as const) {
      for (const due_date of [null, today, '2026-12-31', '2027-03-19']) {
        for (const target of ['q1', 'q2', 'q3', 'q4'] as const) {
          const next = moveToQuadrant({ priority, due_date }, target, today)
          expect(quadrantFor(next, today)).toBe(target)
          if ((priority >= 2) === (next.priority >= 2)) expect(next.priority).toBe(priority)
          if (due_date === '2026-12-31' && (target === 'q1' || target === 'q3')) {
            expect(next.due_date).toBe(due_date)
          }
        }
      }
    }
  })
})

it('resolves the same project, date and priority defaults for all quick creation paths', () => {
  const cloud = { ...createDefaultCloudSettings('ru'), defaultProjectId: 'work' }
  const context = {
    cloud, projects: [{ id: 'work', name: 'Work', icon: 'folder' as const, order: 1, color: '#000000' }],
    activeView: { type: 'smart', id: 'inbox' } as const, today,
  }
  expect(resolveTaskInput('Позвонить', context).input.project_id).toBeNull()
  expect(resolveTaskInput('Позвонить завтра @Work !1', { ...context, status: 'in_progress' }).input)
    .toMatchObject({ title: 'Позвонить', project_id: 'work', due_date: '2026-12-31', priority: 3, status: 'in_progress' })
  expect(resolveTaskInput('Call tomorrow', {
    ...context, cloud: { ...cloud, enableNlp: false }, activeView: { type: 'smart', id: 'today' },
  }).input).toMatchObject({ title: 'Call tomorrow', project_id: 'work', due_date: today })
})

it('loads each requested locale while keeping English available', async () => {
  const english = getDictionary('en')
  for (const { code } of SUPPORTED_LANGUAGES) {
    await loadDictionary(code)
    if (code !== 'en') expect(getDictionary(code)).not.toBe(english)
    expect(getDictionary(code).settings.tabs.data).toBeTruthy()
  }
})

it.each(ACCENT_PRESETS)('meets AA for $name text', ({ hex }) => {
  function luminance(color: string) {
    const [r, g, b] = color.slice(1).match(/../g)!.map((part) => {
      const v = parseInt(part, 16) / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const a = luminance(hex)
  const b = luminance(getContrastForeground(hex))
  expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5)
})
