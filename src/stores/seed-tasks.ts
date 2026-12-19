import { detectSystemLanguage } from '@/i18n'
import { addDaysISO, getTodayISO } from '@/lib/date-utils'
import { SEED_EPOCH_ISO, createId } from '@/lib/utils'
import type { AppLanguage, Project, Task } from '@/types'

export function createInitialData(options?: {
  lang?: AppLanguage
  timestampIso?: string
}): { projects: Project[]; tasks: Task[] } {
  const stamp = options?.timestampIso ?? SEED_EPOCH_ISO
  const today = getTodayISO()
  const tomorrow = addDaysISO(1)
  const in3Days = addDaysISO(3)
  const activeLang = options?.lang ?? detectSystemLanguage()
  const isRu = activeLang === 'ru'

  const workProjectId = createId()
  const personalProjectId = createId()

  const projects: Project[] = [
    {
      id: workProjectId,
      name: isRu ? 'Инженерия' : 'Engineering',
      color: '#5e7bff',
      icon: 'code',
      order: 0,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: personalProjectId,
      name: isRu ? 'Личное' : 'Personal',
      color: '#1f9d73',
      icon: 'home',
      order: 1,
      created_at: stamp,
      updated_at: stamp,
    },
  ]

  const tasks: Task[] = [
    {
      id: createId(),
      project_id: workProjectId,
      title: isRu
        ? 'Настроить обратный прокси Nginx и заголовки TLS'
        : 'Configure Nginx reverse proxy and TLS headers',
      description_md: isRu
        ? 'Проверить `proxy_set_header`, таймауты WebSocket и редирект HTTP -> HTTPS на staging-узле.'
        : 'Verify `proxy_set_header`, WebSocket upgrade timeouts, and HTTP -> HTTPS redirect on staging.',
      due_date: today,
      due_time: '16:00',
      duration_min: 45,
      priority: 3,
      status: 'in_progress',
      tags: ['infra', 'nginx'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [
        {
          id: createId(),
          title: isRu ? 'Обновить конфиг upstream' : 'Update upstream block configuration',
          is_completed: true,
        },
        {
          id: createId(),
          title: isRu ? 'Проверить `nginx -t` и перезагрузить воркеры' : 'Validate `nginx -t` and reload workers',
          is_completed: false,
        },
      ],
      focused_minutes: 25,
      pomodoro_sessions: 1,
      order: 0,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: workProjectId,
      title: isRu
        ? 'Ревью PR #42 — обработка очереди офлайн-синхронизации'
        : 'Review PR #42 — offline sync queue retry handling',
      description_md: isRu
        ? '- Проверить идемпотентность `upsert`\n- Убедиться в отсутствии гонок при восстановлении сети'
        : '- Verify `upsert` idempotency\n- Check reconnect race conditions under flaky network',
      due_date: today,
      due_time: '18:00',
      duration_min: 30,
      priority: 2,
      status: 'todo',
      tags: ['review'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 1,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: null,
      title: isRu
        ? 'Подготовить bash-скрипт резервного копирования PostgreSQL'
        : 'Prepare Linux backup script for PostgreSQL dumps',
      description_md: isRu
        ? 'Ротация архивов за 14 дней через `pg_dump` и проверка контрольных сумм.'
        : '14-day retention window with `pg_dump` compression and SHA-256 verification.',
      due_date: today,
      due_time: null,
      duration_min: 45,
      priority: 2,
      status: 'todo',
      tags: ['linux', 'ops'],
      is_completed: false,
      completed_at: null,
      recurrence: 'weekly',
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 2,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: personalProjectId,
      title: isRu ? 'Тренировка в зале' : 'Gym workout',
      description_md: isRu ? 'Базовая силовая + 15 минут заминки.' : 'Compound lifts + 15m mobility.',
      due_date: tomorrow,
      due_time: '19:30',
      duration_min: 60,
      priority: 1,
      status: 'todo',
      tags: ['health'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 3,
      created_at: stamp,
      updated_at: stamp,
    },
    {
      id: createId(),
      project_id: personalProjectId,
      title: isRu ? 'Продлить домен и проверить DNS-записи' : 'Renew domain and audit DNS records',
      description_md: '',
      due_date: in3Days,
      due_time: null,
      duration_min: 15,
      priority: 0,
      status: 'todo',
      tags: ['admin'],
      is_completed: false,
      completed_at: null,
      recurrence: null,
      subtasks: [],
      focused_minutes: 0,
      pomodoro_sessions: 0,
      order: 4,
      created_at: stamp,
      updated_at: stamp,
    },
  ]

  return { projects, tasks }
}
