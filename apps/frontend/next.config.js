const path = require('path');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // This app lives in an npm workspace; the root package-lock.json is the
  // one that counts (apps/frontend/package-lock.json is an old leftover).
  outputFileTracingRoot: path.join(__dirname, '../..'),
};

module.exports = nextConfig;
