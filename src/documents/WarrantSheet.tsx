import type { ReactNode, Ref } from 'react';
import { Check, Choice, Icon, Letterhead, Ornament, Signature, TripleOrnament, Value } from './Hoja';
import type { WarrantCommand, WarrantField, WarrantSheetData } from './sheetData';

// Trazados de Lucide (licencia ISC), los que usa la web. https://lucide.dev
const videoIcon =
  'M16 13 l5.223 3.482 a0.5 0.5 0 0 0 0.777 -0.416 V7.87 a0.5 0.5 0 0 0 -0.752 -0.432 L16 10.5 ' +
  'M4 6 h10 a2 2 0 0 1 2 2 v8 a2 2 0 0 1 -2 2 H4 a2 2 0 0 1 -2 -2 V8 a2 2 0 0 1 2 -2 z';
const pictureIcon =
  'M5 3 h14 a2 2 0 0 1 2 2 v14 a2 2 0 0 1 -2 2 H5 a2 2 0 0 1 -2 -2 V5 a2 2 0 0 1 2 -2 z ' +
  'M11 9 a2 2 0 1 1 -4 0 a2 2 0 0 1 4 0 z M21 15 l-3.086 -3.086 a2 2 0 0 0 -2.828 0 L6 21';
const linkIcon =
  'M10 13 a5 5 0 0 0 7.54 0.54 l3 -3 a5 5 0 0 0 -7.07 -7.07 l-1.72 1.71 ' +
  'M14 11 a5 5 0 0 0 -7.54 -0.54 l-3 3 a5 5 0 0 0 7.07 7.07 l1.71 -1.71';
const trashIcon =
  'M10 11 v6 M14 11 v6 M19 6 v14 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 V6 M3 6 h18 M8 6 V4 a2 2 0 0 1 2 -2 h4 a2 2 0 0 1 2 2 v2';
const plusIcon = 'M5 12 h14 M12 5 v14';

const rulings = ['Autorizar', 'Denegar', 'Autorizar con condiciones'];

type TextField = { [K in keyof WarrantSheetData]: WarrantSheetData[K] extends string ? K : never }[keyof WarrantSheetData];

