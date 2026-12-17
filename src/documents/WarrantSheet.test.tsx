// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EvidenceSheetData, WarrantSheetData } from './sheetData';
import { WarrantSheet, type WarrantSheetProps } from './WarrantSheet';

afterEach(cleanup);

const kinds = [
  'Fotografía del sujeto',
  'Video de identificación',
  'Informe policial',
  'Testimonios',
  'Antecedentes penales',
  'Documentos de identidad',
];

const recognition: EvidenceSheetData = {
  kind: 'Informe Técnico TI',
  heading: 'Informe Técnico TI',
  link: '',
  description: 'Informe Técnico TI de reconocimiento facial, ticket [ticket], del 17/12/2026. Se adjunta.',
  canRemove: false,
};

// La solicitud recién abierta: la prueba del Informe TI y nadie que firme.
function blank(): WarrantSheetData {
  return {
    legalBasis:
      'Art. 28 de la Constitución de San Andreas, garantizando los derechos del Art. 11.3 y Art. 19 (asistencia letrada y proceso justo).',
    caseNumber: '',
    date: '17/12/2026',
    prosecutor: '',
    court: 'Los Santos Courts - Tribunal de Justicia',
    fullName: '',
    alias: '',
    identification: '',
    birthDate: '',
    nationality: '',
    lastAddress: '',
    facts: '',
    charges: [],
    severities: ['Leve', 'Moderado', 'Grave', 'Federal'],
    detention: true,
    homeSearch: false,
    alerts: false,
    evidenceKinds: kinds.map((name) => ({ name, isChecked: false })),
    evidence: [recognition],
    evidenceKindNames: kinds,
    signPlace: 'Los Santos',
    signDate: '17/12/2026',
    needsProsecutor: true,
  };
}

// La de ejemplo: la persona de la ficha, tres delitos, tres pruebas y la fiscal que firma.
function filled(): WarrantSheetData {
  const checked = ['Video de identificación', 'Testimonios'];
  return {
    ...blank(),
    caseNumber: 'SADJ-2026-0101',
    prosecutor: 'Elena Soto',
    needsProsecutor: false,
    fullName: 'Marta Ibáñez Cano',
    identification: '#ZT4R',
    lastAddress: 'Vinewood',
    facts: 'Dos agentes fueron atacados con arma de fuego y la cámara corporal de uno de ellos grabó a la autora.',
    charges: [
      { number: 1, article: 'Código Penal, Art. 8.7', name: 'Tentativa de Asesinato a un funcionario público', severity: 'Federal' },
      { number: 2, article: 'Código Penal, Art. 9.2', name: 'Portar un arma de fuego o algun componente relacionado', severity: 'Moderado' },
      { number: 3, article: 'Código Penal, Art. 5.3', name: 'Evasión de Responsabilidades', severity: 'Moderado' },
    ],
    evidenceKinds: kinds.map((name) => ({ name, isChecked: checked.includes(name) })),
    evidence: [recognition, ...checked.map((kind) => ({ kind, heading: kind, link: '', description: '', canRemove: true }))],
  };
}

function sheet(props: WarrantSheetProps): HTMLElement {
  return render(<WarrantSheet {...props} />).container.querySelector<HTMLElement>('.hoja')!;
}

const texts = (nodes: Iterable<Element>) => Array.from(nodes, (node) => node.textContent ?? '');
const rowNumbers = (page: HTMLElement) => texts(page.querySelectorAll('.numero'));

// Lo escrito en cada fila de delito: tipificación, delito y gravedad.
const chargeRows = (page: HTMLElement) =>
  Array.from(page.querySelectorAll('.fila'))
    .filter((row) => row.querySelector('.valor') !== null)
    .map((row) => texts(row.querySelectorAll('.texto')));

// Las pistas de los campos vacíos que llegan a verse.
const hints = (page: HTMLElement) =>
  texts(Array.from(page.querySelectorAll<HTMLElement>('.pista')).filter((hint) => hint.style.visibility !== 'hidden'));

// Lo que se lee en el bloque de la firma, de arriba abajo.
const signature = (page: HTMLElement) =>
  texts(page.querySelectorAll('.firma .rubrica, .firma .sin-firma, .firma .cargo, .firma .firmante')).filter(Boolean);

