// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { copyStyles } from './exportImage';

const href = 'https://tai.example/assets/index-viejo.css';

function cloneWithLink(): Document {
  const clone = document.implementation.createHTMLDocument('');
  const link = clone.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  clone.head.append(link);
  return clone;
}

function pageWith(sheet: object): Document {
  return { styleSheets: [sheet] } as unknown as Document;
}

describe('copyStyles', () => {
  it('gives the copy the rules the page already has instead of asking for a file that may be gone', async () => {
    const clone = cloneWithLink();

    await copyStyles(pageWith({ href, cssRules: [{ cssText: '.hoja { width: 794px; }' }] }), clone);

    expect(clone.querySelector('link')).toBeNull();
    expect(clone.querySelector('style')?.textContent).toBe('.hoja { width: 794px; }');
  });

  it('keeps the link of a sheet whose rules cannot be read', async () => {
    const clone = cloneWithLink();
    const foreign = {
      href,
      get cssRules(): never {
        throw new DOMException('Cannot access rules', 'SecurityError');
      },
    };

    await copyStyles(pageWith(foreign), clone);

    expect(clone.querySelector('link')?.getAttribute('href')).toBe(href);
    expect(clone.querySelector('style')).toBeNull();
  });
});
