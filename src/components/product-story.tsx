'use client';

import { useState } from 'react';

/** Product description with an English / हिंदी switch when a Hindi version exists. */
export function ProductStory({ description, descriptionHi, nameHi }: { description: string; descriptionHi?: string; nameHi?: string }) {
  const hasHindi = !!descriptionHi?.trim();
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const showHi = hasHindi && lang === 'hi';
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-lg font-semibold">{showHi ? 'इस कलाकृति के बारे में' : 'About This Artwork'}</h2>
        {hasHindi && (
          <div role="group" aria-label="Language" className="inline-flex rounded-full border p-0.5 text-xs">
            {(['en', 'hi'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={`rounded-full px-3 py-1 transition-colors ${lang === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {l === 'en' ? 'English' : 'हिंदी'}
              </button>
            ))}
          </div>
        )}
      </div>
      {showHi && nameHi && <p className="font-medium mb-1" lang="hi">{nameHi}</p>}
      <p className="text-muted-foreground leading-relaxed whitespace-pre-line" lang={showHi ? 'hi' : 'en'}>
        {showHi ? descriptionHi : description}
      </p>
    </div>
  );
}
