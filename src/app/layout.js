import '@fontsource-variable/inter';
import Providers from '@/components/Providers';

export const metadata = {
  title: 'Subscription Panel · Venturing Digitally',
  description: 'Companies, subscriptions, licences and billing for the Project Management Software.',
  icons: { icon: '/collapsedlogo.jpeg' },
};
export const viewport = { themeColor: '#282C6C' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
