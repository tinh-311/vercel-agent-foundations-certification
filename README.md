# Ship It Shop — Vercel Agent Foundations Certification

A Next.js e-commerce app used as the hands-on project for the [Vercel Agent Foundations Certification](https://ship-sf-agent-foundations-docs.vercel.app/docs). The storefront brand is **Ship It Shop**; the backend it talks to is the Vercel Swag Store API.

The repo has two layers:

1. **A working storefront** — products, search, product pages, cart, promotions, and categories, backed by the live Vercel Swag Store API. There is no local product or cart database; reads happen in Server Components and mutations go through Server Actions, so the deployment-protection secret never reaches the client.
2. **Two durable AI agents** — a storefront shopping agent and a password-protected store-admin agent, built on AI SDK 7 `WorkflowAgent`, Vercel Workflows, Vercel AI Gateway and Vercel Sandbox (see [Agents](#agents)).

## Tech stack

- **Next.js 16** (App Router) with **React 19**
- **TypeScript** (`strict`), `@/*` path alias → project root
- **Tailwind CSS v4** + **shadcn/ui** (new-york style); `lucide-react` icons
- **AI SDK 7** (`ai`, `@ai-sdk/react`, `@ai-sdk/workflow`), **Vercel Workflows** (`workflow`), and **Vercel Sandbox** (`@vercel/sandbox`) pre-installed for the workshop chapters
- **pnpm >= 11** (see `package.json` and `pnpm-lock.yaml`)

## Getting started

Prerequisites: Node.js 22+ (Node.js 24+ if continuing to the Eve chapters) and [pnpm](https://pnpm.io) >= 11.

```bash
pnpm install
cp .env.example .env.local   # then fill in BYPASS_SECRET
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

The storefront only needs `BYPASS_SECRET`. The agents also need AI Gateway credentials and Sandbox access: run `vercel link && vercel env pull .env.local` (recommended; this writes a `VERCEL_OIDC_TOKEN`, which expires after 12 hours, so re-pull when you see auth errors) or set `AI_GATEWAY_API_KEY`. The admin area is at `/admin` (demo password in `lib/admin-auth.ts`: `letmeinadminagent`).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `BYPASS_SECRET` | Yes | Vercel deployment-protection bypass secret. Sent as the `x-vercel-protection-bypass` header (and query param) on every Swag Store API call. Server-only — never give it a `NEXT_PUBLIC_` prefix. |
| `API_BASE_URL` | No | Override the backend API base URL. Defaults to `https://vercel-agentic-swag-store-api.vercel.app/api`. |
| `AI_GATEWAY_API_KEY` | Optional (local) | Vercel AI Gateway API key. Not needed when linked to a Vercel project via `vercel link` / OIDC. |
| `VERCEL_OIDC_TOKEN` | Yes for agents (local) | Written to `.env.local` by `vercel env pull`. Authenticates AI Gateway model calls and Vercel Sandbox. Injected automatically on Vercel. Server-only. |
| `NEXT_PUBLIC_SITE_URL` | No | Public site URL used for metadata. Defaults to `http://localhost:3000`. |

`.env.local` is gitignored; `.env.example` is the redacted template.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server on http://localhost:3000 |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |

There is no test framework configured.

## Project structure

```
app/
  (store)/                 # storefront route group
    page.tsx               # / — home (force-static, revalidate 60)
    search/                # /search — dynamic, reads ?q & ?category
    products/[param]/      # /products/:idOrSlug — SSG product detail
  admin/                   # /admin dashboard + /admin/login (demo auth)
  api/
    chat/route.ts          # storefront chat (starts the durable chat workflow)
    chat/[id]/stream/      # resume a chat run's stream after refresh/disconnect
    admin/chat/(+[id]/stream)  # admin chat; 401 unless the admin cookie is set
  layout.tsx               # synchronous root layout (keeps routes statically renderable)
lib/
  api.ts                   # typed fetch wrapper for the Swag Store API (server-only)
  types.ts                 # shared API/domain types
  format.ts                # formatPrice() — API prices are integer cents
  cart-token.ts            # httpOnly cart_token cookie helpers
  cart-actions.ts          # 'use server' cart mutations (revalidateTag('cart'))
  admin-auth.ts            # demo admin auth constants
  admin-actions.ts         # 'use server' admin login/logout
  agent.ts                 # model id + shopping/admin system prompts
  tools.ts                 # zod-validated tools (each a "use step")
  sandbox.ts               # persistent Vercel Sandbox + memory file helpers
  workflows/               # chat-flow, admin-chat-flow, return-flow (durable)
  chat-routes*.ts, admin-guard.ts  # shared route helpers + admin check
hooks/use-durable-chat.ts  # resumable chat (WorkflowChatTransport + localStorage)
components/
  cart-*.tsx               # cart provider, button, and sheet (client)
  agent-chat.tsx, admin-agent-chat.tsx, chat/, ai-elements/   # chat UIs
  header, footer, product-*, promo-banner, category-showcase, ...
```

## How it works

### Storefront & data layer

`lib/api.ts` is a typed `fetch` wrapper that talks to the live Swag Store API and injects the `BYPASS_SECRET`. It's server-only by convention. Read endpoints use ISR (`next: { revalidate: 300, tags: [...] }`); stock checks and all cart endpoints use `cache: 'no-store'`. Cart mutations run as Server Actions and call `revalidateTag('cart')`.

The cart UUID issued by the API is stored in an `httpOnly` `cart_token` cookie (`lib/cart-token.ts`). `components/cart-provider.tsx` hydrates the cart on the client at mount and uses `useOptimistic` for snappy updates, so the root layout can stay synchronous and routes can render statically.

Render modes: `/` is **static** (`force-static`, `revalidate = 60`), `/products/[param]` is **SSG** (`generateStaticParams` + `generateMetadata`), and `/search` is **dynamic** (it reads `searchParams`).

### Admin

`/admin` is gated behind `/admin/login` with a simple demo cookie set by `lib/admin-actions.ts`. `proxy.ts` guards `/admin/*` and `/api/admin/*` (JSON 401), and the admin chat routes re-check the cookie.

## Agents

All model calls go through **Vercel AI Gateway** (`MODEL` in `lib/agent.ts`) and every chat runs as a **Vercel Workflow** (`WorkflowAgent`), so model calls and tools are durable steps.

**Shopping agent** (storefront chat): tools `searchProducts`, `getAllCategories`, `getProductDetails`, `returnOrder`. `returnOrder` checks the order, then starts `returnFlow` as its own workflow: notify customer, pre-authorize refund, file the return, then wait for the store's decision (webhook with polling fallback). Each step is a durable step, so completed steps are not repeated on retry, and the shopper gets confirmation as soon as the workflow starts. Search results and product details render as cards (generative UI) with running and failure states.

**Admin agent** (`/admin`): read-only tools `getSupportTickets`, `getReturnsHistory`, `getInventoryStock`, `getSalesAnalytics`, catalog search and categories, plus a `bash` tool that runs in a named, persistent **Vercel Sandbox** (datasets are written as JSON files into the sandbox so commands like `jq` can analyze them). Persistent memory is a Markdown file in the same sandbox: application code reads it at the start of each conversation and injects it into the prompt; the `saveMemory` tool appends to it.

**Chat recovery**: the POST response carries `x-workflow-run-id`; the client stores messages and run id in `localStorage` and reconnects through `GET /api/chat/{runId}/stream` (`WorkflowChatTransport`) after a refresh or disconnect.

**Safety**: tool inputs are validated with zod; permanent 4xx errors become `{ ok: false, error }` (never an invented success) and transient errors are retried by the workflow; secrets stay server-side.

## Deployment

Deploys to [Vercel](https://vercel.com). In the project's environment variables set `BYPASS_SECRET` (and `AI_GATEWAY_API_KEY` if you are using a key instead of Vercel OIDC, which is automatic on Vercel). Push to the connected GitHub repo to redeploy. `images.remotePatterns` in `next.config.mjs` is whitelisted for the Vercel Blob hosts the API serves product images from — add hostnames there if the API starts returning images from a new domain.
