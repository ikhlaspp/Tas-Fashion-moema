import NextAuth from 'next-auth';
import { authConfig } from './auth.config';
import Credentials from 'next-auth/providers/credentials';
import { compare } from 'bcryptjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase-admin';

function passwordVersion(passwordHash: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is required.');
  return createHmac('sha256', secret).update(passwordHash).digest('hex');
}

function versionsMatch(left: string, right: string): boolean {
  const a = Buffer.from(left, 'hex');
  const b = Buffer.from(right, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

async function getUser(email: string) {
  try {
    const { data, error } = await supabaseAdmin
      .from('AdminUser')
      .select('id, email, passwordHash')
      .eq('email', email)
      .single();

    if (error) {
      console.error('Supabase User Fetch Error:', { message: error.message, code: error.code });
      return null;
    }
    return data;
  } catch (error) {
    console.error('Failed to fetch user:', error);
    throw new Error('Failed to fetch user.');
  }
}

async function getPasswordVersionById(id: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from('AdminUser')
    .select('passwordHash')
    .eq('id', id)
    .single();

  if (error || !data?.passwordHash) return null;
  return passwordVersion(data.passwordHash);
}

export const { auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.passwordVersion = user.passwordVersion;
        token.invalidated = false;
        return token;
      }

      if (!token.sub || typeof token.passwordVersion !== 'string' || token.invalidated) {
        token.invalidated = true;
        delete token.sub;
        return token;
      }

      const currentVersion = await getPasswordVersionById(token.sub);
      if (!currentVersion || !versionsMatch(token.passwordVersion, currentVersion)) {
        token.invalidated = true;
        delete token.sub;
      }

      return token;
    },
    async session({ session, token }) {
      session.user.id = !token.invalidated && token.sub ? token.sub : '';
      return session;
    },
  },
  providers: [
    Credentials({
      async authorize(credentials) {
        const parsedCredentials = z
          .object({
            email: z.string().trim().toLowerCase().email().max(254),
            password: z.string().min(6).max(128),
          })
          .safeParse(credentials);

        if (parsedCredentials.success) {
          const { email, password } = parsedCredentials.data;
          const user = await getUser(email);
          if (!user) return null;

          const passwordsMatch = await compare(password, user.passwordHash);
          if (passwordsMatch) {
            return {
              id: user.id,
              email: user.email,
              passwordVersion: passwordVersion(user.passwordHash),
            };
          }
        }

        return null;
      },
    }),
  ],
});
