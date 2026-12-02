import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
});

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

function resolveMetadataBase(): URL {
  const rawUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (rawUrl) {
    try {
      return new URL(rawUrl);
    } catch {
      // Fallback below when env value is malformed during build/CI
    }
  }
  return new URL('http://localhost:3000');
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: 'UET AI — Câu lạc bộ Trí tuệ Nhân tạo | ĐH Công nghệ - ĐHQGHN',
    template: '%s | UET AI',
  },
  description:
    'UET AI — Nơi kết nối tư duy học thuật và năng lực thực chiến. Cổng thông tin chính thức của Câu lạc bộ Trí tuệ Nhân tạo, Trường Đại học Công nghệ - ĐHQGHN.',
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    siteName: 'UET AI',
    title: 'UET AI — Câu lạc bộ Trí tuệ Nhân tạo | ĐH Công nghệ - ĐHQGHN',
    description:
      'Nơi kết nối tư duy học thuật và năng lực thực chiến — Cộng đồng nghiên cứu, phát triển sản phẩm AI và chia sẻ tri thức tại UET.',
    images: [
      {
        url: '/images/uet-ai-logo.png',
        width: 600,
        height: 600,
        alt: 'Logo Câu lạc bộ Trí tuệ Nhân tạo UET AI',
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} ${beVietnamPro.variable}`}>
      <body className="min-h-screen bg-[#FFFFFF] text-[#1E293B] antialiased selection:bg-[#E0F2FE] selection:text-[#0369A1]">
        {children}
      </body>
    </html>
  );
}
