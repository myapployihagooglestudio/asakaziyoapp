import { useEffect } from 'react';

export interface DocumentSeoInput {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  jsonLd?: Record<string, any> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function useDocumentSeo(input: DocumentSeoInput | null) {
  useEffect(() => {
    if (!input || typeof document === 'undefined' || typeof window === 'undefined') return;

    document.title = input.title;
    upsertMeta('name', 'description', input.description);
    upsertMeta('property', 'og:type', input.ogType || 'website');
    upsertMeta('property', 'og:title', input.title);
    upsertMeta('property', 'og:description', input.description);

    const origin = window.location.origin;
    const canonicalPath = input.canonicalPath || window.location.pathname;
    const canonicalUrl = `${origin}${canonicalPath.startsWith('/') ? '' : '/'}${canonicalPath}`;

    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', input.title);
    upsertMeta('name', 'twitter:description', input.description);

    if (input.ogImage) {
      const absImg = /^https?:\/\//i.test(input.ogImage)
        ? input.ogImage
        : `${origin}${input.ogImage.startsWith('/') ? '' : '/'}${input.ogImage}`;
      upsertMeta('property', 'og:image', absImg);
      upsertMeta('name', 'twitter:image', absImg);
    }

    let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;

    const existingScript = document.head.querySelector('script[data-client-seo-ld="1"]');
    if (input.jsonLd) {
      const script = existingScript || document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-client-seo-ld', '1');
      script.textContent = JSON.stringify(input.jsonLd);
      if (!existingScript) document.head.appendChild(script);
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [input?.title, input?.description, input?.canonicalPath, input?.ogType, input?.ogImage, input?.jsonLd]);
}
