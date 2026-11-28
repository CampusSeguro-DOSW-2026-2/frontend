import { Cargando } from '../../../shared/components/Cargando';
import { EstadoVacio } from '../../../shared/components/EstadoVacio';
import { Mensaje } from '../../../shared/components/Mensaje';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../../shared/components/Layout';
import { PERMISSION } from '../../../shared/permissions';
import { errorMessage } from '../../../shared/services/http';
import { hasPermission } from '../../../shared/services/session';
import type { Session } from '../../../shared/types';
import { Medalla } from '../components/Medalla';
import { trainingApi } from '../services/training';
import type { Categoria, ContenidoResumen, EvaluacionResumen, Progreso } from '../types';
import { fechaCorta } from '../utils/formato';
import { PUNTAJE_APROBADO, evaluacionesPorEtapa, mejoresPuntajes, rutaDe, vistosDe } from '../utils/ruta';
import '../styles/aprendizaje.css';

const IconoVisto = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

/**
 * RF-12 Centro de aprendizaje como una ruta corta: los contenidos activos se recorren por etapas (Prepárese, Actúe,
 * Después, Evacuación, Según el lugar y Más temas), en el orden de utils/ruta.ts. Con ms07:quiz:take muestra el
 * avance, «Continuar donde quedó» y la evaluación de cada etapa con el mejor puntaje; sin ese permiso la ruta se ve
 * igual, sin marcas ni barras. Si el progreso o las evaluaciones fallan, la ruta se muestra sin ellos y sin error.
 */
