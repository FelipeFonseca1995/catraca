import { Router } from 'express';
import { AuthUser, requireParticipant } from '../middleware/auth';
import {
  EventRecord,
  getPublishedEventById,
  listPublishedEvents,
} from '../services/events';
import {
  EventAvailability,
  getEventAvailability,
  listTicketsByUser,
  reserveTicket,
  TicketError,
  TicketStatus,
} from '../services/tickets';
import {
  escapeHtml,
  formatBrl,
  formatDateTimeBr,
  renderLayout,
} from '../views/layout';

export const vitrineRouter = Router();

/**
 * Maps internal ticket status codes to Portuguese UI labels.
 */
export function ticketStatusLabel(status: TicketStatus): string {
  switch (status) {
    case 'pending':
      return 'pendente';
    case 'confirmed':
      return 'confirmado';
    case 'declined':
      return 'recusado';
    case 'cancelled':
      return 'cancelado';
    case 'refunded':
      return 'estornado';
  }
}

function renderNotFoundPage(user?: AuthUser): string {
  return renderLayout({
    title: 'Evento não encontrado',
    user,
    body: `
      <div class="error">Evento não encontrado.</div>
      <p><a href="/">Voltar para a vitrine</a></p>
    `,
  });
}

function renderEventDetailPage(options: {
  user?: AuthUser;
  event: EventRecord;
  availability: EventAvailability;
  errorMessage?: string;
}): string {
  const { user, event, availability, errorMessage } = options;
  const isSoldOut = availability.availableSeats <= 0;

  let purchaseSection: string;
  if (isSoldOut) {
    purchaseSection = `<div class="warning"><strong>Ingressos esgotados</strong></div>`;
  } else if (user?.role === 'participant') {
    purchaseSection = `
      <section class="card">
        <h2>Comprar ingresso</h2>
        <form method="POST" action="/events/${escapeHtml(event.id)}/buy">
          <label for="cardNumber">Número do cartão (16 dígitos)</label>
          <input id="cardNumber" name="cardNumber" type="text" inputmode="numeric" maxlength="16" pattern="\\d{16}" placeholder="4000000000000001" required />
          <div style="margin-top:16px">
            <button type="submit">Comprar ingresso</button>
          </div>
        </form>
      </section>
    `;
  } else if (user) {
    purchaseSection = `<p>Apenas contas de participante podem comprar ingressos na vitrine.</p>`;
  } else {
    purchaseSection = `<p><a href="/login">Entrar</a> ou <a href="/register">criar conta</a> para comprar este ingresso.</p>`;
  }

  return renderLayout({
    title: event.name,
    user,
    body: `
      <p><a href="/">← Voltar para a vitrine</a></p>
      <h1>${escapeHtml(event.name)}</h1>
      ${errorMessage ? `<div class="error">${escapeHtml(errorMessage)}</div>` : ''}

      <section class="card">
        <p><strong>Data e hora:</strong> ${escapeHtml(formatDateTimeBr(event.startsAt))}</p>
        <p><strong>Local:</strong> ${escapeHtml(event.location)}</p>
        <p><strong>Preço:</strong> ${escapeHtml(formatBrl(event.priceCents))}</p>
        <p><strong>Vagas disponíveis:</strong> ${isSoldOut ? 'Ingressos esgotados' : escapeHtml(availability.availableSeats)}</p>
      </section>

      ${purchaseSection}
    `,
  });
}

vitrineRouter.get('/', async (req, res, next) => {
  try {
    const events = await listPublishedEvents();
    const eventsWithAvailability = await Promise.all(
      events.map(async (event) => ({
        event,
        availability: await getEventAvailability(event.id),
      }))
    );

    const listHtml =
      eventsWithAvailability.length === 0
        ? `<p>Nenhum evento publicado disponível no momento.</p>`
        : eventsWithAvailability
            .map(({ event, availability }) => {
              const isSoldOut = availability.availableSeats <= 0;
              return `
                <article class="card">
                  <h2><a href="/events/${escapeHtml(event.id)}">${escapeHtml(event.name)}</a></h2>
                  <p><strong>Data e hora:</strong> ${escapeHtml(formatDateTimeBr(event.startsAt))}</p>
                  <p><strong>Local:</strong> ${escapeHtml(event.location)}</p>
                  <p><strong>Preço:</strong> ${escapeHtml(formatBrl(event.priceCents))}</p>
                  <p><strong>Vagas disponíveis:</strong> ${isSoldOut ? 'Ingressos esgotados' : escapeHtml(availability.availableSeats)}</p>
                  <p><a href="/events/${escapeHtml(event.id)}">${isSoldOut ? 'Ver detalhes' : 'Ver detalhes e comprar'}</a></p>
                </article>
              `;
            })
            .join('');

    res.send(
      renderLayout({
        title: 'Vitrine',
        user: req.user,
        body: `
          <h1>Vitrine de Eventos</h1>
          ${listHtml}
        `,
      })
    );
  } catch (err) {
    next(err);
  }
});

