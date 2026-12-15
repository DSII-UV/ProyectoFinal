/** Crea un JWT falso (sin firma válida) que vence en `segundos`. Solo para pruebas. */
export function tokenFalso(segundos = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + segundos;
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
  return `${b64({ alg: 'HS256' })}.${b64({ sub: 1, exp })}.firma`;
}
