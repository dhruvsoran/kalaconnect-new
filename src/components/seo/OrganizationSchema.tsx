import { JsonLd } from './JsonLd';

export function OrganizationSchema() {
  const data = {
    '@context': 'https://schema.org',
    // OnlineStore (an Organization subtype) fits an online marketplace better
    // than LocalBusiness, which Google reserves for places customers visit
    '@type': 'OnlineStore',
    name: 'KalaConnect',
    alternateName: 'कलाConnect',
    url: 'https://www.kalaconnect.me',
    logo: 'https://www.kalaconnect.me/logo.png',
    description: 'AI-powered digital marketplace connecting Indian artisans directly with art lovers worldwide. Discover authentic handcrafted paintings, sculptures, and traditional crafts.',
    foundingDate: '2024',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Meerut',
      addressRegion: 'Uttar Pradesh',
      addressCountry: 'IN',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+91-7818093944',
      contactType: 'customer service',
      availableLanguage: ['English', 'Hindi'],
    },
    // Add real profile URLs here once they exist (Instagram, LinkedIn, YouTube…).
    // Listing handles you don't own confuses Google's knowledge panel.
    sameAs: [] as string[],
  };

  return <JsonLd data={data} />;
}