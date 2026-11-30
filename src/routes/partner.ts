import { Router } from 'express';
import { requirePartnerApiKey } from '../middleware/partnerAuth';
import { listPublishedEvents } from '../services/events';
import {
  getEventAvailability,
  getTicketById,
  reserveTicket,
  TicketError,
  validateCardNumber,
} from '../services/tickets';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const partnerRouter = Router();

partnerRouter.use(requirePartnerApiKey);

partnerRouter.get('/events', async (_req, res, next) => {
  try {
    const events = await listPublishedEvents();
    const payload = await Promise.all(
      events.map(async (ev) => {
        const availability = await getEventAvailability(ev.id);
        return {
          id: ev.id,
          name: ev.name,
          startsAt: ev.startsAt.toISOString(),
          priceCents: ev.priceCents,
          availableSeats: availability.availableSeats,
        };
      })
    );
    res.status(200).json(payload);
  } catch (err) {
    next(err);
  }
});

partnerRouter.post('/events/:eventId/purchases', async (req, res, next) => {
  try {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;

    const buyerEmail =
      typeof body?.buyerEmail === 'string' ? body.buyerEmail.trim() : '';
    const cardNumber =
      typeof body?.cardNumber === 'string' ? body.cardNumber : '';

    if (!EMAIL_REGEX.test(buyerEmail) || !validateCardNumber(cardNumber)) {
      res.status(422).json({ error: 'invalid_request' });
      return;
    }

    const ticket = await reserveTicket({
      eventId: req.params.eventId,
      buyerEmail,
      channel: 'partner',
      cardNumber,
    });

    res.status(202).json({
      ticketId: ticket.id,
      code: ticket.code,
      status: ticket.status,
    });
  } catch (err) {
    if (err instanceof TicketError) {
      if (err.code === 'INVALID_CARD') {
        res.status(422).json({ error: 'invalid_request' });
        return;
      }
      if (err.code === 'EVENT_NOT_AVAILABLE') {
        res.status(404).json({ error: 'event_not_available' });
        return;
      }
      if (err.code === 'SOLD_OUT') {
        res.status(409).json({ error: 'sold_out' });
        return;
      }
    }
    next(err);
  }
});

partnerRouter.get('/tickets/:ticketId', async (req, res, next) => {
  try {
    const ticket = await getTicketById(req.params.ticketId);
    if (!ticket) {
      res.status(404).json({ error: 'ticket_not_found' });
      return;
    }

    res.status(200).json({
      ticketId: ticket.id,
      code: ticket.code,
      eventId: ticket.eventId,
      status: ticket.status,
      checkedIn: ticket.checkedIn,
    });
  } catch (err) {
    next(err);
  }
});
