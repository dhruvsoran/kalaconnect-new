import { JsonLd } from './JsonLd';

export function WebSiteSchema() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    // Google uses this as the "site name" shown above results
    name: 'KalaConnect',
    alternateName: ['कलाConnect', 'Kala Connect'],
    url: 'https://www.kalaconnect.me',
    description: 'AI-powered digital marketplace connecting Indian artisans directly with art lovers worldwide.',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: 'https://www.kalaconnect.me/explore?q={search_term_string}',
      },
      'query-input': 'required name=search_term_string',
    },
    publisher: {
      '@type': 'Organization',
      name: 'KalaConnect',
    },
  };

  return <JsonLd data={data} />;
}