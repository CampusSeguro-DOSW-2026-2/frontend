/** Estado de categorías, contenidos y evaluaciones de MS07. */
export type Estado = 'ACTIVO' | 'INACTIVO';

/** Página de un listado de MS07: paginación de los Estándares, con `page` desde 0. */
export interface Pagina<T> {
  contenido: T[];
  page: number;
  size: number;
  total_elementos: number;
  total_paginas: number;
}

/** Categoría de contenidos y evaluaciones (GET /api/v1/training/categories). */
export interface Categoria {
  id: string;
  name: string;
  description: string | null;
  status: Estado;
}

/** Cuerpo para crear o modificar una categoría. */
export interface CategoriaRequest {
  name: string;
  description: string | null;
}

/** Contenido en un listado (GET /api/v1/training/contents): no trae el cuerpo. */
export interface ContenidoResumen {
  id: string;
  title: string;
  categoryId: string;
  status: Estado;
  updatedAt: string;
}

/** Contenido completo (GET /api/v1/training/contents/{id}). */
export interface Contenido extends Omit<ContenidoResumen, 'updatedAt'> {
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** Cuerpo para crear o modificar un contenido. */
export interface ContenidoRequest {
  title: string;
  body: string;
  categoryId: string;
}

/** Evaluación en un listado. */
export interface EvaluacionResumen {
  id: string;
  title: string;
  topic: string;
  categoryId: string;
  status: Estado;
  updatedAt: string;
}

/** Opción de una pregunta. `correct` solo llega para quien administra evaluaciones. */
export interface Opcion {
  id: string;
  position: number;
  text: string;
  correct?: boolean;
}

export interface Pregunta {
  id: string;
  position: number;
  statement: string;
  options: Opcion[];
}

export interface Evaluacion extends Omit<EvaluacionResumen, 'updatedAt'> {
  questions: Pregunta[];
  createdAt: string;
  updatedAt: string;
}

/** Cuerpo para crear o modificar una evaluación. Las preguntas se reemplazan completas al modificar. */
export interface EvaluacionRequest {
  title: string;
  topic: string;
  categoryId: string;
  questions: { statement: string; options: { text: string; correct: boolean }[] }[];
}

/** Estado de un borrador de evaluación que escribe la IA (RF-14). */
export type EstadoBorrador = 'EN_PROCESO' | 'LISTO' | 'FALLIDO';

/** Cuerpo para pedir un borrador: `questions` de 3 a 10; `topic` es opcional. */
export interface BorradorRequest {
  categoryId: string;
  questions: number;
  topic?: string;
}

/**
 * Borrador de evaluación (POST y GET /api/v1/training/evaluation-drafts). `draft` llega solo con LISTO y tiene la forma
 * exacta del cuerpo para crear una evaluación; `message` llega solo con FALLIDO, ya en español. MS07 nunca lo guarda.
 */
export interface BorradorEvaluacion {
  id: string;
  status: EstadoBorrador;
  draft?: EvaluacionRequest;
  message?: string;
}

export interface Respuesta {
  questionId: string;
  optionId: string;
}

/** Resultado de presentar una evaluación, con la corrección de cada respuesta. */
export interface Intento {
  id: string;
  evaluationId: string;
  topic: string;
  score: number;
  correctAnswers: number;
  totalQuestions: number;
  attemptedAt: string;
  answers: { questionId: string; optionId: string; correct: boolean; correctOptionId: string }[];
}

/** Contenido que el tutor usó para responder: se enlaza a su detalle en el centro de aprendizaje. */
export interface FuenteTutor {
  id: string;
  title: string;
}

/**
 * Respuesta del tutor (POST /api/v1/tutor/questions). Con `sufficient` en false el tutor no tuvo información y
 * `answer` remite al protocolo oficial de emergencias; entonces no hay fuentes.
 */
export interface RespuestaTutor {
  answer: string;
  sufficient: boolean;
  sources: FuenteTutor[];
  /**
   * Solo cuando la moderación detuvo la pregunta: CRISIS (mensaje de cuidado con la línea de emergencias 123) o
   * NO_PERMITIDO (recordatorio neutro de para qué sirve el tutor). `answer` trae el mensaje ya en español.
   */
  notice?: AvisoTutor;
}

export type AvisoTutor = 'CRISIS' | 'NO_PERMITIDO';

/** Progreso del usuario (GET /api/v1/training/progress/me). `available` es false si se inactivó después. */
export interface Progreso {
  contents: {
    contentId: string;
    title: string;
    categoryId: string;
    firstViewedAt: string;
    lastViewedAt: string;
    available: boolean;
  }[];
  /** Mejor intento de cada evaluación: su puntaje, el tema con que se presentó y su fecha. */
  evaluations: {
    evaluationId: string;
    title: string;
    categoryId: string;
    topic: string;
    bestScore: number;
    attemptedAt: string;
    attempts: number;
    available: boolean;
  }[];
}
