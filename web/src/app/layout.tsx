import type { Metadata } from 'next';
import './globals.css';
const siteUrl=process.env.NEXT_PUBLIC_SITE_URL;
export const metadata: Metadata = { title: 'CLAUSELY | Contract intelligence', description: 'Review agreements, extracted clauses and contract workflows in one workspace.', ...(siteUrl?{metadataBase:new URL(siteUrl),alternates:{canonical:'/'}}:{}), openGraph:{title:'CLAUSELY | Contract intelligence',description:'Review agreements, extracted clauses and contract workflows in one workspace.',type:'website',siteName:'CLAUSELY'}, twitter:{card:'summary_large_image',title:'CLAUSELY | Contract intelligence',description:'Review agreements, extracted clauses and contract workflows in one workspace.'}, applicationName:'CLAUSELY', referrer:'strict-origin-when-cross-origin' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
