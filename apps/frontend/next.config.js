const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // This app lives in an npm workspace: the root package-lock.json is its
  // only lockfile, so file tracing starts at the repository root.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  // Workspace packages shipped as TypeScript source (packages/annotations).
  transpilePackages: ['@bookverse/annotations'],
  // Next 16 writes an AGENTS.md with AI-agent instructions on `next dev`.
  // This repository keeps no agent instructions, so both managed blocks
  // are off. Security advisories are checked with `npm audit` instead of
  // the dev-server upgrade reminders.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

module.exports = nextConfig;
