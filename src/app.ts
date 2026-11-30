import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { attachCurrentUser } from './middleware/auth';
import { requirePartnerApiKey } from './middleware/partnerAuth';
import { authRouter } from './routes/auth';
import { organizerRouter } from './routes/organizer';
import { partnerRouter } from './routes/partner';
import { renderLayout } from './views/layout';

export function createApp() {
  const app = express();

  app.use(express.urlencoded({ extended: false }));
  app.use((req, res, next) => {
    express.json()(req, res, (err) => {
      if (err) {
        res.status(422).json({ error: 'invalid_request' });
        return;
      }
      next();
    });
  });
  app.use(cookieParser());
  app.use(attachCurrentUser);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(authRouter);
  app.use('/organizer', organizerRouter);

  app.get('/api/partner/ping', requirePartnerApiKey, (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/partner', partnerRouter);

  app.get('/', (req, res) => {
    res.send(
      renderLayout({
        title: 'Vitrine',
        user: req.user,
        body: `<h1>Vitrine de Eventos</h1><p>Catraca pronta.</p>`,
      })
    );
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).send('Erro interno do servidor.');
  });

  return app;
}
