import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Politique de confidentialité — Duka',
  description:
    'Quelles données Duka collecte, pourquoi, où elles sont gardées, combien de temps et comment exercer vos droits.',
};

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>;
}