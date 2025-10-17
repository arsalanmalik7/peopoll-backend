import 'dotenv/config';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { cors } from 'hono/cors';
import { requestId } from 'hono/request-id';
import { contextStorage } from 'hono/context-storage';
import { initAuthConfig } from '@hono/auth-js';
import { skipCSRFCheck } from '@auth/core';
import Credentials from '@auth/core/providers/credentials';
import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import { hash, verify } from 'argon2';
import NeonAdapter from './adapter';
import { API_BASENAME, api } from './route-builder';

neonConfig.webSocketConstructor = ws;

const port = Number(process.env.PORT ?? 5001);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
const adapter = NeonAdapter(pool);

const app = new Hono();

app.use('*', requestId());
app.use('*', contextStorage());
const origins = (process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()) ?? [
  'http://localhost:5173',
  'http://localhost:3000',
]);
app.use(
  '/*',
  cors({
    origin: origins,
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'x-createxyz-project-group-id'],
    exposeHeaders: ['Content-Length', 'Content-Type'],
    maxAge: 86400,
  })
);

app.options('/api/auth/*', (c) => {
  c.status(204);
  
  return c.text('');
});

if (process.env.AUTH_SECRET) {
  app.use(
    '*',
    initAuthConfig((_c) => ({
      secret: process.env.AUTH_SECRET,
      pages: {
        signIn: '/account/signin',
        signOut: '/account/logout',
      },
      skipCSRFCheck,
      session: { strategy: 'jwt' },
      callbacks: {
        session({ session, token }) {
          if (token.sub) session.user.id = token.sub;
          return session;
        },
      },
      cookies: {
        csrfToken: { options: { secure: process.env.NODE_ENV === 'production', sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax' } },
        sessionToken: { options: { secure: process.env.NODE_ENV === 'production', sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax' } },
        callbackUrl: { options: { secure: process.env.NODE_ENV === 'production', sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax' } },
      },
      providers: [
        Credentials({
          id: 'credentials-signin',
          name: 'Credentials Sign in',
          credentials: { email: { label: 'Email', type: 'email' }, password: { label: 'Password', type: 'password' } },
          authorize: async (credentials) => {
            const { email, password } = credentials;
            if (!email || !password || typeof email !== 'string' || typeof password !== 'string') return null;
            const user = await adapter.getUserByEmail(email);
            if (!user) return null;
            const accountPassword = user.accounts.find((a) => a.provider === 'credentials')?.password;
            if (!accountPassword) return null;
            const ok = await verify(accountPassword, password);
            return ok ? user : null;
          },
        }),
        Credentials({
          id: 'credentials-signup',
          name: 'Credentials Sign up',
          credentials: { email: { label: 'Email', type: 'email' }, password: { label: 'Password', type: 'password' } },
          authorize: async (credentials) => {
            const { email, password } = credentials;
            if (!email || !password || typeof email !== 'string' || typeof password !== 'string') return null;
            const existing = await adapter.getUserByEmail(email);
            if (existing) return null;
            const newUser = await adapter.createUser({ id: crypto.randomUUID(), emailVerified: null, email });
            await adapter.linkAccount({
              extraData: { password: await hash(password) },
              type: 'credentials',
              userId: newUser.id,
              providerAccountId: newUser.id,
              provider: 'credentials',
            });
            return newUser;
          },
        }),
      ],
    }))
  );
}

app.route(API_BASENAME, api);

serve({
  fetch: app.fetch,
  port,
});


console.log(`Backend (API) running on http://localhost:${port}`);


