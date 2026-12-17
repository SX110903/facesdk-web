// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportSheet } from './ReportSheet';
import type { ReportSheetData } from './sheetData';

// Lo que le llega a la página que hay debajo de la hoja: lo que la hoja pega o recibe no debe llegarle.
const below = vi.fn();
document.addEventListener('paste', below);
document.addEventListener('drop', below);

afterEach(() => {
  cleanup();
  below.mockClear();
});

function report(changes: Partial<ReportSheetData> = {}): ReportSheetData {
  return {
    ticket: '',
    date: '17/12/2026 01:00 UTC',
    agent: '',
    resolverDepartment: 'Unidad de Tecnología e Innovación (TI)',
    requester: '',
    requesterDepartment: '',
    relatedInvestigation: '',
    reason: '',
    study: '',
    studyPlace: '',
    resources: '',
    rolesLink: '',
    firstName: 'Marta',
    lastName: 'Ibáñez Cano',
    id: '#ZT4R',
    match: '',
    photo: null,
    caption: '',
    observations: '',
    additionalObservations: '',
    needsAgent: true,
    ...changes,
  };
}

const face = new File(['png'], 'cara.png', { type: 'image/png' });

describe('ReportSheet', () => {
  it('takes a photo dropped on the sheet', () => {
    const onPhoto = vi.fn();
    const page = render(<ReportSheet data={report()} editable onPhoto={onPhoto} />).container.firstElementChild!;

    fireEvent.drop(page, { dataTransfer: { files: [face] } });

    expect(onPhoto).toHaveBeenCalledWith(face);
    expect(below).not.toHaveBeenCalled();
  });

  // Las de CaptureSource, como en escritorio; un .webp puede llegar sin tipo y vale su nombre.
  it('takes only the images Tai reads, by type or by name', () => {
    const onPhoto = vi.fn();
    const page = render(<ReportSheet data={report()} editable onPhoto={onPhoto} />).container.firstElementChild!;

    for (const file of [new File(['svg'], 'cara.svg', { type: 'image/svg+xml' }), new File(['webp'], 'cara.webp')]) {
      fireEvent.drop(page, { dataTransfer: { files: [file] } });
    }

    expect(onPhoto.mock.calls.map(([file]) => (file as File).name)).toEqual(['cara.webp']);
    expect(below).not.toHaveBeenCalled();
  });

  it('takes a pasted image as the photo unless text comes with it into a field', () => {
    const onPhoto = vi.fn();
    render(<ReportSheet data={report()} editable onPhoto={onPhoto} />);
    const ticket = screen.getByRole('textbox', { name: /^TICKET:/ });

    fireEvent.paste(ticket, { clipboardData: { files: [face], types: ['text/plain', 'Files'] } });
    expect(onPhoto).not.toHaveBeenCalled();

    fireEvent.paste(ticket, { clipboardData: { files: [face], types: ['Files'] } });
    expect(onPhoto).toHaveBeenCalledWith(face);
    expect(below).not.toHaveBeenCalled();
  });

  it('asks for a photo only on screen', () => {
    const missing = 'Sin foto. Pega una con Ctrl+V o arrástrala a esta ventana.';

    render(<ReportSheet data={report()} editable />);
    expect(screen.queryByText(missing)).not.toBeNull();
    cleanup();

    render(<ReportSheet data={report()} />);
    expect(screen.queryByText(missing)).toBeNull();
    cleanup();

    const { container } = render(<ReportSheet data={report({ photo: 'data:image/png;base64,AAAA' })} editable />);
    expect(screen.queryByText(missing)).toBeNull();
    expect(container.querySelector('.marco-foto img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
  });

  it('warns in the image too while nobody signs', () => {
    render(<ReportSheet data={report()} />);
    expect(screen.queryByText('Pendiente de firma')).not.toBeNull();
    cleanup();

    render(<ReportSheet data={report({ agent: 'Dario Fuentes [TI-07]', needsAgent: false })} />);
    expect(screen.queryByText('Pendiente de firma')).toBeNull();
    expect(screen.getAllByText('Dario Fuentes [TI-07]')).toHaveLength(3);
  });
});
