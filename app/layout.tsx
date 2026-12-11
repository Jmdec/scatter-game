import type { Metadata } from 'next';
import { Cinzel_Decorative } from 'next/font/google';
import './globals.css';

const display = Cinzel_Decorative({ subsets: ['latin'], weight: ['700', '900'], variable: '--display' });

export const metadata: Metadata = { title: "Golden Sky Fortune", description: "Gem slot demo with virtual coins" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body className={display.variable}>{children}</body></html>);
}