describe('WarrantSheet', () => {
  it('has its six sections and the court ruling left blank', () => {
    const page = sheet({ data: filled(), editable: true });

    expect(page.querySelectorAll('.barra')).toHaveLength(6);
    const ruling = page.querySelector('.resolucion')!;
    expect(ruling.textContent).toContain('RESOLUCIÓN JUDICIAL (USO EXCLUSIVO DEL TRIBUNAL)');
    expect(ruling.querySelector('textarea')).toBeNull();
  });

  it('has one row per charge', () => {
    const page = sheet({ data: filled() });

    expect(rowNumbers(page)).toEqual(['1', '2', '3']);
    expect(chargeRows(page)).toEqual(filled().charges.map((charge) => [charge.article, charge.name, charge.severity]));
  });

  it('keeps one blank row without charges', () => {
    const screenPage = sheet({ data: blank(), editable: true });
    expect(rowNumbers(screenPage)).toEqual(['1']);
    expect(screenPage.querySelector('.aviso')).not.toBeNull();
    cleanup();

    const image = sheet({ data: blank() });
    expect(rowNumbers(image)).toEqual(['1']);
    expect(chargeRows(image)).toEqual([]);
    expect(image.querySelector('.aviso')).toBeNull();
  });

  it('gives each piece of evidence its card', () => {
    const page = sheet({ data: filled(), editable: true });
    const cards = Array.from(page.querySelectorAll('.tarjeta'));

    expect(texts(cards.map((card) => card.querySelector('.rotulo')!))).toEqual([
      'Informe Técnico TI',
      'Video de identificación',
      'Testimonios',
    ]);
    expect(texts(cards.map((card) => card.querySelector('.lista .texto')!))).toEqual([
      'Informe Técnico TI',
      'Video de identificación',
      'Testimonios',
    ]);

    // El tipo del Informe TI es fijo; los demás se eligen o se escriben.
    expect(cards.map((card) => card.querySelector('.lista textarea') !== null)).toEqual([false, true, true]);
  });

  it('keeps what only helps on screen out of the image', () => {
    const search = <input aria-label="Buscar delito" />;
    sheet({ data: filled(), editable: true, chargeSearch: search });

    expect(screen.getByLabelText('Buscar delito')).toBeDefined();
    expect(screen.getAllByRole('button', { name: 'Eliminar delito' })).toHaveLength(3);
    expect(screen.getAllByRole('button', { name: 'Eliminar prueba' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Agregar Prueba' })).toHaveLength(1);
    cleanup();

    // En la imagen no queda nada que se pueda pulsar o escribir: ni las casillas, que se dibujan.
    const image = sheet({ data: filled(), chargeSearch: search });
    expect(image.querySelectorAll('button, input, textarea, select')).toHaveLength(0);
  });

  it('leaves the empty fields blank in the image', () => {
    const data = { ...blank(), evidence: [recognition, { kind: '', heading: 'Prueba 2', link: '', description: '', canRemove: true }] };

    const screenHints = hints(sheet({ data, editable: true }));
    expect(screenHints).toContain('Nombre y apellidos');
    expect(screenHints).toContain('Seleccionar tipo');
    cleanup();

    expect(hints(sheet({ data }))).toEqual([]);
  });

  it('is signed by the prosecutor', () => {
    expect(signature(sheet({ data: blank(), editable: true }))).toEqual(['Pendiente de firma', 'FISCAL SOLICITANTE']);
    cleanup();
    expect(signature(sheet({ data: blank() }))).toEqual(['FISCAL SOLICITANTE']);
    cleanup();

    const signed = sheet({ data: filled() });
    expect(signature(signed)).toEqual(['Elena Soto', 'FISCAL SOLICITANTE', 'Elena Soto']);
    expect(signed.querySelector<HTMLElement>('.rubrica')!.style.fontSize).toBe('36px');
    cleanup();

    const longer = sheet({ data: { ...filled(), prosecutor: 'Elena Soto del Castillo' } });
    expect(longer.querySelector<HTMLElement>('.rubrica')!.style.fontSize).toBe('28px');
  });

  it('takes a severity from its list or written by hand', () => {
    const onEdit = vi.fn();
    sheet({ data: filled(), editable: true, onEdit });

    fireEvent.change(screen.getAllByRole('combobox', { name: 'GRAVEDAD' })[0], { target: { value: 'Leve' } });
    fireEvent.change(screen.getAllByRole('textbox', { name: 'GRAVEDAD' })[0], { target: { value: 'Muy grave' } });

    expect(onEdit.mock.calls).toEqual([
      ['charges.0.severity', 'Leve'],
      ['charges.0.severity', 'Muy grave'],
    ]);
  });

  it('removes the charge beside the cross', () => {
    const onCommand = vi.fn();
    sheet({ data: filled(), editable: true, onCommand });

    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar delito' })[1]);

    expect(onCommand).toHaveBeenCalledWith('charges.remove', 1);
  });

  it('adds and removes evidence on the page', () => {
    const onCommand = vi.fn();
    const data = { ...blank(), evidence: [recognition, { kind: '', heading: 'Prueba 2', link: '', description: '', canRemove: true }] };
    sheet({ data, editable: true, onCommand });

    fireEvent.click(screen.getByRole('button', { name: 'Agregar Prueba' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar prueba' }));

    expect(onCommand.mock.calls).toEqual([
      ['addEvidence', undefined],
      ['removeEvidence', 1],
    ]);
  });

  it('ticks the measures on the page', () => {
    const onEdit = vi.fn();
    sheet({ data: blank(), editable: true, onEdit });
    const measures = screen.getAllByRole('checkbox').slice(0, 3);

    fireEvent.click(measures[1]);

    expect(measures.map((measure) => measure.closest('label')!.textContent)).toEqual([
      'Detención y puesta a disposición del tribunal',
      'Autorización de allanamiento para localización (opcional)',
      'Emisión de alertas a unidades policiales (opcional)',
    ]);
    expect(measures.map((measure) => (measure as HTMLInputElement).checked)).toEqual([true, false, false]);
    expect(onEdit).toHaveBeenCalledWith('homeSearch', 'true');
  });

  it('takes the prosecutor on leaving the field', () => {
    const onEdit = vi.fn();
    sheet({ data: filled(), editable: true, onEdit });
    const prosecutor = screen.getByDisplayValue('Elena Soto');

    fireEvent.change(prosecutor, { target: { value: 'Elena Soto Vidal' } });

    // Cada cambio se guarda en los ajustes: no es cosa de hacerlo letra a letra.
    expect(onEdit).not.toHaveBeenCalled();
    expect(prosecutor).toHaveProperty('value', 'Elena Soto Vidal');

    fireEvent.blur(prosecutor);

    expect(onEdit).toHaveBeenCalledWith('prosecutor', 'Elena Soto Vidal');
  });
});
