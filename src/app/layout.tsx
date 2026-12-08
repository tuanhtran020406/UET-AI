import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const THEME_INIT_SCRIPT = `(function(){try{var k='uet-ai-theme';var s=localStorage.getItem(k);var t=(s==='light'||s==='dark')?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var r=document.documentElement;r.dataset.theme=t;r.style.colorScheme=t;}catch(e){}})();`;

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
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[6px] focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--brand-on-primary)] focus:shadow-[var(--shadow-popover)]"
        >
          Bỏ qua đến nội dung chính
        </a>
        {children}
      </body>
    </html>
  );
}
