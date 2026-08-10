/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true
  },
  experimental: {
    serverComponentsExternalPackages: [
      'canvas',
      'tesseract.js',
      'pdfjs-dist',
      'exceljs',
      'adm-zip',
      'mammoth',
      '@prisma/client'
    ]
  }
};

export default nextConfig;
