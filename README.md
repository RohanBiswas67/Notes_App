# Notes Studio

A modern, academic-grade Markdown note-taking and publishing platform built with **Next.js 14**, **TypeScript**, **Prisma ORM**, **NextAuth v5**, and **KaTeX**. Designed for writing, organizing, and reading mathematical, scientific, and structured lecture notes with LaTeX environment support.

---

## Features

- **Math & LaTeX Engine**: High-speed vector rendering for inline math (`$x^2$`), display equations (`$$\int_0^1 x\,dx$$`), and LaTeX formatting (`\textbf{}`, `\textit{}`, `\texttt{}`).
- **Advanced Environments**: Built-in support for LaTeX lists (`\begin{itemize}`, `\begin{enumerate}`) and algorithm pseudocode blocks (`\begin{algorithm}`).
- **Hierarchical Organization**: Two-tier structure (**Subject -> Topic / Page**) with instant sorting and sidebar navigation.
- **Tagging & Search System**: Tag notes with `#tags` and search across titles, content, subjects, chapters, and tags.
- **Dynamic Light & Dark Mode**: Seamless theme toggling with persistent user preferences and customizable design tokens.
- **Role-Based Security**: Secure NextAuth v5 admin authentication with **12-round bcrypt** password hashing and route guards.
- **Revision History & Autosave**: Non-destructive append-only revision logging with automatic draft checkpoints and published version tracking.
- **XSS Protection**: Strict HTML sanitization using `rehype-sanitize` allowing safe vector SVG math without security vulnerabilities.

---

## Tech Stack

- **Framework**: [Next.js 14](https://nextjs.org/) (App Router, Server Components & API Routes)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Database & ORM**: [Prisma ORM](https://www.prisma.io/) (PostgreSQL)
- **Authentication**: [NextAuth.js v5](https://next-auth.js.org/) & `bcryptjs`
- **Markdown & Math Pipeline**: `unified`, `remark-parse`, `remark-math`, `remark-gfm`, `rehype-katex`, `rehype-sanitize`, `rehype-raw`, `KaTeX`
- **Styling**: Vanilla CSS with custom HSL design tokens & dark mode persistence

---

## Quick Start

### 1. Prerequisites
- Node.js **18.x** or higher
- npm or yarn

### 2. Installation & Setup

Clone the repository and install dependencies:

```bash
git clone https://github.com/your-username/notes-studio.git
cd notes-studio
npm install
```

### 3. Environment Configuration

Copy `.env.example` to create your local `.env` and `.env.local` files:

```bash
cp .env.example .env.local
```

Configure your `.env.local`:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/notes_studio?schema=public"
AUTH_SECRET="your-32-byte-random-secret-key"
NEXTAUTH_SECRET="your-32-byte-random-secret-key"
AUTH_URL="http://localhost:3000"
NEXTAUTH_URL="http://localhost:3000"
```

> **Tip**: Generate a secret key running: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

### 4. Database Initialization

Push the Prisma schema and seed sample content:

```bash
# Apply schema migrations
npm run db:push

# Seed initial sample subjects & pages
npm run db:seed
```

### 5. Create Admin Credentials

Use the CLI command to securely configure your admin account:

```bash
npm run create-admin admin@example.com MyStrongPassword123!
```

### 6. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Security & CLI Commands

### Admin User Management
To create or update admin credentials without editing `.env` files:

```bash
npm run create-admin <email> <password>
```

### Available Scripts

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm run dev` | `next dev` | Start local development server |
| `npm run build` | `next build` | Build production bundle |
| `npm run start` | `next start` | Start production server |
| `npm run db:push` | `prisma db push` | Push Prisma schema changes to database |
| `npm run db:seed` | `tsx prisma/seed.ts` | Seed database with initial sample data |
| `npm run create-admin` | `tsx scripts/create-admin.ts` | Create or update admin account |
| `npm run db:studio` | `prisma studio` | Open Prisma GUI database browser |

---

## Production Deployment (Vercel)

1. Push your repository to **GitHub**.
2. Connect your repository to **[Vercel](https://vercel.com/new)**.
3. Set the following **Environment Variables** in the Vercel Dashboard:
   - `DATABASE_URL`: Your PostgreSQL / Cloud Database connection string.
   - `AUTH_SECRET`: Secret key for NextAuth JWT encryption.
   - `NEXTAUTH_SECRET`: Secret key for NextAuth.
   - `NEXTAUTH_URL`: `https://your-app-name.vercel.app`
4. Deploy! Vercel executes `prisma db push && next build` automatically.

---

## License

MIT License. Free for personal, academic, and open-source projects.
