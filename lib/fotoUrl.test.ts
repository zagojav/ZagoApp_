import { describe, expect, it } from 'vitest';
import { otimizarFotoCloudinary } from './fotoUrl';

describe('otimizarFotoCloudinary', () => {
  it('acrescenta f_auto,q_auto logo depois de /image/upload/', () => {
    expect(otimizarFotoCloudinary('https://res.cloudinary.com/dwgk5yfu/image/upload/v1700000000/perfis/g.jpg')).toBe(
      'https://res.cloudinary.com/dwgk5yfu/image/upload/f_auto,q_auto/v1700000000/perfis/g.jpg'
    );
  });

  it('nulo ou vazio vira null', () => {
    expect(otimizarFotoCloudinary(null)).toBeNull();
    expect(otimizarFotoCloudinary(undefined)).toBeNull();
  });

  it('url que não é do Cloudinary volta sem mudança', () => {
    expect(otimizarFotoCloudinary('https://exemplo.com/foto.jpg')).toBe('https://exemplo.com/foto.jpg');
  });

  it('url que já tem transformação não duplica', () => {
    const comTransformacao = 'https://res.cloudinary.com/dwgk5yfu/image/upload/f_auto,q_auto/v1/perfis/g.jpg';
    expect(otimizarFotoCloudinary(comTransformacao)).toBe(comTransformacao);
  });
});
