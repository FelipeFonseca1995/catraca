import { Router } from 'express';
import { requireOrganizer } from '../middleware/auth';
import {
  CheckInResult,
  EventDashboard,
  getEventDashboard,
  performCheckIn,
} from '../services/checkin';
import {
  cancelEvent,
  createEvent,
  EventRecord,
  EventServiceError,
  EventStatus,
  formatPriceForInput,
  formatStartsAtForInput,
  getOrganizerEventById,
  listOrganizerEvents,
  publishEvent,
  updateEvent,
} from '../services/events';
import {
  escapeHtml,
  formatBrl,
  formatDateTimeBr,
  renderLayout,
} from '../views/layout';

export const organizerRouter = Router();

organizerRouter.use(requireOrganizer);

function statusLabel(status: EventStatus): string {
  switch (status) {
    case 'draft':
      return 'rascunho';
    case 'published':
      return 'publicado';
    case 'cancelled':
      return 'cancelado';
  }
}

interface EventFormValues {
  name: string;
  startsAt: string;
  location: string;
  capacity: string;
  price: string;
}

function renderEventFormFields(values: EventFormValues): string {
  return `
    <label for="name">Nome do evento</label>
    <input id="name" name="name" type="text" value="${escapeHtml(values.name)}" required />

    <label for="startsAt">Data e hora de início (horário de Brasília)</label>
    <input id="startsAt" name="startsAt" type="datetime-local" value="${escapeHtml(values.startsAt)}" required />

    <label for="location">Local</label>
    <input id="location" name="location" type="text" value="${escapeHtml(values.location)}" required />

    <label for="capacity">Lotação</label>
    <input id="capacity" name="capacity" type="number" min="1" step="1" value="${escapeHtml(values.capacity)}" required />

    <label for="price">Preço (R$)</label>
    <input id="price" name="price" type="text" placeholder="100,00" value="${escapeHtml(values.price)}" required />
  `;
}

function renderManageEventPage(options: {
  user: Express.Request['user'];
  event: EventRecord;
  dashboard: EventDashboard;
  formValues?: EventFormValues;
  errorMessage?: string;
  checkinResult?: CheckInResult;
}): string {
  const { user, event, dashboard, errorMessage, checkinResult } = options;
  const values: EventFormValues = options.formValues ?? {
    name: event.name,
    startsAt: formatStartsAtForInput(event.startsAt),
    location: event.location,
    capacity: String(event.capacity),
    price: formatPriceForInput(event.priceCents),
  };

  const manageUrl = `/organizer/events/${escapeHtml(event.id)}`;
  const isCancelled = event.status === 'cancelled';
  const isDraft = event.status === 'draft';

  const publishSection = isDraft
    ? `
      <form method="POST" action="/organizer/events/${escapeHtml(event.id)}/publish" style="margin-top:12px">
        <button type="submit">Publicar evento</button>
      </form>
    `
    : '';

  const cancelSection =
    event.status === 'published'
      ? `
      <form method="POST" action="/organizer/events/${escapeHtml(event.id)}/cancel" style="margin-top:12px">
        <button type="submit" class="danger">Cancelar evento</button>
      </form>
    `
      : '';

  const dashboardSection = `
    <section class="card">
      <h2>Painel do evento</h2>
      <div class="stats">
        <div class="stat">
          <div class="stat-label">Confirmados</div>
          <div class="stat-value">${dashboard.confirmedCount}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Pendentes</div>
          <div class="stat-value">${dashboard.pendingCount}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Check-ins</div>
          <div class="stat-value">${dashboard.checkInsCount}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Vagas disponíveis</div>
          <div class="stat-value">${dashboard.availableSeats}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Receita</div>
          <div class="stat-value">${escapeHtml(formatBrl(dashboard.revenueCents))}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Estornados</div>
          <div class="stat-value">${dashboard.refundedCount}</div>
        </div>
      </div>
    </section>
  `;

  const checkinSection = `
    <section class="card">
      <h2>Check-in</h2>
      ${isCancelled ? `<div class="warning">Evento cancelado</div>` : ''}
      ${checkinResult ? `<div class="${checkinResult.ok ? 'success' : 'error'}">${escapeHtml(checkinResult.message)}</div>` : ''}
      <form method="POST" action="/organizer/events/${escapeHtml(event.id)}/checkin">
        <label for="code">Código do ingresso</label>
        <input id="code" name="code" type="text" placeholder="Ex.: ABCD1234" required />
        <div style="margin-top:12px">
          <button type="submit">Validar check-in</button>
        </div>
      </form>
    </section>
  `;

  const editSection = isCancelled
    ? `<div class="warning">Este evento foi cancelado e não pode mais ser editado ou publicado.</div>`
    : `
      <section class="card">
        <h2>Editar evento</h2>
        <form method="POST" action="/organizer/events/${escapeHtml(event.id)}/edit">
          ${renderEventFormFields(values)}
          <div style="margin-top:16px">
            <button type="submit">Salvar alterações</button>
          </div>
        </form>
      </section>
    `;

  return renderLayout({
    title: event.name,
    user,
    body: `
      <p><a href="/organizer">← Voltar para meus eventos</a></p>
      <h1>${escapeHtml(event.name)}</h1>
      ${errorMessage ? `<div class="error">${escapeHtml(errorMessage)}</div>` : ''}

      <section class="card">
        <p><strong>Status:</strong> ${escapeHtml(statusLabel(event.status))}</p>
        <p><strong>Data e hora:</strong> ${escapeHtml(formatDateTimeBr(event.startsAt))}</p>
        <p><strong>Local:</strong> ${escapeHtml(event.location)}</p>
        <p><strong>Lotação:</strong> ${escapeHtml(event.capacity)}</p>
        <p><strong>Preço:</strong> ${escapeHtml(formatBrl(event.priceCents))}</p>
        <p><strong>URL de gestão:</strong> <code>${manageUrl}</code></p>
        ${publishSection}
        ${cancelSection}
      </section>

      ${dashboardSection}

      ${checkinSection}

      ${editSection}
    `,
  });
}

