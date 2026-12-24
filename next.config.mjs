/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      {
        source: '/',
        destination: '/runners',
        permanent: false,
      },
      {
        source: '/runners/aglac',
        destination: '/runners/2026',
        permanent: false,
      },
    ]
  },
}

export default nextConfig