export default function Aprendizaje({ session, etapa: etapaInicial }: { session: Session; etapa?: string }) {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [contenidos, setContenidos] = useState<ContenidoResumen[] | null>(null);
  const [evaluaciones, setEvaluaciones] = useState<EvaluacionResumen[]>([]);
  const [progreso, setProgreso] = useState<Progreso | null>(null);
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);
  const [categoria, setCategoria] = useState('');
  const [soloPendientes, setSoloPendientes] = useState(false);

  const conProgreso = hasPermission(session, PERMISSION.MS07_QUIZ_TAKE);
  const conEvaluaciones = hasPermission(session, PERMISSION.MS07_QUIZ_TAKE, PERMISSION.MS07_CONTENT_MANAGE);

  useEffect(() => {
    let vigente = true;
    trainingApi.todosLosContenidos(session)
      .then((lista) => { if (vigente) setContenidos(lista); })
      .catch((err: unknown) => { if (vigente) setError(errorMessage(err)); });
    // Lo demás complementa la ruta: si falla, la ruta se muestra igual
    trainingApi.categorias(session)
      .then((lista) => { if (vigente) setCategorias(lista); })
      .catch(() => { if (vigente) setCategorias([]); });
    if (conProgreso) {
      trainingApi.progreso(session)
        .then((p) => { if (vigente) setProgreso(p); })
        .catch(() => { if (vigente) setProgreso(null); });
    }
    if (conEvaluaciones) {
      trainingApi.evaluaciones(session, { size: 100 })
        .then((p) => { if (vigente) setEvaluaciones(p.contenido); })
        .catch(() => { if (vigente) setEvaluaciones([]); });
    }
    return () => { vigente = false; };
  }, [session, conProgreso, conEvaluaciones, intento]);

  const { etapas, pasos } = useMemo(() => rutaDe(contenidos ?? [], categorias), [contenidos, categorias]);
  const pruebas = useMemo(() => evaluacionesPorEtapa(etapas, evaluaciones), [etapas, evaluaciones]);
  const vistos = useMemo(() => vistosDe(progreso), [progreso]);
  const puntajes = useMemo(() => mejoresPuntajes(progreso), [progreso]);

  // Al llegar desde un enlace a una etapa (por ejemplo, desde el resultado de una evaluación), se baja hasta ella
  useEffect(() => {
    if (!etapaInicial || pasos.length === 0) return;
    document.getElementById(`etapa-${etapaInicial}`)?.scrollIntoView({ block: 'start' });
  }, [etapaInicial, pasos.length]);

  const conAvance = progreso !== null;
  const consultados = pasos.filter((p) => vistos.has(p.contenido.id)).length;
  const total = pasos.length;
  const pendiente = pasos.find((p) => !vistos.has(p.contenido.id)) ?? pasos[0];
  const porcentaje = total > 0 ? Math.round((consultados * 100) / total) : 0;
  const nombreCategoria = (id: string) => categorias.find((c) => c.id === id)?.name ?? '';

  // Completó la ruta: consultó todos los contenidos activos
  const completo = conAvance && total > 0 && consultados === total;
  const aprobadas = evaluaciones.filter((e) => (puntajes.get(e.id) ?? -1) >= PUNTAJE_APROBADO);
  const porAprobar = evaluaciones.filter((e) => (puntajes.get(e.id) ?? -1) < PUNTAJE_APROBADO);

  const visibles = pasos.filter((p) => (!categoria || p.contenido.categoryId === categoria)
    && (!soloPendientes || !vistos.has(p.contenido.id)));

  return (
    <>
      <PageHeader badge="APRENDIZAJE" title="Centro de aprendizaje"
        subtitle="Una ruta corta, por etapas, para prevenir y actuar ante una emergencia en el campus" />
      <main className="content ap-ruta">
        {error && (
          <>
            <Mensaje tono="error">{error}</Mensaje>
            <button type="button" className="btn white" onClick={() => { setError(''); setIntento((n) => n + 1); }}>Intentar de nuevo</button>
          </>
        )}
        {!error && contenidos === null && <Cargando texto="Preparando su ruta de aprendizaje…" />}
        {!error && contenidos !== null && total === 0 && <EstadoVacio titulo="Todavía no hay contenidos disponibles" />}

        {!error && total > 0 && (
          <>
            {completo ? (
              <section className="ap-felicitacion" aria-labelledby="ap-felicitacion-titulo">
                <Medalla className="ap-medalla" />
                <div className="ap-felicitacion-texto">
                  <h2 id="ap-felicitacion-titulo">¡Felicitaciones! Completó el centro de aprendizaje de CampusSeguro</h2>
                  <p role="status">
                    Consultó los <b>{total}</b> contenidos
                    {evaluaciones.length > 0 && <> y aprobó <b>{aprobadas.length}</b> de <b>{evaluaciones.length}</b> evaluaciones</>}.
                  </p>
                  {porAprobar.length > 0 ? (
                    <div className="ap-por-aprobar">
                      <p>Le {porAprobar.length === 1 ? 'falta aprobar esta evaluación' : `faltan ${porAprobar.length} evaluaciones por aprobar`}:</p>
                      <ul>
                        {porAprobar.map((e) => (
                          <li key={e.id}>
                            <a href={`#/evaluaciones/${encodeURIComponent(e.id)}`}>{e.title}</a>
                            {puntajes.has(e.id) && <small> · su mejor puntaje: {puntajes.get(e.id)} %</small>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    evaluaciones.length > 0 && <p>Aprobó todas las evaluaciones. Puede repasar cualquier etapa cuando quiera.</p>
                  )}
                </div>
              </section>
            ) : (
            <section className="ap-resumen-ruta" aria-label="Su avance en la ruta">
              <div className="ap-resumen-texto">
                {conAvance ? (
                  <p role="status">Ha completado <b>{consultados}</b> de <b>{total}</b> contenidos</p>
                ) : (
                  <p>{total} contenidos en {etapas.length} etapas</p>
                )}
                {conAvance && (
                  <div className="ap-barra" role="progressbar" aria-valuemin={0} aria-valuemax={total}
                    aria-valuenow={consultados} aria-valuetext={`${consultados} de ${total} contenidos consultados`}>
                    <span style={{ width: `${porcentaje}%` }} />
                  </div>
                )}
              </div>
              <a className="btn red ap-continuar" href={`#/aprendizaje/${encodeURIComponent(pendiente.contenido.id)}`}>
                <span>{conAvance && consultados > 0 ? 'Continuar donde quedó' : 'Empezar'}</span>
                <small>Etapa {pendiente.etapa.numero} · {pendiente.contenido.title}</small>
              </a>
            </section>
            )}

            <div className="ap-herramientas">
              <label className="ap-elegir">
                <span>Categoría</span>
                <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                  <option value="">Todas</option>
                  {etapas.map((etapa) => (
                    <optgroup key={etapa.clave} label={`Etapa ${etapa.numero} · ${etapa.nombre}`}>
                      {etapa.categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              {conAvance && (
                <label className="ap-pendientes">
                  <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} />
                  Solo pendientes
                </label>
              )}
            </div>

            {visibles.length === 0 && (
              <EstadoVacio titulo={soloPendientes ? 'No le quedan contenidos pendientes aquí' : 'No hay contenidos en esta categoría'}>
                {soloPendientes ? 'Quite «Solo pendientes» para verlos de nuevo.' : 'Elija otra categoría o «Todas».'}
              </EstadoVacio>
            )}

            <ol className="ap-etapas">
              {etapas.map((etapa) => {
                const propios = visibles.filter((p) => p.etapa.clave === etapa.clave);
                if (propios.length === 0) return null;
                const deLaEtapa = pasos.filter((p) => p.etapa.clave === etapa.clave);
                const vistosEtapa = deLaEtapa.filter((p) => vistos.has(p.contenido.id)).length;
                const evaluacionesEtapa = pruebas.get(etapa.clave) ?? [];
                return (
                  <li key={etapa.clave}>
                    <section id={`etapa-${etapa.clave}`} className="ap-etapa" aria-labelledby={`etapa-${etapa.clave}-titulo`}>
                      <header className="ap-etapa-cab">
                        <span className="ap-etapa-num" aria-hidden="true">{etapa.numero}</span>
                        <div className="ap-etapa-texto">
                          <h2 id={`etapa-${etapa.clave}-titulo`}>
                            <span className="ap-oculto">Etapa {etapa.numero}: </span>{etapa.nombre}
                          </h2>
                          <p>{etapa.descripcion}</p>
                        </div>
                        {conAvance && (vistosEtapa === deLaEtapa.length ? (
                          <span className="ap-etapa-avance completa" role="status">
                            <IconoVisto /> Etapa completada
                          </span>
                        ) : (
                          <span className="ap-etapa-avance" role="status"
                            aria-label={`${vistosEtapa} de ${deLaEtapa.length} contenidos de la etapa consultados`}>
                            {vistosEtapa} de {deLaEtapa.length}
                          </span>
                        ))}
                      </header>

                      <ol className="ap-pasos">
                        {propios.map((paso) => {
                          const visto = vistos.get(paso.contenido.id);
                          return (
                            <li key={paso.contenido.id}>
                              <a className={`ap-paso${visto ? ' visto' : ''}`}
                                href={`#/aprendizaje/${encodeURIComponent(paso.contenido.id)}`}>
                                <span className="ap-paso-num" aria-hidden="true">
                                  {visto ? <IconoVisto /> : paso.posicion}
                                </span>
                                <span className="ap-paso-texto">
                                  <span className="ap-paso-titulo">{paso.contenido.title}</span>
                                  <small>{nombreCategoria(paso.contenido.categoryId)}</small>
                                </span>
                                {visto && (
                                  <span className="ap-visto">Visto el {fechaCorta(visto.lastViewedAt)}</span>
                                )}
                              </a>
                            </li>
                          );
                        })}
                      </ol>

                      {evaluacionesEtapa.length > 0 && (
                        <div className="ap-prueba">
                          {evaluacionesEtapa.map((evaluacion) => {
                            const mejor = puntajes.get(evaluacion.id);
                            return (
                              <a key={evaluacion.id} className="ap-prueba-enlace"
                                href={`#/evaluaciones/${encodeURIComponent(evaluacion.id)}`}>
                                <span>
                                  <b>Ponga a prueba lo aprendido</b>
                                  <small>{evaluacion.title}</small>
                                </span>
                                {mejor !== undefined
                                  ? <span className="ap-prueba-puntaje">Su mejor puntaje: {mejor} %</span>
                                  : <span className="ap-prueba-ir" aria-hidden="true">→</span>}
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </main>
    </>
  );
}
