import { BadRequestException } from '@nestjs/common';
import {
  codigoPg,
  entero,
  listaTextos,
  numeroPositivo,
  registro,
  texto,
} from './validation';

describe('validation', () => {
  it('registro acepta objetos y rechaza lo demás', () => {
    expect(registro({ a: 1 })).toEqual({ a: 1 });
    expect(() => registro(null)).toThrow(BadRequestException);
    expect(() => registro([])).toThrow(BadRequestException);
    expect(() => registro('x')).toThrow(BadRequestException);
  });

  it('texto recorta y valida', () => {
    expect(texto('  hola ', 'c')).toBe('hola');
    expect(() => texto('', 'c')).toThrow(BadRequestException);
    expect(() => texto(5, 'c')).toThrow(BadRequestException);
    expect(() => texto('abcdef', 'c', 3)).toThrow(BadRequestException);
  });

  it('entero valida tipo y mínimo', () => {
    expect(entero(3, 'c')).toBe(3);
    expect(entero(0, 'c', 0)).toBe(0);
    expect(() => entero(0, 'c')).toThrow(BadRequestException);
    expect(() => entero(1.5, 'c')).toThrow(BadRequestException);
    expect(() => entero('3', 'c')).toThrow(BadRequestException);
  });

  it('numeroPositivo valida', () => {
    expect(numeroPositivo(10.5, 'c')).toBe(10.5);
    expect(() => numeroPositivo(0, 'c')).toThrow(BadRequestException);
    expect(() => numeroPositivo(Infinity, 'c')).toThrow(BadRequestException);
    expect(() => numeroPositivo('1', 'c')).toThrow(BadRequestException);
  });

  it('listaTextos valida', () => {
    expect(listaTextos(undefined, 'c')).toEqual([]);
    expect(listaTextos(['a', 'b'], 'c')).toEqual(['a', 'b']);
    expect(() => listaTextos('a', 'c')).toThrow(BadRequestException);
    expect(() => listaTextos([1], 'c')).toThrow(BadRequestException);
  });

  it('codigoPg lee el código del error', () => {
    expect(codigoPg({ code: '23505' })).toBe('23505');
    expect(codigoPg(null)).toBeUndefined();
  });
});
