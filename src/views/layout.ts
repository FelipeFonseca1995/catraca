import { AuthUser } from '../middleware/auth';

export function escapeHtml(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBrl(cents: number): string {
  const value = (cents / 100).toFixed(2).replace('.', ',');
  return `R$ ${value}`;
}

export function formatDateTimeBr(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(d);
}

export function renderLayout(options: {
  title: string;
  user?: AuthUser;
  body: string;
}): string {
  const { title, user, body } = options;
  const navLinks = user
    ? user.role === 'organizer'
      ? `<a href="/organizer">Meus eventos (Organizador)</a>
         <span>Olá, ${escapeHtml(user.name)}</span>
         <form method="POST" action="/logout" style="display:inline"><button type="submit">Sair</button></form>`
      : `<a href="/">Vitrine</a>
         <a href="/my-tickets">Meus ingressos</a>
         <span>Olá, ${escapeHtml(user.name)}</span>
         <form method="POST" action="/logout" style="display:inline"><button type="submit">Sair</button></form>`
    : `<a href="/">Vitrine</a>
       <a href="/login">Entrar</a>
       <a href="/register">Criar conta</a>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — Catraca</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 900px; margin: 0 auto; padding: 24px; line-height: 1.5; color: #1f2937; }
    header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; margin-bottom: 24px; gap: 12px; flex-wrap: wrap; }
    nav { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
    a { color: #2563eb; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .card { border: 1px solid #d1d5db; border-radius: 8px; padding: 16px; margin-bottom: 16px; background: #fff; }
    .error { background: #fee2e2; border: 1px solid #ef4444; color: #991b1b; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px; }
    .success { background: #dcfce7; border: 1px solid #22c55e; color: #166534; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px; }
    .warning { background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px; }
    label { display: block; font-weight: 600; margin-top: 10px; }
    input, button { padding: 8px 12px; font-size: 1rem; margin-top: 4px; }
    input[type="text"], input[type="email"], input[type="password"], input[type="number"], input[type="datetime-local"] { width: 100%; max-width: 420px; box-sizing: border-box; border: 1px solid #9ca3af; border-radius: 4px; }
    button { background: #111827; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
    button.danger { background: #b91c1c; }
    button.secondary { background: #374151; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #e5e7eb; padding: 8px 10px; text-align: left; }
    th { background: #f9fafb; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin: 16px 0; }
    .stat { border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px; background: #f9fafb; }
    .stat-label { font-size: 0.85rem; color: #4b5563; }
    .stat-value { font-size: 1.25rem; font-weight: 700; }
  </style>
</head>
<body>
  <header>
    <strong><a href="/" style="color:#111827;font-size:1.25rem;">Catraca</a></strong>
    <nav>${navLinks}</nav>
  </header>
  <main>
    ${body}
  </main>
</body>
</html>`;
}
