import { Router } from 'express';
import { pool } from '../db/pool';
import { generateId, hashPassword, verifyPassword } from '../lib/security';
import {
  createSession,
  deleteSession,
  SESSION_COOKIE_NAME,
} from '../middleware/auth';
import { escapeHtml, renderLayout } from '../views/layout';

export const authRouter = Router();

authRouter.get('/login', (req, res) => {
  if (req.user) {
    res.redirect(303, req.user.role === 'organizer' ? '/organizer' : '/');
    return;
  }
  res.send(
    renderLayout({
      title: 'Entrar',
      user: req.user,
      body: `
        <h1>Entrar</h1>
        <form method="POST" action="/login" class="card">
          <label for="email">E-mail</label>
          <input id="email" name="email" type="email" required />
          <label for="password">Senha</label>
          <input id="password" name="password" type="password" required />
          <div style="margin-top:16px"><button type="submit">Entrar</button></div>
        </form>
        <p>Ainda não tem conta? <a href="/register">Criar conta de participante</a></p>
      `,
    })
  );
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    const result = await pool.query<{
      id: string;
      name: string;
      email: string;
      password_hash: string;
      role: 'participant' | 'organizer';
    }>(
      `SELECT id, name, email, password_hash, role FROM users WHERE email = $1`,
      [email]
    );

    const user = result.rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).send(
        renderLayout({
          title: 'Entrar',
          body: `
            <h1>Entrar</h1>
            <div class="error">E-mail ou senha inválidos.</div>
            <form method="POST" action="/login" class="card">
              <label for="email">E-mail</label>
              <input id="email" name="email" type="email" value="${escapeHtml(email)}" required />
              <label for="password">Senha</label>
              <input id="password" name="password" type="password" required />
              <div style="margin-top:16px"><button type="submit">Entrar</button></div>
            </form>
          `,
        })
      );
      return;
    }

    const sid = await createSession(user.id);
    res.cookie(SESSION_COOKIE_NAME, sid, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    res.redirect(303, user.role === 'organizer' ? '/organizer' : '/');
  } catch (err) {
    next(err);
  }
});

authRouter.get('/register', (req, res) => {
  if (req.user) {
    res.redirect(303, req.user.role === 'organizer' ? '/organizer' : '/');
    return;
  }
  res.send(
    renderLayout({
      title: 'Criar conta',
      user: req.user,
      body: `
        <h1>Criar conta de participante</h1>
        <form method="POST" action="/register" class="card">
          <label for="name">Nome</label>
          <input id="name" name="name" type="text" required />
          <label for="email">E-mail</label>
          <input id="email" name="email" type="email" required />
          <label for="password">Senha</label>
          <input id="password" name="password" type="password" required />
          <div style="margin-top:16px"><button type="submit">Criar conta</button></div>
        </form>
      `,
    })
  );
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!name || !email || !email.includes('@') || password.length < 4) {
      res.status(400).send(
        renderLayout({
          title: 'Criar conta',
          body: `
            <h1>Criar conta de participante</h1>
            <div class="error">Preencha nome, e-mail válido e senha (mínimo 4 caracteres).</div>
            <form method="POST" action="/register" class="card">
              <label for="name">Nome</label>
              <input id="name" name="name" type="text" value="${escapeHtml(name)}" required />
              <label for="email">E-mail</label>
              <input id="email" name="email" type="email" value="${escapeHtml(email)}" required />
              <label for="password">Senha</label>
              <input id="password" name="password" type="password" required />
              <div style="margin-top:16px"><button type="submit">Criar conta</button></div>
            </form>
          `,
        })
      );
      return;
    }

    const existing = await pool.query(`SELECT id FROM users WHERE email = $1`, [
      email,
    ]);
    if (existing.rows.length > 0) {
      res.status(409).send(
        renderLayout({
          title: 'Criar conta',
          body: `
            <h1>Criar conta de participante</h1>
            <div class="error">Já existe uma conta cadastrada com este e-mail.</div>
            <form method="POST" action="/register" class="card">
              <label for="name">Nome</label>
              <input id="name" name="name" type="text" value="${escapeHtml(name)}" required />
              <label for="email">E-mail</label>
              <input id="email" name="email" type="email" value="${escapeHtml(email)}" required />
              <label for="password">Senha</label>
              <input id="password" name="password" type="password" required />
              <div style="margin-top:16px"><button type="submit">Criar conta</button></div>
            </form>
          `,
        })
      );
      return;
    }

    const id = generateId('usr');
    const passwordHash = hashPassword(password);
    await pool.query(
      `INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, 'participant')`,
      [id, name, email, passwordHash]
    );

    const sid = await createSession(id);
    res.cookie(SESSION_COOKIE_NAME, sid, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    res.redirect(303, '/');
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const sid = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof sid === 'string' && sid.length > 0) {
      await deleteSession(sid);
    }
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.redirect(303, '/');
  } catch (err) {
    next(err);
  }
});
