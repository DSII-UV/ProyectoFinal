import { BadRequestException } from '@nestjs/common';

export function registro(body: unknown): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new BadRequestException('El cuerpo debe ser un objeto JSON');
  }
  return body as Record<string, unknown>;
}

export function texto(valor: unknown, campo: string, max = 100): string {
  if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > max) {
    throw new BadRequestException(
      `${campo} es obligatorio (máximo ${max} caracteres)`,
    );
  }
  return valor.trim();
}

export function entero(valor: unknown, campo: string, min = 1): number {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < min) {
    throw new BadRequestException(`${campo} debe ser un entero >= ${min}`);
  }
  return valor;
}

export function numeroPositivo(valor: unknown, campo: string): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    throw new BadRequestException(`${campo} debe ser un número positivo`);
  }
  return valor;
}

export function listaTextos(valor: unknown, campo: string): string[] {
  if (valor === undefined) return [];
  if (!Array.isArray(valor) || valor.some((v) => typeof v !== 'string')) {
    throw new BadRequestException(`${campo} debe ser una lista de textos`);
  }
  return valor as string[];
}

export function codigoPg(error: unknown): string | undefined {
  return (error as { code?: string })?.code;
}
