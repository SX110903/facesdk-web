import { describe, expect, it } from 'vitest';
import { type ReportFields, fiscaliaLink, fiscaliaWeb } from './fiscalia';

// Lo mismo que hace leerDatosDeTai en lib/tai.ts de fiscalia-documento al abrir el enlace.
function readLikeTheWeb(link: string): Record<string, unknown> {
  const hash = link.slice(link.indexOf('#'));
  expect(hash.startsWith('#tai=')).toBe(true);
  const base64 = hash.slice('#tai='.length).replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function report(changes: Partial<Record<keyof ReportFields, string>> = {}): ReportFields {
  const text = (value: string) => ({ value });
  const values = {
    ticket: 'Extraordinario / 0147',
    agent: 'Íñigo Sáez [4471]',
    requester: 'Begoña Ruiz [2210]',
    rolesLink: 'https://i.imgur.com/AbC123.png',
    match: '87',
    additionalObservations: '',
    firstName: 'Marta',
    lastName: 'Ibáñez Cano',
    id: '#ZT4R',
    caption: 'Marta Ibáñez Cano #ZT4R',
    observations: 'Ficha Gubernamental del MDC: Marta Ibáñez Cano, #ZT4R, femenino, 34 años.',
    ...changes,
  };
  return {
    ...values,
    firstName: text(values.firstName),
    lastName: text(values.lastName),
    id: text(values.id),
    caption: text(values.caption),
    observations: text(values.observations),
  };
}

describe('el enlace «Abrir en Fiscalía»', () => {
  it('lleva el informe y la web lo lee igual, con tildes y eñes', () => {
    const link = fiscaliaLink(report());

    expect(link.startsWith(fiscaliaWeb + '#tai=')).toBe(true);
    expect(link).not.toMatch(/[+/=]$/);
    expect(readLikeTheWeb(link)).toEqual({
      documento: 'ti-facial',
      ticket: 'Extraordinario / 0147',
      agenteResolutor: 'Íñigo Sáez [4471]',
      solicitante: 'Begoña Ruiz [2210]',
      rolesLink: 'https://i.imgur.com/AbC123.png',
      sujetoNombre: 'Marta',
      sujetoApellido: 'Ibáñez Cano',
      sujetoId: '#ZT4R',
      coincidencia: '87',
      fotoCaption: 'Marta Ibáñez Cano #ZT4R',
      observaciones: 'Ficha Gubernamental del MDC: Marta Ibáñez Cano, #ZT4R, femenino, 34 años.',
    });
  });

  it('añade las observaciones escritas a mano después de las de la ficha', () => {
    const fields = readLikeTheWeb(fiscaliaLink(report({ additionalObservations: 'Lleva gafas «de sol».\nVisto en Davis, 3:40' })));

    expect(fields.observaciones).toBe(
      'Ficha Gubernamental del MDC: Marta Ibáñez Cano, #ZT4R, femenino, 34 años.\nLleva gafas «de sol».\nVisto en Davis, 3:40',
    );
  });

  it('manda la coincidencia solo como número de 0 a 100', () => {
    const match = (text: string) => readLikeTheWeb(fiscaliaLink(report({ match: text }))).coincidencia;

    expect(match('85 %')).toBe('85');
    expect(match('085%')).toBe('85');
    expect(match('100')).toBe('100');
    expect(match('120')).toBe('');
    expect(match('alta')).toBe('');
    expect(match('')).toBe('');
  });

  it('manda el enlace de los roles solo si es una dirección web', () => {
    const roles = (text: string) => readLikeTheWeb(fiscaliaLink(report({ rolesLink: text }))).rolesLink;

    expect(roles('  https://imgur.com/a/xyz ')).toBe('https://imgur.com/a/xyz');
    expect(roles('imgur.com/a/xyz')).toBe('');
    expect(roles('javascript:alert(1)')).toBe('');
  });

  it('corta cada dato a 1000 caracteres, como la web', () => {
    const fields = readLikeTheWeb(fiscaliaLink(report({ ticket: 'ñ'.repeat(1500) })));

    expect(fields.ticket).toBe('ñ'.repeat(1000));
    expect(Object.values(fields).every((value) => typeof value === 'string' && value.length <= 1000)).toBe(true);
  });
});
