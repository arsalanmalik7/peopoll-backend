import type { Pool } from '@neondatabase/serverless';

type AdapterUser = {
  id: string;
  email: string | null;
  emailVerified: string | null;
  accounts: Array<{
    provider: string;
    type: string | null;
    providerAccountId: string | null;
    password?: string | null;
  }>;
};

type CreateUserInput = {
  id: string;
  email: string | null;
  emailVerified: string | null;
};

type LinkAccountInput = {
  userId: string;
  provider: string;
  providerAccountId: string;
  type: string;
  extraData?: { password?: string | null } | null;
};

export default function NeonAdapter(pool: Pool) {
  return {
    async getUserByEmail(email: string): Promise<AdapterUser | null> {
      const userResult = await pool.query(
        `SELECT id, email, "emailVerified" FROM auth_users WHERE email = $1 LIMIT 1`,
        [email]
      );
      if (userResult.rows.length === 0) return null;
      const userRow = userResult.rows[0] as {
        id: string;
        email: string | null;
        emailVerified: string | null;
      };

      // Load linked accounts if table exists
      let accounts: AdapterUser['accounts'] = [];
      try {
        const accountsResult = await pool.query(
          `SELECT provider, type, "providerAccountId", password FROM auth_accounts WHERE "userId" = $1`,
          [userRow.id]
        );
        accounts = accountsResult.rows.map((r: any) => ({
          provider: r.provider,
          type: r.type ?? null,
          providerAccountId: r.providerAccountId ?? null,
          password: r.password ?? null,
        }));
      } catch (_err) {
        // If auth_accounts table doesn't exist, fall back to empty accounts
        accounts = [];
      }

      return {
        id: userRow.id,
        email: userRow.email,
        emailVerified: userRow.emailVerified,
        accounts,
      };
    },

    async createUser(input: CreateUserInput): Promise<AdapterUser> {
      const { id, email, emailVerified } = input;
      await pool.query(
        `INSERT INTO auth_users (id, email, "emailVerified") VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
        [id, email, emailVerified]
      );
      return { id, email, emailVerified, accounts: [] };
    },

    async linkAccount(input: LinkAccountInput): Promise<void> {
      const { userId, provider, providerAccountId, type, extraData } = input;
      const password = extraData?.password ?? null;
      // Try to insert into auth_accounts with an optional password column
      // If the table/column doesn't exist, swallow the error to avoid crashing
      try {
        await pool.query(
          `INSERT INTO auth_accounts ("userId", provider, "providerAccountId", type, password)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT DO NOTHING`,
          [userId, provider, providerAccountId, type, password]
        );
      } catch (_err) {
        try {
          await pool.query(
            `INSERT INTO auth_accounts ("userId", provider, "providerAccountId", type)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT DO NOTHING`,
            [userId, provider, providerAccountId, type]
          );
        } catch (_ignore) {
          // No-op if accounts table is missing
        }
      }
    },
  };
}


