import type { Categoria, ContenidoResumen, EvaluacionResumen, Progreso } from '../types';

/**
 * Ruta de aprendizaje de MS07: los contenidos se recorren por etapas, en un orden fijo que sale del nombre de la
 * categoría. La usan la lista (`#/aprendizaje`), el detalle (anterior y siguiente), el resultado de una evaluación y
 * el filtro de categorías, para que todos muestren exactamente el mismo orden.
 */

/** Puntaje desde el que una evaluación cuenta como aprobada. */
export const PUNTAJE_APROBADO = 70;

export interface Etapa {
  /** Identificador estable para enlaces: `#/aprendizaje?etapa=actue`. */
  clave: string;
  numero: number;
  nombre: string;
  /** Qué aprende la persona en la etapa, en una línea. */
  descripcion: string;
  categorias: Categoria[];
}

/** Un contenido en su lugar de la ruta: `posicion` empieza en 1 y cuenta toda la ruta. */
export interface Paso {
  contenido: ContenidoResumen;
  etapa: Etapa;
  posicion: number;
}

interface DefinicionEtapa {
  clave: string;
  nombre: string;
  descripcion: string;
  /** Palabras del nombre de la categoría, sin tildes; el orden es el orden de las categorías dentro de la etapa. */
  claves: string[];
}

const DEFINICION: DefinicionEtapa[] = [
  { clave: 'preparese', nombre: 'Prepárese', descripcion: 'Qué conviene saber y tener listo antes de una emergencia.', claves: ['antes'] },
  { clave: 'actue', nombre: 'Actúe', descripcion: 'Cómo protegerse en el momento: sismos, incendios, fugas y otras emergencias.', claves: ['durante'] },
  { clave: 'despues', nombre: 'Después de la emergencia', descripcion: 'Primeras acciones, primeros auxilios y cuándo se puede regresar.', claves: ['despues'] },
  { clave: 'evacuacion', nombre: 'Evacuación', descripcion: 'Cómo salir con orden, apoyar a otros y llegar al punto de encuentro.', claves: ['evacuacion'] },
  { clave: 'lugar', nombre: 'Según el lugar', descripcion: 'Recomendaciones para salones, laboratorios, auditorios y oficinas.', claves: ['salon', 'laboratorio', 'auditorio', 'oficina'] },
];

const MAS_TEMAS: DefinicionEtapa = {
  clave: 'mas-temas', nombre: 'Más temas', descripcion: 'Otros contenidos preventivos del campus.', claves: [],
};

/** Minúsculas y sin tildes: «Después» → «despues». */
export const normalizar = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Posición de la primera clave que aparece en el nombre, o -1. */
export const posicionClave = (nombre: string, claves: string[]) => {
  const n = normalizar(nombre);
  return claves.findIndex((clave) => n.includes(clave));
};

/**
 * Etapas con sus categorías, en orden. Una categoría que no encaja en ninguna (por ejemplo, una nueva del ADMIN) va
 * en «Más temas», al final, para que nada quede por fuera. Solo aparecen las etapas que tienen categorías.
 */
export function etapasDe(categorias: Categoria[]): Etapa[] {
  const usadas = new Set<string>();
  const etapas = DEFINICION.map((d) => {
    const propias = categorias
      .filter((c) => !usadas.has(c.id) && posicionClave(c.name, d.claves) >= 0)
      .sort((a, b) => posicionClave(a.name, d.claves) - posicionClave(b.name, d.claves));
    propias.forEach((c) => usadas.add(c.id));
    return { d, propias };
  });
  const otras = categorias.filter((c) => !usadas.has(c.id)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  etapas.push({ d: MAS_TEMAS, propias: otras });
  return etapas
    .filter(({ propias }) => propias.length > 0)
    .map(({ d, propias }, i) => ({
      clave: d.clave, numero: i + 1, nombre: d.nombre, descripcion: d.descripcion, categorias: propias,
    }));
}

/** Orden estable dentro de una categoría: por fecha de creación si la API la trae y, si no, por título. */
function compararContenidos(a: ContenidoResumen & { createdAt?: string }, b: ContenidoResumen & { createdAt?: string }) {
  if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.title.localeCompare(b.title, 'es');
}

/**
 * La ruta completa: cada contenido con su etapa y su posición. Un contenido cuya categoría no está en la lista (por
 * ejemplo, de una categoría inactiva) va en «Más temas».
 */
export function rutaDe(contenidos: ContenidoResumen[], categorias: Categoria[]): { etapas: Etapa[]; pasos: Paso[] } {
  const conocidas = new Set(categorias.map((c) => c.id));
  const huerfanos = contenidos.filter((c) => !conocidas.has(c.categoryId));
  let etapas = etapasDe(categorias);
  if (huerfanos.length > 0 && !etapas.some((e) => e.clave === MAS_TEMAS.clave)) {
    etapas = [...etapas, { clave: MAS_TEMAS.clave, numero: etapas.length + 1, nombre: MAS_TEMAS.nombre, descripcion: MAS_TEMAS.descripcion, categorias: [] }];
  }
  const pasos: Paso[] = [];
  for (const etapa of etapas) {
    const ids = etapa.categorias.map((c) => c.id);
    const propios = contenidos
      .filter((c) => ids.includes(c.categoryId) || (etapa.clave === MAS_TEMAS.clave && !conocidas.has(c.categoryId)))
      .sort((a, b) => {
        const porCategoria = ids.indexOf(a.categoryId) - ids.indexOf(b.categoryId);
        return porCategoria !== 0 ? porCategoria : compararContenidos(a, b);
      });
    propios.forEach((contenido) => pasos.push({ contenido, etapa, posicion: pasos.length + 1 }));
  }
  return { etapas: etapas.filter((e) => pasos.some((p) => p.etapa.clave === e.clave)), pasos };
}

/** Evaluaciones activas de cada etapa, por la categoría de la evaluación. */
export function evaluacionesPorEtapa(etapas: Etapa[], evaluaciones: EvaluacionResumen[]): Map<string, EvaluacionResumen[]> {
  const mapa = new Map<string, EvaluacionResumen[]>();
  for (const etapa of etapas) {
    const ids = etapa.categorias.map((c) => c.id);
    mapa.set(etapa.clave, evaluaciones.filter((e) => ids.includes(e.categoryId)));
  }
  return mapa;
}

/** Mejor puntaje de cada evaluación presentada, según el progreso. */
export function mejoresPuntajes(progreso: Progreso | null): Map<string, number> {
  return new Map((progreso?.evaluations ?? []).map((e) => [e.evaluationId, e.bestScore]));
}

/** Contenidos consultados que siguen activos. */
export function vistosDe(progreso: Progreso | null): Map<string, Progreso['contents'][number]> {
  return new Map((progreso?.contents ?? []).filter((c) => c.available).map((c) => [c.contentId, c]));
}

/** Enlace a una etapa de la ruta. */
export const enlaceEtapa = (clave: string) => `#/aprendizaje?etapa=${encodeURIComponent(clave)}`;
