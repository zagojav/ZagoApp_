#!/usr/bin/env node
/**
 * Extrai toda combinação de where()/orderBy() usada numa mesma consulta (mesma
 * função) no código fonte e confere se existe um índice composto equivalente
 * em firestore.indexes.json. O emulador do Firestore não exige índice, então
 * isso só aparece em produção (failed-precondition) — este script tenta pegar
 * isso antes do deploy.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const RAIZ = path.resolve(__dirname, '..');
const PASTAS = ['app', 'components', 'services', 'lib', 'hooks', 'context'];
const IGNORAR = /\.(test|spec)\.(ts|tsx)$/;

/** @returns {string[]} */
function listarArquivos(dir) {
  const resultado = [];
  for (const nome of fs.readdirSync(dir, { withFileTypes: true })) {
    const caminho = path.join(dir, nome.name);
    if (nome.isDirectory()) resultado.push(...listarArquivos(caminho));
    else if (/\.(ts|tsx)$/.test(nome.name) && !IGNORAR.test(nome.name)) resultado.push(caminho);
  }
  return resultado;
}

function textoDoArg(arg) {
  if (ts.isStringLiteralLike(arg)) return arg.text;
  // documentId() é o campo especial '__name__': só ele entre os campos "normais"
  // às vezes PRECISA de índice explícito mesmo sozinho (foi o caso do F06 em
  // produção na coleção `resumos` — o automático não cobriu documentId desc).
  if (ts.isCallExpression(arg) && ts.isIdentifier(arg.expression) && arg.expression.text === 'documentId') return '__name__';
  if (ts.isIdentifier(arg)) return `$${arg.text}`; // campo dinâmico (ex.: variável solta)
  if (ts.isPropertyAccessExpression(arg)) return `$${arg.getText()}`; // ex.: filtro.campo
  return null;
}

/** Acha a função/arrow function que envolve um nó, para agrupar where/orderBy da mesma consulta. */
function funcaoEnvolvente(node) {
  let atual = node.parent;
  while (atual) {
    if (ts.isFunctionDeclaration(atual) || ts.isArrowFunction(atual) || ts.isFunctionExpression(atual) || ts.isMethodDeclaration(atual)) {
      return atual;
    }
    atual = atual.parent;
  }
  return node.getSourceFile();
}

function extrairConsultas(arquivo) {
  const codigo = fs.readFileSync(arquivo, 'utf8');
  const sf = ts.createSourceFile(arquivo, codigo, ts.ScriptTarget.Latest, true, arquivo.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const porFuncao = new Map();

  function visitar(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const nome = node.expression.text;
      if (nome === 'where' || nome === 'orderBy') {
        const campo = node.arguments[0] ? textoDoArg(node.arguments[0]) : null;
        if (campo) {
          const op = node.arguments[1] ? textoDoArg(node.arguments[1]) : null;
          const chaveFuncao = funcaoEnvolvente(node);
          const linha = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          if (!porFuncao.has(chaveFuncao)) porFuncao.set(chaveFuncao, { itens: [], arquivo, linha });
          porFuncao.get(chaveFuncao).itens.push({ tipo: nome, campo, op, linha });
        }
      }
    }
    ts.forEachChild(node, visitar);
  }
  visitar(sf);
  return [...porFuncao.values()];
}

function carregarIndices() {
  const json = JSON.parse(fs.readFileSync(path.join(RAIZ, 'firestore.indexes.json'), 'utf8'));
  return json.indexes;
}

const DIRECAO = { asc: 'ASCENDING', desc: 'DESCENDING' };

function main() {
  const indices = carregarIndices();
  const problemas = [];
  const arquivos = PASTAS.flatMap((p) => (fs.existsSync(path.join(RAIZ, p)) ? listarArquivos(path.join(RAIZ, p)) : []));

  for (const arquivo of arquivos) {
    for (const grupo of extrairConsultas(arquivo)) {
      const camposDistintos = [...new Set(grupo.itens.map((i) => i.campo))];

      // __name__ (documentId()) é especial: neste projeto já provou precisar de
      // índice explícito mesmo sozinho (F06 em produção na coleção `resumos`,
      // dez/2026) — o automático não cobre. Confere a direção exata, não só
      // se o campo existe em algum índice.
      if (camposDistintos.length === 1 && camposDistintos[0] === '__name__') {
        const item = grupo.itens.find((i) => i.campo === '__name__');
        const direcao = item?.op ? DIRECAO[item.op] : undefined;
        const coberto = indices.some(
          (idx) => idx.fields.length === 1 && idx.fields[0].fieldPath === '__name__' && (!direcao || idx.fields[0].order === direcao)
        );
        if (!coberto) {
          problemas.push({
            nivel: 'erro',
            arquivo: path.relative(RAIZ, grupo.arquivo),
            linha: grupo.linha,
            msg: `orderBy(documentId()${direcao ? `, '${item.op}'` : ''}) sem índice de __name__ ${direcao ?? ''} em firestore.indexes.json (confira também se é a collectionGroup certa)`,
          });
        }
        continue;
      }

      // campo dinâmico (ex.: filtro.campo) conta, mas não dá para saber o nome exato:
      // nesse caso, pula a checagem exata e só avisa pra conferência manual.
      const temDinamico = camposDistintos.some((c) => c.startsWith('$'));
      if (camposDistintos.length < 2) continue; // 1 campo normal: automático cobre (ver Índices > Automático no Console)

      if (temDinamico) {
        problemas.push({
          nivel: 'aviso',
          arquivo: path.relative(RAIZ, grupo.arquivo),
          linha: grupo.linha,
          msg: `consulta com campo dinâmico (${camposDistintos.join(', ')}) — confira manualmente contra firestore.indexes.json`,
        });
        continue;
      }

      const coberto = indices.some((idx) => {
        const camposDoIndice = new Set(idx.fields.map((f) => f.fieldPath));
        return camposDistintos.every((c) => camposDoIndice.has(c));
      });
      if (!coberto) {
        problemas.push({
          nivel: 'erro',
          arquivo: path.relative(RAIZ, grupo.arquivo),
          linha: grupo.linha,
          msg: `consulta composta (${camposDistintos.join(' + ')}) sem índice equivalente em firestore.indexes.json`,
        });
      }
    }
  }

  const erros = problemas.filter((p) => p.nivel === 'erro');
  const avisos = problemas.filter((p) => p.nivel === 'aviso');

  for (const p of avisos) console.warn(`[AVISO] ${p.arquivo}:${p.linha} — ${p.msg}`);
  for (const p of erros) console.error(`[ERRO] ${p.arquivo}:${p.linha} — ${p.msg}`);

  if (erros.length) {
    console.error(`\n${erros.length} consulta(s) sem índice. Adicione em firestore.indexes.json e rode: npx firebase-tools deploy --only firestore:indexes`);
    process.exit(1);
  }
  console.log(`OK: nenhuma consulta composta sem índice (${avisos.length} aviso(s) de campo dinâmico para conferência manual).`);
}

main();