vitrineRouter.get('/events/:id', async (req, res, next) => {
  try {
    const event = await getPublishedEventById(req.params.id);
    if (!event) {
      res.status(404).send(renderNotFoundPage(req.user));
      return;
    }

    const availability = await getEventAvailability(event.id);
    res.send(
      renderEventDetailPage({
        user: req.user,
        event,
        availability,
      })
    );
  } catch (err) {
    next(err);
  }
});

vitrineRouter.post('/events/:id/buy', requireParticipant, async (req, res, next) => {
  const eventId = req.params.id;
  const cardNumber = String(req.body?.cardNumber ?? '').trim();

  try {
    await reserveTicket({
      eventId,
      userId: req.user!.id,
      buyerEmail: req.user!.email,
      channel: 'vitrine',
      cardNumber,
    });
    res.redirect(303, '/my-tickets');
  } catch (err) {
    if (err instanceof TicketError) {
      if (err.code === 'EVENT_NOT_AVAILABLE') {
        res.status(404).send(renderNotFoundPage(req.user));
        return;
      }

      const event = await getPublishedEventById(eventId);
      if (err.code === 'SOLD_OUT') {
        if (!event) {
          res.status(409).send(
            renderLayout({
              title: 'Ingressos esgotados',
              user: req.user,
              body: `<div class="error">Ingressos esgotados</div><p><a href="/">Voltar para a vitrine</a></p>`,
            })
          );
          return;
        }
        const availability = await getEventAvailability(event.id);
        res.status(409).send(
          renderEventDetailPage({
            user: req.user,
            event,
            availability,
            errorMessage: 'Ingressos esgotados',
          })
        );
        return;
      }

      // INVALID_CARD
      if (!event) {
        res.status(400).send(
          renderLayout({
            title: 'Cartão inválido',
            user: req.user,
            body: `<div class="error">${escapeHtml(err.message)}</div><p><a href="/">Voltar para a vitrine</a></p>`,
          })
        );
        return;
      }
      const availability = await getEventAvailability(event.id);
      res.status(400).send(
        renderEventDetailPage({
          user: req.user,
          event,
          availability,
          errorMessage: err.message,
        })
      );
      return;
    }
    next(err);
  }
});

vitrineRouter.get('/my-tickets', requireParticipant, async (req, res, next) => {
  try {
    const tickets = await listTicketsByUser(req.user!.id);

    const contentHtml =
      tickets.length === 0
        ? `<p>Você ainda não possui ingressos. <a href="/">Explorar eventos</a></p>`
        : `
          <table>
            <thead>
              <tr>
                <th>Evento</th>
                <th>Data e hora</th>
                <th>Local</th>
                <th>Valor pago</th>
                <th>Status</th>
                <th>Código</th>
              </tr>
            </thead>
            <tbody>
              ${tickets
                .map(
                  (t) => `
                    <tr>
                      <td>${escapeHtml(t.eventName)}</td>
                      <td>${escapeHtml(formatDateTimeBr(t.eventStartsAt))}</td>
                      <td>${escapeHtml(t.eventLocation)}</td>
                      <td>${escapeHtml(formatBrl(t.unitPriceCents))}</td>
                      <td>${escapeHtml(ticketStatusLabel(t.status))}</td>
                      <td><code>${escapeHtml(t.code)}</code></td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        `;

    res.send(
      renderLayout({
        title: 'Meus ingressos',
        user: req.user,
        body: `
          <h1>Meus ingressos</h1>
          ${contentHtml}
        `,
      })
    );
  } catch (err) {
    next(err);
  }
});
