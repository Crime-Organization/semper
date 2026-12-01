// Os blocos da página Configurações (#450): cada um recolhe pelo título (o SEMPER lembra, para cada pessoa, o que ela deixou
// fechado) e aparece no índice do topo, que leva até ele e o abre. A ordem desta tabela é a da página e a do índice.
// O módulo diz quando o bloco aparece: só com o módulo ligado no escritório (sem módulo, sempre).
import type { NomeIcone } from '../ui/Icone';

export type BlocoDasConfiguracoes = 'instituicao' | 'endereco' | 'contato' | 'fase' | 'google' | 'campos' | 'papeis' | 'salas' | 'objetos' | 'funcoes';

interface Bloco { titulo: string; icone: NomeIcone; modulo?: string }

export const BLOCOS_DAS_CONFIGURACOES: Record<BlocoDasConfiguracoes, Bloco> = {
  instituicao: { titulo: 'Instituição', icone: 'configuracoes' },
  endereco: { titulo: 'Endereço', icone: 'caminho' },
  contato: { titulo: 'Contato', icone: 'conta' },
  fase: { titulo: 'Fase de adaptação', icone: 'equipe' },
  google: { titulo: 'Conta Google', icone: 'vinculo' },
  campos: { titulo: 'Campos dos processos', icone: 'processos', modulo: 'processos' },
  papeis: { titulo: 'Papéis escritos nos processos', icone: 'texto', modulo: 'processos' },
  salas: { titulo: 'Salas', icone: 'calendario', modulo: 'compromissos' },
  objetos: { titulo: 'Objetos de contrato', icone: 'contratos', modulo: 'contratos' },
  funcoes: { titulo: 'Funções dos participantes da tarefa', icone: 'tarefas', modulo: 'tarefas' }
};

/** Os blocos que aparecem no escritório, na ordem da página. */
export function blocosQueAparecem(modulos: Record<string, boolean> | undefined) {
  return (Object.keys(BLOCOS_DAS_CONFIGURACOES) as BlocoDasConfiguracoes[])
    .filter(b => { const m = BLOCOS_DAS_CONFIGURACOES[b].modulo; return !m || !!modulos?.[m]; });
}

/** O id do bloco na página (o destino do índice). */
export const ancoraDoBloco = (b: BlocoDasConfiguracoes) => 'bloco-' + b;

/** O que o Recolhivel de cada bloco recebe: título, ícone, âncora, a escolha guardada e o jeito de bloco de página, aberto de início. */
export function propsDoBloco(b: BlocoDasConfiguracoes) {
  const { titulo, icone } = BLOCOS_DAS_CONFIGURACOES[b];
  return { titulo, icone, ancora: ancoraDoBloco(b), preferencia: 'configuracoes.bloco.' + b, abertaSemPreferencia: true, naPagina: true };
}
