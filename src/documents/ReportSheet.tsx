import type { ClipboardEvent, DragEvent, ReactNode, Ref, SyntheticEvent } from 'react';
import { CaptureSource } from '../ocr/captureSource';
import { Letterhead, Ornament, Signature, TripleOrnament, Value, type ValueProps } from './Hoja';
import type { ReportField, ReportSheetData } from './sheetData';

// Alto máximo de la foto: crece o mengua hasta llenar el ancho o este alto, como la Image de escritorio.
const photoMaxHeight = 288;

export interface ReportSheetProps {
  data: ReportSheetData;
  /** En pantalla: cada texto se escribe sobre la hoja, con sus pistas. Sin él, la hoja de la imagen. */
  editable?: boolean;
  onEdit?: (field: ReportField, value: string) => void;
  /** Otra foto, pegada con Ctrl+V o arrastrada a la hoja editable. */
  onPhoto?: (file: Blob) => void;
  ref?: Ref<HTMLDivElement>;
}

/** La hoja del Informe Técnico TI, con la plantilla TI de fiscalia-documento, como ReportPage.axaml. */
export function ReportSheet({ data, editable = false, onEdit, onPhoto, ref }: ReportSheetProps) {
  const value = (field: ReportField, hint?: string, props?: Partial<ValueProps>) => (
    <Value value={data[field]} hint={hint} edit={editable ? (text) => onEdit?.(field, text) : undefined} {...props} />
  );
  const photoHolder = editable && onPhoto !== undefined;

  // Ctrl+V con una imagen copiada cambia la foto; con texto, pega en el campo como siempre. Como en
  // la ventana de escritorio, lo que se pega en el documento no le llega a la página de debajo.
  const paste = (event: ClipboardEvent) => {
    event.stopPropagation();
    const image = Array.from(event.clipboardData.files).find(isPhoto);
    const inField = event.target instanceof HTMLTextAreaElement;
    if (image !== undefined && !(inField && event.clipboardData.types.includes('text/plain'))) {
      event.preventDefault();
      onPhoto!(image);
    }
  };

  // Como en escritorio, se arrastra una sola imagen. Mientras se arrastra no siempre se sabe su tipo
  // (un .webp puede llegar sin él): el nombre se mira al soltarla.
  const dragOver = (event: DragEvent) => {
    const { items } = event.dataTransfer;
    const type = items.length === 1 && items[0].kind === 'file' ? items[0].type : null;
    if (type !== null && (type === '' || CaptureSource.isSupportedType(type))) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  };

  // Un archivo soltado aquí es para el documento: si no es una foto que sirva, no se abre en la pestaña.
  const drop = (event: DragEvent) => {
    const { files } = event.dataTransfer;
    if (files.length > 0) {
      event.preventDefault();
      event.stopPropagation();
    }

    if (files.length === 1 && isPhoto(files[0])) {
      onPhoto!(files[0]);
    }
  };

  return (
    <div
      ref={ref}
      className={editable ? 'hoja informe editable' : 'hoja informe'}
      tabIndex={photoHolder ? -1 : undefined}
      onPaste={photoHolder ? paste : undefined}
      onDragOver={photoHolder ? dragOver : undefined}
      onDrop={photoHolder ? drop : undefined}
    >
      <Letterhead />
      <div className="titulo">INFORME TÉCNICO TI — RECONOCIMIENTO FACIAL</div>

      <div className="barra">
        UNIDAD DE TECNOLOGÍA E INNOVACIÓN
        <small>RECONOCIMIENTO FACIAL · SAN ANDREAS DEPARTMENT OF JUSTICE</small>
      </div>
      <div className="rejilla dos">
        <Field label="TICKET:">{value('ticket', 'Ej: Extraordinario / 0147')}</Field>
        <Field label="FECHA:">{value('date', 'DD/MM/AAAA HH:MM UTC')}</Field>
      </div>

      <div className="barra">INFORMACIÓN DE LA SOLICITUD</div>
      <div className="rejilla dos">
        <Field label="AGENTE RESOLUTOR:">{value('agent', 'Nombre [placa]', { lazy: true })}</Field>
        <Field label="DEPARTAMENTO:">{value('resolverDepartment')}</Field>
        <Field label="SOLICITANTE:">{value('requester', 'Nombre [placa]', { lazy: true })}</Field>
        <Field label="DEPARTAMENTO:">{value('requesterDepartment', undefined, { lazy: true })}</Field>
        <Field label="INVESTIGACIÓN RELACIONADA:" wide>
          {value('relatedInvestigation')}
        </Field>
        <Field label="MOTIVO DE SOLICITUD:" wide>
          {value('reason')}
        </Field>
      </div>

      <div className="barra">INFORMACIÓN DEL ESTUDIO</div>
      <div className="rejilla">
        <Field label="ESTUDIO:">{value('study')}</Field>
        <Field label="LUGAR DE ESTUDIO:">{value('studyPlace')}</Field>
        <Field label="RECURSOS UTILIZADOS:">{value('resources')}</Field>
      </div>

      <div className="barra">RESULTADO DEL ESTUDIO</div>
      <label className="resultado">
        <span>ROLES HECHOS — ENLACE:</span>
        {value('rolesLink', '—', { className: 'enlace' })}
      </label>
      <div className="dos">
        <div className="rejilla">
          <Field label="NOMBRE:">{value('firstName', 'Ej: David')}</Field>
          <Field label="APELLIDO:">{value('lastName', 'Ej: Weaver')}</Field>
          <Field label="ID:">{value('id', 'Ej: #CVQK', { className: 'codigo' })}</Field>
          <Field label="COINCIDENCIA (%):">{value('match', '0 - 100')}</Field>
        </div>
        <div className="foto">
          {data.photo !== null && (
            <div>
              <span className="marco-foto">
                <img src={data.photo} alt="" onLoad={fitPhoto} />
              </span>
              {value('caption', 'Pie de foto', { className: 'pie', label: 'Pie de foto' })}
            </div>
          )}
          {editable && data.photo === null && (
            <span className="sin-foto">Sin foto. Pega una con Ctrl+V o arrástrala a esta ventana.</span>
          )}
        </div>
      </div>

      <div className="barra">OBSERVACIONES DEL ANALISTA</div>
      <div className="rejilla">
        <label className="notas">
          <span className="etiqueta">NOTAS / CORROBORACIÓN:</span>
          {value(
            'observations',
            'El reconocimiento facial no constituye prueba autónoma: consigna los elementos que corroboran la identificación…',
            { multiline: true, className: 'observaciones' },
          )}
          {/* Sin nada escrito no ocupa sitio en la hoja: se escribe desde la ventana principal. */}
          {value('additionalObservations', undefined, {
            multiline: true,
            label: 'Añadir observaciones',
            className: data.additionalObservations === '' ? 'adicionales vacia' : 'adicionales',
          })}
        </label>
      </div>

      <Ornament top={32} />
      <Signature top={40} name={data.agent} role="AGENTE RESOLUTOR — TI" pending={data.needsAgent} />
      <TripleOrnament top={32} />

      <div className="confidencial">
        <p>
          La información contenida en el presente informe es de carácter estrictamente confidencial y de uso
          exclusivo de la Unidad de Tecnología e Innovación (TI) del San Andreas Department of Justice. Su
          divulgación o uso indebido podría comprometer una investigación en curso o la seguridad de las personas
          mencionadas en este documento.
        </p>
        <div>
          SAN ANDREAS DEPARTMENT OF JUSTICE
          <span className="rombo" />
          UNIDAD DE TECNOLOGÍA E INNOVACIÓN
        </div>
      </div>
    </div>
  );
}

/** La etiqueta y el valor en la misma celda, con su filete a la derecha y abajo. */
function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? 'campo ancho' : 'campo'}>
      <span className="etiqueta">{label}</span>
      {children}
    </label>
  );
}

// Con el ancho que le toca a ese alto y el alto libre, max-width la encoge sin deformarla si no cabe.
function fitPhoto(event: SyntheticEvent<HTMLImageElement>) {
  const image = event.currentTarget;
  image.style.width = `${(photoMaxHeight * image.naturalWidth) / image.naturalHeight}px`;
  image.style.height = 'auto';
}

// Las imágenes que lee Tai, por su tipo o, si no lo trae, por su extensión.
function isPhoto(file: File): boolean {
  return CaptureSource.isSupportedType(file.type) || CaptureSource.isSupportedFile(file.name);
}
