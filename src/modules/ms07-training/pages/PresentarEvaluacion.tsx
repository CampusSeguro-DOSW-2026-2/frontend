import { Mensaje } from '../../../shared/components/Mensaje';
import { Cargando } from '../../../shared/components/Cargando';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { PageHeader } from '../../../shared/components/Layout';
import { errorMessage } from '../../../shared/services/http';
import type { Session } from '../../../shared/types';
import { trainingApi } from '../services/training';
import type { Categoria, Evaluacion, Intento } from '../types';
import { PUNTAJE_APROBADO, enlaceEtapa, etapasDe } from '../utils/ruta';
import '../styles/evaluaciones.css';

/**
 * RF-14 Presentar una evaluación: una opción por pregunta. Al enviar, MS07 registra el intento con su puntaje, tema y
 * fecha y devuelve la corrección, que se muestra sobre las mismas preguntas. Se puede presentar varias veces.
 * El resultado muestra el puntaje en grande, «X de Y correctas» y, con 70 % o más, «¡Aprobó!»; con menos, invita a
 * repasar la etapa de la ruta de aprendizaje a la que pertenece la evaluación (utils/ruta.ts).
 */
export default function PresentarEvaluacion({ session, id }: { session: Session; id: string }) {
  const [evaluacion, setEvaluacion] = useState<Evaluacion | null>(null);
  const [elegidas, setElegidas] = useState<Record<string, string>>({});
  const [resultado, setResultado] = useState<Intento | null>(null);
  const [error, setError] = useState('');
  const [errorEnvio, setErrorEnvio] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const resumen = useRef<HTMLElement>(null);

  useEffect(() => {
    let vigente = true;
    trainingApi.evaluacion(session, id)
      .then((e) => { if (vigente) setEvaluacion(e); })
      .catch((err: unknown) => { if (vigente) setError(errorMessage(err)); });
    // Solo para enlazar la etapa de la ruta; si falla, el enlace lleva al inicio de la ruta
    trainingApi.categorias(session)
      .then((lista) => { if (vigente) setCategorias(lista); })
      .catch(() => { if (vigente) setCategorias([]); });
    return () => { vigente = false; };
  }, [session, id]);

  // Al llegar el resultado, el foco va al resumen para que se lea primero (también con lector de pantalla)
  useEffect(() => {
    if (resultado) resumen.current?.focus();
  }, [resultado]);

  const volver = <a className="evl-volver" href="#/evaluaciones">← Evaluaciones</a>;

  if (error || !evaluacion) {
    return (
      <>
        <PageHeader badge="APRENDIZAJE" title="Evaluación" subtitle="" context={volver} />
        <main className="content">
          {error
            ? <Mensaje tono="error">{error}</Mensaje>
            : <Cargando texto="Cargando la evaluación…" />}
        </main>
      </>
    );
  }

  const preguntas = evaluacion.questions;
  const faltan = preguntas.filter((p) => !elegidas[p.id]).length;
  const correccion = new Map(resultado?.answers.map((a) => [a.questionId, a]) ?? []);
  const etapa = etapasDe(categorias).find((e) => e.categorias.some((c) => c.id === evaluacion.categoryId));
  const rutaEtapa = etapa ? enlaceEtapa(etapa.clave) : '#/aprendizaje';
  const aprobado = !!resultado && resultado.score >= PUNTAJE_APROBADO;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (faltan > 0 || enviando) return;
    setEnviando(true);
    setErrorEnvio('');
    try {
      const answers = preguntas.map((p) => ({ questionId: p.id, optionId: elegidas[p.id] }));
      setResultado(await trainingApi.presentar(session, id, answers));
      const suave = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' });
    } catch (err) {
      setErrorEnvio(errorMessage(err));
    } finally {
      setEnviando(false);
    }
  };

  const repetir = () => { setResultado(null); setElegidas({}); };

  return (
    <>
      <PageHeader badge="APRENDIZAJE" title={evaluacion.title} subtitle={`Tema: ${evaluacion.topic}`} context={volver} />
      <main className="content">
        {resultado && (
          <section ref={resumen} tabIndex={-1} className={`evl-resultado ${aprobado ? 'aprobado' : 'repasar'}`}
            aria-labelledby="evl-resultado-titulo">
            <div className="evl-anillo" style={{ '--avance': `${resultado.score}%` } as CSSProperties}
              role="img" aria-label={`Puntaje: ${resultado.score} %`}>
              <span className="evl-puntaje">{resultado.score}%</span>
            </div>
            <div className="evl-resultado-texto">
              <h2 id="evl-resultado-titulo" className="title sm22">
                {aprobado ? '¡Aprobó!' : 'Repase los contenidos y vuelva a intentarlo'}
              </h2>
              <p className="evl-correctas">{resultado.correctAnswers} de {resultado.totalQuestions} correctas</p>
              {aprobado ? (
                <p>Abajo puede ver la corrección de cada pregunta.</p>
              ) : (
                <p>
                  Necesita {PUNTAJE_APROBADO} % para aprobar.{' '}
                  <a href={rutaEtapa}>{etapa ? `Repasar la etapa «${etapa.nombre}»` : 'Repasar los contenidos'} →</a>
                </p>
              )}
              <div className="evl-acciones">
                <a className="btn white" href={rutaEtapa}>Volver a la ruta de aprendizaje</a>
                <button type="button" className="btn red" onClick={repetir}>Presentar de nuevo</button>
              </div>
            </div>
          </section>
        )}

        <form onSubmit={enviar} noValidate>
          <ol className="evl-preguntas">
            {preguntas.map((p) => {
              const c = correccion.get(p.id);
              return (
                <li key={p.id} className={`evl-pregunta${c ? (c.correct ? ' ok' : ' mal') : ''}`}>
                  <fieldset disabled={!!resultado}>
                    <legend>{p.position}. {p.statement}</legend>
                    {p.options.map((o) => {
                      const esCorrecta = c?.correctOptionId === o.id;
                      const esErrada = c && !c.correct && c.optionId === o.id;
                      return (
                        <label key={o.id} className={`evl-opcion${esCorrecta ? ' ok' : ''}${esErrada ? ' mal' : ''}`}>
                          <input type="radio" name={p.id} value={o.id} checked={elegidas[p.id] === o.id}
                            onChange={() => setElegidas((prev) => ({ ...prev, [p.id]: o.id }))} />
                          {o.text}
                          {esCorrecta && <small>Respuesta correcta</small>}
                          {esErrada && <small>Su respuesta</small>}
                        </label>
                      );
                    })}
                  </fieldset>
                </li>
              );
            })}
          </ol>

          {errorEnvio && <Mensaje tono="error">{errorEnvio}</Mensaje>}

          <div className="evl-acciones evl-enviar">
            {resultado ? (
              <>
                <a className="btn white" href={rutaEtapa}>Volver a la ruta de aprendizaje</a>
                <button type="button" className="btn red" onClick={repetir}>Presentar de nuevo</button>
              </>
            ) : (
              <>
                <button type="submit" className="btn red" disabled={faltan > 0 || enviando}>
                  {enviando ? 'Enviando…' : 'Enviar respuestas'}
                </button>
                {faltan > 0 && <Mensaje tono="aviso" compacto>Faltan {faltan} {faltan === 1 ? 'pregunta' : 'preguntas'} por responder.</Mensaje>}
              </>
            )}
          </div>
        </form>
      </main>
    </>
  );
}
