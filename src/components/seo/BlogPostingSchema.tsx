import { JsonLd } from './JsonLd';

interface BlogPostingSchemaProps {
  title: string;
  description: string;
  image?: string;
  datePublished: string;
  dateModified?: string;
  author?: string;
  url: string;
}

export function BlogPostingSchema({
  title,
  description,
  image = 'https://www.kalaconnect.me/opengraph-image',
  datePublished,
  dateModified,
  author = 'कलाConnect',
  url,
}: BlogPostingSchemaProps) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: title,
    description,
    image,
    datePublished,
    dateModified: dateModified || datePublished,
    // A named human author (E-E-A-T); falls back to the organisation
    author: author === 'कलाConnect'
      ? { '@type': 'Organization', name: 'कलाConnect', url: 'https://www.kalaconnect.me' }
      : { '@type': 'Person', name: author, url: 'https://www.kalaconnect.me/about' },
    publisher: {
      '@type': 'Organization',
      name: 'कलाConnect',
      logo: {
        '@type': 'ImageObject',
        url: 'https://www.kalaconnect.me/logo.png',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
  };

  return <JsonLd data={data} />;
}
