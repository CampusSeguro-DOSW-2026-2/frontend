import { Mensaje } from '../../../shared/components/Mensaje';
import { Cargando } from '../../../shared/components/Cargando';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../../../shared/components/Layout';
import { PERMISSION } from '../../../shared/permissions';
import { errorMessage } from '../../../shared/services/http';
import { hasPermission } from '../../../shared/services/session';
import type { Session } from '../../../shared/types';
import { trainingApi } from '../services/training';
import type { Categoria, Contenido, ContenidoResumen, EvaluacionResumen } from '../types';
import { fechaCorta } from '../utils/formato';
import { Medalla } from '../components/Medalla';
import { enlaceEtapa, evaluacionesPorEtapa, rutaDe } from '../utils/ruta';
import '../styles/aprendizaje.css';

/**
 * RF-12 Detalle de un contenido. El cuerpo es texto plano y se muestra como tal. Al abrirlo se registra la consulta
 * en el progreso del usuario (RF-13): si ese registro falla, la lectura no se interrumpe. Si ya lo había consultado
 * antes, una línea discreta dice desde cuándo (solo con ms07:quiz:take; si el progreso falla, no se muestra nada).
 * Arriba dice en qué etapa y posición de la ruta está; abajo lleva al contenido anterior y al siguiente en el orden de
 * la ruta (utils/ruta.ts), también entre etapas, y las teclas ← y → hacen lo mismo. Al terminar la última lectura de
 * una etapa con evaluación, primero invita a presentarla, con la opción de seguir sin hacerlo.
 * Si este era el último contenido pendiente, muestra una sola vez un aviso de celebración (sessionStorage).
 */