organizerRouter.get('/', async (req, res, next) => {
  try {
    const events = await listOrganizerEvents(req.user!.id);
    const itemsHtml =
      events.length === 0
        ? `<p>Você ainda não criou nenhum evento.</p>`
        : `
          <table>
            <thead>
              <tr>
                <th>Evento</th>
                <th>Data e hora</th>
                <th>Local</th>
                <th>Lotação</th>
                <th>Preço</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${events
                .map(
                  (ev) => `
                    <tr>
                      <td><a href="/organizer/events/${escapeHtml(ev.id)}">${escapeHtml(ev.name)}</a></td>
                      <td>${escapeHtml(formatDateTimeBr(ev.startsAt))}</td>
                      <td>${escapeHtml(ev.location)}</td>
                      <td>${escapeHtml(ev.capacity)}</td>
                      <td>${escapeHtml(formatBrl(ev.priceCents))}</td>
                      <td>${escapeHtml(statusLabel(ev.status))}</td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        `;

    res.send(
      renderLayout({
        title: 'Área do Organizador',
        user: req.user,
        body: `
          <h1>Meus eventos</h1>
          <p><a href="/organizer/events/new">Criar novo evento</a></p>
          ${itemsHtml}
        `,
      })
    );
  } catch (err) {
    next(err);
  }
});

organizerRouter.get('/events/new', (req, res) => {
  res.send(
    renderLayout({
      title: 'Novo evento',
      user: req.user,
      body: `
        <p><a href="/organizer">← Voltar para meus eventos</a></p>
        <h1>Novo evento</h1>
        <form method="POST" action="/organizer/events" class="card">
          ${renderEventFormFields({
            name: '',
            startsAt: '',
            location: '',
            capacity: '',
            price: '',
          })}
          <div style="margin-top:16px">
            <button type="submit">Criar evento</button>
          </div>
        </form>
      `,
    })
  );
});

organizerRouter.post('/events', async (req, res, next) => {
  const formValues: EventFormValues = {
    name: String(req.body?.name ?? ''),
    startsAt: String(req.body?.startsAt ?? ''),
    location: String(req.body?.location ?? ''),
    capacity: String(req.body?.capacity ?? ''),
    price: String(req.body?.price ?? ''),
  };

  try {
    const created = await createEvent(req.user!.id, {
      name: formValues.name,
      startsAt: formValues.startsAt,
      location: formValues.location,
      capacity: formValues.capacity,
      price: formValues.price,
    });
    res.redirect(303, `/organizer/events/${created.id}`);
  } catch (err) {
    if (err instanceof EventServiceError) {
      res.status(err.statusCode).send(
        renderLayout({
          title: 'Novo evento',
          user: req.user,
          body: `
            <p><a href="/organizer">← Voltar para meus eventos</a></p>
            <h1>Novo evento</h1>
            <div class="error">${escapeHtml(err.message)}</div>
            <form method="POST" action="/organizer/events" class="card">
              ${renderEventFormFields(formValues)}
              <div style="margin-top:16px">
                <button type="submit">Criar evento</button>
              </div>
            </form>
          `,
        })
      );
      return;
    }
    next(err);
  }
});

organizerRouter.get('/events/:id', async (req, res, next) => {
  try {
    const event = await getOrganizerEventById(req.user!.id, req.params.id);
    if (!event) {
      res.status(403).send(
        renderLayout({
          title: 'Acesso negado',
          user: req.user,
          body: `<div class="error">Acesso negado a este evento.</div>`,
        })
      );
      return;
    }

    const dashboard = await getEventDashboard(event.id, event.capacity, event.status);

    res.send(
      renderManageEventPage({
        user: req.user,
        event,
        dashboard,
      })
    );
  } catch (err) {
    next(err);
  }
});

organizerRouter.post('/events/:id/edit', async (req, res, next) => {
  const formValues: EventFormValues = {
    name: String(req.body?.name ?? ''),
    startsAt: String(req.body?.startsAt ?? ''),
    location: String(req.body?.location ?? ''),
    capacity: String(req.body?.capacity ?? ''),
    price: String(req.body?.price ?? ''),
  };

  try {
    const updated = await updateEvent(req.user!.id, req.params.id, {
      name: formValues.name,
      startsAt: formValues.startsAt,
      location: formValues.location,
      capacity: formValues.capacity,
      price: formValues.price,
    });
    res.redirect(303, `/organizer/events/${updated.id}`);
  } catch (err) {
    if (err instanceof EventServiceError) {
      if (err.code === 'FORBIDDEN') {
        res.status(403).send(
          renderLayout({
            title: 'Acesso negado',
            user: req.user,
            body: `<div class="error">Acesso negado a este evento.</div>`,
          })
        );
        return;
      }

      const event = await getOrganizerEventById(req.user!.id, req.params.id);
      if (!event) {
        res.status(403).send(
          renderLayout({
            title: 'Acesso negado',
            user: req.user,
            body: `<div class="error">Acesso negado a este evento.</div>`,
          })
        );
        return;
      }

      const dashboard = await getEventDashboard(event.id, event.capacity, event.status);

      res.status(err.statusCode).send(
        renderManageEventPage({
          user: req.user,
          event,
          dashboard,
          formValues,
          errorMessage: err.message,
        })
      );
      return;
    }
    next(err);
  }
});

organizerRouter.post('/events/:id/publish', async (req, res, next) => {
  try {
    const published = await publishEvent(req.user!.id, req.params.id);
    res.redirect(303, `/organizer/events/${published.id}`);
  } catch (err) {
    if (err instanceof EventServiceError) {
      if (err.code === 'FORBIDDEN') {
        res.status(403).send(
          renderLayout({
            title: 'Acesso negado',
            user: req.user,
            body: `<div class="error">Acesso negado a este evento.</div>`,
          })
        );
        return;
      }

      const event = await getOrganizerEventById(req.user!.id, req.params.id);
      if (!event) {
        res.status(403).send(
          renderLayout({
            title: 'Acesso negado',
            user: req.user,
            body: `<div class="error">Acesso negado a este evento.</div>`,
          })
        );
        return;
      }

      const dashboard = await getEventDashboard(event.id, event.capacity, event.status);

      res.status(err.statusCode).send(
        renderManageEventPage({
          user: req.user,
          event,
          dashboard,
          errorMessage: err.message,
        })
      );
      return;
    }
    next(err);
  }
});

organizerRouter.post('/events/:id/checkin', async (req, res, next) => {
  try {
    const rawCode = String(req.body?.code ?? '');
    const checkinResult = await performCheckIn(req.user!.id, req.params.id, rawCode);

    const event = await getOrganizerEventById(req.user!.id, req.params.id);
    if (!event) {
      res.status(403).send(
        renderLayout({
          title: 'Acesso negado',
          user: req.user,
          body: `<div class="error">Acesso negado a este evento.</div>`,
        })
      );
      return;
    }

    const dashboard = await getEventDashboard(event.id, event.capacity, event.status);

    res.status(200).send(
      renderManageEventPage({
        user: req.user,
        event,
        dashboard,
        checkinResult,
      })
    );
  } catch (err) {
    if (err instanceof EventServiceError && err.code === 'FORBIDDEN') {
      res.status(403).send(
        renderLayout({
          title: 'Acesso negado',
          user: req.user,
          body: `<div class="error">Acesso negado a este evento.</div>`,
        })
      );
      return;
    }
    next(err);
  }
});

organizerRouter.post('/events/:id/cancel', async (req, res, next) => {
  try {
    const cancelled = await cancelEvent(req.user!.id, req.params.id);
    res.redirect(303, `/organizer/events/${cancelled.id}`);
  } catch (err) {
    if (err instanceof EventServiceError) {
      if (err.code === 'FORBIDDEN') {
        res.status(403).send(
          renderLayout({
            title: 'Acesso negado',
            user: req.user,
            body: `<div class="error">Acesso negado a este evento.</div>`,
          })
        );
        return;
      }

      const event = await getOrganizerEventById(req.user!.id, req.params.id);
      if (!event) {
        res.status(403).send(
          renderLayout({
            title: 'Acesso negado',
            user: req.user,
            body: `<div class="error">Acesso negado a este evento.</div>`,
          })
        );
        return;
      }

      const dashboard = await getEventDashboard(
        event.id,
        event.capacity,
        event.status
      );

      res.status(err.statusCode).send(
        renderManageEventPage({
          user: req.user,
          event,
          dashboard,
          errorMessage: err.message,
        })
      );
      return;
    }
    next(err);
  }
});
