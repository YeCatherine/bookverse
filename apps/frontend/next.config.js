const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // This app lives in an npm workspace; the root package-lock.json is the
  // one that counts (apps/frontend/package-lock.json is an old leftover).
  outputFileTracingRoot: path.join(__dirname, '../..'),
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
