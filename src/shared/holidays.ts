import type { TipoDiaCorteMensual } from './types.ts';

/**
 * Calendario de días hábiles en Colombia conforme a la Ley 51 de 1983 (Ley Emiliani).
 * Excluye sábados, domingos, festivos fijos, festivos trasladables al lunes y festivos de Pascua.
 */

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function addUtcDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

/**
 * Algoritmo de Butcher/Meeus para calcular Domingo de Pascua (UTC).
 */
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * Traslada una fecha al siguiente lunes si no cae en lunes (Ley Emiliani).
 */
function moveToNextMonday(date: Date): Date {
  const dow = date.getUTCDay(); // 0=Dom, 1=Lun ... 6=Sáb
  if (dow === 1) return date;
  const daysToAdd = dow === 0 ? 1 : 8 - dow;
  return addUtcDays(date, daysToAdd);
}

const holidayCache = new Map<number, Set<string>>();

export function getColombianHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const holidays = new Set<string>();
  const push = (d: Date) => holidays.add(formatIsoDate(d));

  // Festivos fijos (no trasladables)
  push(new Date(Date.UTC(year, 0, 1)));   // Año Nuevo
  push(new Date(Date.UTC(year, 4, 1)));   // Día del Trabajo
  push(new Date(Date.UTC(year, 6, 20)));  // Independencia
  push(new Date(Date.UTC(year, 7, 7)));   // Batalla de Boyacá
  push(new Date(Date.UTC(year, 11, 8)));  // Inmaculada Concepción
  push(new Date(Date.UTC(year, 11, 25))); // Navidad

  // Festivos Ley Emiliani (trasladables al siguiente lunes)
  push(moveToNextMonday(new Date(Date.UTC(year, 0, 6))));   // Reyes Magos
  push(moveToNextMonday(new Date(Date.UTC(year, 2, 19))));  // San José
  push(moveToNextMonday(new Date(Date.UTC(year, 5, 29))));  // San Pedro y San Pablo
  push(moveToNextMonday(new Date(Date.UTC(year, 7, 15))));  // Asunción de la Virgen
  push(moveToNextMonday(new Date(Date.UTC(year, 9, 12))));  // Día de la Raza
  push(moveToNextMonday(new Date(Date.UTC(year, 10, 1))));  // Todos los Santos
  push(moveToNextMonday(new Date(Date.UTC(year, 10, 11)))); // Independencia de Cartagena

  // Festivos móviles relativos a Domingo de Pascua
  const easter = getEasterSunday(year);
  push(addUtcDays(easter, -3)); // Jueves Santo
  push(addUtcDays(easter, -2)); // Viernes Santo
  push(addUtcDays(easter, 43)); // Ascensión del Señor (trasladado a lunes: +39 -> lunes = +43)
  push(addUtcDays(easter, 64)); // Corpus Christi (trasladado a lunes: +60 -> lunes = +64)
  push(addUtcDays(easter, 71)); // Sagrado Corazón (trasladado a lunes: +68 -> lunes = +71)

  holidayCache.set(year, holidays);
  return holidays;
}

export function isBusinessDay(dateOrIso: Date | string): boolean {
  const date = typeof dateOrIso === 'string' ? parseIsoDate(dateOrIso) : dateOrIso;
  const dow = date.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !getColombianHolidays(date.getUTCFullYear()).has(formatIsoDate(date));
}

export function addBusinessDays(startIso: string, businessDays: number): string {
  let current = parseIsoDate(startIso);
  let remaining = Math.abs(businessDays);
  const step = businessDays >= 0 ? 1 : -1;
  while (remaining > 0) {
    current = addUtcDays(current, step);
    if (isBusinessDay(current)) {
      remaining -= 1;
    }
  }
  return formatIsoDate(current);
}

/**
 * Diferencia en días hábiles entre startIso y endIso (excluye startIso, incluye endIso si es hábil).
 * Retorna positivo si endIso > startIso, negativo si endIso < startIso.
 */
export function diffBusinessDays(startIso: string, endIso: string): number {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  if (start.getTime() === end.getTime()) return 0;

  const forward = end.getTime() > start.getTime();
  let current = new Date(start.getTime());
  let count = 0;

  while (forward ? current.getTime() < end.getTime() : current.getTime() > end.getTime()) {
    current = addUtcDays(current, forward ? 1 : -1);
    if (isBusinessDay(current)) {
      count += forward ? 1 : -1;
    }
  }
  return count;
}

export function diffCalendarDays(startIso: string, endIso: string): number {
  const start = parseIsoDate(startIso);
  const end = parseIsoDate(endIso);
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

export function addCalendarMonths(startIso: string, months: number): string {
  const d = parseIsoDate(startIso);
  const targetDay = d.getUTCDate();
  const res = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(res.getUTCFullYear(), res.getUTCMonth() + 1, 0)).getUTCDate();
  res.setUTCDate(Math.min(targetDay, lastDay));
  return formatIsoDate(res);
}

/**
 * Calcula la fecha límite del reporte mensual SSEC/GESPROY (primeros N días de cada mes, default 15)
 * según system_config.tipo_dia_corte_mensual ('CALENDARIO' | 'HABIL').
 */
export function getMonthlyCutoffDate(
  year: number,
  month1Based: number,
  tipoDia: TipoDiaCorteMensual = 'CALENDARIO',
  diasLimite = 15,
): string {
  if (tipoDia === 'CALENDARIO') {
    const lastDay = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
    return formatIsoDate(new Date(Date.UTC(year, month1Based - 1, Math.min(diasLimite, lastDay))));
  }

  let current = new Date(Date.UTC(year, month1Based - 1, 1));
  let businessCount = 0;
  while (businessCount < diasLimite) {
    if (isBusinessDay(current)) {
      businessCount += 1;
      if (businessCount === diasLimite) {
        return formatIsoDate(current);
      }
    }
    current = addUtcDays(current, 1);
  }
  return formatIsoDate(current);
}

/**
 * Próxima fecha límite de reporte mensual SSEC/GESPROY a partir de refIso.
 */
export function getNextMonthlyCutoff(
  refIso: string,
  tipoDia: TipoDiaCorteMensual = 'CALENDARIO',
  diasLimite = 15,
): { fecha: string; diasRestantes: number } {
  const ref = parseIsoDate(refIso);
  const y = ref.getUTCFullYear();
  const m = ref.getUTCMonth() + 1;
  const currentMonthCutoff = getMonthlyCutoffDate(y, m, tipoDia, diasLimite);
  const diffCurrent = diffCalendarDays(refIso, currentMonthCutoff);
  if (diffCurrent >= 0) {
    return {
      fecha: currentMonthCutoff,
      diasRestantes: tipoDia === 'HABIL' ? diffBusinessDays(refIso, currentMonthCutoff) : diffCurrent,
    };
  }
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const nextCutoff = getMonthlyCutoffDate(nextYear, nextMonth, tipoDia, diasLimite);
  return {
    fecha: nextCutoff,
    diasRestantes:
      tipoDia === 'HABIL'
        ? diffBusinessDays(refIso, nextCutoff)
        : diffCalendarDays(refIso, nextCutoff),
  };
}
