import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, COPYRIGHT_HOLDER } from '@/lib/contact';
import { Logo } from '@/components/Logo';

export const metadata: Metadata = {
  title: 'Politique de confidentialité — Duka',
  description:
    'Quelles données Duka collecte, pourquoi, où elles sont gardées, combien de temps et comment exercer vos droits.',
};

const UPDATED = '2 janvier 2027';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold tracking-tight text-slate-900">{title}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" aria-label="Accueil Duka">
            <Logo />
          </Link>
          <Link href="/login" className="text-sm font-medium text-brand-700 hover:text-brand-800">
            Retour à la connexion
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 text-sm leading-relaxed text-slate-700">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Politique de confidentialité</h1>
        <p className="mt-1 text-xs text-slate-500">Dernière mise à jour : {UPDATED}</p>

        <p className="mt-5">
          Duka est une application de gestion de boutique : stock, ventes, factures, crédits clients.
          Cette page explique quelles données sont utilisées, pourquoi, et comment vous gardez le contrôle.
        </p>

        <Section title="1. Qui traite vos données">
          <p>
            Duka est édité par {COPYRIGHT_HOLDER}. Pour toute question ou demande sur vos données,
            écrivez à{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-brand-700 hover:underline">
              {CONTACT_EMAIL}
            </a>
            .
          </p>
          <p>
            Chaque boutique est gérée par son patron. Le patron décide des comptes vendeurs et des
            données de sa boutique. Duka n’utilise ces données que pour faire fonctionner le service.
          </p>
        </Section>

        <Section title="2. Données collectées">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Compte :</strong> nom, adresse e-mail, rôle (patron ou vendeur), mot de passe
              haché (jamais en clair), date de confirmation de l’adresse e-mail.
            </li>
            <li>
              <strong>Boutique :</strong> produits, prix, stock, ventes, paiements, retours, achats,
              fournisseurs, inventaires, points de vente et paramètres.
            </li>
            <li>
              <strong>Clients :</strong> nom, téléphone et adresse seulement si vous les saisissez,
              et l’historique de leurs ventes et crédits.
            </li>
            <li>
              <strong>Journal d’audit :</strong> qui a fait quelle action et quand (vente, prix,
              stock, compte, connexion échouée).
            </li>
            <li>
              <strong>Adresse IP :</strong> utilisée en mémoire, quelques secondes, pour limiter les
              tentatives de connexion. Elle n’est pas enregistrée dans la base.
            </li>
          </ul>
          <p>
            Sur votre appareil, le navigateur garde les données de la boutique (IndexedDB) pour le
            mode hors ligne, votre profil (nom, e-mail, rôle, boutique) et vos préférences (langue,
            thème, devise).
          </p>
        </Section>

        <Section title="3. Pourquoi ces données">
          <ul className="list-disc space-y-1 pl-5">
            <li>Fournir le service : caisse, stock, factures, rapports et synchronisation.</li>
            <li>Vous connecter et protéger votre compte (connexion, mot de passe oublié).</li>
            <li>La sécurité : journal d’audit, limites de tentatives, contrôle des rôles.</li>
            <li>Les e-mails de service : confirmation d’adresse, réinitialisation du mot de passe.</li>
          </ul>
          <p>
            Les données ne sont ni vendues ni partagées à des fins commerciales. Aucun publicité,
            aucun outil de mesure d’audience n’est utilisé.
          </p>
        </Section>

        <Section title="4. Cookies et stockage local">
          <p>
            Un seul cookie : <code>duka_session</code>. Il garde votre session ouverte pendant
            7 jours. Il est inaccessible au JavaScript de la page et n’est envoyé qu’à l’API Duka.
            Aucun cookie publicitaire ni de suivi n’est posé.
          </p>
          <p>
            Le stockage local du navigateur contient les données de travail pour l’hors ligne, votre
            profil et vos préférences. Le jeton de session n’y est jamais écrit.
          </p>
        </Section>

        <Section title="5. Hébergement et prestataires">
          <p>Les données sont hébergées chez des prestataires techniques :</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Vercel : l’interface web (page et application).</li>
            <li>Render : le serveur de l’API.</li>
            <li>Neon : la base de données PostgreSQL.</li>
            <li>Resend : l’envoi des e-mails de service, uniquement si cette option est activée.</li>
          </ul>
          <p>
            Ces prestataires peuvent stocker les données en dehors de Madagascar. Les échanges avec
            Duka passent par HTTPS.
          </p>
        </Section>

        <Section title="6. Durées de conservation">
          <ul className="list-disc space-y-1 pl-5">
            <li>Compte et boutique : jusqu’à leur suppression, ou sur votre demande.</li>
            <li>Boutique de démonstration : supprimée automatiquement après 24 heures.</li>
            <li>Lien de réinitialisation : valable 30 minutes puis inutilisable.</li>
            <li>Lien de confirmation d’e-mail : valable 24 heures.</li>
            <li>Journaux techniques du serveur : quelques jours, selon l’hébergeur.</li>
          </ul>
        </Section>

        <Section title="7. Sécurité">
          <ul className="list-disc space-y-1 pl-5">
            <li>Mots de passe hachés avec BCrypt ; personne ne peut les relire.</li>
            <li>Session dans un cookie inaccessible aux scripts de la page (httpOnly, Secure).</li>
            <li>
              Changement de mot de passe, réinitialisation ou désactivation du compte : toutes les
              sessions ouvertes sont révoquées immédiatement.
            </li>
            <li>Chaque requête est limitée à la boutique du compte connecté ; les rôles sont vérifiés côté serveur.</li>
            <li>Limite du nombre de tentatives de connexion et journal d’audit des échecs.</li>
            <li>Le lien de réinitialisation n’est jamais écrit dans les journaux du serveur en production.</li>
          </ul>
        </Section>

        <Section title="8. Vos droits">
          <p>
            Vous pouvez demander l’accès à vos données, leur correction ou leur suppression, et vous
            opposer à leur utilisation. Écrivez à{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-brand-700 hover:underline">
              {CONTACT_EMAIL}
            </a>
            . Une réponse arrive sous 30 jours.
          </p>
          <p>
            Pour supprimer une boutique et toutes ses données, demandez-le au patron de la boutique
            ou écrivez-nous à cette adresse.
          </p>
        </Section>

        <Section title="9. Modifications">
          <p>
            Cette politique peut changer avec l’application. La date de mise à jour figure en haut de
            cette page. Une modification importante sera signalée dans l’application.
          </p>
        </Section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {COPYRIGHT_HOLDER}. Tous droits réservés.
      </footer>
    </div>
  );
}
