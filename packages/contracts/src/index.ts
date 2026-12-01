import { ClaseError, Ejercicio } from "./catalogo.ts";
import { CambioClave, InicioSesion, UsuarioActual } from "./identidad.ts";
import { IntentoGuardado, ResultadoIntento, ResultadoIntentoV1 } from "./intentos.ts";
import {
  Asignacion,
  AsignacionNueva,
  ClaveRestablecida,
  EstudianteResumen,
  UsuarioCreado,
  UsuarioListado,
  UsuarioNuevo,
} from "./instituciones.ts";
import {
  AvanceTarea,
  ObservacionNueva,
  Observacion,
  Tarea,
  TareaCambio,
  TareaNueva,
  Valoracion,
  ValoracionNueva,
} from "./pedagogia.ts";
import {
  InstitucionCreada,
  InstitucionListada,
  InstitucionNueva,
  MiPlan,
  Plan,
  PlanCambio,
  PlanNuevo,
  SolicitudAcceso,
  SolicitudAccesoNueva,
  Suscripcion,
  SuscripcionCambio,
  SuscripcionNueva,
} from "./planes.ts";
import {
  AvisoPagoQr,
  ConvenioCodigo,
  ConvenioCodigoNuevo,
  CuentaPendiente,
  MiPago,
  RegistroNuevo,
  RespuestaAvisoQr,
  ResumenPagos,
} from "./registro.ts";
import { Referencia, ReferenciaPublicada, ReferenciaVigente } from "./referencia.ts";
import { ConjuntoReglas, ReglasPublicadas, ReglasVigentes } from "./reglas.ts";
import { Salud } from "./salud.ts";
import { MiGrupo, MiProgreso } from "./tableros.ts";

export * from "./calibracion.ts";
export * from "./referencia.ts";
export * from "./reglas.ts";
export * from "./reproceso.ts";
export * from "./catalogo.ts";
export * from "./identidad.ts";
export * from "./instituciones.ts";
export * from "./intentos.ts";
export * from "./pedagogia.ts";
export * from "./planes.ts";
export * from "./registro.ts";
export * from "./tableros.ts";
export { Salud };

// Cada entrada se exporta como schemas/<clave>.json y genera apps/api/app/contracts_gen/<clave>.py.
export const esquemas = {
  salud: Salud,
  inicio_sesion: InicioSesion,
  usuario_actual: UsuarioActual,
  cambio_clave: CambioClave,
  usuario_nuevo: UsuarioNuevo,
  usuario_creado: UsuarioCreado,
  usuario_listado: UsuarioListado,
  asignacion_nueva: AsignacionNueva,
  asignacion: Asignacion,
  estudiante_resumen: EstudianteResumen,
  clave_restablecida: ClaveRestablecida,
  ejercicio: Ejercicio,
  clase_error: ClaseError,
  tarea_nueva: TareaNueva,
  tarea_cambio: TareaCambio,
  tarea: Tarea,
  avance_tarea: AvanceTarea,
  observacion_nueva: ObservacionNueva,
  observacion: Observacion,
  valoracion_nueva: ValoracionNueva,
  valoracion: Valoracion,
  resultado_intento: ResultadoIntento,
  resultado_intento_v1: ResultadoIntentoV1,
  intento_guardado: IntentoGuardado,
  referencia: Referencia,
  referencia_publicada: ReferenciaPublicada,
  referencia_vigente: ReferenciaVigente,
  conjunto_reglas: ConjuntoReglas,
  reglas_publicadas: ReglasPublicadas,
  reglas_vigentes: ReglasVigentes,
  mi_progreso: MiProgreso,
  mi_grupo: MiGrupo,
  plan: Plan,
  plan_nuevo: PlanNuevo,
  plan_cambio: PlanCambio,
  suscripcion: Suscripcion,
  suscripcion_nueva: SuscripcionNueva,
  suscripcion_cambio: SuscripcionCambio,
  mi_plan: MiPlan,
  institucion_nueva: InstitucionNueva,
  institucion_creada: InstitucionCreada,
  institucion_listada: InstitucionListada,
  solicitud_acceso_nueva: SolicitudAccesoNueva,
  solicitud_acceso: SolicitudAcceso,
  registro_nuevo: RegistroNuevo,
  convenio_codigo_nuevo: ConvenioCodigoNuevo,
  convenio_codigo: ConvenioCodigo,
  mi_pago: MiPago,
  cuenta_pendiente: CuentaPendiente,
  aviso_pago_qr: AvisoPagoQr,
  respuesta_aviso_qr: RespuestaAvisoQr,
  resumen_pagos: ResumenPagos,
};
