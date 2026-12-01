import { useCallback, useEffect, useRef, useState } from "react";
import urlWorklet from "./captura.worklet.ts?worker&url";

export type EstadoMicrofono =
  | { tipo: "pidiendo" }
  | { tipo: "activo"; tasa: number; audioSinProcesar: boolean }
  | { tipo: "denegado" }
  | { tipo: "error"; detalle: string };

export interface Bloque {
  /** Instante del bloque en el reloj del AudioContext (s). */
  t: number;
  muestras: Float32Array;
}

// PA-HU20-02: el análisis necesita el sonido sin procesar por el navegador.
const RESTRICCIONES: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

/** Lo que se guarda de lo último oído: más que el mínimo de PRM-27 (0,5 s). */
const SEGUNDOS_RECIENTES = 1.5;

export interface Microfono {
  estado: EstadoMicrofono;
  /** Nivel actual (dBFS) para el medidor en vivo. */
  nivelDb: number;
  contexto: React.RefObject<AudioContext | null>;
  /** Empieza a acumular bloques; devuelve el instante de inicio en el reloj del AudioContext. */
  grabar(): number;
  /** Deja de acumular y devuelve los bloques grabados. */
  detener(): Bloque[];
  /** Bloques grabados hasta ahora (sin detener la grabación). */
  grabado(): readonly Bloque[];
  /** Lo último que se oyó (≈ 1,5 s), se esté grabando o no. */
  reciente(): Float32Array;
  reintentar(): void;
}

export function useMicrofono(): Microfono {
  const [estado, setEstado] = useState<EstadoMicrofono>({ tipo: "pidiendo" });
  const [nivelDb, setNivelDb] = useState(-100);
  const contexto = useRef<AudioContext | null>(null);
  const grabando = useRef<Bloque[] | null>(null);
  const memoria = useRef<ReturnType<typeof crearMemoriaReciente> | null>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    let flujo: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ audio: RESTRICCIONES, video: false });
      } catch (error) {
        const nombre = error instanceof DOMException ? error.name : "";
        if (vivo)
          setEstado(
            nombre === "NotAllowedError"
              ? { tipo: "denegado" }
              : { tipo: "error", detalle: String(error) },
          );
        return;
      }
      ctx = new AudioContext();
      contexto.current = ctx;
      // Chrome crea el contexto suspendido hasta un gesto del usuario: se reanuda al primer toque.
      const reanudar = () => void ctx?.resume();
      document.addEventListener("pointerdown", reanudar, { once: true });
      await ctx.audioWorklet.addModule(urlWorklet);
      const fuente = ctx.createMediaStreamSource(flujo);
      const nodo = new AudioWorkletNode(ctx, "captura-pcm");
      // Medidor de picos: se muestra la ventana más fuerte del último segundo, así no cae a
      // cero entre nota y nota.
      const medidor = crearMedidorDePico(ctx.sampleRate);
      memoria.current = crearMemoriaReciente(Math.round(ctx.sampleRate * SEGUNDOS_RECIENTES));
      nodo.port.onmessage = (e: MessageEvent<Bloque>) => {
        grabando.current?.push(e.data);
        memoria.current?.agregar(e.data.muestras);
        const nivel = medidor(e.data.muestras);
        if (nivel !== null) setNivelDb(nivel);
      };
      fuente.connect(nodo);
      const ajustes = flujo.getAudioTracks()[0]?.getSettings() ?? {};
      const audioSinProcesar =
        ajustes.echoCancellation === false &&
        ajustes.noiseSuppression === false &&
        ajustes.autoGainControl === false;
      if (vivo) setEstado({ tipo: "activo", tasa: ctx.sampleRate, audioSinProcesar });
    })();
    return () => {
      vivo = false;
      flujo?.getTracks().forEach((p) => p.stop());
      void ctx?.close();
      contexto.current = null;
    };
  }, [intento]);

  const grabar = useCallback(() => {
    void contexto.current?.resume();
    grabando.current = [];
    return contexto.current?.currentTime ?? 0;
  }, []);
  const detener = useCallback(() => {
    const bloques = grabando.current ?? [];
    grabando.current = null;
    return bloques;
  }, []);
  const grabado = useCallback(() => grabando.current ?? [], []);
  const reciente = useCallback(() => memoria.current?.leer() ?? new Float32Array(0), []);
  const reintentar = useCallback(() => {
    setEstado({ tipo: "pidiendo" });
    setIntento((i) => i + 1);
  }, []);

  return { estado, nivelDb, contexto, grabar, detener, grabado, reciente, reintentar };
}

/**
 * Memoria de lo último que oyó el micrófono (hasta `maxMuestras`): antes del conteo es el teclado
 * en silencio, del que el núcleo mide el ruido de fondo (PRM-26).
 */
export function crearMemoriaReciente(maxMuestras: number) {
  const bloques: Float32Array[] = [];
  let total = 0;
  return {
    agregar(muestras: Float32Array): void {
      bloques.push(muestras);
      total += muestras.length;
      while (bloques.length > 1 && total - bloques[0]!.length >= maxMuestras) {
        total -= bloques.shift()!.length;
      }
    },
    /** Copia de lo guardado, como una sola señal de a lo sumo `maxMuestras`. */
    leer(): Float32Array {
      const todo = unir(bloques.map((m) => ({ t: 0, muestras: m }))).muestras;
      return todo.slice(Math.max(0, todo.length - maxMuestras));
    },
  };
}

/** Une los bloques en una sola señal; devuelve también el instante del primer bloque. */
export function unir(bloques: readonly Bloque[]): { muestras: Float32Array; t0: number } {
  const total = bloques.reduce((s, b) => s + b.muestras.length, 0);
  const muestras = new Float32Array(total);
  let i = 0;
  for (const b of bloques) {
    muestras.set(b.muestras, i);
    i += b.muestras.length;
  }
  return { muestras, t0: bloques[0]?.t ?? 0 };
}

/** Clic corto (1 kHz, 30 ms) en el instante `t` del reloj del AudioContext. */
export function programarClic(ctx: AudioContext, t: number, fuerte = false): void {
  const osc = ctx.createOscillator();
  const ganancia = ctx.createGain();
  osc.frequency.value = fuerte ? 1500 : 1000;
  ganancia.gain.setValueAtTime(0.5, t);
  ganancia.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  osc.connect(ganancia).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.04);
}

/**
 * Nivel para el medidor en vivo: dBFS de la ventana de ~50 ms más fuerte dentro del último
 * segundo. Devuelve un valor nuevo cada ~50 ms (null entre medio).
 */
export function crearMedidorDePico(tasa: number) {
  const muestrasPorVentana = Math.round(tasa * 0.05);
  const ventanasPorSegundo = 20;
  const recientes: number[] = [];
  let suma = 0;
  let cuenta = 0;
  return (muestras: Float32Array): number | null => {
    for (const v of muestras) suma += v * v;
    cuenta += muestras.length;
    if (cuenta < muestrasPorVentana) return null;
    recientes.push(10 * Math.log10(Math.max(suma / cuenta, 1e-10)));
    if (recientes.length > ventanasPorSegundo) recientes.shift();
    suma = 0;
    cuenta = 0;
    return Math.max(...recientes);
  };
}