export interface WarrantSheetProps {
  data: WarrantSheetData;
  /** En pantalla: se escribe sobre la hoja y salen los botones y las pistas. Sin él, la hoja de la imagen. */
  editable?: boolean;
  onEdit?: (field: WarrantField, value: string) => void;
  /** Los botones de la hoja: quitar un delito o una prueba, con su posición, y añadir una prueba. */
  onCommand?: (command: WarrantCommand, index?: number) => void;
  /** El buscador de delitos de la ventana principal, que en pantalla va debajo de la tabla. */
  chargeSearch?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

/** La hoja de la Solicitud de Orden de Busca y Captura, como WarrantPage.axaml. */
export function WarrantSheet({ data, editable = false, onEdit, onCommand, chargeSearch, ref }: WarrantSheetProps) {
  const edit = (field: WarrantField) => (editable ? (value: string) => onEdit?.(field, value) : undefined);
  const datum = (field: TextField, hint?: string, lazy = false) => (
    <Value className="dato" value={data[field]} hint={hint} lazy={lazy} edit={edit(field)} />
  );
  const command = (name: WarrantCommand, index?: number) => () => onCommand?.(name, index);

  return (
    <div ref={ref} className={editable ? 'hoja solicitud editable' : 'hoja solicitud'}>
      <Letterhead />
      <div className="titulo">SOLICITUD DE ORDEN DE BUSCA Y CAPTURA</div>

      <label className="fundamento">
        <span>FUNDAMENTO LEGAL:</span>
        <Value
          className="detalle"
          value={data.legalBasis}
          hint="Art. 28 de la Constitución de San Andreas, garantizando los derechos del Art. 11.3 y Art. 19 (asistencia letrada y proceso justo)."
          edit={edit('legalBasis')}
        />
      </label>

      <Section title="I. DATOS DEL PROCESO" gap={12}>
        <div className="columnas">
          <Box label="Número de Causa" required>{datum('caseNumber')}</Box>
          <Box label="Fecha" required>{datum('date', 'DD/MM/AAAA')}</Box>
        </div>
        <Box label="Fiscal Solicitante" required>{datum('prosecutor', undefined, true)}</Box>
        <Box label="Tribunal Destinatario" required>{datum('court', undefined, true)}</Box>
      </Section>

      <Section title="II. PERSONA A DETENER" gap={12}>
        <div className="columnas">
          <Box label="Nombre Completo" required>{datum('fullName', 'Nombre y apellidos')}</Box>
          <Box label="Alias (si se conoce)">{datum('alias', 'Apodos o nombres conocidos')}</Box>
        </div>
        <div className="columnas">
          <Box label="Identificación (DNI/ID)">{datum('identification', 'Número de documento')}</Box>
          <Box label="Fecha de Nacimiento">{datum('birthDate', 'DD/MM/AAAA')}</Box>
          <Box label="Nacionalidad">{datum('nationality', 'País de origen')}</Box>
        </div>
        <Box label="Último Domicilio Conocido">{datum('lastAddress', 'Dirección completa')}</Box>
      </Section>

      <Section title="III. MOTIVO Y HECHOS">
        <div className="hechos">
          <Value value={data.facts} hint="Describa los hechos que motivan la solicitud de orden de detención..."
            multiline label="III. MOTIVO Y HECHOS" edit={edit('facts')} />
        </div>
      </Section>

      <Section title="IV. DELITOS IMPUTADOS" className="delitos">
        <div className="tabla">
          <div className="fila cabecera">
            <span>N°</span>
            <span>TIPIFICACIÓN</span>
            <span>DELITO</span>
            <span>GRAVEDAD</span>
          </div>
          {data.charges.map((charge, i) => (
            <div className="fila" key={i}>
              <span className="celda numero">{charge.number}</span>
              <span className="celda">
                <Value value={charge.article} label="TIPIFICACIÓN" edit={edit(`charges.${i}.article`)} />
              </span>
              <span className="celda">
                <Value value={charge.name} label="DELITO" edit={edit(`charges.${i}.name`)} />
              </span>
              <span className="celda">
                <Choice value={charge.severity} options={data.severities} hint="—" label="GRAVEDAD"
                  edit={edit(`charges.${i}.severity`)} />
              </span>
              {/* El aspa queda en el margen de la hoja, fuera de la tabla. */}
              {editable && (
                <button type="button" className="boton quitar" title="Eliminar delito" aria-label="Eliminar delito"
                  onClick={command('charges.remove', i)}>
                  ×
                </button>
              )}
            </div>
          ))}
          {/* Sin delitos, la tabla sale con una fila en blanco, como la plantilla recién abierta. */}
          {data.charges.length === 0 && (
            <div className="fila">
              <span className="celda numero">1</span>
              <span className="celda" />
              <span className="celda">
                {editable && <span className="aviso">Añade los delitos con el buscador de abajo.</span>}
              </span>
              <span className="celda" />
            </div>
          )}
        </div>
        {editable && chargeSearch !== undefined && <div className="buscador">{chargeSearch}</div>}
      </Section>

      <Section title="V. MEDIDAS SOLICITADAS" gap={8}>
        <Check label="Detención y puesta a disposición del tribunal" checked={data.detention} edit={edit('detention')} />
        <Check label="Autorización de allanamiento para localización (opcional)" checked={data.homeSearch}
          edit={edit('homeSearch')} />
        <Check label="Emisión de alertas a unidades policiales (opcional)" checked={data.alerts} edit={edit('alerts')} />
      </Section>

      <Section title="VI. PRUEBAS Y EVIDENCIAS ADJUNTAS" gap={16}>
        <div className="pila" style={{ gap: 8 }}>
          <span className="rotulo">Tipos de Pruebas a Presentar:</span>
          <div className="tipos">
            {data.evidenceKinds.map((kind, i) => (
              <Check key={kind.name} label={kind.name} checked={kind.isChecked} indent={6}
                edit={edit(`evidenceKinds.${i}.isChecked`)} />
            ))}
          </div>
        </div>
        <div className="pila" style={{ gap: 12 }}>
          <span className="rotulo">Detalle de Pruebas:</span>
          {data.evidence.map((item, i) => (
            <div className="tarjeta" key={i}>
              <div className="tarjeta-cabecera">
                <Icon path={kindIcon(item.kind)} color="#0a0a0a" />
                <span className="rotulo">{item.heading}</span>
                {editable && item.canRemove && (
                  <button type="button" className="boton" title="Eliminar prueba" aria-label="Eliminar prueba"
                    onClick={command('removeEvidence', i)}>
                    <Icon path={trashIcon} />
                  </button>
                )}
              </div>
              <div className="columnas" style={{ gap: 8 }}>
                {/* El del Informe TI lo pone Tai y no se cambia. */}
                <Line label="Tipo:">
                  <Choice className="detalle" value={item.kind} options={data.evidenceKindNames} hint="Seleccionar tipo"
                    label="Tipo:" edit={item.canRemove ? edit(`evidence.${i}.kind`) : undefined} />
                </Line>
                <Line label="Enlace/URL:">
                  <Value className="detalle" value={item.link} hint="https://..." edit={edit(`evidence.${i}.link`)} />
                </Line>
              </div>
              <Line label="Descripción:">
                <Value className="detalle" value={item.description} hint="Descripción de la prueba..."
                  edit={edit(`evidence.${i}.description`)} />
              </Line>
            </div>
          ))}
        </div>
        {editable && (
          <button type="button" className="boton agregar" onClick={command('addEvidence')}>
            <Icon path={plusIcon} size={14} />
            Agregar Prueba
          </button>
        )}
      </Section>

      <Ornament top={16} />
      <div className="cierre">
        <span className="formula">Es justicia que pido en</span>
        <span className="raya" style={{ width: 176 }}>
          <Value className="ciudad" value={data.signPlace} hint="Ciudad" label="Ciudad" lazy edit={edit('signPlace')} />
        </span>
        <span className="formula">, a</span>
        <span className="raya" style={{ width: 127 }}>
          <Value value={data.signDate} hint="DD/MM/AAAA" label="Fecha" edit={edit('signDate')} />
        </span>
      </div>
      <Signature top={49} name={data.prosecutor} role="FISCAL SOLICITANTE" size={data.prosecutor.length > 20 ? 28 : 36}
        pending={data.needsProsecutor} showPending={editable} />
      <TripleOrnament top={32} />

      {/* La rellena el tribunal a mano y sale siempre en blanco. */}
      <div className="resolucion">
        <span className="tribunal">RESOLUCIÓN JUDICIAL (USO EXCLUSIVO DEL TRIBUNAL)</span>
        <div className="opciones">
          {rulings.map((ruling) => (
            <span key={ruling}>
              <span className="opcion" />
              <span className="rotulo">{ruling}</span>
            </span>
          ))}
        </div>
        <div className="columnas" style={{ marginTop: 16 }}>
          <Box label="Fecha" />
          <Box label="Hora" />
        </div>
        <div className="firmas-tribunal">
          <div>
            <div className="tribunal">JUEZ</div>
            <div className="hueco">[Nombre y firma]</div>
          </div>
          <div>
            <div className="tribunal">FECHA Y SELLO</div>
            <div className="hueco">[Sello del Tribunal]</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** El rótulo blanco sobre la barra granate y, debajo, el cuerpo del apartado. */
function Section({ title, gap, className, children }: { title: string; gap?: number; className?: string; children: ReactNode }) {
  return (
    <>
      <div className="barra">{title}</div>
      <div className={className ? `cuerpo ${className}` : 'cuerpo'} style={gap ? { gap } : undefined}>
        {children}
      </div>
    </>
  );
}

/** El dato con su rótulo encima y el valor en un recuadro blanco; «required» le pone el asterisco. */
function Box({ label, required = false, children }: { label: string; required?: boolean; children?: ReactNode }) {
  return (
    <label className="recuadro">
      <span className="rotulo">
        {label}
        {required && <span className="asterisco">*</span>}
      </span>
      <span className="recuadro-valor">{children}</span>
    </label>
  );
}

/** Los datos de una prueba: el rótulo fino encima y el valor sobre una raya. */
function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="renglon">
      <span>{label}</span>
      <span className="renglon-valor">{children}</span>
    </label>
  );
}

// El criterio de la web: los vídeos y las imágenes llevan su icono y todo lo demás, el del enlace.
function kindIcon(kind: string): string {
  const name = kind.toLowerCase();
  if (name.includes('video') || name.includes('vídeo')) {
    return videoIcon;
  }

  return name.includes('imagen') || name.includes('foto') ? pictureIcon : linkIcon;
}
