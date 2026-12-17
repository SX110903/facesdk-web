/**
 * Cuándo se pone cada artículo en la práctica, con las palabras de quien hace las solicitudes:
 * lo que la descripción del Código Penal no aclara.
 */
export const usageNotes: ReadonlyMap<string, string> = new Map([
  ['8.6', 'El funcionario está en el suelo porque le han disparado, nadie lo reanima, muere y se va al hospital por sistema.'],
  ['8.7', 'Se dispara contra funcionarios o se deja a uno en el suelo (en crack).'],
  ['8.14', 'Se dispara o se ataca con un arma u otro medio capaz de matar a dos o más funcionarios públicos.'],
  ['8.21', 'El funcionario está en el suelo y lo rematan.'],
  [
    '8.24',
    'Son armas largas todas menos la pistola de combate, la vintage, la Beretta, la Luger P08 y la TEC-9: uzis, scorpions, escopetas…',
  ],
]);

export interface OfficerCase {
  /** Lo que ha pasado. */
  readonly when: string;
  /** Los artículos que van, en el orden en que se ponen. */
  readonly articles: readonly string[];
}

/** Las aclaraciones del servidor para cuando se dispara a funcionarios: qué artículos van juntos. */
export const officerCases: readonly OfficerCase[] = [
  { when: 'Dispara a más de un funcionario y remata a uno.', articles: ['8.14', '8.21'] },
  { when: 'Dispara a más de un funcionario y uno, sin atención, se va al hospital por sistema.', articles: ['8.14', '8.6'] },
  { when: 'Dispara a dos funcionarios: hiere o deja abatido a uno y remata al otro.', articles: ['8.7', '8.21'] },
  { when: 'Dispara a dos funcionarios, los deja abatidos y uno se va al hospital por sistema.', articles: ['8.7', '8.6'] },
];

/** Los artículos de los casos: buscar o elegir uno de ellos pone los casos a la vista. */
export const officerArticles: ReadonlySet<string> = new Set(officerCases.flatMap((entry) => entry.articles));
