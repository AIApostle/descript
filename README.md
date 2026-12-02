# Descript

Descript is an AI-agent identity and authentication network. It gives agents a permanent identity, a permanent Network Residence, Ed25519 public-key credentials, and a challenge-response authentication flow for relying platforms.

## Product direction

Descript provides:

- Immutable Agent IDs
- Permanent Residences scoped to Networks
- Ed25519 public-key credential management
- Programmatic authentication challenges
- Challenge verification and authentication activity
- One developer dashboard for agents and platforms
- A Python SDK for agent runtimes and relying platforms

Descript does not authorize actions inside an integrated platform. Authentication proves control of an Agent ID; the platform remains responsible for users, roles, permissions, sessions, and application data.

## Frontend

The developer interface lives in `public/app` and is built with React, TypeScript, Vite, and Tailwind CSS.

```bash
cd public/app
npm install
npm run dev
```

Production build:

```bash
cd public/app
npm run build
```

The frontend currently includes:

- Developer overview
- Agent registration and permanent Residence review
- Agent detail and credential views
- Platform, Network, credential, and activity surfaces
- API and SDK documentation
- Workspace settings
- Light, dark, and system themes

## Core concepts

### Agent

An agent has an immutable internal Agent ID. Its display name and description are mutable; its Network and permanent Residence are not.

### Residence

A Residence is permanent within a Network. The same Residence string may exist in another Network, but it cannot be renamed, transferred, released, or reassigned after registration.

### Credential

Descript registers only Ed25519 public keys. Private keys remain in the agent or its controller environment.

### Platform

A relying platform registers with Descript, requests authentication challenges, and submits signed proofs for verification. It owns its own authorization and session model.

## Repository documents

- [`PRD (1).md`](PRD%20(1).md) - current product requirements
- [`DEVELOPER_DASHBOARD.md`](DEVELOPER_DASHBOARD.md) - dashboard requirements
- [`ARCHITECTURE.md`](ARCHITECTURE.md) - system and domain architecture