export default function ContenidoDetalle({ session, id }: { session: Session; id: string }) {
  const [contenido, setContenido] = useState<Contenido | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [error, setError] = useState('');
  const [primeraVez, setPrimeraVez] = useState<string | null>(null);
  const [todos, setTodos] = useState<ContenidoResumen[]>([]);
  const [evaluaciones, setEvaluaciones] = useState<EvaluacionResumen[]>([]);
  // Contenidos que ya había visto antes de esta visita; null si no hay progreso
  const [vistosAntes, setVistosAntes] = useState<Set<string> | null>(null);
  const puedePresentar = hasPermission(session, PERMISSION.MS07_QUIZ_TAKE);

  // Cada contenido empieza arriba: al pasar al siguiente no se queda en el final del anterior
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    let vigente = true;
    // El progreso se lee antes de registrar esta visita: así «primera vez» es de una visita anterior
    const previo = hasPermission(session, PERMISSION.MS07_QUIZ_TAKE)
      ? trainingApi.progreso(session)
        .then((p) => {
          const visto = p.contents.find((c) => c.contentId === id);
          if (vigente) {
            setPrimeraVez(visto ? visto.firstViewedAt : null);
            setVistosAntes(new Set(p.contents.filter((c) => c.available).map((c) => c.contentId)));
          }
        })
        .catch(() => undefined)
      : Promise.resolve();
    trainingApi.contenido(session, id)
      .then(async (c) => {
        if (!vigente) return;
        setContenido(c);
        // Solo quien lee como comunidad (ms07:content:read) tiene progreso
        if (hasPermission(session, PERMISSION.MS07_CONTENT_READ)) {
          await previo;
          trainingApi.registrarVista(session, id).catch(() => undefined);
        }
      })
      .catch((err: unknown) => { if (vigente) setError(errorMessage(err)); });
    // Las mismas categorías que la lista, para que la ruta tenga el mismo orden; si algo falla, no hay navegación
    trainingApi.categorias(session)
      .then((lista) => { if (vigente) setCategorias(lista); })
      .catch(() => { if (vigente) setCategorias([]); });
    trainingApi.todosLosContenidos(session)
      .then((lista) => { if (vigente) setTodos(lista); })
      .catch(() => { if (vigente) setTodos([]); });
    if (puedePresentar) {
      trainingApi.evaluaciones(session, { size: 100 })
        .then((p) => { if (vigente) setEvaluaciones(p.contenido); })
        .catch(() => { if (vigente) setEvaluaciones([]); });
    }
    return () => { vigente = false; };
  }, [session, id, puedePresentar]);

  const { pasos, etapas } = useMemo(() => rutaDe(todos, categorias), [todos, categorias]);
  const indice = pasos.findIndex((p) => p.contenido.id === id);
  const paso = indice >= 0 ? pasos[indice] : undefined;
  const anterior = indice > 0 ? pasos[indice - 1] : undefined;
  const siguiente = indice >= 0 && indice + 1 < pasos.length ? pasos[indice + 1] : undefined;
  const cierraEtapa = !!paso && (!siguiente || siguiente.etapa.clave !== paso.etapa.clave);
  const evaluacionEtapa = paso && cierraEtapa ? evaluacionesPorEtapa(etapas, evaluaciones).get(paso.etapa.clave)?.[0] : undefined;
  const enlace = (c: ContenidoResumen) => `#/aprendizaje/${encodeURIComponent(c.id)}`;

  // Era el último pendiente: todos los demás ya estaban vistos y este no. El aviso se muestra una vez por sesión.
  const claveFelicitacion = `ms07-ruta-completa:${session.user.id}`;
  const ultimo = !!vistosAntes && !!paso && !vistosAntes.has(id)
    && pasos.every((p) => p.contenido.id === id || vistosAntes.has(p.contenido.id));
  const [yaMostrado] = useState(() => {
    try {
      return sessionStorage.getItem(claveFelicitacion) !== null;
    } catch {
      return false;
    }
  });
  const celebrar = ultimo && !yaMostrado;
  useEffect(() => {
    if (!celebrar) return;
    try {
      sessionStorage.setItem(claveFelicitacion, '1');
    } catch {
      // Sin almacenamiento se muestra igual, solo que podría repetirse al recargar
    }
  }, [celebrar, claveFelicitacion]);

  // ← y → pasan de contenido, salvo mientras se escribe en un campo o con teclas modificadoras
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const objetivo = e.target as HTMLElement | null;
      if (objetivo && (objetivo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(objetivo.tagName))) return;
      const destino = e.key === 'ArrowLeft' ? anterior : e.key === 'ArrowRight' ? siguiente : undefined;
      if (!destino) return;
      e.preventDefault();
      window.location.hash = enlace(destino.contenido);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [anterior, siguiente]);

  const volver = <a className="ap-volver" href="#/aprendizaje">← Centro de aprendizaje</a>;

  if (error || !contenido) {
    return (
      <>
        <PageHeader badge="APRENDIZAJE" title="Contenido" subtitle="" context={volver} />
        <main className="content">
          {error
            ? <Mensaje tono="error">{error}</Mensaje>
            : <Cargando texto="Cargando el contenido…" />}
        </main>
      </>
    );
  }

  const categoria = categorias.find((c) => c.id === contenido.categoryId)?.name;

  return (
    <>
      <PageHeader badge="APRENDIZAJE" title={contenido.title} subtitle={categoria ? `Categoría: ${categoria}` : ''} context={volver} />
      <main className="content ap-lectura">
        {celebrar && (
          <aside className="ap-celebracion" role="status">
            <Medalla className="ap-celebracion-medalla" />
            <div>
              <b>¡Completó todos los contenidos del centro de aprendizaje!</b>
              <p>Vea su resumen y las evaluaciones que le faltan en la <a href="#/aprendizaje">ruta de aprendizaje</a>.</p>
            </div>
          </aside>
        )}
        {paso && (
          <nav className="ap-miga" aria-label="Ubicación en la ruta de aprendizaje">
            <a href={enlaceEtapa(paso.etapa.clave)}>Etapa {paso.etapa.numero} · {paso.etapa.nombre}</a>
            <span aria-current="page">{paso.posicion} de {pasos.length}</span>
          </nav>
        )}
        <article className="ap-articulo">
          {contenido.status === 'INACTIVO' && (
            <Mensaje tono="info">Este contenido está inactivo: solo lo ve quien administra.</Mensaje>
          )}
          <div className="ap-cuerpo">{contenido.body}</div>
          <p className="ap-fecha">
            Actualizado el {fechaCorta(contenido.updatedAt)}
            {primeraVez && <> · Consultado por primera vez el {fechaCorta(primeraVez)}</>}
          </p>
        </article>

        {paso && (
          <nav className="ap-navegacion" aria-label="Contenido anterior y siguiente">
            {evaluacionEtapa && (
              <div className="ap-cierre-etapa">
                <p>Terminó la etapa «{paso.etapa.nombre}». ¿Quiere comprobar lo que aprendió?</p>
                <a className="btn red" href={`#/evaluaciones/${encodeURIComponent(evaluacionEtapa.id)}`}>
                  Presentar la evaluación de esta etapa
                </a>
              </div>
            )}
            <div className="ap-pasar">
              {anterior ? (
                <a className="ap-pasar-enlace" href={enlace(anterior.contenido)} rel="prev">
                  <small>← Anterior</small>
                  <span>{anterior.contenido.title}</span>
                </a>
              ) : <span />}
              {siguiente ? (
                <a className={`ap-pasar-enlace siguiente${evaluacionEtapa ? '' : ' principal'}`}
                  href={enlace(siguiente.contenido)} rel="next">
                  <small>{evaluacionEtapa ? 'Seguir sin presentarla →' : 'Siguiente →'}</small>
                  <span>{siguiente.contenido.title}</span>
                </a>
              ) : (
                <a className="ap-pasar-enlace siguiente" href="#/aprendizaje">
                  <small>Fin de la ruta</small>
                  <span>Volver a la ruta de aprendizaje</span>
                </a>
              )}
            </div>
            <p className="ap-teclas" aria-hidden="true">También puede usar las teclas ← y →</p>
          </nav>
        )}
      </main>
    </>
  );
}
