// Calcula e confere a cor de erro de cada perfil (contraste AA, mínimo 4.5:1).
// Receita: parte do vermelho de erro antigo (#FF6B6B) e mistura, de 1% em 1%,
// com o `onPage` do próprio perfil até passar 4.5:1 sobre o `page`.
// Assim a cor continua lendo como "erro" (vermelha) e sai da paleta de cada um.
// Uso: node scripts/cor-erro.js            -> mostra as cores calculadas
//      node scripts/cor-erro.js --conferir -> confere as cores salvas em profileTheme.ts
const fs = require('fs');
const path = require('path');

const BASE = '#FF6B6B';
const MINIMO_AA = 4.5;
// Folga no cálculo: 4.50 cravado pode virar 4.49 depois do arredondamento do hex.
const ALVO_CALCULO = 4.6;

const paraRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const paraHex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('').toUpperCase();
const luminancia = (hex) => {
  const [r, g, b] = paraRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};
const misturar = (a, b, t) => paraHex(paraRgb(a).map((c, i) => c + (paraRgb(b)[i] - c) * t));

// Lê page, onPage e erro de cada perfil direto do arquivo de tema.
const fonte = fs
  .readFileSync(path.join(__dirname, '..', 'constants', 'profileTheme.ts'), 'utf8')
  .split(String.fromCharCode(13))
  .join('');
const blocoPerfis = fonte.split('export const CALENDAR_THEMES')[0];
const perfis = [...blocoPerfis.matchAll(/\n  (\w+): \{([\s\S]*?)\n  \}/g)].map(([, id, corpo]) => {
  const campo = (nome) => (corpo.match(new RegExp('\\n\\s+' + nome + ": '(#[0-9A-Fa-f]{6})'")) || [])[1];
  return { id, page: campo('page'), onPage: campo('onPage'), erro: campo('erro') };
});

const conferir = process.argv.includes('--conferir');
let falhou = perfis.length === 0;
for (const p of perfis) {
  let cor = BASE;
  for (let t = 0; contraste(cor, p.page) < ALVO_CALCULO && t <= 1; t += 0.01) cor = misturar(BASE, p.onPage, t);
  const alvo = conferir ? p.erro : cor;
  const razao = alvo ? contraste(alvo, p.page) : 0;
  const ok = razao >= MINIMO_AA;
  if (!ok) falhou = true;
  console.log(`${p.id.padEnd(10)} page ${p.page}  erro ${alvo}  contraste ${razao.toFixed(2)}:1  ${ok ? 'AA ok' : 'FALHOU'}`);
}
if (falhou) process.exit(1);
