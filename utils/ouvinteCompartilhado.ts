// Um listener do Firestore por coleção para o app inteiro.
//
// Antes cada componente que chamava useSharedActivities() ou useFamily() abria
// o PRÓPRIO onSnapshot da mesma coleção. Na Home isso dava 3 listeners de
// sharedActivities (tela pessoal, aviso de atrasadas e Afazeres montado no
// menu) e 2 de users (menu e botão da foto): leitura em dobro, cobrança em
// dobro e estados que podiam divergir por alguns instantes.
//
// Aqui o primeiro inscrito abre o listener, os outros reaproveitam o mesmo
// resultado, e o último a sair fecha. Erro do listener vira estado (`erro`) em
// vez de "carregando" para sempre.
import { registrarErro, type ErroAmigavel } from '@/utils/erros';

export interface EstadoOuvinte<T> {
  dados: T;
  carregando: boolean;
  erro: ErroAmigavel | null;
}

type Inscrito<T> = (estado: EstadoOuvinte<T>) => void;

export interface OuvinteCompartilhado<T> {
  atual: () => EstadoOuvinte<T>;
  /** Inscreve e devolve a função que cancela a inscrição. */
  inscrever: (inscrito: Inscrito<T>) => () => void;
}

/**
 * @param prefixo prefixo do log (ex: '[AFAZERES]')
 * @param inicial valor antes da primeira resposta
 * @param iniciar abre o listener e devolve a função que o fecha
 */
export function criarOuvinteCompartilhado<T>(
  prefixo: string,
  inicial: T,
  iniciar: (aoReceber: (dados: T) => void, aoFalhar: (erro: unknown) => void) => () => void
): OuvinteCompartilhado<T> {
  const vazio: EstadoOuvinte<T> = { dados: inicial, carregando: true, erro: null };
  let estado = vazio;
  let fechar: (() => void) | null = null;
  const inscritos = new Set<Inscrito<T>>();

  const emitir = (novo: EstadoOuvinte<T>) => {
    estado = novo;
    inscritos.forEach((f) => f(novo));
  };

  return {
    atual: () => estado,
    inscrever(inscrito) {
      inscritos.add(inscrito);
      if (!fechar) {
        fechar = iniciar(
          (dados) => emitir({ dados, carregando: false, erro: null }),
          (erro) => emitir({ ...estado, carregando: false, erro: registrarErro(prefixo, 'ouvir', erro, 'carregar') })
        );
      }
      // Entrega o estado de agora: pode ter mudado entre o render e o efeito.
      inscrito(estado);
      return () => {
        inscritos.delete(inscrito);
        if (inscritos.size === 0 && fechar) {
          fechar();
          fechar = null;
          // Sem ninguém ouvindo (ex: saiu do perfil), não guarda dado velho
          // para a próxima pessoa que entrar no mesmo aparelho.
          estado = vazio;
        }
      };
    },
  };
}
