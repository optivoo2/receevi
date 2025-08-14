/** @type {import('next').NextConfig} */
const nextConfig = {
    output: process.env.BUILD_STANDALONE === "true" ? "standalone" : undefined,
    i18n: {
        locales: ['pt-BR'],
        defaultLocale: 'pt-BR'
    }
}

module.exports = nextConfig
