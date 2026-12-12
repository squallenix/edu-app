import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcrypt";

import {
  SYSTEM_TEACHER_EMAIL,
  isValidRole,
  normalizeEmail,
} from "@/lib/constants";
import { prisma } from "@/lib/prisma";

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,

  providers: [
    CredentialsProvider({
      name: "Credentials",

      credentials: {
        email: {
          label: "Email",
          type: "email",
        },
        password: {
          label: "Password",
          type: "password",
        },
        role: {
          label: "Role",
          type: "text",
        },
      },

      async authorize(credentials) {
        if (
          !credentials?.email ||
          !credentials?.password ||
          !isValidRole(credentials?.role)
        ) {
          return null;
        }

        const email = normalizeEmail(credentials.email);
        const password = credentials.password;
        const role = credentials.role;

        if (email === SYSTEM_TEACHER_EMAIL) {
          return null;
        }

        let user: {
          id: string;
          email: string;
          name: string;
          password: string;
        } | null = null;

        switch (role) {
          case "student":
            user = await prisma.student.findUnique({
              where: { email },
            });
            break;

          case "teacher":
            user = await prisma.teacher.findUnique({
              where: { email },
            });
            break;

          case "admin":
            user = await prisma.admin.findUnique({
              where: { email },
            });
            break;
        }

        if (!user) {
          return null;
        }

        const validPassword = await bcrypt.compare(
          password,
          user.password
        );

        if (!validPassword) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role,
        };
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7,
  },

  pages: {
    signIn: "/login",
  },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }

      return session;
    },
  },
};
