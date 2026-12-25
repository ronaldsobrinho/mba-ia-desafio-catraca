import { validateEventForm, type Event, type EventErrors, type EventForm } from '../domain/event'
import type { createEventRepository } from '../repositories/event-repository'

export type CreateResult = { status: 'ok'; event: Event } | { status: 'invalid'; errors: EventErrors }

export type UpdateResult =
  | { status: 'ok' }
  | { status: 'not_found' }
  | { status: 'cancelled'; event: Event }
  | { status: 'invalid'; event: Event; errors: EventErrors }
  | { status: 'capacity_below_occupied'; event: Event }

export type PublishResult = { status: 'ok' } | { status: 'not_found' } | { status: 'cancelled'; event: Event }

type Dependencies = {
  events: ReturnType<typeof createEventRepository>
  now?: () => Date
}

export function createEventService({ events, now = () => new Date() }: Dependencies) {
  /** Explica por que uma alteração condicionada não atingiu nenhuma linha. */
  async function unchanged(organizerId: string, id: string): Promise<PublishResult> {
    const event = await events.findByOwner(organizerId, id)
    if (!event) return { status: 'not_found' }
    if (event.status === 'cancelled') return { status: 'cancelled', event }
    // Já estava publicado, por exemplo num clique duplo.
    return { status: 'ok' }
  }

  return {
    list(organizerId: string): Promise<Event[]> {
      return events.listByOwner(organizerId)
    },

    find(organizerId: string, id: string): Promise<Event | null> {
      return events.findByOwner(organizerId, id)
    },

    async create(organizerId: string, form: EventForm): Promise<CreateResult> {
      const validation = validateEventForm(form, now())
      if (!validation.ok) return { status: 'invalid', errors: validation.errors }
      return { status: 'ok', event: await events.create(organizerId, validation.data) }
    },

    async update(organizerId: string, id: string, form: EventForm): Promise<UpdateResult> {
      const event = await events.findByOwner(organizerId, id)
      if (!event) return { status: 'not_found' }
      if (event.status === 'cancelled') return { status: 'cancelled', event }

      const validation = validateEventForm(form, now())
      if (!validation.ok) return { status: 'invalid', event, errors: validation.errors }

      const outcome = await events.editByOwner(organizerId, id, validation.data)
      if (outcome === 'updated') return { status: 'ok' }
      if (outcome === 'below_occupied') return { status: 'capacity_below_occupied', event }
      return unchanged(organizerId, id)
    },

    async publish(organizerId: string, id: string): Promise<PublishResult> {
      if (await events.updateByOwner(organizerId, id, ['draft'], { status: 'published' })) return { status: 'ok' }
      return unchanged(organizerId, id)
    },
  }
}

export type EventService = ReturnType<typeof createEventService>
