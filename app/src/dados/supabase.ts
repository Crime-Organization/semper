// Camada de dados do SEMPER: a única parte do site que conversa com o Supabase.
// As telas usam só o objeto SD (veja dados/index.ts); o contrato está em dados/tipos.ts.
import { AuthClient, isAuthSessionMissingError } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { StorageClient } from '@supabase/storage-js';
import { MARCA } from '../marca';
import { CATEGORIAS_DE_AJUSTE } from '../regras/caixa';
import { normalizarEmail, RECUSA_DA_TROCA } from '../regras/conta';
import { RECUSA_DO_DESLIGAR } from '../regras/sincronizacaoGoogle';
import { lerResultadoDasAgendas } from '../regras/sincronizacaoDasAgendas';
import type { AgendasGoogle, EmailDoGoogle, RecusaDasAgendas, ReuniaoDoCompromisso, SituacaoDasReunioes } from './tipos';
import { TIPOS_DE_ACOMPANHANTE } from '../regras/capacidade';
import { BASE_DO_CONSENTIMENTO, cnpjComLetrasNaBusca, telefoneNormal, TIPO_REPRESENTANTE } from '../regras/pessoa';
import { caminhoDaFoto } from '../regras/foto';
import { inicioDoDia } from '../regras/meuTempo';
import { PERIODO_CORRIGIDO, REGISTRO_DE_TEMPO_INTOCAVEL } from '../regras/registrosDeTempo';
import { perfilVazio } from '../regras/perfilProfissional';
import { normal } from '../regras/texto';
import { meusGrupos, pedidoDoFiltroDeGrupo } from '../regras/gruposDaEquipe';
import { traduzir } from './erros';
import type { ContaParaEscolher, DespesaDoEscritorio, FrequenciaRepeticao, ContratoDaCarteira, ContratoDoProcesso, ContratoDoClienteFechado, Lancamento, LinhaDaConferencia, RecebimentoDoPeriodo, MeuValor, ResumoDaConferencia, MovimentoDoLucro, Parcela, ParcelaDoEscritorio, RecebimentoExcluido, Repasse, Socio, ValorAPassar } from './tipos';
import { IDS_POR_LEITURA, PARCELAS_DA_PESSOA } from './limites';
import type { AnotacaoLigada, AnotacaoLigadaComTexto, AnotacaoParaLigar, FiltroAnotacoes, ItemDaAnotacao, ModuloDaAnotacao, Pasta } from './tipos';
import type { FiltroParaLigar, LigacaoDeUmSo, ProcessoRelacionado, LigadoNaTarefa, DemandaDoObjeto, ObjetoDoEscritorio, OcupacaoDaSala, OcupacaoNaSala, TarefaLista, TarefaParaEscolher, TrocaDeObjetos } from './tipos';
import type { AvisoDaTarefaDaMensagem, DemandaDoCompromissoDaMensagem, InclusaoDaMensagem, ItemDaInclusao, ItemParaPedir, ModuloDoPedido, PedidoDaMensagem, TipoProcesso } from './tipos';
import { ANOTACOES_LIGADAS, HISTORICO_DA_ANOTACAO, ITENS_PARA_LIGAR } from './limites';
import { itemDaAnotacao } from '../regras/anotacao';
import { MODULOS_MENCIONAVEIS } from '../regras/comentarios';
import { PASTA_APAGADA } from '../regras/pastas';
import { arvoreDoModelo, itensDaArvore, planoDoChecklist } from '../regras/gruposDaLista';
import { MENSAGENS_DA_CAIXA, COMPROMISSOS_LIGADOS, HISTORICO_DO_COMPROMISSO, ITENS_DA_AGENDA, PROCESSOS_PARA_LIGAR, ANDAMENTOS_DO_PROCESSO, PRAZOS_DO_PROCESSO, CHAVES_POR_CONSULTA, IDS_POR_EXCLUSAO, LINHAS_POR_CONSULTA, HISTORICO_DO_PROCESSO, PROCESSOS_LIGADOS, CONTRATOS_LIGADOS, PROCESSOS_PARA_SUGERIR, FOTO_GRANDE, FOTO_PEQUENA, COMENTARIOS_DO_CARTAO, CONTRATOS_DA_PESSOA, DEMANDAS_LIGADAS, OBJETOS_SUGERIDOS, POR_COLUNA, POR_PAGINA, REGISTRO_DE_ACOES, TAREFAS_LIGADAS, TROCAS_DE_EMAIL_MOSTRADAS } from './limites';
import { papeisNoContrato } from '../regras/contrato';
import { papeisNaDemanda } from '../regras/demanda';
import { fmtHora, MODULOS_DO_COMPROMISSO, nomeDoCompromisso, papeisNoCompromisso } from '../regras/compromisso';
import { advogadoNaAdaptacao, equipeEditaTudo } from '../regras/equipeVeTudo';
import { outraDaRelacao, parDaRelacao, type LinhaDaRelacao } from '../regras/demandasRelacionadas';
import type { DemandaRelacionada } from './tipos';
import type { PreviaExclusaoContrato } from './tipos';
import { RECUSA_DA_EXCLUSAO } from '../regras/exclusaoDoContrato';
import { DEMANDAS_RELACIONADAS } from './limites';
import { colunaCancelada, juntarAsCaixas, paginaDoPrazo } from '../regras/mensagens';
import { comOsRelacionados, processosComPartes, relacionadosDoProcesso } from '../regras/processo';
import { datasDoPainel, ITENS_POR_LISTA, SEM_FASE, ULTIMOS_ANDAMENTOS } from '../regras/painelProcessos';
import { contratosDaTarefa, demandasDaTarefa, papeisNaTarefa } from '../regras/tarefa';
import { periodoDosGraficos } from '../regras/graficosDeProcessos';
import { FUNCAO_INICIAL, nomeNaEquipe, RECUSA_DA_RESERVA } from '../regras/equipe';
import type { ProcessoNosGraficos, TarefaNosGraficos, AvisoDePrazo, Lembrete, Mensagem, ModuloDoPrazo, PrazoDaMensagem, PrazoParado, Compromisso, FiltroCompromissos, OrdemCompromisso, PrazoNaAgenda, AndamentoDeProcesso, PrazoDeProcesso, LigacaoGoogle, ContatoParaConferir, ResultadoDaSincronizacao, SincronizacaoGoogle, RecusaDaReserva, RecusaDaTrocaDeEmail, ResultadoDaLigacao, CartaoComListas, Membro, TempoNaTarefaDoPeriodo, Comentario, Contexto, Contrato, ContratoDoCartao, Dados, Demanda, DemandaDaTarefa, DemandaLigada, EquipeDoContrato, ListaDoCartao, ModeloDeLista, NoDoModelo, DiaLancado, Etiqueta, GrupoDeColunas, ModuloComEtiquetas, Orgao, Processo, FiltroProcessos, FiltroContratos, FiltroDemandas, FiltroPessoas, FiltroTarefas, Funcao, MarcaPessoas, Ordem, OrdemComPrazo, ModuloComentado, Participacao, ParticipanteGravado, Pessoa, PessoaResumida, RepresentanteVinculado, AcompanhanteVinculado, Tarefa, TarefaLigada, Usuario } from './tipos';

// Só as partes do Supabase que o SEMPER usa (login, banco e as fotos da equipe), montadas como o supabase-js faz:
// metade do peso do pacote completo. A chave da sessão é a mesma de sempre, então quem já está
// logado continua logado.
const URL_BASE = MARCA.supabaseUrl.replace(/\/+$/, '');
const CHAVE = MARCA.supabaseChave;
const auth = new AuthClient({
  url: URL_BASE + '/auth/v1',
  headers: { Authorization: `Bearer ${CHAVE}`, apikey: CHAVE },
  storageKey: `sb-${new URL(URL_BASE).hostname.split('.')[0]}-auth-token`,
  autoRefreshToken: true,
  persistSession: true,
  detectSessionInUrl: true,
  flowType: 'implicit'
});
// Cada consulta leva a chave do projeto e o token de quem está logado (sem sessão, vai a própria chave).
const comSessao: typeof fetch = async (entrada, init) => {
  const { data } = await auth.getSession();
  const cabecalhos = new Headers(init?.headers);
  if (!cabecalhos.has('apikey')) cabecalhos.set('apikey', CHAVE);
  if (!cabecalhos.has('Authorization')) cabecalhos.set('Authorization', `Bearer ${data.session?.access_token ?? CHAVE}`);
  return fetch(entrada, { ...init, headers: cabecalhos });
};
const db = new PostgrestClient(URL_BASE + '/rest/v1', { fetch: comSessao });
const sb = { auth, from: (tabela: string) => db.from(tabela), rpc: (nome: string, args?: Record<string, unknown>) => db.rpc(nome, args) };
/** A pasta privada das fotos da equipe (supabase/migrations/20261030150000_foto_do_perfil.sql). */
const fotos = new StorageClient(URL_BASE + '/storage/v1', {}, comSessao).from('fotos-da-equipe');
/** Por quanto tempo vale o link de uma foto, em segundos: um dia (a cada entrada, as bolinhas pedem links novos). */
const LINK_DA_FOTO = 24 * 60 * 60;
/** Links das fotos, na ordem dos caminhos (null onde não houver). */
async function linksDasFotos(caminhos: string[]): Promise<(string | null)[]> {
  if (!caminhos.length) return [];
  const { data } = await rodar(fotos.createSignedUrls(caminhos, LINK_DA_FOTO));
  return (data as { signedUrl: string | null }[]).map(l => l.signedUrl);
}
let ctx: Contexto | null = null;

// Resposta do Supabase: devolve os dados ou lança o erro já traduzido. O banco responde em formato
// livre (any); daqui para fora valem os tipos de dados/tipos.ts.
type Livre = any;
type Resposta = { data: unknown; error: unknown; count?: number | null };
async function rodar(promessa: PromiseLike<Resposta>): Promise<{ data: Livre; count: number | null }> {
  let r: Resposta;
  try { r = await promessa; } catch (e) { throw traduzir(e); }
  if (r.error) throw traduzir(r.error);
  return { data: r.data, count: r.count ?? null };
}
const uid = () => ctx?.usuario?.id;
/** Todas as linhas de uma consulta, em partes de LINHAS_POR_CONSULTA (o máximo do banco). "montar" faz a consulta já em ordem fixa,
 *  para uma parte não repetir nem pular linhas da outra. */
async function emPartes<T>(montar: () => Livre): Promise<T[]> {
  const todas: T[] = [];
  for (let de = 0; ; de += LINHAS_POR_CONSULTA) {
    const { data } = await rodar(montar().range(de, de + LINHAS_POR_CONSULTA - 1));
    todas.push(...data);
    if (data.length < LINHAS_POR_CONSULTA) return todas;
  }
}

/** Uma linha de public.financeiro_despesas_do_periodo (#439): a despesa com a regra da repetição ao lado (null: não se repete). */
type LinhaDaDespesa = Omit<DespesaDoEscritorio, 'repeticao'> & { repeticao_id: string | null; frequencia: FrequenciaRepeticao | null; intervalo: number | null; ate: string | null; vezes: number | null };

// ---------- pessoas ----------
const CAMPOS_LISTA = 'id, codigo, tipo, nome, nome_fantasia, documento, telefones, emails, municipio, uf, etapa_id, etapa_ordem, arquivado_em, criado_por, criado_em, atualizado_em, pendencias, importacao_id, resp:pessoa_responsaveis(perfil_id)';
/** O cadastro completo, com os responsáveis. */
const CAMPOS_PESSOA = '*, resp:pessoa_responsaveis(perfil_id)';
/** Só as pessoas com a base legal "consentimento" e sem a data dele (#409). */
const semDataDoConsentimento = (q: Livre) => q.eq('lgpd_base', BASE_DO_CONSENTIMENTO).is('lgpd_consentimento', null);
/** O filtro de cada marca de Pessoas (importadas, com pendência, consentimento sem data). */
const MARCAS: Record<MarcaPessoas, (q: Livre) => Livre> = {
  importadas: q => q.not('importacao_id', 'is', null),
  pendentes: q => q.neq('pendencias', '{}'),
  consentimento_sem_data: semDataDoConsentimento
};

// Ordem das listas. O id no fim desempata, para a paginação não repetir nem pular ninguém.
function ordenar(q: Livre, ordem: Ordem) {
  if (ordem === 'manual') q = q.order('etapa_ordem', { ascending: true, nullsFirst: false }).order('nome');
  else if (ordem === 'nome_desc') q = q.order('nome', { ascending: false });
  else if (ordem === 'novos') q = q.order('criado_em', { ascending: false });
  else if (ordem === 'antigos') q = q.order('criado_em', { ascending: true });
  else if (ordem === 'recentes') q = q.order('atualizado_em', { ascending: false });
  else q = q.order('nome');
  return q.order('id');
}

/** Um termo feito só de números e da pontuação deles (CPF, telefone, número de processo): a busca o reduz aos dígitos. */
const NUMERO_ESCRITO = /^[\d\s.\-/()+]+$/;
// Texto de busca: só dígitos quando a pessoa digita CPF/telefone; sem acentos no resto.
function termoBusca(texto?: string) {
  const t = String(texto || '').trim();
  if (!t) return '';
  const cnpj = cnpjComLetrasNaBusca(t);
  if (cnpj) return cnpj;
  if (/\d/.test(t) && NUMERO_ESCRITO.test(t)) return t.replace(/\D/g, '');
  return normal(t).replace(/[%_\\]/g, m => '\\' + m);
}
/** A tabela que liga os cartões de cada módulo às etiquetas, e a coluna do cartão nela. */
const ETIQUETAS_DO_MODULO: Record<ModuloComEtiquetas, { tabela: string; coluna: string }> = {
  pessoas: { tabela: 'pessoa_etiquetas', coluna: 'pessoa_id' },
  contratos: { tabela: 'contrato_etiquetas', coluna: 'contrato_id' },
  demandas: { tabela: 'demanda_etiquetas', coluna: 'demanda_id' },
  tarefas: { tabela: 'tarefa_etiquetas', coluna: 'tarefa_id' },
  processos: { tabela: 'processo_etiquetas', coluna: 'processo_id' },
  compromissos: { tabela: 'compromisso_etiquetas', coluna: 'compromisso_id' },
  anotacoes: { tabela: 'anotacao_etiquetas', coluna: 'anotacao_id' }
};
/** Os campos da lista mais as etiquetas do item; filtrando por uma etiqueta, só vêm os itens que a têm (ligação !inner, com outro nome, para o item continuar trazendo todas). */
function comEtiquetas(campos: string, modulo: ModuloComEtiquetas, f: { etiqueta?: string }) {
  const { tabela } = ETIQUETAS_DO_MODULO[modulo];
  return `${campos}, etq:${tabela}(etiqueta_id)` + (f.etiqueta ? `, filtro_etq:${tabela}!inner(etiqueta_id)` : '');
}
const porEtiqueta = (q: Livre, f: { etiqueta?: string }) => f.etiqueta ? q.eq('filtro_etq.etiqueta_id', f.etiqueta) : q;

function filtrar(q: Livre, f: FiltroPessoas = {}) {
  q = porEtiqueta(q, f);
  q = f.situacao === 'arquivadas' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  if (f.tipo) q = q.eq('tipo', f.tipo);
  if (f.responsavel) q = q.eq('filtro.perfil_id', f.responsavel);
  if (f.marca) q = MARCAS[f.marca](q);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}
const selecao =(f: FiltroPessoas) => comEtiquetas(CAMPOS_LISTA + (f.responsavel ? ', filtro:pessoa_responsaveis!inner(perfil_id)' : ''), 'pessoas', f);

async function sincronizarResponsaveis(pessoaId: string, responsaveis?: string[]) {
  if (!Array.isArray(responsaveis)) return;
  const { data: atuais } = await rodar(sb.from('pessoa_responsaveis').select('perfil_id').eq('pessoa_id', pessoaId));
  const ja = new Set<string>(atuais.map((r: { perfil_id: string }) => r.perfil_id)), quer = new Set(responsaveis);
  const incluir = [...quer].filter(id => !ja.has(id)).map(perfil_id => ({ pessoa_id: pessoaId, perfil_id }));
  const tirar = [...ja].filter(id => !quer.has(id));
  if (incluir.length) await rodar(sb.from('pessoa_responsaveis').insert(incluir));
  if (tirar.length) await rodar(sb.from('pessoa_responsaveis').delete().eq('pessoa_id', pessoaId).in('perfil_id', tirar));
}

const rpc = (nome: string, args?: Record<string, unknown>) => rodar(sb.rpc(nome, args)).then(r => r.data);

// ---------- comentários ----------
const CAMPOS_COMENTARIO = 'id, autor_id, texto, mencoes, criado_em, editado_em';
const CAMPOS_MENSAGEM = 'id, tipo, criado_em, lido_em, prazo_data, prazo_aviso, lembrete_antes, comentario:comentarios(id, autor_id, texto, pessoas(id, codigo, nome), contratos:contratos_da_equipe(id, codigo, servico), '
  + 'demandas(id, codigo, titulo), tarefas(id, codigo, titulo), compromissos(id, codigo, titulo), anotacoes(id, codigo, titulo), processos(id, codigo, titulo, tipo)), '
  + 'processo_prazo:processo_prazos(descricao, final, concluido_em, excluido_em, processo:processos(id, codigo, tipo, arquivado_em)), '
  + 'demanda:demandas(id, codigo, titulo, prazo, prazo_hora, arquivado_em, etapa:quadro_colunas(marco, nome)), '
  + 'tarefa:tarefas(id, codigo, titulo, prazo, prazo_hora, arquivado_em, etapa:quadro_colunas(marco, nome)), '
  + 'compromisso:compromissos(id, codigo, titulo, tipo, pessoa_nome, processo_numero, data, hora, arquivado_em, etapa:quadro_colunas(marco, nome))';
/** Em cada módulo, o que dá nome ao cartão do comentário (a ligação tem o nome do módulo). */
const NOME_DO_CARTAO_DA_MENSAGEM: Record<ModuloComentado, string> = { pessoas: 'nome', contratos: 'servico', demandas: 'titulo', tarefas: 'titulo', compromissos: 'titulo', anotacoes: 'titulo', processos: 'titulo' };
type CartaoDaMensagem = Record<string, string>;
type EtapaDaLinha = { etapa: { marco: string | null; nome: string } | null; arquivado_em: string | null };
type LinhaDoCartaoDoPrazo = { id: string; codigo: string; titulo: string; prazo: string | null; prazo_hora: string | null } & EtapaDaLinha;
const concluidoNaEtapa = (l: EtapaDaLinha) => l.etapa?.marco === 'concluido';
const paradoNoCartao = (l: EtapaDaLinha): PrazoParado | null => l.arquivado_em ? 'arquivado' : null;
type LinhaDaMensagem = Omit<Mensagem, 'comentario' | 'prazo'> & {
  comentario: (Pick<Comentario, 'id' | 'autor_id' | 'texto'> & Partial<Record<ModuloComentado, CartaoDaMensagem | null>>) | null;
  prazo_data: string | null;
  prazo_aviso: AvisoDePrazo | null;
  /** Só no lembrete: a antecedência que ele tinha quando chegou (o cartão pode ter mudado depois). */
  lembrete_antes: Lembrete | null;
  processo_prazo: { descricao: string; final: string; concluido_em: string | null; excluido_em: string | null; processo: { id: string; codigo: string; tipo: Processo['tipo']; arquivado_em: string | null } | null } | null;
  demanda: LinhaDoCartaoDoPrazo | null;
  tarefa: LinhaDoCartaoDoPrazo | null;
  compromisso: (Pick<Compromisso, 'id' | 'codigo' | 'titulo' | 'tipo' | 'pessoa_nome' | 'processo_numero' | 'data' | 'hora'> & EtapaDaLinha) | null;
};
/**
 * De cada módulo, o prazo do aviso. A ligação vem vazia quando é de outro módulo ou quando a pessoa não vê mais o cartão.
 * A antecedência do lembrete não vem do cartão: vem da própria mensagem (lembrete_antes, em prazoDaLinha).
 */
const PRAZO_DA_LINHA: Record<ModuloDoPrazo, (l: LinhaDaMensagem) => (Omit<PrazoDaMensagem, 'data' | 'aviso' | 'antecedencia'> & { data: string | null }) | null> = {
  processos: ({ processo_prazo: z }) => z?.processo
    ? { modulo: 'processos', pagina: paginaDoPrazo('processos', z.processo.tipo), cartao_id: z.processo.id, cartao_codigo: z.processo.codigo, titulo: z.descricao, data: z.final, hora: null, concluido: !!z.concluido_em,
      parado: z.excluido_em ? 'excluido' : z.processo.arquivado_em ? 'arquivado' : null } : null,
  demandas: ({ demanda: d }) => d && { modulo: 'demandas', pagina: paginaDoPrazo('demandas'), cartao_id: d.id, cartao_codigo: d.codigo, titulo: d.titulo, data: d.prazo, hora: fmtHora(d.prazo_hora) || null,
    concluido: concluidoNaEtapa(d), parado: paradoNoCartao(d) },
  tarefas: ({ tarefa: t }) => t && { modulo: 'tarefas', pagina: paginaDoPrazo('tarefas'), cartao_id: t.id, cartao_codigo: t.codigo, titulo: t.titulo, data: t.prazo, hora: fmtHora(t.prazo_hora) || null,
    concluido: concluidoNaEtapa(t), parado: paradoNoCartao(t) },
  compromissos: ({ compromisso: c }) => c && { modulo: 'compromissos', pagina: paginaDoPrazo('compromissos'), cartao_id: c.id, cartao_codigo: c.codigo, titulo: nomeDoCompromisso(c), data: c.data, hora: fmtHora(c.hora) || null, concluido: concluidoNaEtapa(c),
    parado: colunaCancelada(c.etapa?.nome) ? 'cancelado' : paradoNoCartao(c) }
};
const prazoDaLinha = (l: LinhaDaMensagem): PrazoDaMensagem | null => {
  const achado = (Object.keys(PRAZO_DA_LINHA) as ModuloDoPrazo[]).map(m => PRAZO_DA_LINHA[m](l)).find(Boolean);
  const data = achado?.data ?? l.prazo_data;
  // O aviso antigo, de antes do lembrete, sempre tem prazo_aviso; o "proximo" só cobre uma linha sem ele.
  const aviso = l.prazo_aviso ?? 'proximo';
  return achado && data ? { ...achado, data, aviso, antecedencia: aviso === 'lembrete' ? l.lembrete_antes : null } : null;
};
/** Junta o comentário e o cartão dele. Sem o comentário, ou sem o cartão, a pessoa não vê mais de onde veio a menção. */
function mensagemLida(l: LinhaDaMensagem): Mensagem {
  const { comentario: c, id, tipo, criado_em, lido_em } = l;
  const m = { id, tipo, criado_em, lido_em, prazo: prazoDaLinha(l), pedido: null, inclusao: null };
  const modulo = (Object.keys(NOME_DO_CARTAO_DA_MENSAGEM) as ModuloComentado[]).find(x => c?.[x]);
  const cartao = modulo && c?.[modulo];
  if (!c || !modulo || !cartao) return { ...m, comentario: null };
  return { ...m, comentario: { id: c.id, autor_id: c.autor_id, texto: c.texto, modulo, cartao_id: cartao.id, cartao_codigo: cartao.codigo, cartao_nome: cartao[NOME_DO_CARTAO_DA_MENSAGEM[modulo]],
    tipo_do_processo: modulo === 'processos' ? cartao.tipo as TipoProcesso : null } };
}
/**
 * As mensagens do pedido para participar (#363), da tabela própria. O processo vem com o tipo (a página do cartão depende dele); para
 * quem não vê o processo, a ligação vem vazia.
 */
const CAMPOS_MENSAGEM_DE_PEDIDO = 'id, tipo, criado_em, lido_em, pedido:pedidos_de_participacao(id, modulo, item_id, item_codigo, pedido_por, situacao, respondido_por, processo:processos(tipo))';
type LinhaDaMensagemDePedido = Pick<Mensagem, 'id' | 'criado_em' | 'lido_em'> & { tipo: 'pedido' | 'resposta';
  pedido: (Omit<PedidoDaMensagem, 'tipo_do_processo'> & { processo: { tipo: TipoProcesso } | null }) | null };
const mensagemDePedido = ({ pedido, ...m }: LinhaDaMensagemDePedido): Mensagem => {
  const { processo, ...p } = pedido ?? { processo: null };
  return { ...m, comentario: null, prazo: null, inclusao: null, pedido: pedido && { ...(p as Omit<PedidoDaMensagem, 'tipo_do_processo'>), tipo_do_processo: processo?.tipo ?? null } };
};
/**
 * Os avisos de quem entrou num item (#377), da tabela própria. ainda_faz_parte é o campo calculado do banco: o item só vem enquanto
 * a pessoa faz parte dele (quem foi retirado e ainda vê o item por outro caminho não recebe o título nem o link). A ligação com o
 * item passa pelas regras de leitura dele; o contrato vem pela view, como na menção.
 */
const CAMPOS_MENSAGEM_DE_INCLUSAO = 'id, criado_em, lido_em, modulo, entrou_como, incluido_por, ainda_faz_parte, '
  + 'tarefa:tarefas(id, codigo, titulo), demanda:demandas(id, codigo, titulo), processo:processos(id, codigo, titulo, numero, tipo), '
  + 'compromisso:compromissos(id, codigo, titulo, tipo, pessoa_nome, processo_numero), anotacao:anotacoes(id, codigo, titulo), '
  + 'contrato:contratos_da_equipe(id, codigo, servico), grupo:grupos_da_equipe(nome)';
type ItemComTitulo = { id: string; codigo: string; titulo: string | null };
type LinhaDaMensagemDeInclusao = Pick<Mensagem, 'id' | 'criado_em' | 'lido_em'> & Omit<InclusaoDaMensagem, 'item'> & {
  ainda_faz_parte: boolean;
  tarefa: ItemComTitulo | null; demanda: ItemComTitulo | null; anotacao: ItemComTitulo | null;
  processo: (ItemComTitulo & { numero: string | null; tipo: TipoProcesso }) | null;
  compromisso: Pick<Compromisso, 'id' | 'codigo' | 'titulo' | 'tipo' | 'pessoa_nome' | 'processo_numero'> | null;
  contrato: { id: string; codigo: string; servico: string | null } | null;
  /** O grupo da equipe pelo qual a pessoa entrou (#378); null: entrou por conta própria. */
  grupo: { nome: string } | null;
};
const comTitulo = (x: ItemComTitulo | null): ItemDaInclusao | null => x && { id: x.id, codigo: x.codigo, nome: x.titulo, tipo_do_processo: null };
/** De cada módulo, o item do aviso. A ligação vem vazia quando é de outro módulo ou quando a pessoa não vê o item. */
const ITEM_DA_INCLUSAO: Record<ModuloDoPedido, (l: LinhaDaMensagemDeInclusao) => ItemDaInclusao | null> = {
  tarefas: l => comTitulo(l.tarefa),
  demandas: l => comTitulo(l.demanda),
  anotacoes: l => comTitulo(l.anotacao),
  // O processo sem título é chamado pelo número (sem os dois, pelo código).
  processos: ({ processo: p }) => p && { id: p.id, codigo: p.codigo, nome: p.titulo || p.numero, tipo_do_processo: p.tipo },
  compromissos: ({ compromisso: c }) => c && { id: c.id, codigo: c.codigo, nome: nomeDoCompromisso(c), tipo_do_processo: null },
  contratos: ({ contrato: k }) => k && { id: k.id, codigo: k.codigo, nome: k.servico, tipo_do_processo: null }
};
const mensagemDeInclusao = (l: LinhaDaMensagemDeInclusao): Mensagem => ({
  id: l.id, tipo: 'inclusao', criado_em: l.criado_em, lido_em: l.lido_em, comentario: null, prazo: null, pedido: null,
  inclusao: { modulo: l.modulo, entrou_como: l.entrou_como, incluido_por: l.incluido_por, item: l.ainda_faz_parte ? ITEM_DA_INCLUSAO[l.modulo](l) : null,
    grupo: l.grupo?.nome ?? null }
});
/** A mensagem de quem entrou num grupo da equipe (#378), da tabela própria (a versão anterior do site não a lê). */
const CAMPOS_MENSAGEM_DE_GRUPO = 'id, criado_em, lido_em, incluido_por, grupo_id, grupo:grupos_da_equipe(nome)';
type LinhaDaMensagemDeGrupo = Pick<Mensagem, 'id' | 'criado_em' | 'lido_em'> & { incluido_por: string | null; grupo_id: string; grupo: { nome: string } | null };
const mensagemDeGrupo = (l: LinhaDaMensagemDeGrupo): Mensagem => ({
  id: l.id, tipo: 'grupo', criado_em: l.criado_em, lido_em: l.lido_em, comentario: null, prazo: null, pedido: null, inclusao: null,
  grupo: l.grupo && { grupo_id: l.grupo_id, nome: l.grupo.nome, incluido_por: l.incluido_por }
});
/**
 * O aviso da demanda que nasceu de um compromisso que se repete (#307), da tabela própria (a versão anterior do site não a lê). A demanda
 * vem pelas regras de leitura dela: quem não a vê mais recebe null.
 */
const CAMPOS_MENSAGEM_DE_COMPROMISSO = 'id, criado_em, lido_em, aviso, compromisso_id, data_antes, data_nova, demanda:demandas(id, codigo, titulo)';
type LinhaDaMensagemDeCompromisso = Pick<Mensagem, 'id' | 'criado_em' | 'lido_em'> & DemandaDoCompromissoDaMensagem;
const mensagemDeCompromisso = ({ id, criado_em, lido_em, ...aviso }: LinhaDaMensagemDeCompromisso): Mensagem => ({
  id, tipo: 'demandaDoCompromisso', criado_em, lido_em, comentario: null, prazo: null, pedido: null, inclusao: null, demandaDoCompromisso: aviso
});
/**
 * O aviso da tarefa ao solicitante e a quem executa (#415), da tabela própria (a versão anterior do site não a lê). A tarefa e o
 * comentário da devolução vêm pelas regras de leitura deles: quem não vê mais a tarefa recebe null.
 */
const CAMPOS_MENSAGEM_DA_TAREFA = 'id, criado_em, lido_em, aviso, feito_por, tarefa:tarefas(id, codigo, titulo), comentario:comentarios(id, texto)';
type LinhaDaMensagemDaTarefa = Pick<Mensagem, 'id' | 'criado_em' | 'lido_em'> & AvisoDaTarefaDaMensagem;
const mensagemDaTarefa = ({ id, criado_em, lido_em, aviso, feito_por, tarefa, comentario }: LinhaDaMensagemDaTarefa): Mensagem => ({
  id, tipo: 'tarefa', criado_em, lido_em, comentario: null, prazo: null, pedido: null, inclusao: null,
  avisoDaTarefa: { aviso, feito_por, tarefa, comentario: tarefa && comentario }
});
/**
 * As tabelas da caixa: a de sempre, a dos pedidos para participar, a dos avisos de inclusão, a das mensagens de grupo (#378) e a dos
 * avisos das demandas que nascem dos compromissos (#307) e a dos avisos da tarefa (#415). Marcar como lida vale em todas (o id só existe numa).
 */
const CAIXAS = ['mensagens', 'mensagens_de_participacao', 'mensagens_de_inclusao', 'mensagens_de_grupo', 'mensagens_de_compromisso', 'mensagens_da_tarefa'] as const;

/** A coluna da tabela comentarios que diz de qual cartão é o comentário, em cada módulo. */
const CARTAO_DO_COMENTARIO: Record<ModuloComentado, string> = { pessoas: 'pessoa_id', contratos: 'contrato_id', demandas: 'demanda_id', tarefas: 'tarefa_id', compromissos: 'compromisso_id', anotacoes: 'anotacao_id', processos: 'processo_id' };

/** Quem vê o cartão sem estar nele não altera: nenhuma linha muda, e o quadro precisa voltar o cartão. */
const conferirQueMudou = (linha: unknown) => { if (!linha) throw new Error('Você não tem permissão para fazer isso.'); };
/** As pastas são de todo o escritório: se nenhuma linha mudou, a pasta já não existe (um colega a apagou). */
const conferirQueAPastaExiste = (linha: unknown) => { if (!linha) throw new Error(PASTA_APAGADA); };

// ---------- contratos ----------
const PESSOA_RESUMIDA = 'id, codigo, nome, tipo, arquivado_em';
const CAMPOS_CONTRATO_LISTA = 've_financeiro, id, codigo, codigo_antigo, servico, categoria, valor, responsavel_id, negociacao_inicio, etapa_id, etapa_ordem, arquivado_em, '
  + 'criado_por, criado_em, atualizado_em, cliente_nome, grupos';
const CAMPOS_CONTRATO = 'id, codigo, numero, sigla, ano, codigo_antigo, cliente_id, cliente_nome, responsavel_id, objetos, servico, categoria, valor, entrada, parcelas, '
  + 'descontos, negociacao_inicio, assinado_em, primeiro_pagamento, percentual_escritorio, indicador_id, indicador_percentual, '
  + 'documento_url, conta_destino_id, observacoes, etapa_id, etapa_ordem, arquivado_em, arquivado_por, criado_por, criado_em, atualizado_por, atualizado_em, grupos, '
  + `indicador:pessoas!contratos_indicador_id_fkey(${PESSOA_RESUMIDA}), clientela:contrato_clientes(ordem, pessoa:pessoas(${PESSOA_RESUMIDA})), `
  + `participacoes:contrato_participantes(percentual, ordem, pessoa:pessoas(${PESSOA_RESUMIDA}))`;
/** Os mesmos campos, lidos da view: ela já traz os clientes e os participantes prontos. O indicador não vem: quem não é parte não o vê. */
const CAMPOS_CONTRATO_DA_EQUIPE = 've_financeiro, id, codigo, numero, sigla, ano, codigo_antigo, cliente_id, cliente_nome, responsavel_id, objetos, servico, categoria, valor, entrada, parcelas, '
  + 'descontos, negociacao_inicio, assinado_em, primeiro_pagamento, percentual_escritorio, indicador_id, indicador_percentual, documento_url, conta_destino_id, observacoes, etapa_id, etapa_ordem, '
  + 'arquivado_em, arquivado_por, criado_por, criado_em, atualizado_por, atualizado_em, clientela, participacoes, grupos';
/** Clientes e participantes do contrato na ordem do cadastro (o banco os copia das listas gravadas no contrato). */
type ContratoLido = Omit<Contrato, 'clientes' | 'participantes'> & {
  clientela: { ordem: number; pessoa: PessoaResumida }[]; participacoes: (Participacao & { ordem: number })[];
};
const comParticipantes = ({ clientela, participacoes, ...k }: ContratoLido): Contrato => ({ ...k,
  clientes: clientela.toSorted((a, b) => a.ordem - b.ordem).map(c => c.pessoa),
  participantes: participacoes.toSorted((a, b) => a.ordem - b.ordem).map(({ pessoa, percentual }) => ({ pessoa, percentual })) });
// Ordem dos contratos ("nome" é o do cliente, copiado no contrato pelo banco). O id no fim desempata a paginação.
const ORDENS_CONTRATO: Record<Ordem, (q: Livre) => Livre> = {
  manual: q => q.order('etapa_ordem', { ascending: true, nullsFirst: false }).order('numero', { ascending: false }),
  nome: q => q.order('cliente_nome').order('numero', { ascending: false }),
  nome_desc: q => q.order('cliente_nome', { ascending: false }).order('numero', { ascending: false }),
  novos: q => q.order('criado_em', { ascending: false }),
  antigos: q => q.order('criado_em', { ascending: true }),
  recentes: q => q.order('atualizado_em', { ascending: false })
};
const ordenarContratos = (q: Livre, ordem: Ordem) => ORDENS_CONTRATO[ordem](q).order('id');
function filtrarContratos(q: Livre, f: FiltroContratos = {}) {
  q = porEtiqueta(q, f);
  if (f.paraLigar) q = q.eq('ve_financeiro', true);
  q = f.situacao === 'arquivados' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  if (f.responsavel) q = q.eq('responsavel_id', f.responsavel);
  if (f.categoria) q = q.eq('categoria', f.categoria);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}

// ---------- demandas ----------
const CAMPOS_DEMANDA_LISTA = 'id, codigo, titulo, prazo, prazo_hora, data_inicio, responsavel_id, colaboradores, grupos, continua, cliente_nome, contrato_codigo, etapa_id, etapa_ordem, '
  + 'arquivado_em, criado_por, criado_em, atualizado_em';
/** Quem está no contrato (#326), para saber no cartão quem pode ser mencionado. A lista gravada traz as pessoas com o %. */
const EQUIPE_DO_CONTRATO = 'id, criado_por, responsavel_id, participantes';
type EquipeLida<K extends EquipeDoContrato> = Omit<K, 'participantes'> & { participantes: Pick<ParticipanteGravado, 'pessoa_id'>[] };
const comAEquipe = <K extends EquipeDoContrato>(k: EquipeLida<K> | null): K | null =>
  k && { ...k, participantes: k.participantes.map(p => p.pessoa_id) } as K;
// O contrato vem pela regra de leitura dos contratos: quem não pode abri-lo recebe null (e fica só o número).
const CAMPOS_DEMANDA = 'id, codigo, titulo, descricao, prazo, prazo_hora, lembrete, data_inicio, responsavel_id, colaboradores, grupos, continua, continua_grupo_id, cliente_nome, contrato_id, contrato_codigo, objeto, '
  + 'etapa_id, etapa_ordem, arquivado_em, arquivado_por, criado_por, criado_em, atualizado_por, atualizado_em, '
  + `clientela:demanda_clientes(ordem, pessoa:pessoas(${PESSOA_RESUMIDA})), contrato:contratos(codigo, servico, ${EQUIPE_DO_CONTRATO})`;
type DemandaLida = Omit<Demanda, 'clientes' | 'contrato'> & { clientela: { ordem: number; pessoa: PessoaResumida }[]; contrato: EquipeLida<ContratoDoCartao> | null };
const comClientes = ({ clientela, contrato, ...d }: DemandaLida): Demanda =>
  ({ ...d, contrato: comAEquipe(contrato), clientes: clientela.toSorted((a, b) => a.ordem - b.ordem).map(c => c.pessoa) });
// Ordem das demandas e das tarefas ("nome" é o título). O id no fim desempata a paginação. Pelo prazo (#291): os sem prazo
// ficam no fim nos dois sentidos; no mesmo dia, o sem hora vem antes (regras/ordemPorPrazo.ts, que o banco fictício usa).
const ORDENS_PELO_TITULO: Record<OrdemComPrazo, (q: Livre) => Livre> = {
  manual: q => q.order('etapa_ordem', { ascending: true, nullsFirst: false }).order('criado_em', { ascending: false }),
  nome: q => q.order('titulo'),
  nome_desc: q => q.order('titulo', { ascending: false }),
  novos: q => q.order('criado_em', { ascending: false }),
  antigos: q => q.order('criado_em', { ascending: true }),
  recentes: q => q.order('atualizado_em', { ascending: false }),
  prazo: q => q.order('prazo', { ascending: true, nullsFirst: false }).order('prazo_hora', { ascending: true, nullsFirst: true }),
  prazo_desc: q => q.order('prazo', { ascending: false, nullsFirst: false }).order('prazo_hora', { ascending: false, nullsFirst: false }),
  // Pela data de início (#357): no mesmo dia, pelo momento da criação (regras/dataDeInicio.ts, que o banco fictício usa).
  inicio: q => q.order('data_inicio', { ascending: true }).order('criado_em', { ascending: true }),
  inicio_desc: q => q.order('data_inicio', { ascending: false }).order('criado_em', { ascending: false })
};
const ordenarPeloTitulo = (q: Livre, ordem: OrdemComPrazo) => ORDENS_PELO_TITULO[ordem](q).order('id');
/**
 * A data de início vazia vai ao banco como null (#357): ele a recusa pela regra "not null" (23502, que erros.ts traduz), como o banco
 * fictício. Mandada como '', o banco daria um erro de formato de data, que não diz qual campo.
 */
const inicioVazioComoNulo = <D extends { data_inicio?: string }>(dados: D) => dados.data_inicio === '' ? { ...dados, data_inicio: null } : dados;
/** Só os cartões que começam entre os limites do filtro "Início" (#357). */
function porInicio(q: Livre, f: Pick<FiltroTarefas, 'inicioDesde' | 'inicioAte'>) {
  if (f.inicioDesde) q = q.gte('data_inicio', f.inicioDesde);
  if (f.inicioAte) q = q.lte('data_inicio', f.inicioAte);
  return q;
}
/** Os grupos da equipe de quem está logado (como privado.meus_grupos), pelo contexto. */
const osMeusGrupos = () => meusGrupos(ctx?.grupos, uid() ?? '');
/**
 * O filtro "Grupo da equipe" (#378): os cartões que têm algum dos grupos pedidos e a demanda contínua de cada um; a Geral, a
 * contínua Geral (#416, como entraNoPedido). "Dos meus grupos" sem estar em nenhum: nenhum cartão. As colunas do quadro continuam as mesmas.
 */
function porGrupo(q: Livre, f: Pick<FiltroDemandas, 'grupo'>) {
  const pedido = pedidoDoFiltroDeGrupo(f.grupo, osMeusGrupos());
  if (!pedido) return q;
  const ids = pedido.grupos.join(',');
  const condicoes = [...(ids ? [`grupos.ov.{${ids}}`, `continua_grupo_id.in.(${ids})`] : []), ...(pedido.geral ? ['and(continua.is.true,continua_grupo_id.is.null)'] : [])];
  return condicoes.length ? q.or(condicoes.join(',')) : q.in('id', []);
}
function filtrarDemandas(q: Livre, f: FiltroDemandas = {}) {
  q = porGrupo(porInicio(porEtiqueta(q, f), f), f);
  if (f.paraLigar && ctx && !ctx.ehAdmin) q = q.or(`responsavel_id.eq.${uid()},criado_por.eq.${uid()},colaboradores.cs.{${uid()}}`);
  q = f.situacao === 'arquivadas' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  if (f.pessoa) q = q.or(`responsavel_id.eq.${f.pessoa},colaboradores.cs.{${f.pessoa}}`);
  if (f.contrato === 'sem') q = q.is('contrato_id', null);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}
// ---------- compromissos ----------
/** Quem só lê a Agenda geral não muda: o banco devolve zero linhas, sem erro. Sem isto, a tela diria que mudou. */
const NAO_MUDOU = 'Você não tem permissão para fazer isso.';
const CAMPOS_COMPROMISSO_LISTA = 'id, codigo, tipo, titulo, data, hora, hora_fim, modalidade, local, geral, responsavel_id, participantes, grupos, pessoa_nome, processo_id, processo_codigo, processo_numero, sala_id, repeticao_id, '
  + 'etapa_id, etapa_ordem, arquivado_em, criado_por, criado_em, atualizado_em';
// O processo vem pelas regras de leitura dele: quem não pode abri-lo recebe null (e fica só o código e o número).
const CAMPOS_COMPROMISSO = 'id, codigo, tipo, titulo, data, hora, hora_fim, modalidade, local, resultado, observacoes, geral, responsavel_id, participantes, grupos, pessoa_nome, processo_id, processo_codigo, processo_numero, sala_id, '
  + 'etapa_id, etapa_ordem, arquivado_em, arquivado_por, criado_por, criado_em, atualizado_por, atualizado_em, '
  // A série do compromisso que se repete (#307; supabase/migrations/20261122232804_compromissos_que_se_repetem.sql).
  + 'repeticao_id, repeticao_data, repeticao:compromisso_repeticoes(id, frequencia, intervalo, inicio, ate, vezes, demanda_dias_antes), '
  // A demanda que nasceu desta data (#307, parte B; supabase/migrations/20261123000750_demandas_dos_compromissos.sql).
  + 'demanda_gerada_id, '
  // "Criar link do Google Meet" (#437; supabase/migrations/20261125143159_reunioes_google.sql).
  + 'reuniao_google, '
  + `ligadas:compromisso_pessoas(ordem, pessoa:pessoas(${PESSOA_RESUMIDA})), processo:processos(id, codigo, tipo, numero, titulo, cliente_nome, criado_por, responsavel_id, colaboradores, grupos)`;
const CAMPOS_SALA = 'id, nome, capacidade, ativa, criado_em';
const CAMPOS_FUNCAO_NA_TAREFA = 'id, nome, executa, ordem';
const CAMPOS_COMPROMISSO_LIGADO = 'id, codigo, tipo, titulo, data, hora, hora_fim, pessoa_nome, processo_numero, etapa_id, arquivado_em, atualizado_em, pessoas, responsavel_id, participantes';
type CompromissoLido = Omit<Compromisso, 'pessoas'> & { ligadas: { ordem: number; pessoa: PessoaResumida }[] };
const compromissoComPessoas = ({ ligadas, ...c }: CompromissoLido): Compromisso => ({ ...c, pessoas: ligadas.toSorted((a, b) => a.ordem - b.ordem).map(l => l.pessoa) });
// Na ordem "nome", vale o nome do cartão ou, sem ele, as pessoas (a coluna nome_ordem). O id no fim desempata a paginação.
const ORDENS_COMPROMISSO: Record<OrdemCompromisso, (q: Livre) => Livre> = {
  data: q => q.order('data').order('hora', { nullsFirst: true }),
  data_desc: q => q.order('data', { ascending: false }).order('hora', { ascending: false, nullsFirst: false }),
  manual: q => q.order('etapa_ordem', { ascending: true, nullsFirst: false }).order('criado_em', { ascending: false }),
  nome: q => q.order('nome_ordem'),
  nome_desc: q => q.order('nome_ordem', { ascending: false }),
  novos: q => q.order('criado_em', { ascending: false }),
  antigos: q => q.order('criado_em', { ascending: true }),
  recentes: q => q.order('atualizado_em', { ascending: false })
};
const ordenarCompromissos = (q: Livre, ordem: OrdemCompromisso) => ORDENS_COMPROMISSO[ordem](q).order('id');
function filtrarCompromissos(q: Livre, f: FiltroCompromissos) {
  q = porEtiqueta(q, f);
  q = f.situacao === 'arquivados' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  if (f.pessoa) q = q.or(`responsavel_id.eq.${f.pessoa},participantes.cs.{${f.pessoa}}`);
  if (f.tipo) q = q.eq('tipo', f.tipo);
  if (f.sala) q = q.eq('sala_id', f.sala);
  // O quadro e a tabela (#307): de cada série, só a próxima em aberto (a coluna calculada public.no_quadro; o arquivado vem sempre).
  if (f.soAProxima) q = q.eq('no_quadro', true);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}

// ---------- anotações (supabase/migrations/20261117143714_anotacoes.sql) ----------
const CAMPOS_ANOTACAO_LISTA = 'id, codigo, titulo, responsavel_id, participantes, grupos, ligada_a, pasta_id, criado_por, criado_em, atualizado_em, arquivado_em';
const CAMPOS_ANOTACAO = 'id, codigo, titulo, texto, responsavel_id, participantes, grupos, ligada_a, pasta_id, arquivado_em, arquivado_por, criado_por, criado_em, atualizado_por, atualizado_em';
const CAMPOS_PASTA = 'id, nome, pasta_mae_id, criada_por, criada_em';
const CAMPOS_ANOTACAO_LIGADA = 'id, codigo, titulo, criado_por, criado_em, atualizado_em, arquivado_em';
/** As mesmas, com o texto: só para a seção "Anotações" aberta, na coluna do cartão (#360). */
const CAMPOS_ANOTACAO_LIGADA_COM_TEXTO = `${CAMPOS_ANOTACAO_LIGADA}, texto`;
/**
 * Para cada módulo: a coluna do item em anotacao_ligacoes, e de onde ler o item com os campos do nome (regras/anotacao.ts). As
 * leituras passam pelas regras de cada tabela: o que quem lê não pode abrir não vem. O contrato vem pela view, que diz quem o alcança.
 */
const LIGACAO_DA_ANOTACAO: Record<ModuloDaAnotacao, { coluna: string; tabela: string; campos: string }> = {
  pessoas: { coluna: 'pessoa_id', tabela: 'pessoas', campos: 'id, codigo, nome, arquivado_em' },
  processos: { coluna: 'processo_id', tabela: 'processos', campos: 'id, codigo, tipo, numero, titulo, cliente_nome, arquivado_em' },
  contratos: { coluna: 'contrato_id', tabela: 'contratos_da_equipe', campos: 'id, codigo, servico, arquivado_em' },
  demandas: { coluna: 'demanda_id', tabela: 'demandas', campos: 'id, codigo, titulo, arquivado_em' },
  tarefas: { coluna: 'tarefa_id', tabela: 'tarefas', campos: 'id, codigo, titulo, arquivado_em' },
  compromissos: { coluna: 'compromisso_id', tabela: 'compromissos', campos: 'id, codigo, tipo, titulo, data, arquivado_em' }
};
const MODULOS_LIGADOS = Object.keys(LIGACAO_DA_ANOTACAO) as ModuloDaAnotacao[];
/**
 * As anotações ligadas ao item que quem lê vê (a regra de leitura delas), filtradas pela ligação ao item (com outro nome, como nas
 * etiquetas), com os campos pedidos: sem o texto, para o número do cartão; com ele, só para a seção "Anotações" aberta (#360).
 */
async function anotacoesLigadasAoItem<T>(campos: string, modulo: ModuloDaAnotacao, itemId: string): Promise<T[]> {
  const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
  const { data } = await rodar(sb.from('anotacoes').select(`${campos}, filtro:anotacao_ligacoes!inner(id)`).eq(`filtro.${coluna}`, itemId)
    .order('atualizado_em', { ascending: false }).order('id').limit(ANOTACOES_LIGADAS));
  return (data as (T & { filtro: unknown })[]).map(({ filtro: _filtro, ...a }) => a as T);
}
// Ordem das anotações ("nome" é o título). Não há quadro: a ordem manual é a das atualizadas por último. O id no fim desempata a paginação.
const ORDENS_ANOTACAO: Record<Ordem, (q: Livre) => Livre> = {
  manual: q => q.order('atualizado_em', { ascending: false }),
  nome: q => q.order('titulo'),
  nome_desc: q => q.order('titulo', { ascending: false }),
  novos: q => q.order('criado_em', { ascending: false }),
  antigos: q => q.order('criado_em', { ascending: true }),
  recentes: q => q.order('atualizado_em', { ascending: false })
};
const ordenarAnotacoes = (q: Livre, ordem: Ordem) => ORDENS_ANOTACAO[ordem](q).order('id');
function filtrarAnotacoes(q: Livre, f: FiltroAnotacoes) {
  q = porEtiqueta(q, f);
  if (f.pastas) q = q.in('pasta_id', f.pastas);
  q = f.situacao === 'arquivadas' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  // "Ligada a" usa a lista dos módulos ligados, que o banco mantém na anotação; 'nenhum' é a lista vazia.
  if (f.ligadaA) q = f.ligadaA === 'nenhum' ? q.eq('ligada_a', '{}') : q.contains('ligada_a', [f.ligadaA]);
  if (f.autor) q = q.eq('criado_por', f.autor);
  if (f.desde) q = q.gte('criado_em', f.desde);
  // Um número com pontuação (CNJ, CPF) vira só os dígitos, mas o texto da anotação o guarda como foi escrito: busca as duas formas.
  // A forma escrita só tem dígitos, espaços e a pontuação dos números, e vai entre aspas para os pontos e parênteses não confundirem o filtro.
  const t = termoBusca(f.termo), escrito = String(f.termo || '').trim();
  if (t && escrito !== t && NUMERO_ESCRITO.test(escrito)) q = q.or(`busca.ilike."%${t}%",busca.ilike."%${escrito}%"`);
  else if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}
/** Os itens que cada módulo oferece para ligar: a listagem do módulo (só os ativos que quem lê vê), pela busca. */
const PARA_LIGAR: Record<ModuloDaAnotacao, (termo: string) => Promise<ItemDaAnotacao[]>> = {
  pessoas: async termo => (await SD.pessoasListar({ termo, porPagina: ITENS_PARA_LIGAR })).linhas.map(x => itemDaAnotacao('pessoas', x)),
  // Não usa processosParaLigar: ela só oferece os processos em que a pessoa está, porque o compromisso exige isso. A anotação só
  // exige ver o processo, e a regra de leitura do banco já diz quais (com a chave da equipe, todos).
  processos: async termo => {
    let q = sb.from('processos').select('id, codigo, tipo, numero, titulo, cliente_nome').is('arquivado_em', null);
    const t = termoBusca(termo);
    if (t) q = q.ilike('busca', `%${t}%`);
    const { data } = await rodar(q.order('criado_em', { ascending: false }).limit(ITENS_PARA_LIGAR));
    return (data as Livre[]).map(x => itemDaAnotacao('processos', { ...x, arquivado_em: null }));
  },
  contratos: async termo => (await SD.contratosListar({ termo, porPagina: ITENS_PARA_LIGAR })).linhas.map(x => itemDaAnotacao('contratos', x)),
  demandas: async termo => (await SD.demandasListar({ termo, porPagina: ITENS_PARA_LIGAR })).linhas.map(x => itemDaAnotacao('demandas', x)),
  tarefas: async termo => (await SD.tarefasListar({ termo, porPagina: ITENS_PARA_LIGAR })).linhas.map(x => itemDaAnotacao('tarefas', x)),
  compromissos: async termo => (await SD.compromissosListar({ termo, porPagina: ITENS_PARA_LIGAR })).linhas.map(x => itemDaAnotacao('compromissos', x))
};

// ---------- ligar a um cartão um item que já existe (#341, etapa 2) ----------
/** As colunas que as buscas para ligar conferem em cada tabela: a lista de pessoas e as ligações de um só. */
interface ColunasParaLigar { pessoas?: string; sem?: Partial<Record<LigacaoDeUmSo, string>> }
/** O que as buscas para ligar têm em comum: só os ativos, pela busca, fora os já ligados e os que já têm a pessoa, os mais novos primeiro. */
function paraLigar(q: Livre, f: FiltroParaLigar<LigacaoDeUmSo>, colunas: ColunasParaLigar = {}) {
  q = q.is('arquivado_em', null);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  const sem = f.sem && colunas.sem?.[f.sem];
  if (sem) q = q.is(sem, null);
  if (f.semAPessoa && colunas.pessoas) q = q.not(colunas.pessoas, 'cs', `{${f.semAPessoa}}`);
  if (f.fora?.length) q = q.not('id', 'in', `(${f.fora.join(',')})`);
  return q.order('criado_em', { ascending: false }).order('id').limit(ITENS_PARA_LIGAR);
}
/**
 * Quem não é administrador, fora da fase de adaptação, só liga o que altera por estar nele: quem criou, o responsável e a equipe
 * do item (`equipe`: a coluna dela). Como as regras de alterar do banco (vejo_demanda, vejo_tarefa, vejo_processo...).
 */
const soOsMeus = (q: Livre, equipe: string) => {
  if (!ctx || ctx.ehAdmin || equipeEditaTudo(ctx.escritorio)) return q;
  // Quem está num grupo da equipe posto no item também o altera (#378).
  const grupos = osMeusGrupos();
  return q.or(`criado_por.eq.${uid()},responsavel_id.eq.${uid()},${equipe}.cs.{${uid()}}${grupos.length ? `,grupos.ov.{${grupos.join(',')}}` : ''}`);
};
/** Junta as leituras de uma busca para ligar feita em partes, sem repetir, na mesma ordem e no mesmo limite (e sem a data). */
function juntarOsAchados(...listas: { id: string; criado_em: string }[][]): Livre[] {
  const unicos = [...new Map(listas.flat().map(x => [x.id, x])).values()];
  return unicos.sort((a, b) => b.criado_em.localeCompare(a.criado_em) || a.id.localeCompare(b.id)).slice(0, ITENS_PARA_LIGAR)
    .map(({ criado_em: _criado, ...x }) => x);
}

// ---------- andamentos e prazos do processo ----------
const CAMPOS_ANDAMENTO = 'id, processo_id, tipo, categoria, data, hora, local, texto, tratada_em, tarefa_id, criado_por, criado_em, atualizado_em, tarefa:tarefas(id, codigo)';
const CAMPOS_PRAZO = 'id, processo_id, descricao, final, intimacao, dias, contagem, disponibilizacao, sem_recesso, andamento_id, tarefa_id, concluido_em, '
  + 'criado_por, criado_em, atualizado_em, tarefa:tarefas(id, codigo)';
/** O banco devolve a hora com os segundos ("14:30:00"); a tela e o formulário usam hh:mm. */
const andamentoLido = (a: AndamentoDeProcesso): AndamentoDeProcesso => ({ ...a, hora: a.hora?.slice(0, 5) ?? null });
/** Nenhuma linha mudou: o processo foi arquivado, ou o item já não existe. */
const SEM_MUDANCA = 'Não foi possível: o processo pode ter sido arquivado, ou isto já foi excluído. Abra o cartão de novo.';
const primeira = <T,>(linha: T | null): T => { if (!linha) throw new Error(SEM_MUDANCA); return linha; };

// ---------- caixa ----------
const CAMPOS_DA_CONTA = 'id, nome, tem_das, saldo_inicial, saldo_inicial_em, arquivada_em';
const CAMPOS_DO_LANCAMENTO = 'id, conta_id, data, tipo, categoria, valor, descricao, par_id, origem, planilha, corrige_recebimento, criado_por, criado_em, atualizado_em';
const CAMPOS_DA_PARCELA = 'id, contrato_id, numero, vencimento, valor, recebimento_id, recebida_em, recebido';
const CAMPOS_DA_PARCELA_DO_ESCRITORIO = CAMPOS_DA_PARCELA + ', contrato:contratos!inner(codigo, cliente_nome, responsavel_id, arquivado_em, parcelas)';
const CAMPOS_DO_RECEBIMENTO = 'id, parcela_id, contrato_id, conta_id, data, valor, taxa_maquina, aliquota_das, parte_na_conta, responsavel_socio, na_conta, ficou_com_advogado, das, liquido, escritorio, responsavel_recebe, responsavel_fica, escritorio_final, contribuicao_socio, terceiros, socio_indicador, categoria, forma_pagamento, banco_recebido, banco_envio';
const CAMPOS_DO_REPASSE = 'id, recebimento_id, tipo, nome, descricao, valor, conta_sugerida, conta_paga, pago_em, criado_em';
const CAMPOS_DO_SOCIO = 'id, pessoa_id, desde, ate, pessoa:pessoas(nome)';
type LinhaDaParcela = Parcela & { contrato: { codigo: string; cliente_nome: string; responsavel_id: string | null; arquivado_em: string | null; parcelas: number | null } };
const parcelaDoEscritorio = ({ contrato, ...p }: LinhaDaParcela): ParcelaDoEscritorio => ({ ...p, contrato_codigo: contrato.codigo, cliente_nome: contrato.cliente_nome, responsavel_id: contrato.responsavel_id, total_parcelas: contrato.parcelas });
/** O contrato arquivado sai das listas, mas o que já foi recebido continua contando. */
const naLista = (p: LinhaDaParcela) => !!p.recebida_em || !p.contrato.arquivado_em;
type LinhaDoSocio = Omit<Socio, 'nome'> & { pessoa: { nome: string } | null };
const socioLido = ({ pessoa, ...s }: LinhaDoSocio): Socio => ({ ...s, nome: pessoa?.nome ?? 'Pessoa excluída' });
/** Nenhuma linha mudou: a pessoa não é mais administradora, ou o item não existe mais. */
const naoEsta = (linha: unknown) => { if (!linha) throw new Error('Não foi possível: atualize a página e confira.'); };

// ---------- processos ----------
const CAMPOS_PROCESSO_LISTA = 'id, codigo, tipo, numero, titulo, responsavel_id, colaboradores, grupos, cliente_nome, orgao, sistema, papeis_clientes, papeis_escritos, comarca, vara, etapa_id, etapa_ordem, '
  + 'arquivado_em, criado_por, criado_em, atualizado_em';
const CAMPOS_PROCESSO = 'id, codigo, tipo, numero, titulo, responsavel_id, colaboradores, grupos, cliente_nome, orgao, sistema, polo, papeis_clientes, papeis_escritos, area, meio, natureza, gratuidade, comarca, vara, '
  + 'classe, assunto, juiz, distribuicao, valor_causa, instancia, segredo, advogado_contrario, observacoes, campos, etapa_id, etapa_ordem, arquivado_em, arquivado_por, '
  // Propriedade intelectual (#317).
  + 'protecao, deposito, concessao, publicacao, criacao, apresentacao_marca, natureza_marca, classes_nice, especificacao, variacoes, linguagem, '
  // A publicação do deferimento da marca (#418).
  + 'deferimento, '
  + `origem_id, ligacao, criado_por, criado_em, atualizado_por, atualizado_em, clientela:processo_clientes(ordem, pessoa:pessoas(${PESSOA_RESUMIDA}))`;
/** As pessoas com papel no processo (#316). */
const CAMPOS_PARTE = `id, processo_id, papel, pessoa:pessoas(${PESSOA_RESUMIDA})`;
/** O processo ligado a outro (#316), com o que diz como ele se liga. */
const CAMPOS_PROCESSO_RELACIONADO = 'id, codigo, tipo, numero, titulo, cliente_nome, etapa_id, arquivado_em, criado_em, origem_id, ligacao';
type ProcessoLido = Omit<Processo, 'clientes'> & { clientela: { ordem: number; pessoa: PessoaResumida }[] };
const processoComClientes = ({ clientela, ...p }: ProcessoLido): Processo => ({ ...p, clientes: clientela.toSorted((a, b) => a.ordem - b.ordem).map(c => c.pessoa) });
// Na ordem "nome", vale o nome do cartão ou, sem ele, os clientes (a coluna nome_ordem). O id no fim desempata a paginação.
const ORDENS_PROCESSO: Record<Ordem, (q: Livre) => Livre> = {
  manual: q => q.order('etapa_ordem', { ascending: true, nullsFirst: false }).order('criado_em', { ascending: false }),
  nome: q => q.order('nome_ordem'),
  nome_desc: q => q.order('nome_ordem', { ascending: false }),
  novos: q => q.order('criado_em', { ascending: false }),
  antigos: q => q.order('criado_em', { ascending: true }),
  recentes: q => q.order('atualizado_em', { ascending: false })
};
const ordenarProcessos = (q: Livre, ordem: Ordem) => ORDENS_PROCESSO[ordem](q).order('id');
/** A coluna vem do endereço: um valor que não é identificador (link cortado) não acha nada, em vez de dar erro no banco. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function filtrarProcessos(q: Livre, f: FiltroProcessos) {
  q = porEtiqueta(q, f).eq('tipo', f.tipo);
  q = f.situacao === 'arquivados' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  if (f.pessoa) q = q.or(`responsavel_id.eq.${f.pessoa},colaboradores.cs.{${f.pessoa}}`);
  if (f.orgao) q = q.eq('orgao', f.orgao);
  if (f.etapa) q = f.etapa === SEM_FASE ? q.is('etapa_id', null) : UUID.test(f.etapa) ? q.eq('etapa_id', f.etapa) : q.in('id', []);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}
const CAMPOS_DO_CAMPO = 'id, nome, tipo, aparece_em, opcoes, apagado_em';
/** Os valores diferentes de um campo, em ordem. */
const semRepetir = (linhas: Record<string, string | null>[], campo: string) => [...new Set(linhas.map(l => l[campo]).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

// ---------- tarefas ----------
// Quem está na demanda ligada vem pela regra de leitura das demandas (null para quem não pode vê-la): é quem altera a tarefa (#326).
const EQUIPE_DA_DEMANDA = 'criado_por, responsavel_id, colaboradores, grupos, continua';
const CAMPOS_TAREFA_LISTA = 'id, codigo, titulo, prazo, prazo_hora, data_inicio, responsavel_id, participantes, grupos, diligencia, pessoa_nome, demanda_codigo, contrato_codigo, '
  + `etapa_id, etapa_ordem, arquivado_em, criado_por, criado_em, atualizado_em, demanda_ids, equipe_da_demanda:demandas(${EQUIPE_DA_DEMANDA})`;
type EquipeDaDemanda = NonNullable<TarefaLista['equipe_da_demanda']>;
/**
 * As linhas da lista com quem está em cada uma das outras demandas ligadas (#283), além da principal (que vem na própria leitura): numa
 * leitura a mais, só quando alguma linha tem mais de uma, pelas regras de leitura (a demanda que quem lê não vê não vem).
 */
async function comAsOutrasDemandas(linhas: (Omit<TarefaLista, 'equipes_das_outras_demandas'> & { demanda_ids: string[] })[]): Promise<TarefaLista[]> {
  const outras = [...new Set(linhas.flatMap(t => t.demanda_ids.slice(1)))];
  const lotes = Array.from({ length: Math.ceil(outras.length / IDS_POR_LEITURA) }, (_, i) => outras.slice(i * IDS_POR_LEITURA, (i + 1) * IDS_POR_LEITURA));
  const lidas = (await Promise.all(lotes.map(ids => rodar(sb.from('demandas').select('id, ' + EQUIPE_DA_DEMANDA).in('id', ids)))))
    .flatMap(r => r.data as unknown as ({ id: string } & EquipeDaDemanda)[]);
  return linhas.map(({ demanda_ids, ...t }) => ({ ...t,
    equipes_das_outras_demandas: demanda_ids.slice(1).flatMap(id => lidas.filter(d => d.id === id).map(({ id: _id, ...equipe }) => equipe)) }));
}
// A demanda e o contrato vêm pelas regras de leitura deles: quem não pode abri-los recebe null (e fica só o código).
// A demanda da tarefa (a principal ou cada uma das ligadas, #283), com quem está no contrato dela.
const DEMANDA_DA_TAREFA = `id, codigo, titulo, etapa_id, criado_por, responsavel_id, colaboradores, grupos, continua, contrato_id, contrato:contratos(${EQUIPE_DO_CONTRATO})`;
const CONTRATO_DA_TAREFA = `codigo, servico, ${EQUIPE_DO_CONTRATO}`;
const CAMPOS_TAREFA = 'id, codigo, titulo, descricao, prazo, prazo_hora, lembrete, data_inicio, responsavel_id, participantes, grupos, diligencia, diligencia_motivo, solicitante_id, funcoes, precisa_aprovacao, pessoa_nome, demanda_id, demanda_codigo, '
  + 'contrato_id, contrato_codigo, demanda_ids, contrato_ids, processo_id, etapa_id, etapa_ordem, arquivado_em, arquivado_por, criado_por, criado_em, atualizado_por, atualizado_em, concluida_em, '
  + `ligadas:tarefa_pessoas(ordem, pessoa:pessoas(${PESSOA_RESUMIDA})), `
  + 'codigos_das_demandas:tarefa_demandas(demanda_id, codigo), codigos_dos_contratos:tarefa_contratos(contrato_id, codigo), '
  + `demanda:demandas(${DEMANDA_DA_TAREFA}), `
  + `contrato:contratos(${CONTRATO_DA_TAREFA}), processo:processos!tarefas_processo_id_fkey(id, codigo, tipo, numero, titulo, cliente_nome)`;
type DemandaDaTarefaLida = Omit<DemandaDaTarefa, 'contrato'> & { contrato: EquipeLida<EquipeDoContrato> | null };
type TarefaLida = Omit<Tarefa, 'pessoas' | 'demanda' | 'contrato' | 'demandas_ligadas' | 'contratos_ligados'> & {
  ligadas: { ordem: number; pessoa: PessoaResumida }[];
  codigos_das_demandas: { demanda_id: string; codigo: string }[];
  codigos_dos_contratos: { contrato_id: string; codigo: string }[];
  demanda: DemandaDaTarefaLida | null;
  contrato: EquipeLida<ContratoDoCartao> | null;
};
const demandaDaTarefaLida = (d: DemandaDaTarefaLida): DemandaDaTarefa => ({ ...d, contrato: comAEquipe(d.contrato) });
/**
 * Cada demanda (ou contrato) ligada, na ordem da lista: o código pela tabela de ligação (o principal, pela coluna, na tarefa gravada
 * sem ela) e o item, se quem lê pode abri-lo (`abertos`, lidos pelas regras de leitura).
 */
function ligadosNaOrdem<T extends { id: string }>(ids: string[], codigos: Record<string, string>, abertos: T[]): LigadoNaTarefa<T>[] {
  return ids.map(id => ({ id, codigo: codigos[id] ?? '', item: abertos.find(x => x.id === id) ?? null }));
}
/**
 * A tarefa como a tela usa. A demanda e o contrato principais vêm na própria leitura; os outros ligados (#283), só quando há mais de
 * um, numa leitura a mais de cada tabela (pelas regras de leitura: quem não pode abrir recebe só o código).
 */
async function tarefaCompleta({ ligadas, codigos_das_demandas, codigos_dos_contratos, demanda, contrato, ...t }: TarefaLida): Promise<Tarefa> {
  const demandaIds = demandasDaTarefa(t), contratoIds = contratosDaTarefa(t);
  const [demandas, contratos] = await Promise.all([
    demandaIds.length > 1
      ? rodar(sb.from('demandas').select(DEMANDA_DA_TAREFA).in('id', demandaIds)).then(r => (r.data as DemandaDaTarefaLida[]).map(demandaDaTarefaLida))
      : Promise.resolve(demanda ? [demandaDaTarefaLida(demanda)] : []),
    contratoIds.length > 1
      ? rodar(sb.from('contratos').select(CONTRATO_DA_TAREFA).in('id', contratoIds)).then(r => (r.data as EquipeLida<ContratoDoCartao>[]).map(k => comAEquipe(k)!))
      : Promise.resolve(contrato ? [comAEquipe(contrato)!] : [])
  ]);
  const codigosD = Object.fromEntries([...(t.demanda_id && t.demanda_codigo ? [[t.demanda_id, t.demanda_codigo]] : []), ...codigos_das_demandas.map(l => [l.demanda_id, l.codigo])]);
  const codigosK = Object.fromEntries([...(t.contrato_id && t.contrato_codigo ? [[t.contrato_id, t.contrato_codigo]] : []), ...codigos_dos_contratos.map(l => [l.contrato_id, l.codigo])]);
  return {
    ...t, pessoas: ligadas.toSorted((a, b) => a.ordem - b.ordem).map(l => l.pessoa),
    demanda: demanda && demandaDaTarefaLida(demanda), contrato: comAEquipe(contrato),
    demandas_ligadas: ligadosNaOrdem(demandaIds, codigosD, demandas), contratos_ligados: ligadosNaOrdem(contratoIds, codigosK, contratos)
  };
}
/**
 * De onde vêm as tarefas da lista e do quadro. Com o filtro "Grupo da equipe" (#378), de public.tarefas_do_filtro_de_grupo, que traz
 * também as tarefas das demandas do grupo (a tarefa vista pelo grupo da demanda não some com o filtro) e as da contínua dele (#416;
 * a Geral, as da contínua Geral), pelas regras de leitura das tarefas: quem vê a tarefa a vê pelo filtro mesmo sem ver a demanda.
 */
function deTarefas(campos: string, f: FiltroTarefas): Livre {
  const pedido = pedidoDoFiltroDeGrupo(f.grupo, osMeusGrupos());
  return pedido ? db.rpc('tarefas_do_filtro_de_grupo', { p_grupos: pedido.grupos, p_geral: pedido.geral }, { count: 'exact' }).select(campos)
    : sb.from('tarefas').select(campos, { count: 'exact' });
}
function filtrarTarefas(q: Livre, f: FiltroTarefas = {}) {
  q = porInicio(porEtiqueta(q, f), f);
  q = f.situacao === 'arquivadas' ? q.not('arquivado_em', 'is', null) : q.is('arquivado_em', null);
  if (f.pessoa) q = q.or(`responsavel_id.eq.${f.pessoa},participantes.cs.{${f.pessoa}}`);
  if (f.solicitante) q = q.eq('solicitante_id', f.solicitante);
  // A função (#313): pela lista "participante:função" que o banco mantém (participantes_com_funcao); sem função pedida, nenhuma tarefa.
  if (f.funcao) q = f.funcao.ids.length ? q.overlaps('participantes_com_funcao', f.funcao.ids.map(id => `${f.funcao!.de}:${id}`)) : q.in('id', []);
  const t = termoBusca(f.termo);
  if (t) q = q.ilike('busca', `%${t}%`);
  return q;
}
type TarefaParaLigar = Pick<Tarefa, 'id' | 'codigo' | 'titulo' | 'prazo' | 'prazo_hora' | 'etapa_id' | 'arquivado_em' | 'criado_em' | 'contrato_id' | 'responsavel_id' | 'participantes'>
  & { pessoas: string[] };
const CAMPOS_TAREFA_LIGADA = 'id, codigo, titulo, prazo, prazo_hora, etapa_id, arquivado_em, criado_em, contrato_id, responsavel_id, participantes, pessoas';
const tarefaLigada = (pessoaId: string, perfilId: string | null) => ({ pessoas, responsavel_id, participantes, ...t }: TarefaParaLigar): TarefaLigada =>
  ({ ...t, papeis: pessoaId ? papeisNaTarefa({ pessoas, responsavel_id, participantes }, pessoaId, perfilId) : [] });
// Na ordem do quadro (como as demandas do contrato).
const naOrdemDoQuadro = (q: Livre) => q.order('etapa_ordem', { ascending: true, nullsFirst: false }).order('criado_em').limit(TAREFAS_LIGADAS);

const CAMPOS_MODELO = 'id, nome, itens, arvore, criado_por, atualizado_em';
/** O modelo como o banco devolve: a árvore é nula no modelo de antes. */
type ModeloGuardado = Omit<ModeloDeLista, 'arvore'> & { arvore: NoDoModelo[] | null };
const modeloLido = (m: ModeloGuardado): ModeloDeLista => ({ ...m, arvore: arvoreDoModelo(m) });
const CAMPOS_ORGAO = 'id, sigla, nome, contagem_padrao, recesso, praxe, justica_federal';
const CAMPOS_DIA = 'id, data, motivo, tipo, orgao_id';
const CAMPOS_GRUPO = 'id, nome, ordem, comeca_fechado';
const CAMPOS_ETIQUETA = 'id, cor, texto, criado_por, sistema';
/** Nenhuma linha mudou: quem não é administrador só muda as etiquetas que criou; para o administrador, outro já tinha excluído. */
const conferirDonoDaEtiqueta = (linhas: unknown[]) => {
  if (!linhas.length && ctx && !ctx.ehAdmin) throw new Error('Só quem criou a etiqueta ou um administrador pode mudá-la.');
};
/** Nenhuma linha mudou: quem não é administrador não pode mudar; para o administrador, outro já tinha excluído o grupo. */
const conferirAdminNosGrupos = (linhas: unknown[]) => {
  if (!linhas.length && ctx && !ctx.ehAdmin) throw new Error('Só os administradores mudam os grupos de colunas.');
};
/** Nenhuma linha mudou: quem não é administrador não pode mudar; para o administrador, outro já tinha excluído (a tela só recarrega). */
const conferirAdminNoCalendario = (linhas: unknown[]) => {
  if (!linhas.length && ctx && !ctx.ehAdmin) throw new Error('Só os administradores mudam o calendário.');
};
const CAMPOS_TEMPO = 'id, perfil_id, inicio, segundos, ajuste, motivo, corrigido_em, motivo_da_correcao';
const CAMPOS_LISTA_CARTAO = 'id, nome, ordem', CAMPOS_ITEM_LISTA = 'id, texto, prazo, feito_em, feito_por, ordem, grupo_id, criado_em';
const CAMPOS_GRUPO_LISTA = 'id, nome, pai_id, ordem, criado_em';
// Com o nome da chave: de demanda_listas até os grupos há dois caminhos (direto, e pelos itens, que apontam para a lista e para
// o grupo), e o PostgREST recusa o embed sem a dica (PGRST201).
const SELECAO_DA_LISTA = `${CAMPOS_LISTA_CARTAO}, itens:demanda_lista_itens!demanda_lista_itens_lista_id_fkey(${CAMPOS_ITEM_LISTA}), `
  + `grupos:demanda_lista_grupos!demanda_lista_grupos_lista_id_fkey(${CAMPOS_GRUPO_LISTA})`;
/** A lista lida, com os itens na ordem (a árvore, com os grupos, é montada na tela: regras/gruposDaLista.ts). */
const listaLida = (l: ListaDoCartao): ListaDoCartao => ({ ...l, itens: l.itens.toSorted((a, b) => a.ordem - b.ordem) });
/** A posição depois de tudo o que o checklist tem (grupos e itens), no primeiro nível. */
async function ordemNoFimDoChecklist(listaId: string) {
  const [{ data: item }, { data: grupo }] = await Promise.all(['demanda_lista_itens', 'demanda_lista_grupos'].map(tabela =>
    rodar(sb.from(tabela).select('ordem').eq('lista_id', listaId).order('ordem', { ascending: false }).limit(1))));
  return Math.max(0, item[0]?.ordem ?? 0, grupo[0]?.ordem ?? 0) + 1;
}
const CAMPOS_PERFIL_PROFISSIONAL = 'perfil_id, nome_exibicao, cargo, oab, areas, bio_curta, biografia, formacao, idiomas, experiencia, associacoes, '
  + 'publicacoes, lattes, email_publico, telefone_publico, linkedin, redes, no_site, ordem_no_site, atualizado_em';
/** A coluna de demanda_listas que liga a lista ao cartão dela. */
const DONO_DA_LISTA: Record<CartaoComListas, 'demanda_id' | 'tarefa_id' | 'contrato_id'> = { demandas: 'demanda_id', tarefas: 'tarefa_id', contratos: 'contrato_id' };
type DemandaParaLigar = Pick<Demanda, 'id' | 'codigo' | 'titulo' | 'objeto' | 'prazo' | 'prazo_hora' | 'etapa_id' | 'arquivado_em' | 'criado_em' | 'responsavel_id' | 'colaboradores'>
  & { clientes: string[] };
const CAMPOS_DEMANDA_LIGADA = 'id, codigo, titulo, objeto, prazo, prazo_hora, etapa_id, arquivado_em, criado_em, responsavel_id, colaboradores, clientes';
/** A demanda relacionada como o cartão de outra a mostra (#310): o id e o número vêm da ligação. */
const CAMPOS_DEMANDA_RELACIONADA = 'titulo, prazo, prazo_hora, etapa_id, arquivado_em';
const ligada = (pessoaId: string, perfilId: string | null) => ({ clientes, responsavel_id, colaboradores, ...d }: DemandaParaLigar): DemandaLigada =>
  ({ ...d, papeis: papeisNaDemanda({ clientes, responsavel_id, colaboradores }, pessoaId, perfilId) });

export const SD: Dados = {
  // ---------- sessão ----------
  async sessao() { const { data } = await sb.auth.getSession(); return data.session; },
  async entrar(email, senha) { await rodar(sb.auth.signInWithPassword({ email: email.trim(), password: senha })); ctx = null; },
  // O código do convite vai nos dados do cadastro; o banco só cria a conta se ele bater com o do convite.
  async primeiroAcesso(email, senha, voltarPara, codigo) {
    const { data } = await rodar(sb.auth.signUp({ email: email.trim().toLowerCase(), password: senha, options: { emailRedirectTo: voltarPara, data: { convite: codigo } } }));
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('Este e-mail já tem conta. Use "Entrar" ou recupere a senha.');
    }
    return { entrou: !!data.session };
  },
  async recuperarSenha(email, voltarPara) { await rodar(sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: voltarPara })); },
  // Os e-mails trazem só um código de uso único (token_hash), não a chave de acesso: ele é trocado aqui pela sessão.
  async confirmarLink(codigo, tipo) {
    const { data } = await rodar(sb.auth.verifyOtp({ token_hash: codigo, type: tipo }));
    ctx = null;
    return { comSessao: !!data.session };
  },
  async contaEmail() {
    const { data } = await rodar(sb.auth.getUser());
    return { atual: data.user?.email ?? '', pendente: data.user?.new_email ?? null };
  },
  async trocarEmail(novo) {
    const { data } = await rodar(sb.auth.updateUser({ email: normalizarEmail(novo) }));
    // Pendente, nada do contexto muda. Esquecê-lo aqui faria falhar o que depende de quem está logado, até recarregar a página.
    if (!data.user?.new_email) ctx = null;
    return { atual: data.user?.email ?? '', pendente: data.user?.new_email ?? null };
  },
  async novaSenha(senha) { await rodar(sb.auth.updateUser({ password: senha })); },
  async sair() { ctx = null; await sb.auth.signOut(); },
  async sessaoEncerrada() { const { error } = await sb.auth.getUser(); return isAuthSessionMissingError(error); },
  aoMudarSessao(cb) {
    const { data } = sb.auth.onAuthStateChange(evento => cb(evento));
    return () => data.subscription.unsubscribe();
  },

  // ---------- verificação em duas etapas (aplicativo autenticador, TOTP) ----------
  async duasEtapasFatores() {
    const { data } = await rodar(sb.auth.mfa.listFactors());
    return (data.all || []).filter((f: Livre) => f.factor_type === 'totp')
      .map((f: Livre) => ({ id: f.id, ativo: f.status === 'verified', criado_em: f.created_at }));
  },
  async duasEtapasIniciar() {
    // Uma ativação começada e não confirmada impediria a nova: sai antes.
    const { data: l } = await rodar(sb.auth.mfa.listFactors());
    for (const f of (l.all || []).filter((x: Livre) => x.factor_type === 'totp' && x.status !== 'verified')) {
      await rodar(sb.auth.mfa.unenroll({ factorId: f.id }));
    }
    const { data } = await rodar(sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'SEMPER ' + new Date().toISOString().slice(0, 16) }));
    return { id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret };
  },
  async duasEtapasConfirmar(id, codigo) { await rodar(sb.auth.mfa.challengeAndVerify({ factorId: id, code: codigo })); ctx = null; },
  async duasEtapasDesativar(id) { await rodar(sb.auth.mfa.unenroll({ factorId: id })); ctx = null; },
  async duasEtapasPendente() {
    try {
      const { data } = await rodar(sb.auth.mfa.getAuthenticatorAssuranceLevel());
      return data.currentLevel === 'aal1' && data.nextLevel === 'aal2';
    } catch { return false; }
  },
  async duasEtapasEntrar(codigo) {
    const { data } = await rodar(sb.auth.mfa.listFactors());
    const f = (data.totp || [])[0];
    if (!f) throw new Error('Nenhum aplicativo autenticador ativo nesta conta.');
    await rodar(sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: codigo }));
    ctx = null;
  },

  // Quem está logado: perfil, escritório e equipe. null se não houver sessão.
  async contexto(forcar = false) {
    if (ctx && !forcar) return ctx;
    const s = await SD.sessao();
    if (!s) return null;
    const { data: perfil } = await rodar(sb.from('perfis')
      .select('id, escritorio_id, pessoa_id, nome, usuario, papel, funcao, ativo, cor, oab, preferencias').eq('id', s.user.id).maybeSingle());
    if (!perfil) return { usuario: s.user, perfil: null, equipe: [], ehAdmin: false, ehMaster: false };
    const [{ data: escritorio }, { data: equipe }, { data: grupos }] = await Promise.all([
      rodar(sb.from('escritorios').select('id, slug, modulos, nome, logo, cnpj, oab_registro, logradouro, numero, complemento, bairro, municipio, uf, cep, telefone, email, site')
        .eq('id', perfil.escritorio_id).maybeSingle()),
      rodar(sb.from('perfis').select('id, nome, usuario, papel, funcao, ativo, reservada, excluido_em, cor, pessoa_id, perfil_profissional(foto_em)').order('nome')),
      // Os grupos da equipe com quem está em cada um, numa leitura só (#378).
      rodar(sb.from('grupos_da_equipe').select('id, nome, integrantes:grupo_integrantes(perfil_id)').order('nome'))
    ]);
    // A foto pequena de quem tem foto, para as bolinhas (um pedido só para a equipe toda).
    // Quem foi excluído fica na equipe só para os registros antigos, com o nome marcado (public.equipe_excluir).
    type Linha = Membro & { excluido_em: string | null; perfil_profissional: { foto_em: string | null } | { foto_em: string | null }[] | null };
    const membros = ((equipe || []) as Linha[]).map(({ excluido_em, ...m }) => ({ ...m, excluido: !!excluido_em, nome: nomeNaEquipe(m.nome, !!excluido_em) }));
    const fotoEm = (m: typeof membros[number]) => [m.perfil_profissional].flat()[0]?.foto_em ?? null;
    const comFoto = membros.filter(fotoEm);
    const links = await linksDasFotos(comFoto.map(m => caminhoDaFoto(perfil.escritorio_id, m.id, FOTO_PEQUENA))).catch(() => []);
    const fotoDe = new Map(comFoto.map((m, i) => [m.id, links[i] ?? null]));
    ctx = {
      usuario: s.user, perfil, escritorio, equipe: membros.map(({ perfil_profissional: _p, ...m }) => ({ ...m, foto: fotoDe.get(m.id) ?? null })),
      grupos: ((grupos || []) as { id: string; nome: string; integrantes: { perfil_id: string }[] }[])
        .map(g => ({ id: g.id, nome: g.nome, integrantes: g.integrantes.map(i => i.perfil_id) })),
      ehAdmin: ['master', 'admin'].includes(perfil.papel), ehMaster: perfil.papel === 'master'
    };
    return ctx;
  },

  async salvarPerfil(campos) {
    await rodar(sb.from('perfis').update(campos).eq('id', uid()));
    if (ctx?.perfil) Object.assign(ctx.perfil, campos);
  },
  async salvarPreferencia(chave, valor) {
    // Grava só esta chave: a cópia em memória pode estar velha, e o banco guarda escolhas que o servidor lê (os e-mails de prazo).
    await rodar(sb.rpc('preferencia_gravar', { p_chave: chave, p_valor: valor ?? null }));
    if (ctx?.perfil) ctx.perfil.preferencias = { ...ctx.perfil.preferencias, [chave]: valor };
  },

  // ---------- grupos da equipe (#378): só pelas funções do banco, que conferem se quem chama é administrador ----------
  grupoDaEquipeCriar: nome => rpc('grupo_criar', { p_nome: nome }),
  async grupoDaEquipeRenomear(id, nome) { await rpc('grupo_renomear', { p_id: id, p_nome: nome }); },
  async grupoDaEquipeIncluir(id, perfilId) { await rpc('grupo_incluir_integrante', { p_id: id, p_perfil: perfilId }); },
  async grupoDaEquipeTirar(id, perfilId) { await rpc('grupo_tirar_integrante', { p_id: id, p_perfil: perfilId }); },
  grupoDaEquipeContarItens: id => rpc('grupo_contar_itens', { p_id: id }),
  async grupoDaEquipeExcluir(id) { await rpc('grupo_excluir', { p_id: id }); },
  async itemDefinirGrupos(modulo, id, grupos) {
    if (modulo === 'contratos') return SD.contratoDefinirGrupos(id, grupos);
    // Só a coluna dos grupos; a contagem diz se mudou (quem não altera o item não muda nenhuma linha).
    const { count } = await rodar(sb.from(modulo).update({ grupos }, { count: 'exact' }).eq('id', id));
    if (!count) throw new Error(NAO_MUDOU);
  },

  // ---------- pessoas ----------
  async pessoasListar(f = {}) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    let q = filtrar(sb.from('pessoas').select(selecao(f), { count: 'exact' }), f);
    q = ordenar(q, f.ordem && f.ordem !== 'manual' ? f.ordem : 'nome');
    const { data, count } = await rodar(q.range(de, de + por - 1));
    return { linhas: data, total: count || 0 };
  },

  // Exportação: todas as pessoas do filtro, com o cadastro completo, em lotes de 1.000 (o máximo de uma consulta).
  async pessoasExportar(f = {}) {
    const lote = 1000, todas: Pessoa[] = [];
    for (let de = 0; ; de += lote) {
      const q = filtrar(sb.from('pessoas').select(comEtiquetas(CAMPOS_PESSOA + (f.responsavel ? ', filtro:pessoa_responsaveis!inner(perfil_id)' : ''), 'pessoas', f)), f);
      const { data } = await rodar(ordenar(q, 'nome').range(de, de + lote - 1));
      todas.push(...data);
      if (data.length < lote) return todas;
    }
  },

  // Cartões de uma coluna do kanban (etapaId null = "Sem etapa").
  async pessoasDaEtapa(etapaId, f = {}, deslocamento = 0, limite = POR_COLUNA) {
    let q = filtrar(sb.from('pessoas').select(selecao(f), { count: 'exact' }), f);
    q = etapaId ? q.eq('etapa_id', etapaId) : q.is('etapa_id', null);
    q = ordenar(q, f.ordem || 'manual');
    const { data, count } = await rodar(q.range(deslocamento, deslocamento + limite - 1));
    return { linhas: data, total: count || 0 };
  },

  async pessoaObter(id) {
    const { data } = await rodar(sb.from('pessoas').select(CAMPOS_PESSOA).eq('id', id).maybeSingle());
    return data;
  },
  async pessoaPorDocumento(documento, excetoId) {
    let q = sb.from('pessoas').select('id, codigo, nome, tipo, arquivado_em').eq('documento', documento);
    if (excetoId) q = q.neq('id', excetoId);
    const { data } = await rodar(q.maybeSingle());
    return data;
  },
  async pessoasPorTelefones(telefones, excetoId) {
    const tels = [...new Set((telefones || []).map(telefoneNormal).filter(t => t.length >= 8))];
    if (!tels.length) return [];
    let q = sb.from('pessoas').select('id, codigo, nome, tipo, telefones').overlaps('telefones_normais', tels).limit(5);
    if (excetoId) q = q.neq('id', excetoId);
    const { data } = await rodar(q);
    return data;
  },

  async pessoaCriar(dados, responsaveis) {
    const { data } = await rodar(sb.from('pessoas').insert({ ...dados, criado_por: uid() }).select('id, codigo').single());
    await sincronizarResponsaveis(data.id, responsaveis);
    return data;
  },
  async pessoaAtualizar(id, dados, responsaveis) {
    const { data } = await rodar(sb.from('pessoas').update(dados).eq('id', id).select('id, codigo').single());
    await sincronizarResponsaveis(id, responsaveis);
    return data;
  },
  async pessoasArquivar(ids, arquivar = true) {
    const { data } = await rodar(sb.from('pessoas')
      .update({ arquivado_em: arquivar ? new Date().toISOString() : null, arquivado_por: arquivar ? uid() : null })
      .in('id', ids).select('id'));
    return data.length;
  },
  // Exclui uma a uma: se alguma não puder (ex.: é usuária do sistema), as outras seguem.
  async pessoasExcluir(ids) {
    const r = await Promise.allSettled(ids.map(id => rodar(sb.from('pessoas').delete().eq('id', id).select('id'))));
    const excluidas = r.filter(x => x.status === 'fulfilled' && x.value.data.length).length;
    const falha = r.find(x => x.status === 'rejected') as PromiseRejectedResult | undefined;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: falha ? (falha.reason as Error).message : '' };
  },
  async pessoaMover(id, etapaId, ordem) {
    await rodar(sb.from('pessoas').update({ etapa_id: etapaId, etapa_ordem: ordem }).eq('id', id));
  },
  async pessoaHistorico(id) {
    const { data } = await rodar(sb.from('pessoa_historico').select('id, alteracoes, feito_por, em')
      .eq('pessoa_id', id).order('em', { ascending: false }).limit(100));
    return data;
  },
  async responsavelIncluir(pessoaId, perfilId) { await rodar(sb.from('pessoa_responsaveis').insert({ pessoa_id: pessoaId, perfil_id: perfilId })); },
  async responsavelRemover(pessoaId, perfilId) { await rodar(sb.from('pessoa_responsaveis').delete().eq('pessoa_id', pessoaId).eq('perfil_id', perfilId)); },

  async pessoasResumo() {
    const conta = (q: PromiseLike<Resposta>) => rodar(q).then(r => r.count || 0);
    const base = () => sb.from('pessoas').select('id', { count: 'exact', head: true });
    const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0);
    const [total, minhas, mes, arquivadas, { data: recentes }] = await Promise.all([
      conta(base().is('arquivado_em', null)),
      conta(sb.from('pessoas').select('id, filtro:pessoa_responsaveis!inner(perfil_id)', { count: 'exact', head: true })
        .is('arquivado_em', null).eq('filtro.perfil_id', uid())),
      conta(base().is('arquivado_em', null).gte('criado_em', inicioMes.toISOString())),
      conta(base().not('arquivado_em', 'is', null)),
      rodar(sb.from('pessoas').select(CAMPOS_LISTA).is('arquivado_em', null).order('atualizado_em', { ascending: false }).limit(6))
    ]);
    return { total, minhas, mes, arquivadas, recentes };
  },
  // Só a contagem (sem trazer linha nenhuma); as regras de leitura do banco já a prendem ao escritório de quem está logado.
  async pessoasSemDataDoConsentimento() {
    const { count } = await rodar(semDataDoConsentimento(sb.from('pessoas').select('id', { count: 'exact', head: true })));
    return count || 0;
  },

  // ---------- importação de pessoas (supabase/migrations/20261031200000_importar_pessoas.sql) ----------
  // Os CPF/CNPJ e as referências vão no corpo do pedido (POST), não no endereço; em partes, porque cada consulta
  // devolve no máximo 1.000 linhas (cada chave acha no máximo um cadastro).
  async pessoasParaImportar({ documentos, referencias }) {
    const achadas = new Map<string, Pessoa>();
    const partes: [string[], string[]][] = [];
    for (let i = 0; i < documentos.length; i += CHAVES_POR_CONSULTA) partes.push([documentos.slice(i, i + CHAVES_POR_CONSULTA), []]);
    for (let i = 0; i < referencias.length; i += CHAVES_POR_CONSULTA) partes.push([[], referencias.slice(i, i + CHAVES_POR_CONSULTA)]);
    for (const [docs, refs] of partes) {
      const { data } = await rodar(sb.rpc('pessoas_para_importar', { p_documentos: docs, p_referencias: refs }).select(CAMPOS_PESSOA));
      for (const p of data as Pessoa[]) achadas.set(p.id, p);
    }
    return [...achadas.values()];
  },
  importacaoIniciar: (descricao, arquivo) => rpc('importacao_iniciar', { p_descricao: descricao, p_arquivo: arquivo }),
  pessoasImportar: (importacaoId, lote) => rpc('pessoas_importar', { p_importacao: importacaoId, p_lote: lote }),
  importacaoConcluir: (importacaoId, completadas) => rpc('importacao_concluir', { p_importacao: importacaoId, p_completadas: completadas }),

  // ---------- informações sigilosas (só por funções do banco, que registram cada leitura) ----------
  sigilosListar: pessoaId => rpc('sigilos_listar', { p_pessoa: pessoaId }),
  sigiloSalvar: (pessoaId, texto, id = null) => rpc('sigilo_salvar', { p_pessoa: pessoaId, p_texto: texto, p_id: id }),
  sigiloApagar: id => rpc('sigilo_apagar', { p_id: id }),
  sigiloAcessos: pessoaId => rpc('sigilo_acessos', { p_pessoa: pessoaId }),
  sigiloConceder: (pessoaId, perfilId, conceder = true) => rpc('sigilo_conceder', { p_pessoa: pessoaId, p_perfil: perfilId, p_conceder: conceder }),

  // ---------- vínculos entre pessoas ----------
  async vinculoTiposListar() {
    const { data } = await rodar(sb.from('vinculo_tipos').select('id, escritorio_id, nome, inverso, ordem').order('ordem').order('nome'));
    return data;
  },
  async vinculoTipoCriar(nome, inverso) {
    const { data } = await rodar(sb.from('vinculo_tipos').insert({ nome: nome.trim(), inverso: (inverso || nome).trim(), criado_por: uid() })
      .select('id, escritorio_id, nome, inverso, ordem').single());
    return data;
  },
  async vinculosListar(pessoaId) {
    const pessoa = 'id, codigo, nome, tipo, arquivado_em';
    const { data } = await rodar(sb.from('pessoa_vinculos')
      .select(`id, pessoa_de, pessoa_para, tipo_id, descricao, criado_por, criado_em,
        de:pessoas!pessoa_vinculos_pessoa_de_fkey(${pessoa}), para:pessoas!pessoa_vinculos_pessoa_para_fkey(${pessoa}),
        tipo:vinculo_tipos!pessoa_vinculos_tipo_id_fkey(id, nome, inverso)`)
      .or(`pessoa_de.eq.${pessoaId},pessoa_para.eq.${pessoaId}`).order('criado_em'));
    return data;
  },
  async vinculoCriar(de, para, tipoId, descricao = null) {
    const { data } = await rodar(sb.from('pessoa_vinculos')
      .insert({ pessoa_de: de, pessoa_para: para, tipo_id: tipoId, descricao: descricao?.trim() || null, criado_por: uid() }).select('id').single());
    return data.id;
  },
  async vinculoApagar(id) { await rodar(sb.from('pessoa_vinculos').delete().eq('id', id)); },
  // Quem representa cada pessoa jurídica: vínculos do tipo "Representante legal de", com o cadastro completo do
  // representante (lado "de"). Em lotes de 150, para a consulta não ficar longa demais.
  async representantesVinculados(pjIds) {
    const ids = [...new Set(pjIds)];
    if (!ids.length) return [];
    const { data: tipos } = await rodar(sb.from('vinculo_tipos').select('id').eq('nome', TIPO_REPRESENTANTE));
    if (!tipos.length) return [];
    const saida: RepresentanteVinculado[] = [];
    for (let i = 0; i < ids.length; i += 150) {
      const { data } = await rodar(sb.from('pessoa_vinculos')
        .select('pessoa_para, descricao, de:pessoas!pessoa_vinculos_pessoa_de_fkey(*)')
        .in('tipo_id', tipos.map((t: { id: string }) => t.id)).in('pessoa_para', ids.slice(i, i + 150)).order('criado_em'));
      for (const v of data) if (v.de) saida.push({ pj_id: v.pessoa_para, pessoa: v.de, funcao: v.descricao });
    }
    return saida;
  },

  // Quem acompanha cada pessoa física incapaz (#444): vínculos de representante, assistente, curador e apoiador,
  // com o cadastro completo de quem acompanha (lado "de") e o nome do vínculo. Em lotes, para o endereço da consulta não crescer sem fim.
  async acompanhantesVinculados(pessoaIds) {
    const ids = [...new Set(pessoaIds)];
    if (!ids.length) return [];
    const { data: tipos } = await rodar(sb.from('vinculo_tipos').select('id, nome').in('nome', TIPOS_DE_ACOMPANHANTE));
    if (!tipos.length) return [];
    const nomes = new Map<string, string>(tipos.map((t: { id: string; nome: string }) => [t.id, t.nome]));
    const saida: AcompanhanteVinculado[] = [];
    for (let i = 0; i < ids.length; i += IDS_POR_LEITURA) {
      const { data } = await rodar(sb.from('pessoa_vinculos')
        .select('pessoa_para, tipo_id, de:pessoas!pessoa_vinculos_pessoa_de_fkey(*)')
        .in('tipo_id', [...nomes.keys()]).in('pessoa_para', ids.slice(i, i + IDS_POR_LEITURA)).order('criado_em'));
      for (const v of data) if (v.de) saida.push({ pessoa_id: v.pessoa_para, pessoa: v.de, tipo: nomes.get(v.tipo_id)! });
    }
    return saida;
  },

  // ---------- contratos ----------
  async contratosListar(f = {}) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    const q = filtrarContratos(sb.from('contratos_da_equipe').select(comEtiquetas(CAMPOS_CONTRATO_LISTA, 'contratos', f), { count: 'exact' }), f);
    const { data, count } = await rodar(ordenarContratos(q, f.ordem && f.ordem !== 'manual' ? f.ordem : 'novos').range(de, de + por - 1));
    return { linhas: data, total: count || 0 };
  },
  async contratosDaEtapa(etapaId, f = {}, deslocamento = 0, limite = POR_COLUNA) {
    let q = filtrarContratos(sb.from('contratos_da_equipe').select(comEtiquetas(CAMPOS_CONTRATO_LISTA, 'contratos', f), { count: 'exact' }), f);
    q = etapaId ? q.eq('etapa_id', etapaId) : q.is('etapa_id', null);
    const { data, count } = await rodar(ordenarContratos(q, f.ordem || 'manual').range(deslocamento, deslocamento + limite - 1));
    return { linhas: data, total: count || 0 };
  },
  async contratoObter(id) {
    const { data } = await rodar(sb.from('contratos').select(CAMPOS_CONTRATO).eq('id', id).maybeSingle());
    return data ? comParticipantes(data) : null;
  },
  async contratoVer(id) {
    const { data } = await rodar(sb.from('contratos').select(CAMPOS_CONTRATO).eq('id', id).maybeSingle());
    if (data) return comParticipantes(data);
    // Quem não é parte não lê a tabela: a view devolve a linha sem os valores, ou nada, com a chave do escritório desligada.
    const { data: daEquipe } = await rodar(sb.from('contratos_da_equipe').select(CAMPOS_CONTRATO_DA_EQUIPE).eq('id', id).maybeSingle());
    return daEquipe ? { ...comParticipantes(daEquipe), indicador: null } : null;
  },
  async contratoAlterarSemValores(id, dados) {
    await rpc('contrato_alterar_sem_valores', { p_id: id, p_dados: dados });
  },
  async contratoDefinirGrupos(id, grupos) {
    await rpc('contrato_definir_grupos', { p_id: id, p_grupos: grupos });
  },
  // O número (sigla, sequencial e ano) é dado pelo banco ao gravar.
  async contratoCriar(dados) {
    const { data } = await rodar(sb.from('contratos').insert({ ...dados, criado_por: uid() }).select('id, codigo').single());
    return data;
  },
  pessoaFecharContrato: pessoaId => rpc('pessoa_fechar_contrato', { p_pessoa: pessoaId }) as Promise<ContratoDoClienteFechado | null>,
  contasParaEscolher: () => rpc('financeiro_contas_para_escolher') as Promise<ContaParaEscolher[]>,
  async contratoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('contratos').update(dados).eq('id', id).select('id, codigo').single());
    return data;
  },
  async contratosArquivar(ids, arquivar = true) {
    const { data } = await rodar(sb.from('contratos')
      .update({ arquivado_em: arquivar ? new Date().toISOString() : null, arquivado_por: arquivar ? uid() : null })
      .in('id', ids).select('id'));
    return data.length;
  },
  contratoExclusaoPrevia: ids => rpc('contrato_exclusao_previa', { p_ids: ids }) as Promise<PreviaExclusaoContrato>,
  // Em cascata (#284): as demandas, as tarefas que só pertencem a eles, as parcelas e o dinheiro no Financeiro saem juntos.
  async contratosExcluir(ids) {
    const excluidas = await rpc('contratos_excluir', { p_ids: ids }) as number;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: excluidas < ids.length ? RECUSA_DA_EXCLUSAO.nenhum : '' };
  },
  async contratoMover(id, etapaId, ordem) {
    const { data } = await rodar(sb.from('contratos').update({ etapa_id: etapaId, etapa_ordem: ordem }).eq('id', id).select('id').maybeSingle());
    if (data) return;
    // Na fase de adaptação, quem não é parte muda a situação pela função que não mexe nos valores.
    if (equipeEditaTudo(ctx?.escritorio)) { await rpc('contrato_alterar_sem_valores', { p_id: id, p_dados: { etapa_id: etapaId, etapa_ordem: ordem } }); return; }
    // Quem só foi mencionado vê o contrato, mas não altera: nenhuma linha muda, e o quadro precisa voltar o cartão.
    throw new Error('Você não tem permissão para fazer isso.');
  },
  async contratoHistorico(id) {
    const { data } = await rodar(sb.from('contrato_historico').select('id, alteracoes, feito_por, em')
      .eq('contrato_id', id).order('em', { ascending: false }).limit(100));
    return data;
  },
  // Os contratos em que a pessoa aparece: os do indicador e do responsável numa consulta; os de cliente e de
  // participante vêm de contrato_clientes e contrato_participantes (um contrato pode ter vários), e os que faltam são
  // lidos à parte.
  async contratosDaPessoa(pessoaId, perfilId = null) {
    type Linha = { id: string; codigo: string; servico: string; etapa_id: string | null; arquivado_em: string | null; criado_em: string;
      clientes: string[]; responsavel_id: string; indicador_id: string | null; participantes: { pessoa_id: string }[] };
    const campos = 'id, codigo, servico, etapa_id, arquivado_em, criado_em, clientes, responsavel_id, indicador_id, participantes';
    const filtros = [`indicador_id.eq.${pessoaId}`, ...(perfilId ? [`responsavel_id.eq.${perfilId}`] : [])];
    const ligados = (tabela: string) => rodar(sb.from(tabela).select('contrato_id').eq('pessoa_id', pessoaId).limit(CONTRATOS_DA_PESSOA));
    const [diretos, cliente, participa] = await Promise.all([ // quem não é parte não lê contrato_participantes: a view traz a lista
      rodar(sb.from('contratos_da_equipe').select(campos).or(filtros.join(',')).order('criado_em', { ascending: false }).limit(CONTRATOS_DA_PESSOA)),
      ligados('contrato_clientes'),
      rodar(sb.from('contratos_da_equipe').select('contrato_id:id').contains('participantes', JSON.stringify([{ pessoa_id: pessoaId }])).limit(CONTRATOS_DA_PESSOA))
    ]);
    const lidos: Linha[] = diretos.data;
    const faltam = [...new Set([...cliente.data, ...participa.data].map((x: { contrato_id: string }) => x.contrato_id))].filter(id => !lidos.some(k => k.id === id));
    const outros: Linha[] = faltam.length ? (await rodar(sb.from('contratos_da_equipe').select(campos).in('id', faltam))).data : [];
    return [...lidos, ...outros]
      .toSorted((a, b) => b.criado_em.localeCompare(a.criado_em))
      .map(({ participantes, clientes, responsavel_id, indicador_id, ...k }) => ({ ...k,
        papeis: papeisNoContrato({ clientes, responsavel_id, indicador_id, participantes: participantes.map(p => p.pessoa_id) }, pessoaId, perfilId) }));
  },
  // O banco guarda cada objeto salvo num contrato na lista do escritório (supabase/migrations/20261027000010_contrato_objetos.sql).
  async objetosSugeridos() {
    const { data } = await rodar(sb.from('objeto_sugestoes').select('descricao').order('descricao').limit(OBJETOS_SUGERIDOS));
    return data.map((x: { descricao: string }) => x.descricao);
  },
  // A lista editável e as trocas (supabase/migrations/20261122232558_editar_objetos_de_contrato.sql, #281): o banco troca o texto
  // nas demandas, nos contratos, na lista e no modelo de lista, numa vez só.
  objetosDoEscritorio: () => rpc('objetos_do_escritorio') as Promise<ObjetoDoEscritorio[]>,
  objetoRenomear: (id, nome) => rpc('objeto_renomear', { p_id: id, p_nome: nome }) as Promise<TrocaDeObjetos>,
  objetosJuntar: (ids, fica) => rpc('objetos_juntar', { p_ids: ids, p_fica: fica }) as Promise<TrocaDeObjetos>,
  async objetoApagar(id) { await rpc('objeto_apagar', { p_id: id }); },
  demandasDoObjeto: id => rpc('demandas_do_objeto', { p_id: id }) as Promise<DemandaDoObjeto[]>,
  objetoSeparar: (id, nomes, demandas) => rpc('objeto_separar', { p_id: id, p_nomes: nomes, p_demandas: demandas }) as Promise<TrocaDeObjetos>,

  // ---------- demandas ----------
  async demandasListar(f = {}) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    const q = filtrarDemandas(sb.from('demandas').select(comEtiquetas(CAMPOS_DEMANDA_LISTA, 'demandas', f), { count: 'exact' }), f);
    const { data, count } = await rodar(ordenarPeloTitulo(q, f.ordem && f.ordem !== 'manual' ? f.ordem : 'novos').range(de, de + por - 1));
    return { linhas: data, total: count || 0 };
  },
  async demandasDaEtapa(etapaId, f = {}, deslocamento = 0, limite = POR_COLUNA) {
    let q = filtrarDemandas(sb.from('demandas').select(comEtiquetas(CAMPOS_DEMANDA_LISTA, 'demandas', f), { count: 'exact' }), f);
    q = etapaId ? q.eq('etapa_id', etapaId) : q.is('etapa_id', null);
    const { data, count } = await rodar(ordenarPeloTitulo(q, f.ordem || 'manual').range(deslocamento, deslocamento + limite - 1));
    return { linhas: data, total: count || 0 };
  },
  async demandaObter(id) {
    const { data } = await rodar(sb.from('demandas').select(CAMPOS_DEMANDA).eq('id', id).maybeSingle());
    return data ? comClientes(data) : null;
  },
  // O código é dado pelo banco ao gravar.
  async demandaCriar(dados) {
    const { data } = await rodar(sb.from('demandas').insert({ ...inicioVazioComoNulo(dados), criado_por: uid() }).select('id, codigo').single());
    return data;
  },
  async demandaAtualizar(id, dados) {
    const { data } = await rodar(sb.from('demandas').update(inicioVazioComoNulo(dados)).eq('id', id).select('id, codigo').single());
    return data;
  },
  async demandasArquivar(ids, arquivar = true) {
    const q = sb.from('demandas')
      .update({ arquivado_em: arquivar ? new Date().toISOString() : null, arquivado_por: arquivar ? uid() : null })
      .in('id', ids);
    // A contínua (#313) nunca é arquivada: fica de fora, como a que quem arquiva não pode alterar (o banco recusaria todas juntas).
    const { data } = await rodar((arquivar ? q.eq('continua', false) : q).select('id'));
    return data.length;
  },
  demandaContinua: grupoId => rpc('demanda_continua', { p_grupo: grupoId }) as Promise<string>,
  async demandasExcluir(ids) {
    const { data } = await rodar(sb.from('demandas').delete().in('id', ids).select('id'));
    const excluidas = data.length;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: excluidas < ids.length ? 'Só demandas arquivadas podem ser excluídas, por quem as criou ou por um administrador.' : '' };
  },
  async demandaMover(id, etapaId, ordem) {
    conferirQueMudou((await rodar(sb.from('demandas').update({ etapa_id: etapaId, etapa_ordem: ordem }).eq('id', id).select('id').maybeSingle())).data);
  },
  async demandaHistorico(id) {
    const { data } = await rodar(sb.from('demanda_historico').select('id, alteracoes, feito_por, em')
      .eq('demanda_id', id).order('em', { ascending: false }).limit(100));
    return data;
  },
  // Responsável e colaborador numa consulta (pelo usuário); cliente pela lista de clientes (vem de demanda_clientes).
  async demandasDaPessoa(pessoaId, perfilId = null) {
    const filtros = [`clientes.cs.{${pessoaId}}`, ...(perfilId ? [`responsavel_id.eq.${perfilId}`, `colaboradores.cs.{${perfilId}}`] : [])];
    const { data } = await rodar(sb.from('demandas').select(CAMPOS_DEMANDA_LIGADA).or(filtros.join(','))
      .order('criado_em', { ascending: false }).limit(DEMANDAS_LIGADAS));
    return (data as DemandaParaLigar[]).map(ligada(pessoaId, perfilId));
  },
  async demandasDoContrato(contratoId) {
    const { data } = await rodar(sb.from('demandas').select(CAMPOS_DEMANDA_LIGADA).eq('contrato_id', contratoId)
      .order('etapa_ordem', { ascending: true, nullsFirst: false }).order('criado_em').limit(DEMANDAS_LIGADAS));
    return (data as DemandaParaLigar[]).map(({ clientes: _c, responsavel_id: _r, colaboradores: _o, ...d }) => ({ ...d, papeis: [] }));
  },
  // A função do banco confere quem pode e não repete a demanda do objeto (supabase/migrations/20261121223632_objetos_sem_demanda.sql).
  contratoCriarDemanda: (contratoId, objeto) => rpc('contrato_criar_demanda', { p_contrato: contratoId, p_objeto: objeto }) as Promise<{ id: string; codigo: string }>,

  // ---------- demandas relacionadas (supabase/migrations/20261122125913_demandas_relacionadas.sql, #310) ----------
  async demandasRelacionadas(demandaId) {
    // Cada ponta vem pela regra de leitura das demandas: a que quem lê não vê chega null, e fica só o número gravado na ligação.
    const { data } = await rodar(sb.from('demandas_relacionadas')
      .select(`demanda_a, demanda_b, codigo_a, codigo_b, a:demandas!demandas_relacionadas_a(${CAMPOS_DEMANDA_RELACIONADA}), b:demandas!demandas_relacionadas_b(${CAMPOS_DEMANDA_RELACIONADA})`)
      .or(`demanda_a.eq.${demandaId},demanda_b.eq.${demandaId}`).order('criado_em').order('demanda_a').limit(DEMANDAS_RELACIONADAS));
    return (data as LinhaDaRelacao<DemandaRelacionada['demanda']>[]).map(l => outraDaRelacao(l, demandaId));
  },
  async demandaRelacionar(demandaId, outraId) {
    // O mesmo par, em qualquer sentido, é a mesma linha: a repetida o banco descarta, e ela não volta na resposta.
    const [demanda_a, demanda_b] = parDaRelacao(demandaId, outraId);
    const { data } = await rodar(sb.from('demandas_relacionadas').upsert({ demanda_a, demanda_b, criado_por: uid() },
      { onConflict: 'demanda_a,demanda_b', ignoreDuplicates: true }).select('demanda_a'));
    return data.length > 0;
  },
  async demandaDesrelacionar(demandaId, outraId) {
    // A regra do banco não apaga o que a pessoa não pode desfazer: nenhuma linha sai, e a tela precisa saber.
    const [a, b] = parDaRelacao(demandaId, outraId);
    conferirQueMudou((await rodar(sb.from('demandas_relacionadas').delete().eq('demanda_a', a).eq('demanda_b', b).select('demanda_a').maybeSingle())).data);
  },

  // ---------- compromissos ----------
  async compromissosListar(f = {}) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    const q = filtrarCompromissos(sb.from('compromissos').select(comEtiquetas(CAMPOS_COMPROMISSO_LISTA, 'compromissos', f), { count: 'exact' }), f);
    const { data, count } = await rodar(ordenarCompromissos(q, f.ordem && f.ordem !== 'manual' ? f.ordem : 'data').range(de, de + por - 1));
    return { linhas: data, total: count || 0 };
  },
  async compromissosDaEtapa(etapaId, f = {}, deslocamento = 0, limite = POR_COLUNA) {
    let q = filtrarCompromissos(sb.from('compromissos').select(comEtiquetas(CAMPOS_COMPROMISSO_LISTA, 'compromissos', f), { count: 'exact' }), f);
    q = etapaId ? q.eq('etapa_id', etapaId) : q.is('etapa_id', null);
    const { data, count } = await rodar(ordenarCompromissos(q, f.ordem || 'manual').range(deslocamento, deslocamento + limite - 1));
    return { linhas: data, total: count || 0 };
  },
  async compromissosDoPeriodo(de, ate, f = {}) {
    const q = filtrarCompromissos(sb.from('compromissos').select(comEtiquetas(CAMPOS_COMPROMISSO_LISTA, 'compromissos', f)), { ...f, situacao: 'ativos' });
    const { data } = await rodar(ordenarCompromissos(q.gte('data', de).lte('data', ate), 'data').limit(ITENS_DA_AGENDA));
    return data;
  },
  async compromissoObter(id) {
    const { data } = await rodar(sb.from('compromissos').select(CAMPOS_COMPROMISSO).eq('id', id).maybeSingle());
    if (!data) return null;
    // A reunião do Google Meet (#437) vem à parte: ela é guardada sem chave para o compromisso (a do excluído fica até ser
    // cancelada no Google), e quem vê o compromisso a vê. Ela é guardada por conta: logo depois de trocar a conta do escritório,
    // pode haver a da conta antiga (até ser cancelada) e a da nova; vale a mais recente.
    const reuniao = data.reuniao_google
      ? (await rodar(sb.from('agenda_google_reunioes').select('link, gravacao').eq('compromisso_id', id)
        .order('atualizada_em', { ascending: false }).limit(1).maybeSingle())).data as ReuniaoDoCompromisso | null
      : null;
    return { ...compromissoComPessoas(data), reuniao };
  },
  async compromissoCriar(dados) {
    const { data } = await rodar(sb.from('compromissos').insert({ ...dados, criado_por: uid() }).select('id, codigo').single());
    return data;
  },
  async compromissoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('compromissos').update(dados).eq('id', id).select('id, codigo').single());
    return data;
  },
  async compromissosArquivar(ids, arquivar = true) {
    const { data } = await rodar(sb.from('compromissos')
      .update(arquivar ? { arquivado_em: new Date().toISOString(), arquivado_por: uid() } : { arquivado_em: null, arquivado_por: null })
      .in('id', ids).select('id'));
    if (ids.length && !data.length) throw new Error(NAO_MUDOU);
    return data.length;
  },
  async compromissosExcluir(ids) {
    const { data } = await rodar(sb.from('compromissos').delete().in('id', ids).select('id'));
    const excluidas = data.length;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: excluidas < ids.length ? 'Só compromissos arquivados podem ser excluídos, por quem os criou ou por um administrador.' : '' };
  },
  async compromissoMover(id, etapaId, ordem) {
    const { data } = await rodar(sb.from('compromissos').update({ etapa_id: etapaId, etapa_ordem: ordem }).eq('id', id).select('id'));
    if (!data.length) throw new Error(NAO_MUDOU);
  },
  async compromissoHistorico(id) {
    const { data } = await rodar(sb.from('compromisso_historico').select('id, alteracoes, feito_por, em')
      .eq('compromisso_id', id).order('em', { ascending: false }).limit(HISTORICO_DO_COMPROMISSO));
    return data;
  },
  async compromissosDaPessoa(pessoaId, perfilId = null) {
    const filtros = [`pessoas.cs.{${pessoaId}}`, ...(perfilId ? [`responsavel_id.eq.${perfilId}`, `participantes.cs.{${perfilId}}`] : [])];
    const { data } = await rodar(sb.from('compromissos').select(CAMPOS_COMPROMISSO_LIGADO).or(filtros.join(','))
      .order('data', { ascending: false }).order('hora', { ascending: false }).limit(COMPROMISSOS_LIGADOS));
    return data.map(({ pessoas, responsavel_id, participantes, ...c }: Livre) => ({ ...c, papeis: papeisNoCompromisso({ pessoas, responsavel_id, participantes }, pessoaId, perfilId) }));
  },
  async compromissosDoProcesso(processoId) {
    const { data } = await rodar(sb.from('compromissos').select(CAMPOS_COMPROMISSO_LIGADO).eq('processo_id', processoId)
      .order('data', { ascending: false }).order('hora', { ascending: false }).limit(COMPROMISSOS_LIGADOS));
    return data.map(({ pessoas: _pessoas, responsavel_id: _responsavel, participantes: _participantes, ...c }: Livre) => ({ ...c, papeis: [] }));
  },
  // Pela ligação (supabase/migrations/20261122130038_ligacoes_dos_compromissos.sql): a regra de leitura dos compromissos deixa só os que
  // quem lê vê, e a das ligações, só as desses compromissos.
  async compromissosDoItem(modulo, itemId) {
    const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
    const { data } = await rodar(sb.from('compromissos').select(`${CAMPOS_COMPROMISSO_LIGADO}, filtro:compromisso_ligacoes!inner(id)`).eq(`filtro.${coluna}`, itemId)
      .order('data', { ascending: false }).order('hora', { ascending: false }).limit(COMPROMISSOS_LIGADOS));
    return data.map(({ pessoas: _pessoas, responsavel_id: _responsavel, participantes: _participantes, filtro: _filtro, ...c }: Livre) => ({ ...c, papeis: [] }));
  },
  async compromissoItens(id) {
    // Um compromisso tem no máximo ITENS_DO_COMPROMISSO ligações: cabem numa leitura. Cada item é lido pela tabela do módulo dele, e
    // o que a pessoa não vê não volta (fica só a contagem).
    const colunas = MODULOS_DO_COMPROMISSO.map(m => LIGACAO_DA_ANOTACAO[m].coluna);
    const { data } = await rodar(sb.from('compromisso_ligacoes').select(colunas.join(', ')).eq('compromisso_id', id).order('criado_em').order('id'));
    const ligacoes = (data as Record<string, string | null>[]).flatMap(l => MODULOS_DO_COMPROMISSO.filter(m => l[LIGACAO_DA_ANOTACAO[m].coluna])
      .map(modulo => ({ modulo, id: l[LIGACAO_DA_ANOTACAO[modulo].coluna]! })));
    const lidos = await Promise.all(MODULOS_DO_COMPROMISSO.map(async modulo => {
      const ids = ligacoes.filter(l => l.modulo === modulo).map(l => l.id);
      if (!ids.length) return [];
      const { tabela, campos } = LIGACAO_DA_ANOTACAO[modulo];
      const { data: itens } = await rodar(sb.from(tabela).select(campos).in('id', ids));
      return (itens as Livre[]).map(x => ({ ...itemDaAnotacao(modulo, x), modulo }));
    }));
    const porId = new Map(lidos.flat().map(i => [`${i.modulo}:${i.id}`, i]));
    const visiveis = ligacoes.flatMap(l => porId.get(`${l.modulo}:${l.id}`) ?? []);
    return { visiveis, ocultos: ligacoes.length - visiveis.length };
  },
  async compromissoLigar(id, modulo, itemId) {
    // O mesmo item de novo não faz nada: o banco descarta a linha repetida, e ela não volta na resposta.
    const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
    const { data } = await rodar(sb.from('compromisso_ligacoes').upsert({ compromisso_id: id, [coluna]: itemId, criado_por: uid() }, { onConflict: `compromisso_id,${coluna}`, ignoreDuplicates: true }).select('id'));
    return data.length > 0;
  },
  // A repetição (#307): as funções do banco criam, mudam e arquivam as datas da série com as regras de quem pode mudar o compromisso.
  async compromissoRepetir(id, regra) {
    const r = await rpc('compromisso_repetir', { p_id: id, p_frequencia: regra.frequencia, p_intervalo: regra.intervalo, p_ate: regra.ate, p_vezes: regra.vezes });
    return { ids: r.ids, semSala: r.sem_sala };
  },
  compromissoMudarSeguintes: (id, q) => rpc('compromisso_mudar_seguintes', { p_id: id, p_data: q.data, p_hora: q.hora, p_hora_fim: q.hora_fim }),
  compromissoArquivarSeguintes: id => rpc('compromisso_arquivar_seguintes', { p_id: id }),
  // O título, o local, a equipe e as pessoas desta e das seguintes (#417): a tela grava esta data, e o banco passa os campos às seguintes.
  compromissoMudarCamposSeguintes: (id, campos) => rpc('compromisso_mudar_campos_seguintes', { p_id: id, p_campos: campos }),
  // A demanda de cada data (#307, parte B): o banco marca a repetição e já cria as que estão no prazo; as outras nascem na rotina diária.
  async compromissoGerarDemandas(id, dias) { return (await rpc('compromisso_gerar_demandas', { p_id: id, p_dias: dias }) as string[] | null) ?? []; },
  async compromissoDesligar(id, modulo, itemId) {
    // A regra do banco não apaga o que a pessoa não pode desligar: nenhuma linha sai, e a tela precisa saber.
    const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
    conferirQueMudou((await rodar(sb.from('compromisso_ligacoes').delete().eq('compromisso_id', id).eq(coluna, itemId).select('id').maybeSingle())).data);
  },
  // ---------- salas do escritório (supabase/migrations/20261122132438_salas_do_escritorio.sql) ----------
  async salasListar() {
    const { data } = await rodar(sb.from('salas').select(CAMPOS_SALA).order('nome'));
    return data;
  },
  async salaCriar(dados) {
    const { data } = await rodar(sb.from('salas').insert({ ...dados, criado_por: uid() }).select(CAMPOS_SALA).single());
    return data;
  },
  async salaAtualizar(id, dados) {
    // A regra do banco não muda a sala de quem não é administrador: nenhuma linha volta, e a tela precisa saber.
    conferirQueMudou((await rodar(sb.from('salas').update(dados).eq('id', id).select('id').maybeSingle())).data);
  },
  // ---------- funções dos participantes da tarefa (supabase/migrations/20261122232702_tarefa_solicitante_e_funcoes.sql) ----------
  async funcoesNaTarefaListar() {
    const { data } = await rodar(sb.from('funcoes_na_tarefa').select(CAMPOS_FUNCAO_NA_TAREFA).order('ordem').order('nome'));
    return data;
  },
  async funcaoNaTarefaCriar(dados) {
    const { data } = await rodar(sb.from('funcoes_na_tarefa').insert({ ...dados, criado_por: uid() }).select(CAMPOS_FUNCAO_NA_TAREFA).single());
    return data;
  },
  async funcaoNaTarefaAtualizar(id, dados) {
    // A regra do banco não muda a função de quem não é administrador: nenhuma linha volta, e a tela precisa saber.
    conferirQueMudou((await rodar(sb.from('funcoes_na_tarefa').update(dados).eq('id', id).select('id').maybeSingle())).data);
  },
  async funcaoNaTarefaExcluir(id) {
    conferirQueMudou((await rodar(sb.from('funcoes_na_tarefa').delete().eq('id', id).select('id').maybeSingle())).data);
  },
  async salaOcupacao(salaId, data, fora = null) {
    return rpc('ocupacao_da_sala', { p_sala: salaId, p_data: data, p_fora: fora }) as Promise<OcupacaoDaSala[]>;
  },
  async salasOcupacao(data) {
    return rpc('ocupacao_das_salas', { p_data: data }) as Promise<OcupacaoNaSala[]>;
  },
  async prazosDoPeriodo(de, ate, f = {}) {
    // Os prazos do que já foi concluído (na coluna-marco de concluídos) não aparecem. Eles saem no próprio pedido, antes do corte em
    // ITENS_DA_AGENDA: num período longo (os vencidos do painel do Início, #319), os concluídos e não arquivados, mais antigos, tomariam
    // o lugar dos que ainda estão em aberto.
    const { data: concluidas } = await rodar(sb.from('quadro_colunas').select('id').eq('marco', 'concluido').in('modulo', ['demandas', 'tarefas']));
    const ids = concluidas.map((c: Livre) => c.id);
    const semConcluidos = (q: Livre) => ids.length ? q.or(`etapa_id.is.null,etapa_id.not.in.(${ids.join(',')})`) : q;
    const campos = 'id, codigo, titulo, prazo, hora:prazo_hora, responsavel_id';
    const [{ data: demandas }, { data: tarefas }] = await Promise.all([
      rodar(semConcluidos(filtrarDemandas(sb.from('demandas').select(campos), f)).gte('prazo', de).lte('prazo', ate).order('prazo').limit(ITENS_DA_AGENDA)),
      rodar(semConcluidos(filtrarTarefas(sb.from('tarefas').select(campos), f)).gte('prazo', de).lte('prazo', ate).order('prazo').limit(ITENS_DA_AGENDA))
    ]);
    const naAgenda = (origem: PrazoNaAgenda['origem'], linhas: Livre[]): PrazoNaAgenda[] => linhas.map(l => ({ origem, ...l, hora: fmtHora(l.hora) || null }));
    return [...naAgenda('demandas', demandas), ...naAgenda('tarefas', tarefas)];
  },
  async processosParaLigar(termo = '') {
    let q = sb.from('processos').select('id, codigo, tipo, numero, titulo, cliente_nome').is('arquivado_em', null);
    // Com a chave da equipe ligada, todos veem todos os processos, mas o banco só deixa ligar a quem está no processo ou é advogado.
    if (ctx && !ctx.ehAdmin && !advogadoNaAdaptacao(ctx)) q = q.or(`responsavel_id.eq.${uid()},criado_por.eq.${uid()},colaboradores.cs.{${uid()}}`);
    const t = termoBusca(termo);
    if (t) q = q.ilike('busca', `%${t}%`);
    const { data } = await rodar(q.order('criado_em', { ascending: false }).limit(PROCESSOS_PARA_LIGAR));
    return data;
  },

  // ---------- andamentos e prazos do processo ----------
  async processoAndamentos(processoId) {
    const { data } = await rodar(sb.from('processo_andamentos').select(CAMPOS_ANDAMENTO).eq('processo_id', processoId).is('excluido_em', null)
      .order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(ANDAMENTOS_DO_PROCESSO));
    return (data as AndamentoDeProcesso[]).map(andamentoLido);
  },
  async processoAndamentoCriar(processoId, dados) {
    const { data } = await rodar(sb.from('processo_andamentos').insert({ ...dados, processo_id: processoId, criado_por: uid() }).select(CAMPOS_ANDAMENTO).single());
    return andamentoLido(data);
  },
  async processoAndamentoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('processo_andamentos').update(dados).eq('id', id).select(CAMPOS_ANDAMENTO).maybeSingle());
    return andamentoLido(primeira<AndamentoDeProcesso>(data));
  },
  async processoAndamentoExcluir(id) {
    const { data } = await rodar(sb.from('processo_andamentos').update({ excluido_em: new Date().toISOString() }).eq('id', id).select('id').maybeSingle());
    primeira(data);
  },
  async processoAndamentoRestaurar(id) {
    const { data } = await rodar(sb.from('processo_andamentos').update({ excluido_em: null }).eq('id', id).select('id').maybeSingle());
    primeira(data);
  },
  async processoPrazos(processoId) {
    const { data } = await rodar(sb.from('processo_prazos').select(CAMPOS_PRAZO).eq('processo_id', processoId).is('excluido_em', null).order('final', { ascending: false }).limit(PRAZOS_DO_PROCESSO));
    return data;
  },
  async processoPrazoCriar(processoId, dados) {
    const { data } = await rodar(sb.from('processo_prazos').insert({ ...dados, processo_id: processoId, criado_por: uid() }).select(CAMPOS_PRAZO).single());
    return data;
  },
  async processoPrazoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('processo_prazos').update(dados).eq('id', id).select(CAMPOS_PRAZO).maybeSingle());
    return primeira<PrazoDeProcesso>(data);
  },
  async processoPrazoExcluir(id) {
    const { data } = await rodar(sb.from('processo_prazos').update({ excluido_em: new Date().toISOString() }).eq('id', id).select('id').maybeSingle());
    primeira(data);
  },
  async processoPrazoRestaurar(id) {
    const { data } = await rodar(sb.from('processo_prazos').update({ excluido_em: null }).eq('id', id).select('id').maybeSingle());
    primeira(data);
  },
  async prazosDaTarefa(tarefaId) {
    // Só os dos processos ativos (o prazo do processo arquivado não muda): a ligação !inner, com outro nome, filtra pelo processo.
    const { data } = await rodar(sb.from('processo_prazos').select(`${CAMPOS_PRAZO}, filtro:processos!inner(arquivado_em)`)
      .eq('tarefa_id', tarefaId).is('excluido_em', null).is('filtro.arquivado_em', null));
    return (data as (PrazoDeProcesso & { filtro?: unknown })[]).map(({ filtro: _filtro, ...z }) => z);
  },
  async tarefasDoProcesso(processoId) {
    const { data } = await rodar(naOrdemDoQuadro(sb.from('tarefas').select(CAMPOS_TAREFA_LIGADA).eq('processo_id', processoId)));
    return (data as TarefaParaLigar[]).map(tarefaLigada('', null));
  },

  // ---------- processo e demanda ----------
  async processoDemandaLigar(processoId, demandaId, papel = 'originou') {
    // A linha repetida é descartada e não volta na resposta (como anotacaoLigar): assim se sabe se a ligação é nova.
    const { data } = await rodar(sb.from('processo_demandas').upsert({ processo_id: processoId, demanda_id: demandaId, papel, criado_por: uid() }, { onConflict: 'processo_id,demanda_id', ignoreDuplicates: true }).select('processo_id'));
    return data.length > 0;
  },
  async processoDemandaDesligar(processoId, demandaId) {
    // A regra do banco não apaga o que a pessoa não pode desligar: nenhuma linha sai, e a tela precisa saber.
    conferirQueMudou((await rodar(sb.from('processo_demandas').delete().eq('processo_id', processoId).eq('demanda_id', demandaId).select('processo_id').maybeSingle())).data);
  },
  async contratoProcessoLigar(contratoId, processoId) {
    const { data } = await rodar(sb.from('contrato_processos').upsert({ contrato_id: contratoId, processo_id: processoId, criado_por: uid() }, { onConflict: 'contrato_id,processo_id', ignoreDuplicates: true }).select('processo_id'));
    return data.length > 0;
  },
  async contratoProcessoDesligar(contratoId, processoId) {
    conferirQueMudou((await rodar(sb.from('contrato_processos').delete().eq('contrato_id', contratoId).eq('processo_id', processoId).select('processo_id').maybeSingle())).data);
  },
  async processosDoContrato(contratoId) {
    const { data } = await rodar(sb.from('contrato_processos').select('processo:processos(id, codigo, tipo, numero, titulo, cliente_nome, etapa_id, arquivado_em, criado_em)').eq('contrato_id', contratoId).order('criado_em').limit(PROCESSOS_LIGADOS));
    // Como nas demandas: quem não pode ver o processo recebe a ligação sem ele.
    const linhas = data as { processo: Livre }[];
    const visiveis = linhas.flatMap(({ processo }) => processo ? [{ ...processo, papeis: [] }] : []);
    return { visiveis, ocultos: linhas.length - visiveis.length };
  },
  async contratosDoProcesso(processoId) {
    // Quem não é parte lê o contrato pela view, sem os valores; a view não se liga à tabela pela chave, por isso são duas leituras.
    const { data } = await rodar(sb.from('contrato_processos').select('contrato_id').eq('processo_id', processoId).order('criado_em').limit(CONTRATOS_LIGADOS));
    const ids = (data as { contrato_id: string }[]).map(l => l.contrato_id);
    if (!ids.length) return { visiveis: [], ocultos: 0 };
    const { data: contratos } = await rodar(sb.from('contratos_da_equipe').select('id, codigo, servico, cliente_nome, etapa_id, arquivado_em').in('id', ids));
    const visiveis = ids.flatMap(id => (contratos as ContratoDoProcesso[]).filter(k => k.id === id));
    return { visiveis, ocultos: ids.length - visiveis.length };
  },
  async demandasDoProcesso(processoId) {
    const { data } = await rodar(sb.from('processo_demandas').select(`demanda:demandas(${CAMPOS_DEMANDA_LIGADA}, contrato_id, criado_por)`).eq('processo_id', processoId).order('criado_em').limit(DEMANDAS_LIGADAS));
    // Quem não pode ver a demanda recebe a ligação sem ela: fica de fora.
    return (data as { demanda: Livre }[]).flatMap(({ demanda }) => {
      if (!demanda) return [];
      const { clientes: _c, ...d } = demanda;
      return [{ ...d, papeis: [] }];
    });
  },
  async processosDaDemanda(demandaId) {
    const { data } = await rodar(sb.from('processo_demandas').select('processo:processos(id, codigo, tipo, numero, titulo, cliente_nome, etapa_id, arquivado_em, criado_em)').eq('demanda_id', demandaId).order('criado_em').limit(PROCESSOS_LIGADOS));
    // Quem não pode ver o processo recebe a ligação sem ele: conta, mas não abre.
    const linhas = data as { processo: Livre }[];
    const visiveis = linhas.flatMap(({ processo }) => processo ? [{ ...processo, papeis: [] }] : []);
    return { visiveis, ocultos: linhas.length - visiveis.length };
  },


  // ---------- anotações (supabase/migrations/20261117143714_anotacoes.sql) ----------
  async anotacoesListar(f = {}) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    const q = filtrarAnotacoes(sb.from('anotacoes').select(comEtiquetas(CAMPOS_ANOTACAO_LISTA, 'anotacoes', f), { count: 'exact' }), f);
    const { data, count } = await rodar(ordenarAnotacoes(q, f.ordem ?? 'recentes').range(de, de + por - 1));
    // A ligação usada só no filtro por etiqueta não vai para a tela.
    return { linhas: (data as Livre[]).map(({ filtro_etq: _filtro, ...a }) => a), total: count || 0 };
  },
  async anotacaoObter(id) {
    const { data } = await rodar(sb.from('anotacoes').select(CAMPOS_ANOTACAO).eq('id', id).maybeSingle());
    return data;
  },
  async anotacaoCriar(dados, ligarA, etiquetas = []) {
    const { data } = await rodar(sb.from('anotacoes').insert({ ...dados, criado_por: uid() }).select('id, codigo').single());
    try {
      // Uma de cada vez, para a anotação guardar a ordem em que os itens foram escolhidos (o repetido o banco descarta).
      for (const i of [ligarA ?? []].flat()) await SD.anotacaoLigar(data.id, i.modulo, i.id);
      // As etiquetas com que ela nasce, numa gravação só (a repetida o banco descarta).
      if (etiquetas.length) await rodar(sb.from('anotacao_etiquetas').upsert(etiquetas.map(etiqueta_id => ({ anotacao_id: data.id, etiqueta_id })),
        { onConflict: 'anotacao_id,etiqueta_id', ignoreDuplicates: true }));
    } catch (e) {
      // As gravações não vão numa transação só: a anotação que ficou pela metade sai (quem a criou arquiva e exclui).
      await SD.anotacoesArquivar([data.id]).then(() => SD.anotacoesExcluir([data.id])).catch(() => undefined);
      throw e;
    }
    return data;
  },
  async anotacaoDuplicar(id, dados) {
    // Só os itens que quem duplica vê: a regra de leitura do banco já deixa os outros de fora. Se uma ligação falhar, a cópia
    // sai inteira (anotacaoCriar).
    if (!await SD.anotacaoObter(id)) throw new Error(NAO_MUDOU);
    const [{ visiveis }, etiquetas] = await Promise.all([SD.anotacaoItens(id), SD.etiquetasDoCartao('anotacoes', id)]);
    return SD.anotacaoCriar(dados, visiveis.map(i => ({ modulo: i.modulo, id: i.id })), etiquetas);
  },
  async anotacaoAtualizar(id, dados) {
    // Quem só vê a anotação pelo item ligado não altera: nenhuma linha muda, sem erro do banco.
    const { data } = await rodar(sb.from('anotacoes').update(dados).eq('id', id).select('id, codigo').maybeSingle());
    conferirQueMudou(data);
    return data;
  },
  async anotacaoGravarTexto(id, texto, esperado) {
    // A linha só muda se o atualizado_em ainda é o da leitura (o gatilho "carimbo" o troca a cada gravação).
    const { data } = await rodar(sb.from('anotacoes').update({ texto }).eq('id', id).eq('atualizado_em', esperado).select('atualizado_em').maybeSingle());
    if (data) return data.atualizado_em as string;
    // Nenhuma linha mudou: ou a anotação mudou depois da leitura (null, quem chama decide), ou a pessoa não a altera (ou não a vê).
    const agora = await SD.anotacaoObter(id);
    if (agora && agora.atualizado_em !== esperado) return null;
    throw new Error(NAO_MUDOU);
  },
  async anotacoesArquivar(ids, arquivar = true) {
    const { data } = await rodar(sb.from('anotacoes')
      .update(arquivar ? { arquivado_em: new Date().toISOString(), arquivado_por: uid() } : { arquivado_em: null, arquivado_por: null })
      .in('id', ids).select('id'));
    if (ids.length && !data.length) throw new Error(NAO_MUDOU);
    return data.length;
  },
  async anotacoesExcluir(ids) {
    const { data } = await rodar(sb.from('anotacoes').delete().in('id', ids).select('id'));
    const excluidas = data.length;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: excluidas < ids.length ? 'Só anotações arquivadas podem ser excluídas, por quem as criou ou por um administrador.' : '' };
  },
  async anotacaoHistorico(id) {
    const { data } = await rodar(sb.from('anotacao_historico').select('id, alteracoes, feito_por, em')
      .eq('anotacao_id', id).order('em', { ascending: false }).limit(HISTORICO_DA_ANOTACAO));
    return data;
  },
  async anotacaoLigar(id, modulo, itemId) {
    // O mesmo item de novo não faz nada: o banco descarta a linha repetida, e ela não volta na resposta.
    const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
    const { data } = await rodar(sb.from('anotacao_ligacoes').upsert({ anotacao_id: id, [coluna]: itemId, criado_por: uid() }, { onConflict: `anotacao_id,${coluna}`, ignoreDuplicates: true }).select('id'));
    return data.length > 0;
  },
  async anotacaoDesligar(id, modulo, itemId) {
    // A regra do banco não apaga o que a pessoa não pode desligar: nenhuma linha sai, e a tela precisa saber.
    const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
    conferirQueMudou((await rodar(sb.from('anotacao_ligacoes').delete().eq('anotacao_id', id).eq(coluna, itemId).select('id').maybeSingle())).data);
  },
  async anotacaoItens(id) {
    // Uma anotação tem no máximo ITENS_DA_ANOTACAO ligações: cabem numa leitura. Cada item é lido pela tabela do módulo dele.
    const colunas = MODULOS_LIGADOS.map(m => LIGACAO_DA_ANOTACAO[m].coluna);
    const { data } = await rodar(sb.from('anotacao_ligacoes').select(colunas.join(', ')).eq('anotacao_id', id).order('criado_em').order('id'));
    const ligacoes = (data as Record<string, string | null>[]).flatMap(l => MODULOS_LIGADOS.filter(m => l[LIGACAO_DA_ANOTACAO[m].coluna])
      .map(modulo => ({ modulo, id: l[LIGACAO_DA_ANOTACAO[modulo].coluna]! })));
    const lidos = await Promise.all(MODULOS_LIGADOS.map(async modulo => {
      const ids = ligacoes.filter(l => l.modulo === modulo).map(l => l.id);
      if (!ids.length) return [];
      const { tabela, campos } = LIGACAO_DA_ANOTACAO[modulo];
      const { data: itens } = await rodar(sb.from(tabela).select(campos).in('id', ids));
      return (itens as Livre[]).map(x => itemDaAnotacao(modulo, x));
    }));
    // Na ordem em que foram ligados. O item que quem lê não pode abrir não vem: conta, mas não abre.
    const achados = lidos.flat();
    const visiveis = ligacoes.flatMap(l => achados.filter(x => x.modulo === l.modulo && x.id === l.id));
    return { visiveis, ocultos: ligacoes.length - visiveis.length };
  },
  anotacoesDoItem: (modulo, itemId) => anotacoesLigadasAoItem<AnotacaoLigada>(CAMPOS_ANOTACAO_LIGADA, modulo, itemId),
  anotacoesDoItemComTexto: (modulo, itemId) => anotacoesLigadasAoItem<AnotacaoLigadaComTexto>(CAMPOS_ANOTACAO_LIGADA_COM_TEXTO, modulo, itemId),
  itensParaLigar: (modulo, termo) => PARA_LIGAR[modulo](termo),
  async anotacoesParaLigar(modulo, itemId, termo) {
    // As que já estão ligadas a este item ficam fora da busca (as que quem lê não vê nem viriam). Um item com muitas anotações
    // deixa o filtro comprido, mas cada uma é um id: cabe no endereço.
    const { coluna } = LIGACAO_DA_ANOTACAO[modulo];
    const { data: ja } = await rodar(sb.from('anotacao_ligacoes').select('anotacao_id').eq(coluna, itemId));
    const ligadas = (ja as { anotacao_id: string }[]).map(l => l.anotacao_id);
    let q = filtrarAnotacoes(sb.from('anotacoes').select('id, codigo, titulo, atualizado_em'), { termo, situacao: 'ativas' });
    // Só as que quem lê altera, como privado.altero_a_anotacao (a regra de ligar do banco): o administrador e, na fase de
    // adaptação, toda a equipe alteram todas; os outros, as que criaram, de que são responsáveis ou participantes.
    if (ctx && !ctx.ehAdmin && !equipeEditaTudo(ctx.escritorio)) q = q.or(`criado_por.eq.${uid()},responsavel_id.eq.${uid()},participantes.cs.{${uid()}}`);
    if (ligadas.length) q = q.not('id', 'in', `(${ligadas.join(',')})`);
    const { data } = await rodar(q.order('atualizado_em', { ascending: false }).order('id').limit(ITENS_PARA_LIGAR));
    const achadas = data as Omit<AnotacaoParaLigar, 'itens'>[];
    if (!achadas.length) return [];
    // Quantos itens cada uma já tem (no máximo ITENS_DA_ANOTACAO por anotação: cabem numa leitura).
    const { data: itens } = await rodar(sb.from('anotacao_ligacoes').select('anotacao_id').in('anotacao_id', achadas.map(a => a.id)));
    const contar = (id: string) => (itens as { anotacao_id: string }[]).filter(l => l.anotacao_id === id).length;
    return achadas.map(a => ({ ...a, itens: contar(a.id) }));
  },

  // ---------- ligar a um cartão um item que já existe (#341, etapa 2) ----------
  async demandasParaLigar(f) {
    const q = soOsMeus(sb.from('demandas').select('id, codigo, titulo, cliente_nome, contrato_id, contrato_codigo, prazo, clientes, criado_em'), 'colaboradores');
    return juntarOsAchados((await rodar(paraLigar(q, f, { pessoas: 'clientes', sem: { contratos: 'contrato_id' } }))).data);
  },
  async tarefasParaLigar(f) {
    // O contrato da demanda vem pela regra de leitura das demandas: quem não vê a demanda recebe null.
    type Lida = Omit<TarefaParaEscolher, 'contrato_da_demanda'> & { criado_em: string; demanda: { contrato_id: string | null } | null };
    // "Sem demanda" (#313): sem nenhuma, ou só na contínua (a tarefa avulsa, que sai dela ao ganhar uma demanda de verdade). As
    // contínuas vêm todas, pela função do banco: lidas da tabela, faltariam as dos grupos em que quem lê não está.
    const semDemanda = f.sem === 'demandas';
    const continuas = semDemanda ? (await rpc('demandas_continuas') as string[] | null) ?? [] : [];
    const avulsas = (q: Livre) => semDemanda ? q.or(`demanda_id.is.null${continuas.length ? `,demanda_id.in.(${continuas.join(',')})` : ''}`) : q;
    const ler = async (filtro: (q: Livre) => Livre) => (await rodar(paraLigar(filtro(avulsas(soOsMeus(sb.from('tarefas')
      .select('id, codigo, titulo, pessoa_nome, prazo, demanda_id, demanda_codigo, contrato_id, processo_id, pessoas, criado_em, demanda:demandas(contrato_id)'), 'participantes'))),
      semDemanda ? { ...f, sem: undefined } : f, { pessoas: 'pessoas', sem: { contratos: 'contrato_id', processos: 'processo_id' } }))).data as Lida[];
    // As deste processo e as sem processo: duas leituras, juntas na mesma ordem.
    const listas = f.doProcesso ? await Promise.all([ler(q => q.eq('processo_id', f.doProcesso)), ler(q => q.is('processo_id', null))]) : [await ler(q => q)];
    return juntarOsAchados(...listas).map(({ demanda, ...t }) => ({ ...t, contrato_da_demanda: demanda?.contrato_id ?? null }));
  },
  async compromissosParaLigar(f) {
    const q = soOsMeus(sb.from('compromissos').select('id, codigo, tipo, titulo, data, hora, pessoa_nome, processo_id, processo_numero, pessoas, criado_em'), 'participantes');
    return juntarOsAchados((await rodar(paraLigar(q, f, { pessoas: 'pessoas', sem: { processos: 'processo_id' } }))).data);
  },
  async processosParaPorCliente(f) {
    let q = soOsMeus(sb.from('processos').select('id, codigo, tipo, numero, titulo, cliente_nome, clientes, criado_em'), 'colaboradores');
    // O judicial para ligar ao administrativo (#425): como judicialParaLigar (o arquivado já fica de fora em paraLigar).
    if (f.judicialSemOrigem) q = q.eq('tipo', 'judicial').is('origem_id', null);
    return juntarOsAchados((await rodar(paraLigar(q, f, { pessoas: 'clientes' }))).data);
  },
  async contratosParaLigar(f) {
    // Como privado.altero_o_contrato: o administrador e, na fase de adaptação, toda a equipe alteram todos; os outros, os que criaram,
    // de que são responsáveis ou em que são participantes (a lista de participantes guarda a pessoa do usuário, com o percentual).
    const base = () => sb.from('contratos_da_equipe').select('id, codigo, servico, cliente_nome, criado_em');
    if (!ctx || ctx.ehAdmin || equipeEditaTudo(ctx.escritorio)) return juntarOsAchados((await rodar(paraLigar(base(), f))).data);
    const pessoa = ctx.perfil?.pessoa_id;
    const leituras = await Promise.all([
      rodar(paraLigar(base().or(`criado_por.eq.${uid()},responsavel_id.eq.${uid()}`), f)),
      ...(pessoa ? [rodar(paraLigar(base().contains('participantes', JSON.stringify([{ pessoa_id: pessoa }])), f))] : [])
    ]);
    return juntarOsAchados(...leituras.map(r => r.data));
  },

  // ---------- pastas dos documentos (supabase/migrations/20261118120000_pastas_e_etiquetas_das_anotacoes.sql) ----------
  async pastasListar() {
    const { data } = await rodar(sb.from('anotacao_pastas').select(CAMPOS_PASTA).order('nome'));
    return data as Pasta[];
  },
  async pastaCriar(nome, pastaMaeId) {
    const { data } = await rodar(sb.from('anotacao_pastas').insert({ nome, pasta_mae_id: pastaMaeId, criada_por: uid() }).select(CAMPOS_PASTA).single());
    return data as Pasta;
  },
  // Todo o escritório mexe nas pastas: nenhuma linha mudar quer dizer que um colega já apagou a pasta (PASTA_APAGADA).
  async pastaRenomear(id, nome) {
    conferirQueAPastaExiste((await rodar(sb.from('anotacao_pastas').update({ nome }).eq('id', id).select('id').maybeSingle())).data);
  },
  async pastaMover(id, pastaMaeId) {
    conferirQueAPastaExiste((await rodar(sb.from('anotacao_pastas').update({ pasta_mae_id: pastaMaeId }).eq('id', id).select('id').maybeSingle())).data);
  },
  async pastaExcluir(id) {
    // Com conteúdo, as chaves estrangeiras recusam (erros.ts traduz para "Esvazie a pasta…").
    conferirQueAPastaExiste((await rodar(sb.from('anotacao_pastas').delete().eq('id', id).select('id').maybeSingle())).data);
  },
  // ---------- caixa ----------
  async financeiroContas() {
    const { data } = await rodar(sb.from('financeiro_contas').select(CAMPOS_DA_CONTA).order('criado_em'));
    return data;
  },
  async financeiroContaCriar(dados) {
    const { data } = await rodar(sb.from('financeiro_contas').insert({ ...dados, criado_por: uid() }).select(CAMPOS_DA_CONTA).single());
    return data;
  },
  async financeiroContaAtualizar(id, dados) {
    const { data } = await rodar(sb.from('financeiro_contas').update(dados).eq('id', id).select('id').maybeSingle());
    naoEsta(data);
  },
  // O banco recusa, explicando, a conta ativa e a que teve lançamentos (migração 20261120231028_excluir_conta.sql).
  async financeiroContaExcluir(id) {
    const { data } = await rodar(sb.from('financeiro_contas').delete().eq('id', id).select('id').maybeSingle());
    naoEsta(data);
  },
  financeiroArquivadasComLancamentos: () => rpc('financeiro_arquivadas_com_lancamentos') as Promise<string[]>,
  // Em partes: o saldo do mês soma tudo, e um corte deixaria o saldo final errado sem ninguém ver.
  async financeiroLancamentos(contaId, de, ate) {
    const todos: Lancamento[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('financeiro_lancamentos').select(CAMPOS_DO_LANCAMENTO).eq('conta_id', contaId).is('excluido_em', null).gte('data', de).lte('data', ate)
        .order('data').order('criado_em').order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todos.push(...data);
      if (data.length < LINHAS_POR_CONSULTA) return todos;
    }
  },
  async financeiroAjustesDeSaldo() {
    const todos: Lancamento[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('financeiro_lancamentos').select(CAMPOS_DO_LANCAMENTO).in('categoria', CATEGORIAS_DE_AJUSTE).is('excluido_em', null)
        .order('data', { ascending: false }).order('criado_em', { ascending: false }).order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todos.push(...data);
      if (data.length < LINHAS_POR_CONSULTA) return todos;
    }
  },
  financeiroSaldoAntes: (contaId, data) => rpc('financeiro_saldo_antes', { p_conta: contaId, p_data: data }).then(Number),
  async financeiroLancamentoCriar(dados) {
    const { data } = await rodar(sb.from('financeiro_lancamentos').insert({ ...dados, criado_por: uid() }).select(CAMPOS_DO_LANCAMENTO).single());
    return data;
  },
  async financeiroLancamentoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('financeiro_lancamentos').update(dados).eq('id', id).select('id').maybeSingle());
    naoEsta(data);
  },
  async financeiroLancamentoExcluir(id) {
    const { data } = await rodar(sb.from('financeiro_lancamentos').update({ excluido_em: new Date().toISOString() }).eq('id', id).select('id').maybeSingle());
    naoEsta(data);
  },
  async financeiroLancamentoRestaurar(id) {
    const { data } = await rodar(sb.from('financeiro_lancamentos').update({ excluido_em: null }).eq('id', id).select('id').maybeSingle());
    naoEsta(data);
  },
  financeiroTransferir: ({ de, para, data, valor, descricao }) => rpc('financeiro_transferir', { p_de: de, p_para: para, p_data: data, p_valor: valor, p_descricao: descricao }),
  async financeiroHistorico(lancamentoId) {
    const { data } = await rodar(sb.from('financeiro_historico').select('id, alteracoes, feito_por, em').eq('lancamento_id', lancamentoId).order('em', { ascending: false }).limit(HISTORICO_DO_PROCESSO));
    return data;
  },
  async financeiroDas() {
    const { data } = await rodar(sb.from('financeiro_das').select('mes, aliquota').order('mes'));
    return (data as { mes: string; aliquota: number | string }[]).map(a => ({ mes: a.mes, aliquota: Number(a.aliquota) }));
  },
  async financeiroDasSalvar(mes, aliquota) {
    await rodar(sb.from('financeiro_das').upsert({ mes, aliquota, atualizado_por: uid() }, { onConflict: 'escritorio_id,mes' }));
  },
  // ---------- despesas do escritório (#439) ----------
  async financeiroDespesas(de, ate) {
    const linhas = await emPartes<LinhaDaDespesa>(() => sb.rpc('financeiro_despesas_do_periodo', { p_de: de, p_ate: ate }));
    return linhas.map(({ repeticao_id, frequencia, intervalo, ate: ateQuando, vezes, ...d }) =>
      ({ ...d, valor: Number(d.valor), repeticao: repeticao_id && frequencia ? { frequencia, intervalo: intervalo ?? 1, ate: ateQuando, vezes } : null }));
  },
  async financeiroDespesaCriar({ descricao, valor, vencimento }, r) {
    const feito = await rpc('financeiro_despesa_criar', { p_descricao: descricao, p_valor: valor, p_vencimento: vencimento, p_frequencia: r?.frequencia ?? null,
      p_intervalo: r?.intervalo ?? 1, p_ate: r?.ate ?? null, p_vezes: r?.vezes ?? null }) as { id: string; ids: string[] };
    return { id: feito.id, ids: feito.ids };
  },
  financeiroDespesaMudar: async (id, { descricao, valor, vencimento }, seguintes) =>
    await rpc('financeiro_despesa_mudar', { p_id: id, p_descricao: descricao, p_valor: valor, p_vencimento: vencimento, p_seguintes: seguintes }) as number,
  financeiroDespesaPagar: async (id, data) => { await rpc('financeiro_despesa_pagar', { p_id: id, p_data: data }); },
  financeiroDespesaDesfazerPagamento: async id => { await rpc('financeiro_despesa_desfazer_pagamento', { p_id: id }); },
  financeiroDespesaExcluir: async (id, seguintes) => await rpc('financeiro_despesa_excluir', { p_id: id, p_seguintes: seguintes }) as string[],
  financeiroDespesaRestaurar: async ids => { await rpc('financeiro_despesa_restaurar', { p_ids: ids }); },
  async financeiroDespesaHistorico(id) {
    const { data } = await rodar(sb.from('financeiro_despesas_historico').select('id, alteracoes, feito_por, em').eq('despesa_id', id).order('em', { ascending: false }).order('id', { ascending: false }).limit(HISTORICO_DO_PROCESSO));
    return data;
  },
  // ---------- parcelas, recebimentos e repasses ----------
  async parcelasDoContrato(contratoId) {
    const { data } = await rodar(sb.from('contrato_parcelas').select(CAMPOS_DA_PARCELA).eq('contrato_id', contratoId).is('excluido_em', null).order('numero'));
    return data;
  },
  async parcelasHistorico(contratoId) {
    const { data } = await rodar(sb.from('contrato_parcelas_historico').select('id, alteracoes, feito_por, em').eq('contrato_id', contratoId).order('em', { ascending: false }).limit(HISTORICO_DO_PROCESSO));
    return data;
  },
  async parcelasDaPessoa(pessoaId) {
    const { data: ligados } = await rodar(sb.from('contrato_clientes').select('contrato_id').eq('pessoa_id', pessoaId).limit(CONTRATOS_DA_PESSOA));
    if (!ligados.length) return [];
    // O filtro do contrato arquivado é aqui, então lê até juntar o limite: as arquivadas não podem ocupar o lugar das outras.
    const todas: ParcelaDoEscritorio[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('contrato_parcelas').select(CAMPOS_DA_PARCELA_DO_ESCRITORIO).in('contrato_id', ligados.map((x: { contrato_id: string }) => x.contrato_id)).is('excluido_em', null)
        .order('vencimento', { ascending: false }).order('numero', { ascending: false }).order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todas.push(...(data as unknown as LinhaDaParcela[]).filter(naLista).map(parcelaDoEscritorio));
      if (todas.length >= PARCELAS_DA_PESSOA || data.length < LINHAS_POR_CONSULTA) return todas.slice(0, PARCELAS_DA_PESSOA);
    }
  },
  async parcelasDoPeriodo(de, ate, hoje) {
    // As trazidas de antes do período são as atrasadas: num mês futuro, o que ainda vai vencer não entra.
    const antesDe = hoje < de ? hoje : de;
    const todas: ParcelaDoEscritorio[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('contrato_parcelas').select(CAMPOS_DA_PARCELA_DO_ESCRITORIO).is('excluido_em', null)
        .or(`and(vencimento.gte.${de},vencimento.lte.${ate}),and(recebida_em.is.null,vencimento.lt.${antesDe})`)
        .order('vencimento').order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todas.push(...(data as unknown as LinhaDaParcela[]).filter(naLista).map(parcelaDoEscritorio));
      if (data.length < LINHAS_POR_CONSULTA) return todas;
    }
  },
  async parcelaCriar(contratoId, dados) {
    const { data } = await rodar(sb.from('contrato_parcelas').insert({ contrato_id: contratoId, ...dados, criado_por: uid() }).select(CAMPOS_DA_PARCELA).single());
    return data;
  },
  async parcelaAtualizar(id, dados) {
    const { data } = await rodar(sb.from('contrato_parcelas').update(dados).eq('id', id).select('id').maybeSingle());
    if (!data) throw new Error('Não foi possível: atualize a página e confira.');
  },
  parcelaCorrigirImportada: async (id, d) => { await rpc('parcela_corrigir_importada', { p_parcela: id, p_vencimento: d.vencimento, p_valor: d.valor, p_recebida_em: d.recebida_em, p_recebido: d.recebido }); },
  async parcelaExcluir(id) {
    const { data } = await rodar(sb.from('contrato_parcelas').update({ excluido_em: new Date().toISOString() }).eq('id', id).select('id').maybeSingle());
    if (!data) throw new Error('Não foi possível: atualize a página e confira.');
  },
  async parcelaRestaurar(id) {
    const { data } = await rodar(sb.from('contrato_parcelas').update({ excluido_em: null }).eq('id', id).select('id').maybeSingle());
    if (!data) throw new Error('Não foi possível: atualize a página e confira.');
  },
  parcelasGerar: contratoId => rpc('contrato_gerar_parcelas', { p_contrato: contratoId }),
  parcelasRefazer: contratoId => rpc('contrato_refazer_parcelas', { p_contrato: contratoId }),
  parcelasDesfazerRefazer: async (contratoId, r) => { await rpc('contrato_desfazer_refazer', { p_contrato: contratoId, p_excluidas: r.excluidas, p_novas: r.novas }); },
  parcelasMotivoDoVazio: contratoId => rpc('contrato_parcelas_motivo_do_vazio', { p_contrato: contratoId }),
  financeiroParaReceber: (parcelaId, data) => rpc('financeiro_para_receber', { p_parcela: parcelaId, p_data: data }),
  financeiroReceber: ({ parcela, data, valor, conta, taxa, categoria, forma, bancoRecebido, bancoEnvio, parte, percentuais }) => rpc('financeiro_receber_completo', {
    p_parcela: parcela, p_data: data, p_valor: valor, p_conta: conta, p_taxa: taxa, p_categoria: categoria ?? null, p_forma: forma ?? null,
    p_banco_recebido: bancoRecebido ?? null, p_banco_envio: bancoEnvio ?? null, p_parte: parte ?? null, p_percentuais: percentuais ?? null
  }),
  async financeiroRecebimento(id) {
    const { data } = await rodar(sb.from('financeiro_recebimentos').select(CAMPOS_DO_RECEBIMENTO).eq('id', id).maybeSingle());
    return data;
  },
  async financeiroContratosDaCarteira() {
    const todas: ContratoDaCarteira[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('contratos').select('id, codigo, categoria, responsavel_id, assinado_em, valor, descontos, objetos').is('arquivado_em', null)
        .order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todas.push(...(data as ContratoDaCarteira[]));
      if (data.length < LINHAS_POR_CONSULTA) return todas;
    }
  },
  financeiroRecebimentoTemPagamento: async recebimentoId => await rpc('financeiro_recebimento_tem_pagamento', { p_recebimento: recebimentoId }) as boolean,
  financeiroCorrigirRecebimento: (recebimentoId, { data, valor, conta, taxa, categoria, forma, bancoRecebido, bancoEnvio, parte, percentuais, motivo }) => rpc('financeiro_corrigir_recebimento', {
    p_recebimento: recebimentoId, p_data: data, p_valor: valor, p_conta: conta, p_taxa: taxa, p_categoria: categoria ?? null, p_forma: forma ?? null,
    p_banco_recebido: bancoRecebido ?? null, p_banco_envio: bancoEnvio ?? null, p_parte: parte ?? null, p_percentuais: percentuais ?? null, p_motivo: motivo
  }),
  financeiroLancarCorrecao: ({ recebimento, data, valor, conta, motivo }) => rpc('financeiro_lancar_correcao', { p_recebimento: recebimento, p_data: data, p_valor: valor, p_conta: conta, p_motivo: motivo }),
  async financeiroRecebimentosDoPeriodo(de, ate) {
    const todos: RecebimentoDoPeriodo[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('financeiro_recebimentos').select(CAMPOS_DO_RECEBIMENTO + ', responsavel_id').is('estornado_em', null)
        .gte('data', de).lte('data', ate).order('data').order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todos.push(...(data as RecebimentoDoPeriodo[]));
      if (data.length < LINHAS_POR_CONSULTA) return todos;
    }
  },
  async financeiroRecebimentoDoLancamento(lancamentoId) {
    // O recebimento gera a entrada e, às vezes, a saída da taxa da máquina: os dois lançamentos levam a ele.
    const { data } = await rodar(sb.from('financeiro_recebimentos').select(CAMPOS_DO_RECEBIMENTO).or(`lancamento_id.eq.${lancamentoId},lancamento_taxa_id.eq.${lancamentoId}`).is('estornado_em', null).maybeSingle());
    return data;
  },
  conferenciaListar: async (ano, responsavel) => await rpc('financeiro_conferencia_listar', { p_ano: ano, p_responsavel: responsavel }) as LinhaDaConferencia[],
  conferenciaResumo: async () => await rpc('financeiro_conferencia_resumo') as ResumoDaConferencia[],
  conferenciaMarcar: async (id, situacao, observacao) => { await rpc('financeiro_conferencia_marcar', { p_linha: id, p_situacao: situacao, p_observacao: observacao }); },
  conferenciaCorrigir: async (id, data, valor) => { await rpc('financeiro_conferencia_corrigir', { p_linha: id, p_data: data, p_valor: valor }); },
  async conferenciaHistorico(id) {
    const { data } = await rodar(sb.from('financeiro_conferencia_historico').select('id, alteracoes, feito_por, em').eq('conferencia_id', id).order('em', { ascending: false }).limit(HISTORICO_DO_PROCESSO));
    return data;
  },
  financeiroMeusValores: async (de, ate) => await rpc('financeiro_meus_valores', { p_de: de, p_ate: ate }) as MeuValor[],
  financeiroAPassar: async (de, ate) => await rpc('financeiro_a_passar', { p_de: de, p_ate: ate }) as ValorAPassar[],
  financeiroTerceiroMarcarPago: async (recebimento, pessoa, data) => { await rpc('financeiro_terceiro_marcar_pago', { p_recebimento: recebimento, p_pessoa: pessoa, p_data: data }); },
  financeiroTerceiroDesfazerPago: async (recebimento, pessoa) => { await rpc('financeiro_terceiro_desfazer_pago', { p_recebimento: recebimento, p_pessoa: pessoa }); },
  financeiroEstornar: async id => { await rpc('financeiro_estornar', { p_recebimento: id }); },
  financeiroRestaurarRecebimento: async id => { await rpc('financeiro_restaurar_recebimento', { p_recebimento: id }); },
  async financeiroRepasses(de, ate) {
    const todos: Repasse[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('financeiro_repasses').select(CAMPOS_DO_REPASSE).is('cancelado_em', null)
        .or(`pago_em.is.null,and(pago_em.gte.${de},pago_em.lte.${ate})`).order('criado_em').order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todos.push(...data);
      if (data.length < LINHAS_POR_CONSULTA) return todos;
    }
  },
  financeiroPagarRepasse: async (id, conta, data) => { await rpc('financeiro_pagar_repasse', { p_repasse: id, p_conta: conta, p_data: data }); },
  financeiroDesfazerPagamento: async id => { await rpc('financeiro_desfazer_pagamento', { p_repasse: id }); },
  financeiroLucro: async () => await rpc('financeiro_lucro') as MovimentoDoLucro,
  financeiroPagarLucro: async ({ pessoa, conta, data, valor, descricao }) =>
    await rpc('financeiro_pagar_lucro', { p_pessoa: pessoa, p_conta: conta, p_data: data, p_valor: valor, p_descricao: descricao }) as string,
  financeiroDesfazerLucro: async id => { await rpc('financeiro_desfazer_lucro', { p_retirada: id }); },
  financeiroRestaurarLucro: async id => { await rpc('financeiro_restaurar_lucro', { p_retirada: id }); },
  async financeiroSocios() {
    const { data } = await rodar(sb.from('financeiro_socios').select(CAMPOS_DO_SOCIO).is('excluido_em', null).order('desde', { ascending: false }));
    return (data as unknown as LinhaDoSocio[]).map(socioLido);
  },
  async financeiroSocioCriar(dados) {
    const { data } = await rodar(sb.from('financeiro_socios').insert({ ...dados, criado_por: uid() }).select(CAMPOS_DO_SOCIO).single());
    return socioLido(data as unknown as LinhaDoSocio);
  },
  async financeiroSocioAtualizar(id, dados) {
    const { data } = await rodar(sb.from('financeiro_socios').update(dados).eq('id', id).select('id').maybeSingle());
    if (!data) throw new Error('Não foi possível: atualize a página e confira.');
  },
  async financeiroSocioExcluir(id) {
    const { data } = await rodar(sb.from('financeiro_socios').update({ excluido_em: new Date().toISOString() }).eq('id', id).select('id').maybeSingle());
    if (!data) throw new Error('Não foi possível: atualize a página e confira.');
  },
  async financeiroSocioRestaurar(id) {
    const { data } = await rodar(sb.from('financeiro_socios').update({ excluido_em: null }).eq('id', id).select('id').maybeSingle());
    if (!data) throw new Error('Não foi possível: atualize a página e confira.');
  },
  async financeiroAjustes() {
    const { data } = await rodar(sb.from('financeiro_ajustes').select('id, alteracoes, feito_por, em').order('em', { ascending: false }).limit(HISTORICO_DO_PROCESSO));
    return data;
  },
  // A regra RLS da cópia escondida (#284) só mostra as linhas do escritório a um administrador; a cópia (jsonb) não vem: a tela não a mostra.
  async financeiroExcluidos() {
    const linhas = await emPartes<RecebimentoExcluido>(() => sb.from('financeiro_excluidos')
      .select('id, contrato_codigo, tipo, parcela_numero, data, valor, conta_nome, estornado, excluido_por, excluido_em')
      .order('excluido_em', { ascending: false }).order('id', { ascending: false }));
    return linhas.map(r => ({ ...r, valor: Number(r.valor) }));
  },

  // ---------- painel de processos ----------
  processosPainel: ({ hoje, meus }) => {
    const { ate_prazos, ate_marcados } = datasDoPainel(hoje);
    return rpc('painel_de_processos', { p_hoje: hoje, p_ate_prazos: ate_prazos, p_ate_marcados: ate_marcados, p_meus: meus, p_limite: ITENS_POR_LISTA, p_ultimos: ULTIMOS_ANDAMENTOS });
  },
  async processosDiasParadoSalvar(dias) { await rpc('dias_processo_parado_salvar', { p_dias: dias }); },
  // Os gráficos do painel (#401): os processos da pessoa (ou todos os que quem está logado vê), e os prazos, andamentos e trocas de
  // coluna deles no período. Em partes, porque passam do máximo de uma consulta; os de outros processos ficam de fora aqui.
  async processosGraficos({ hoje, pessoa }) {
    if (pessoa && !UUID.test(pessoa)) return { processos: [], prazos: [], andamentos: [], mudancas: [] };
    const { desde, ate_prazos } = periodoDosGraficos(hoje);
    const deQuem = (q: Livre) => pessoa ? q.or(`responsavel_id.eq.${pessoa},colaboradores.cs.{${pessoa}}`) : q;
    const [processos, prazos, andamentos, historico] = await Promise.all([
      emPartes<ProcessoNosGraficos>(() => deQuem(sb.from('processos').select('id, tipo, etapa_id, distribuicao, criado_em, arquivado_em')).order('id')),
      emPartes<{ processo_id: string; final: string }>(() => sb.from('processo_prazos').select('processo_id, final').is('excluido_em', null).is('concluido_em', null).lte('final', ate_prazos).order('id')),
      emPartes<{ processo_id: string; data: string }>(() => sb.from('processo_andamentos').select('processo_id, data').is('excluido_em', null).gte('data', desde).lte('data', hoje).order('id')),
      emPartes<{ processo_id: string; em: string; etapa: { de: string | null; para: string | null } }>(() => sb.from('processo_historico')
        .select('processo_id, em, etapa:alteracoes->etapa').gte('em', desde).not('alteracoes->etapa', 'is', null).order('id'))
    ]);
    const todos = new Set(processos.map(p => p.id)), ativos = new Set(processos.filter(p => !p.arquivado_em).map(p => p.id));
    return {
      processos,
      prazos: prazos.filter(z => ativos.has(z.processo_id)),
      andamentos: andamentos.filter(a => todos.has(a.processo_id)),
      mudancas: historico.filter(h => todos.has(h.processo_id)).map(h => ({ processo_id: h.processo_id, em: h.em, de: h.etapa?.de ?? null, para: h.etapa?.para ?? null }))
    };
  },

  // ---------- processos ----------
  async processosListar(f) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    const q = filtrarProcessos(sb.from('processos').select(comEtiquetas(CAMPOS_PROCESSO_LISTA, 'processos', f), { count: 'exact' }), f);
    const { data, count } = await rodar(ordenarProcessos(q, f.ordem && f.ordem !== 'manual' ? f.ordem : 'novos').range(de, de + por - 1));
    return { linhas: data, total: count || 0 };
  },
  async processosDaEtapa(etapaId, f, deslocamento = 0, limite = POR_COLUNA) {
    let q = filtrarProcessos(sb.from('processos').select(comEtiquetas(CAMPOS_PROCESSO_LISTA, 'processos', f), { count: 'exact' }), f);
    q = etapaId ? q.eq('etapa_id', etapaId) : q.is('etapa_id', null);
    const { data, count } = await rodar(ordenarProcessos(q, f.ordem || 'manual').range(deslocamento, deslocamento + limite - 1));
    return { linhas: data, total: count || 0 };
  },
  async processoObter(id) {
    const { data } = await rodar(sb.from('processos').select(CAMPOS_PROCESSO).eq('id', id).maybeSingle());
    return data ? processoComClientes(data) : null;
  },
  // O código é dado pelo banco ao gravar.
  async processoCriar(dados) {
    const { data } = await rodar(sb.from('processos').insert({ ...dados, criado_por: uid() }).select('id, codigo').single());
    return data;
  },
  async processoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('processos').update(dados).eq('id', id).select('id, codigo').single());
    return data;
  },
  async processosArquivar(ids, arquivar = true) {
    const { data } = await rodar(sb.from('processos')
      .update({ arquivado_em: arquivar ? new Date().toISOString() : null, arquivado_por: arquivar ? uid() : null })
      .in('id', ids).select('id'));
    return data.length;
  },
  async processosExcluir(ids) {
    const { data } = await rodar(sb.from('processos').delete().in('id', ids).select('id'));
    const excluidas = data.length;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: excluidas < ids.length ? 'Só processos arquivados podem ser excluídos, por quem os criou ou por um administrador.' : '' };
  },
  async processoMover(id, etapaId, ordem) {
    conferirQueMudou((await rodar(sb.from('processos').update({ etapa_id: etapaId, etapa_ordem: ordem }).eq('id', id).select('id').maybeSingle())).data);
  },
  async faseDeAdaptacaoDefinir(ligada) {
    await rpc('fase_de_adaptacao_definir', { p_ligada: ligada });
    ctx = null;   // os módulos do escritório mudaram: a próxima leitura busca de novo
  },
  async cartaoSair(modulo, id) {
    await rpc('cartao_sair', { p_modulo: modulo, p_id: id });
  },
  async processoMeIncluir(id, como) {
    await rpc('processo_me_incluir', { p_processo: id, p_como: como });
  },
  async processoHistorico(id) {
    const { data } = await rodar(sb.from('processo_historico').select('id, alteracoes, feito_por, em')
      .eq('processo_id', id).order('em', { ascending: false }).limit(HISTORICO_DO_PROCESSO));
    return data;
  },
  async processosDaPessoa(pessoaId, perfilId = null) {
    const campos = 'id, codigo, tipo, numero, titulo, cliente_nome, etapa_id, arquivado_em, criado_em, clientes, responsavel_id, colaboradores';
    const filtros = [`clientes.cs.{${pessoaId}}`, ...(perfilId ? [`responsavel_id.eq.${perfilId}`, `colaboradores.cs.{${perfilId}}`] : [])];
    // Os processos em que ela é cliente ou da equipe e, à parte, os em que tem um papel (#316): a regra de leitura do processo vale nos dois.
    const [{ data }, { data: partes }] = await Promise.all([
      rodar(sb.from('processos').select(campos).or(filtros.join(',')).order('criado_em', { ascending: false }).limit(PROCESSOS_LIGADOS)),
      rodar(sb.from('processo_partes').select(`papel, processo:processos!inner(${campos})`).eq('pessoa_id', pessoaId).limit(PROCESSOS_LIGADOS))
    ]);
    return processosComPartes(data, partes, pessoaId, perfilId);
  },
  async processoPartes(processoId) {
    const { data } = await rodar(sb.from('processo_partes').select(CAMPOS_PARTE).eq('processo_id', processoId).order('criado_em').order('id'));
    return data;
  },
  async processoParteIncluir(processoId, pessoaId, papel) {
    const { data } = await rodar(sb.from('processo_partes').insert({ processo_id: processoId, pessoa_id: pessoaId, papel, criado_por: uid() }).select(CAMPOS_PARTE).single());
    return data;
  },
  async processoParteRetirar(id) {
    conferirQueMudou((await rodar(sb.from('processo_partes').delete().eq('id', id).select('id').maybeSingle())).data);
  },
  async processosRelacionados(processoId) {
    const { data: aberto } = await rodar(sb.from('processos').select('id, origem_id, ligacao').eq('id', processoId).maybeSingle());
    if (!aberto) return [];
    const filtros = [`origem_id.eq.${processoId}`, ...(aberto.origem_id ? [`id.eq.${aberto.origem_id}`] : [])];
    // Os ligados depois, de qualquer tipo (#440): cada ponta vem pela regra de leitura dos processos, e a que quem lê não vê chega null.
    const campos = 'id, codigo, tipo, numero, titulo, cliente_nome, etapa_id, arquivado_em, criado_em';
    const [{ data }, { data: ligacoes }] = await Promise.all([
      rodar(sb.from('processos').select(CAMPOS_PROCESSO_RELACIONADO).or(filtros.join(',')).limit(PROCESSOS_LIGADOS)),
      rodar(sb.from('processos_relacionados').select(`processo_a, a:processos!processos_relacionados_a(${campos}), b:processos!processos_relacionados_b(${campos})`)
        .or(`processo_a.eq.${processoId},processo_b.eq.${processoId}`).order('criado_em').limit(PROCESSOS_LIGADOS))
    ]);
    type Ponta = Omit<ProcessoRelacionado, 'relacao'> | null;
    const outros = (ligacoes as { processo_a: string; a: Ponta; b: Ponta }[]).flatMap(l => {
      const outro = l.processo_a === processoId ? l.b : l.a;
      return outro ? [outro] : [];
    });
    return comOsRelacionados(relacionadosDoProcesso(data, aberto), outros);
  },
  async processoRelacionar(processoId, outroId) {
    // O mesmo par, em qualquer sentido, é a mesma linha: a repetida o banco descarta, e ela não volta na resposta.
    const [processo_a, processo_b] = parDaRelacao(processoId, outroId);
    const { data } = await rodar(sb.from('processos_relacionados').upsert({ processo_a, processo_b, criado_por: uid() },
      { onConflict: 'processo_a,processo_b', ignoreDuplicates: true }).select('processo_a'));
    return data.length > 0;
  },
  async processoDesrelacionar(processoId, outroId) {
    // A regra do banco não apaga o que a pessoa não pode desfazer: nenhuma linha sai, e a tela precisa saber.
    const [a, b] = parDaRelacao(processoId, outroId);
    conferirQueMudou((await rodar(sb.from('processos_relacionados').delete().eq('processo_a', a).eq('processo_b', b).select('processo_a').maybeSingle())).data);
  },
  // A ligação do judicial ao administrativo (#425), pelas funções da migração processo_judicial_do_administrativo.
  async processoJudicialLigar(administrativoId, judicialId) {
    await rpc('processo_judicial_ligar', { p_administrativo: administrativoId, p_judicial: judicialId });
  },
  async processoJudicialDesligar(judicialId) {
    await rpc('processo_judicial_desligar', { p_judicial: judicialId });
  },
  async processoOpcoes() {
    const { data } = await rodar(sb.from('processo_opcoes').select('id, campo, valor').order('valor'));
    return data;
  },
  async processoOpcaoCriar(campo, valor) {
    const { data } = await rodar(sb.from('processo_opcoes').insert({ campo, valor: valor.trim() }).select('id, campo, valor').single());
    return data;
  },
  async processoOpcaoExcluir(id) {
    await rodar(sb.from('processo_opcoes').delete().eq('id', id));
  },
  // ---------- os papéis escritos pela equipe (supabase/migrations/20261125144809_papel_escrito.sql, #443) ----------
  async processoPapeisEscritos() {
    // Em ordem alfabética do português, aqui, como no fictício: a ordem do banco separa as maiúsculas e os acentos de outro jeito.
    const { data } = await rodar(sb.from('processo_papeis').select('id, nome'));
    return (data as { id: string; nome: string }[]).toSorted((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  },
  async processoPapelEscritoTirar(id) {
    // A regra do banco não apaga o papel para quem não é administrador: nenhuma linha sai, e a tela precisa saber.
    conferirQueMudou((await rodar(sb.from('processo_papeis').delete().eq('id', id).select('id').maybeSingle())).data);
  },
  async processoPapeisIncluir(nomes) {
    // A função do banco limpa cada nome e deixa como está o que já está na lista.
    if (nomes.length) await rpc('processo_papeis_incluir', { p_nomes: nomes });
  },
  async processoCampos() {
    const { data } = await rodar(sb.from('processo_campos').select(CAMPOS_DO_CAMPO).order('criado_em'));
    return data;
  },
  async processoCampoCriar(dados) {
    const { data } = await rodar(sb.from('processo_campos').insert(dados).select(CAMPOS_DO_CAMPO).single());
    return data;
  },
  async processoCampoAtualizar(id, dados) {
    const { data } = await rodar(sb.from('processo_campos').update(dados).eq('id', id).select(CAMPOS_DO_CAMPO).single());
    return data;
  },
  async processoCampoExcluir(id) {
    const { data } = await rodar(sb.from('processo_campos').delete().eq('id', id).select('id'));
    return data.length > 0;
  },
  async processoSugestoes(tipo) {
    const { data } = await rodar(sb.from('processos').select('orgao, comarca, vara').eq('tipo', tipo).order('atualizado_em', { ascending: false }).limit(PROCESSOS_PARA_SUGERIR));
    return { orgaos: semRepetir(data, 'orgao'), comarcas: semRepetir(data, 'comarca'), varas: semRepetir(data, 'vara') };
  },

  // ---------- tarefas ----------
  async tarefasListar(f = {}) {
    const por = f.porPagina || POR_PAGINA, de = (f.pagina || 0) * por;
    const q = filtrarTarefas(deTarefas(comEtiquetas(CAMPOS_TAREFA_LISTA, 'tarefas', f), f), f);
    const { data, count } = await rodar(ordenarPeloTitulo(q, f.ordem && f.ordem !== 'manual' ? f.ordem : 'novos').range(de, de + por - 1));
    return { linhas: await comAsOutrasDemandas(data), total: count || 0 };
  },
  async tarefasDaEtapa(etapaId, f = {}, deslocamento = 0, limite = POR_COLUNA) {
    let q = filtrarTarefas(deTarefas(comEtiquetas(CAMPOS_TAREFA_LISTA, 'tarefas', f), f), f);
    q = etapaId ? q.eq('etapa_id', etapaId) : q.is('etapa_id', null);
    const { data, count } = await rodar(ordenarPeloTitulo(q, f.ordem || 'manual').range(deslocamento, deslocamento + limite - 1));
    return { linhas: await comAsOutrasDemandas(data), total: count || 0 };
  },
  async tarefaObter(id) {
    const { data } = await rodar(sb.from('tarefas').select(CAMPOS_TAREFA).eq('id', id).maybeSingle());
    return data ? tarefaCompleta(data) : null;
  },
  // O código é dado pelo banco ao gravar.
  async tarefaCriar(dados) {
    const { data } = await rodar(sb.from('tarefas').insert({ ...inicioVazioComoNulo(dados), criado_por: uid() }).select('id, codigo').single());
    return data;
  },
  async tarefaAtualizar(id, dados) {
    const { data } = await rodar(sb.from('tarefas').update(inicioVazioComoNulo(dados)).eq('id', id).select('id, codigo').single());
    return data;
  },
  async tarefasArquivar(ids, arquivar = true) {
    const { data } = await rodar(sb.from('tarefas')
      .update({ arquivado_em: arquivar ? new Date().toISOString() : null, arquivado_por: arquivar ? uid() : null })
      .in('id', ids).select('id'));
    return data.length;
  },
  async tarefasExcluir(ids) {
    const { data } = await rodar(sb.from('tarefas').delete().in('id', ids).select('id'));
    const excluidas = data.length;
    return { excluidas, naoExcluidas: ids.length - excluidas, motivo: excluidas < ids.length ? 'Só tarefas arquivadas podem ser excluídas, por quem as criou ou por um administrador.' : '' };
  },
  // Devolve a coluna em que a tarefa ficou: a que precisa de aprovação, concluída por quem não aprova, vai para a de aprovação (#313).
  async tarefaMover(id, etapaId, ordem) {
    const { data } = await rodar(sb.from('tarefas').update({ etapa_id: etapaId, etapa_ordem: ordem }).eq('id', id).select('etapa_id').maybeSingle());
    conferirQueMudou(data);
    return (data as { etapa_id: string | null }).etapa_id;
  },
  // A aprovação interna (#313): public.tarefa_aprovar e public.tarefa_devolver conferem quem aprova e devolvem a coluna nova.
  tarefaAprovar: id => rpc('tarefa_aprovar', { p_id: id }),
  tarefaDevolver: (id, comentario) => rpc('tarefa_devolver', { p_id: id, p_comentario: comentario }),
  async tarefaHistorico(id) {
    const { data } = await rodar(sb.from('tarefa_historico').select('id, alteracoes, feito_por, em')
      .eq('tarefa_id', id).order('em', { ascending: false }).limit(100));
    return data;
  },
  // Responsável e participante numa consulta (pelo usuário); pessoa ligada pela lista de pessoas (vem de tarefa_pessoas).
  async tarefasDaPessoa(pessoaId, perfilId = null) {
    const filtros = [`pessoas.cs.{${pessoaId}}`, ...(perfilId ? [`responsavel_id.eq.${perfilId}`, `participantes.cs.{${perfilId}}`] : [])];
    const { data } = await rodar(sb.from('tarefas').select(CAMPOS_TAREFA_LIGADA).or(filtros.join(','))
      .order('criado_em', { ascending: false }).limit(TAREFAS_LIGADAS));
    return (data as TarefaParaLigar[]).map(tarefaLigada(pessoaId, perfilId));
  },
  // As tarefas ligadas a esta demanda (ou contrato) como uma das várias (#283): pela lista e, na tarefa gravada sem ela, pelo principal.
  async tarefasDaDemanda(demandaId) {
    const { data } = await rodar(naOrdemDoQuadro(sb.from('tarefas').select(CAMPOS_TAREFA_LIGADA).or(`demanda_id.eq.${demandaId},demanda_ids.cs.{${demandaId}}`)));
    return (data as TarefaParaLigar[]).map(tarefaLigada('', null));
  },
  async tarefasDoContrato(contratoId) {
    const { data } = await rodar(naOrdemDoQuadro(sb.from('tarefas').select(CAMPOS_TAREFA_LIGADA).or(`contrato_id.eq.${contratoId},contrato_ids.cs.{${contratoId}}`)));
    return (data as TarefaParaLigar[]).map(tarefaLigada('', null));
  },
  // Duas leituras de tarefas (as não arquivadas e as arquivadas concluídas no período), juntas sem repetir; o tempo, desde a meia-noite
  // do primeiro dia. As regras de leitura do banco já deixam só o que quem está logado vê (o tempo dos outros, só o administrador).
  async tarefasGraficos({ desde, pessoa }) {
    if (pessoa && !UUID.test(pessoa)) return { tarefas: [], tempos: [] };
    const inicio = inicioDoDia(desde);
    const deQuem = (q: Livre) => pessoa ? q.or(`responsavel_id.eq.${pessoa},participantes.cs.{${pessoa}}`) : q;
    const campos = 'id, etapa_id, concluida_em, arquivado_em';
    const [abertas, arquivadas, tempos] = await Promise.all([
      emPartes<TarefaNosGraficos>(() => deQuem(sb.from('tarefas').select(campos)).is('arquivado_em', null).order('id')),
      emPartes<TarefaNosGraficos>(() => deQuem(sb.from('tarefas').select(campos)).not('arquivado_em', 'is', null).gte('concluida_em', inicio).order('id')),
      emPartes<{ inicio: string; segundos: number }>(() => {
        const q = sb.from('tarefa_tempos').select('inicio, segundos').gte('inicio', inicio).order('id');
        return pessoa ? q.eq('perfil_id', pessoa) : q;
      })
    ]);
    return { tarefas: [...abertas, ...arquivadas], tempos };
  },

  // ---------- tempo nas tarefas ----------
  async tempoIniciar(tarefaId, inicio, segundos) {
    const { data } = await rodar(sb.from('tarefa_tempos').insert({ tarefa_id: tarefaId, inicio, segundos, perfil_id: uid() }).select('id').single());
    return data.id;
  },
  // Sem linha mudada, o registro foi apagado; com a recusa PERIODO_CORRIGIDO, ele foi corrigido: nos dois, o cronômetro abre outro período.
  async tempoGravar(id, segundos) {
    try {
      const { data } = await rodar(sb.from('tarefa_tempos').update({ segundos }).eq('id', id).select('id'));
      return data.length > 0;
    } catch (e) {
      if ((e as Error).message === PERIODO_CORRIGIDO) return false;
      throw e;
    }
  },
  async tempoAjustar(tarefaId, segundos, motivo) {
    await rodar(sb.from('tarefa_tempos').insert({ tarefa_id: tarefaId, segundos, ajuste: true, motivo: motivo.trim(), perfil_id: uid() }));
  },
  // A correção manda um corrigido_em novo: é o que diz ao banco que é uma correção (ele põe o instante de agora e quem corrigiu).
  // Sem linha mudada, a regra do banco não deixou: o registro é de outra pessoa (e quem pede não é administrador) ou não existe mais.
  async tempoCorrigir(id, { segundos, inicio, motivo }) {
    const { data } = await rodar(sb.from('tarefa_tempos')
      .update({ segundos, inicio, motivo_da_correcao: motivo.trim(), corrigido_em: new Date().toISOString() }).eq('id', id).select('id'));
    if (!data.length) throw new Error(REGISTRO_DE_TEMPO_INTOCAVEL);
  },
  async tempoApagar(id) {
    const { data } = await rodar(sb.from('tarefa_tempos').delete().eq('id', id).select('id'));
    if (!data.length) throw new Error(REGISTRO_DE_TEMPO_INTOCAVEL);
  },
  async tempoDevolver(tarefaId, r) {
    const { data } = await rodar(sb.rpc('tempo_devolver', { p_tarefa: tarefaId, p_perfil: r.perfil_id, p_inicio: r.inicio, p_segundos: r.segundos,
      p_ajuste: r.ajuste, p_motivo: r.motivo }));
    return Number(data);
  },
  // Os registros que a regra de leitura deixa ver (os da pessoa; os de todos, para administradores) e o resumo da
  // equipe, que o banco calcula sem abrir as durações de cada um.
  async tempoDaTarefa(tarefaId) {
    const [{ data: registros }, { data: resumo }] = await Promise.all([
      rodar(sb.from('tarefa_tempos').select(CAMPOS_TEMPO).eq('tarefa_id', tarefaId).order('inicio')),
      rodar(sb.rpc('resumo_do_tempo', { p_tarefa: tarefaId }))
    ]);
    const linhas = resumo as { perfil_id: string | null; percentual: number; total: number }[];
    return { registros, equipe: linhas.map(l => ({ perfil_id: l.perfil_id, percentual: Number(l.percentual) })), total: Number(linhas[0]?.total ?? 0) };
  },
  async tempoDaDemanda(demandaId) {
    const { data } = await rodar(sb.rpc('tempo_da_demanda', { p_demanda: demandaId }));
    return Number(data ?? 0);
  },
  // Os dias viram instantes no fuso do aparelho: "esta semana" é a semana de quem está olhando.
  async tempoPorTarefa(perfilId, de, ate) {
    const { data } = await rodar(sb.rpc('tempo_por_tarefa', { p_perfil: perfilId, p_de: inicioDoDia(de), p_ate: inicioDoDia(ate) }));
    return (data as TempoNaTarefaDoPeriodo[]).map(l => ({ ...l, segundos: Number(l.segundos) }));
  },

  // ---------- perfil profissional ----------
  async perfilProfissional(perfilId) {
    const { data } = await rodar(sb.from('perfil_profissional').select(CAMPOS_PERFIL_PROFISSIONAL).eq('perfil_id', perfilId));
    return data[0] ?? perfilVazio(perfilId);
  },
  // Altera se já existe; se não, cria. (O upsert do Supabase mandaria também perfil_id, que ninguém altera.)
  async perfilProfissionalSalvar(perfilId, campos) {
    const { data } = await rodar(sb.from('perfil_profissional').update(campos).eq('perfil_id', perfilId).select('perfil_id'));
    if (!data.length) await rodar(sb.from('perfil_profissional').insert({ perfil_id: perfilId, ...campos }));
  },

  // ---------- foto do perfil ----------
  async fotoDoPerfil(perfilId) {
    const { data } = await rodar(sb.from('perfil_profissional').select('foto_em').eq('perfil_id', perfilId));
    const em = data[0]?.foto_em;
    if (!em || !ctx?.perfil) return null;
    const [grande, pequena] = await linksDasFotos([FOTO_GRANDE, FOTO_PEQUENA].map(lado => caminhoDaFoto(ctx!.perfil!.escritorio_id, perfilId, lado)));
    return grande && pequena ? { grande, pequena, em } : null;
  },
  // Os dois arquivos primeiro; a data no perfil só depois que os dois chegaram.
  async fotoSalvar(perfilId, grande, pequena) {
    if (!ctx?.perfil) throw new Error('Entre de novo para enviar a foto.');
    const opcoes = { contentType: 'image/avif', upsert: true, cacheControl: '3600' };
    for (const [lado, arquivo] of [[FOTO_GRANDE, grande], [FOTO_PEQUENA, pequena]] as const) {
      await rodar(fotos.upload(caminhoDaFoto(ctx.perfil.escritorio_id, perfilId, lado), arquivo, opcoes));
    }
    const foto_em = new Date().toISOString();
    const { data } = await rodar(sb.from('perfil_profissional').update({ foto_em }).eq('perfil_id', perfilId).select('perfil_id'));
    if (!data.length) await rodar(sb.from('perfil_profissional').insert({ perfil_id: perfilId, foto_em }));
  },
  async fotoRemover(perfilId) {
    if (!ctx?.perfil) throw new Error('Entre de novo para tirar a foto.');
    await rodar(sb.from('perfil_profissional').update({ foto_em: null }).eq('perfil_id', perfilId));
    await rodar(fotos.remove([FOTO_GRANDE, FOTO_PEQUENA].map(lado => caminhoDaFoto(ctx!.perfil!.escritorio_id, perfilId, lado))));
  },

  // ---------- listas das demandas, das tarefas e dos contratos ----------
  async listasDoCartao(modulo, id) {
    const { data } = await rodar(sb.from('demanda_listas').select(SELECAO_DA_LISTA).eq(DONO_DA_LISTA[modulo], id).order('ordem').order('criado_em'));
    return (data as ListaDoCartao[]).map(listaLida);
  },
  // No fim das listas do cartão, com os grupos e os itens, numa vez só (checklist_criar). A árvore vai pelo plano de gruposDaLista.
  async listaCriar(modulo, id, nome, arvore = []) {
    const { grupos, itens } = planoDoChecklist(arvore);
    const listaId = await rpc('checklist_criar', { p_cartao: modulo, p_id: id, p_nome: nome, p_grupos: grupos, p_itens: itens }) as string;
    const { data } = await rodar(sb.from('demanda_listas').select(SELECAO_DA_LISTA).eq('id', listaId).single());
    return listaLida(data);
  },
  async listaAtualizar(id, campos) { await rodar(sb.from('demanda_listas').update(campos).eq('id', id)); },
  async listaExcluir(id) { await rodar(sb.from('demanda_listas').delete().eq('id', id)); },
  async grupoDoChecklistCriar(listaId, nome, { pai_id, ordem }) {
    const { data } = await rodar(sb.from('demanda_lista_grupos').insert({ lista_id: listaId, nome, pai_id, ordem }).select(CAMPOS_GRUPO_LISTA).single());
    return data;
  },
  async grupoDoChecklistAtualizar(id, { nome }) { await rodar(sb.from('demanda_lista_grupos').update({ nome }).eq('id', id)); },
  // Os subgrupos e os itens de dentro vão junto (on delete cascade).
  async grupoDoChecklistExcluir(id) { await rodar(sb.from('demanda_lista_grupos').delete().eq('id', id)); },
  async itemCriar(listaId, texto, onde) {
    const { pai_id, ordem } = onde ?? { pai_id: null, ordem: await ordemNoFimDoChecklist(listaId) };
    const { data } = await rodar(sb.from('demanda_lista_itens').insert({ lista_id: listaId, texto, grupo_id: pai_id, ordem })
      .select(CAMPOS_ITEM_LISTA).single());
    return data;
  },
  // Marcar manda a hora daqui, mas quem vale é o banco (ele anota a hora dele e quem marcou).
  async itemAtualizar(id, { feito, ...campos }) {
    const mudar = feito === undefined ? campos : { ...campos, feito_em: feito ? new Date().toISOString() : null };
    const { data } = await rodar(sb.from('demanda_lista_itens').update(mudar).eq('id', id).select(CAMPOS_ITEM_LISTA).single());
    return data;
  },
  async itemExcluir(id) { await rodar(sb.from('demanda_lista_itens').delete().eq('id', id)); },
  async listaReordenar(listaId, posicoes) { await rpc('checklist_reordenar', { p_lista: listaId, p_posicoes: posicoes }); },
  // Numa transação só (checklist_acrescentar): o que renumerar, os grupos e os itens; se algo falha, nada fica.
  async listaAcrescentar(listaId, grupoId, arvore, { ordens, renumerar }) {
    return await rpc('checklist_acrescentar', { p_lista: listaId, p_grupo: grupoId, p_arvore: arvore, p_ordens: ordens, p_renumerar: renumerar }) as string[];
  },

  // ---------- modelos de lista ----------
  // A árvore nula (o modelo de antes) vira a dos itens; a defasada (a versão anterior mudou os itens) é ajustada aos itens.
  async modelosListar() {
    const { data } = await rodar(sb.from('lista_modelos').select(CAMPOS_MODELO).order('nome'));
    return (data as ModeloGuardado[]).map(modeloLido);
  },
  // O banco limpa a árvore e põe as folhas dela em "itens". As folhas vão junto também: assim, gravar a mesma árvore que já estava
  // (depois que a versão anterior mudou os itens) põe os itens em dia com ela.
  async modeloCriar(nome, arvore) {
    const { data } = await rodar(sb.from('lista_modelos').insert({ nome, arvore, itens: itensDaArvore(arvore), criado_por: uid() }).select(CAMPOS_MODELO).single());
    return modeloLido(data);
  },
  async modeloAtualizar(id, { arvore, ...campos }) {
    await rodar(sb.from('lista_modelos').update(arvore ? { ...campos, arvore, itens: itensDaArvore(arvore) } : campos).eq('id', id));
  },
  async modeloExcluir(id) {
    const { data } = await rodar(sb.from('lista_modelos').delete().eq('id', id).select('id'));
    if (!data.length) throw new Error('Só quem criou o modelo ou um administrador pode excluí-lo.');
  },

  // ---------- etiquetas ----------
  async etiquetasListar() {
    const { data } = await rodar(sb.from('etiquetas').select(CAMPOS_ETIQUETA).order('criado_em'));
    return data as Etiqueta[];
  },
  async etiquetaCriar(cor, texto) {
    const { data } = await rodar(sb.from('etiquetas').insert({ cor, texto, criado_por: uid() }).select(CAMPOS_ETIQUETA).single());
    return data as Etiqueta;
  },
  async etiquetaAtualizar(id, campos) {
    const { data } = await rodar(sb.from('etiquetas').update(campos).eq('id', id).select('id'));
    conferirDonoDaEtiqueta(data);
  },
  async etiquetaExcluir(id) {
    const { data } = await rodar(sb.from('etiquetas').delete().eq('id', id).select('id'));
    conferirDonoDaEtiqueta(data);
  },
  async etiquetasDoCartao(modulo, id) {
    const { tabela, coluna } = ETIQUETAS_DO_MODULO[modulo];
    const { data } = await rodar(sb.from(tabela).select('etiqueta_id').eq(coluna, id));
    return data.map((x: { etiqueta_id: string }) => x.etiqueta_id);
  },
  async etiquetaAplicar(modulo, id, etiquetaId) {
    const { tabela, coluna } = ETIQUETAS_DO_MODULO[modulo];
    await rodar(sb.from(tabela).upsert({ [coluna]: id, etiqueta_id: etiquetaId }, { onConflict: `${coluna},etiqueta_id`, ignoreDuplicates: true }));
  },
  async etiquetaTirar(modulo, id, etiquetaId) {
    const { tabela, coluna } = ETIQUETAS_DO_MODULO[modulo];
    await rodar(sb.from(tabela).delete().eq(coluna, id).eq('etiqueta_id', etiquetaId));
  },
  async etiquetaAplicarEmLote(modulo, ids, etiquetaId) {
    const { tabela, coluna } = ETIQUETAS_DO_MODULO[modulo];
    await rodar(sb.from(tabela).upsert(ids.map(id => ({ [coluna]: id, etiqueta_id: etiquetaId })), { onConflict: `${coluna},etiqueta_id`, ignoreDuplicates: true }));
  },
  // Em partes, para o endereço da consulta não ficar grande demais.
  async etiquetaTirarEmLote(modulo, ids, etiquetaId) {
    const { tabela, coluna } = ETIQUETAS_DO_MODULO[modulo];
    for (let i = 0; i < ids.length; i += IDS_POR_EXCLUSAO) {
      await rodar(sb.from(tabela).delete().in(coluna, ids.slice(i, i + IDS_POR_EXCLUSAO)).eq('etiqueta_id', etiquetaId));
    }
  },

  // ---------- calendário de feriados e suspensões ----------
  async orgaosListar() {
    const { data } = await rodar(sb.from('orgaos').select(CAMPOS_ORGAO).order('sigla'));
    return data as Orgao[];
  },
  async orgaoCriar(o) {
    const { data } = await rodar(sb.from('orgaos').insert(o).select(CAMPOS_ORGAO).single());
    return data as Orgao;
  },
  async orgaoAtualizar(id, campos) {
    const { data } = await rodar(sb.from('orgaos').update(campos).eq('id', id).select('id'));
    conferirAdminNoCalendario(data);
  },
  async orgaoExcluir(id) {
    const { data } = await rodar(sb.from('orgaos').delete().eq('id', id).select('id'));
    conferirAdminNoCalendario(data);
  },
  // Em partes: um prazo longo pede vários anos, e cada dia lançado é uma linha por órgão.
  async diasListar(de, ate) {
    const todos: DiaLancado[] = [];
    for (let i = 0; ; i += LINHAS_POR_CONSULTA) {
      const { data } = await rodar(sb.from('dias_sem_expediente').select(CAMPOS_DIA).gte('data', de).lte('data', ate)
        .order('data').order('id').range(i, i + LINHAS_POR_CONSULTA - 1));
      todos.push(...data);
      if (data.length < LINHAS_POR_CONSULTA) return todos;
    }
  },
  // O mesmo dia para o mesmo órgão (ou para todos) substitui o que havia: a regra dias_sem_expediente_unico do banco.
  async diasLancar(linhas) {
    if (!linhas.length) return 0;
    const { count } = await rodar(sb.from('dias_sem_expediente').upsert(linhas, { onConflict: 'escritorio_id,data,orgao_id', count: 'exact' }));
    return count ?? linhas.length;
  },
  // Em partes, para o endereço da consulta não ficar grande demais.
  async diasExcluir(ids) {
    for (let i = 0; i < ids.length; i += IDS_POR_EXCLUSAO) {
      const { data } = await rodar(sb.from('dias_sem_expediente').delete().in('id', ids.slice(i, i + IDS_POR_EXCLUSAO)).select('id'));
      conferirAdminNoCalendario(data);
    }
  },

  // ---------- quadros (kanban) ----------
  async colunasListar(modulo) {
    const [{ data: colunas }, { data: ocultas }] = await Promise.all([
      rodar(sb.from('quadro_colunas').select('id, nome, ordem, criado_por, marco, grupo_id, de_aprovacao').eq('modulo', modulo).order('ordem').order('id')),
      rodar(sb.from('quadro_colunas_ocultas').select('coluna_id'))
    ]);
    const o = new Set(ocultas.map((x: { coluna_id: string }) => x.coluna_id));
    return colunas.map((c: { id: string }) => ({ ...c, oculta: o.has(c.id) }));
  },
  async sugestoesListar(modulo) {
    const { data } = await rodar(sb.from('quadro_sugestoes').select('nome').eq('modulo', modulo).order('ordem'));
    return data.map((x: { nome: string }) => x.nome);
  },
  async colunaCriar(modulo, nome, ordem, grupoId = null) {
    const { data } = await rodar(sb.from('quadro_colunas').insert({ modulo, nome: nome.trim(), ordem, criado_por: uid(), grupo_id: grupoId })
      .select('id, nome, ordem, criado_por, grupo_id').single());
    return { ...data, oculta: false };
  },
  async colunaAgrupar(id, grupoId, ordem) { await rodar(sb.from('quadro_colunas').update({ grupo_id: grupoId, ordem }).eq('id', id)); },
  async gruposListar(modulo) {
    const { data } = await rodar(sb.from('quadro_grupos').select(CAMPOS_GRUPO).eq('modulo', modulo).order('ordem'));
    return data as GrupoDeColunas[];
  },
  async grupoCriar(modulo, nome, ordem) {
    const { data } = await rodar(sb.from('quadro_grupos').insert({ modulo, nome: nome.trim(), ordem }).select(CAMPOS_GRUPO).single());
    return data as GrupoDeColunas;
  },
  async grupoAtualizar(id, campos) {
    const { data } = await rodar(sb.from('quadro_grupos').update(campos).eq('id', id).select('id'));
    conferirAdminNosGrupos(data);
  },
  async grupoExcluir(id) {
    const { data } = await rodar(sb.from('quadro_grupos').delete().eq('id', id).select('id'));
    conferirAdminNosGrupos(data);
  },
  async colunaOcultar(id, ocultar) {
    if (ocultar) await rodar(sb.from('quadro_colunas_ocultas').insert({ coluna_id: id, perfil_id: uid() }));
    else await rodar(sb.from('quadro_colunas_ocultas').delete().eq('coluna_id', id).eq('perfil_id', uid()));
  },
  async colunaRenomear(id, nome) { await rodar(sb.from('quadro_colunas').update({ nome: nome.trim() }).eq('id', id)); },
  async colunaOrdenar(id, ordem) { await rodar(sb.from('quadro_colunas').update({ ordem }).eq('id', id)); },
  async colunaExcluir(id) {
    const { data } = await rodar(sb.from('quadro_colunas').delete().eq('id', id).select('id'));
    if (!data.length) throw new Error('Só administradores excluem colunas, e a coluna-marco não pode ser excluída.');
  },

  // ---------- comentários ----------
  async comentariosListar(modulo, cartaoId) {
    const { data } = await rodar(sb.from('comentarios').select(CAMPOS_COMENTARIO).eq(CARTAO_DO_COMENTARIO[modulo], cartaoId)
      .order('criado_em', { ascending: false }).limit(COMENTARIOS_DO_CARTAO));
    return data as Comentario[];
  },
  async comentarioCriar(modulo, cartaoId, texto) {
    const { data } = await rodar(sb.from('comentarios').insert({ [CARTAO_DO_COMENTARIO[modulo]]: cartaoId, texto }).select(CAMPOS_COMENTARIO).single());
    return data as Comentario;
  },
  async comentarioEditar(id, texto) {
    const { data } = await rodar(sb.from('comentarios').update({ texto }).eq('id', id).select(CAMPOS_COMENTARIO));
    if (!data.length) throw new Error('Só quem escreveu o comentário pode editá-lo.');
    return data[0] as Comentario;
  },
  async comentarioExcluir(id) {
    const { data } = await rodar(sb.from('comentarios').delete().eq('id', id).select('id'));
    if (!data.length) throw new Error('Só quem escreveu o comentário ou um administrador pode apagá-lo.');
  },
  async itensMencionados(codigos) {
    // Cada módulo pela tabela dele (a mesma das ligações da anotação): as regras de leitura do banco deixam vir só o que quem lê vê.
    const procurados = [...new Set(codigos.map(c => c.toUpperCase()))];
    if (!procurados.length) return [];
    const lidos = await Promise.all(MODULOS_MENCIONAVEIS.map(async modulo => {
      const { tabela, campos } = LIGACAO_DA_ANOTACAO[modulo];
      const { data } = await rodar(sb.from(tabela).select(campos).in('codigo', procurados));
      return (data as Livre[]).map(x => itemDaAnotacao(modulo, x));
    }));
    return lidos.flat();
  },

  // ---------- caixa de mensagens (a regra do banco só mostra as de quem está logado) ----------
  async mensagensListar() {
    const [sempre, pedidos, inclusoes, grupos, compromissos, tarefas] = await Promise.all([
      rodar(sb.from('mensagens').select(CAMPOS_MENSAGEM).order('criado_em', { ascending: false }).order('prazo_data', { ascending: true }).limit(MENSAGENS_DA_CAIXA)),
      rodar(sb.from('mensagens_de_participacao').select(CAMPOS_MENSAGEM_DE_PEDIDO).order('criado_em', { ascending: false }).limit(MENSAGENS_DA_CAIXA)),
      rodar(sb.from('mensagens_de_inclusao').select(CAMPOS_MENSAGEM_DE_INCLUSAO).order('criado_em', { ascending: false }).limit(MENSAGENS_DA_CAIXA)),
      rodar(sb.from('mensagens_de_grupo').select(CAMPOS_MENSAGEM_DE_GRUPO).order('criado_em', { ascending: false }).limit(MENSAGENS_DA_CAIXA)),
      rodar(sb.from('mensagens_de_compromisso').select(CAMPOS_MENSAGEM_DE_COMPROMISSO).order('criado_em', { ascending: false }).limit(MENSAGENS_DA_CAIXA)),
      rodar(sb.from('mensagens_da_tarefa').select(CAMPOS_MENSAGEM_DA_TAREFA).order('criado_em', { ascending: false }).limit(MENSAGENS_DA_CAIXA))
    ]);
    return juntarAsCaixas([(tarefas.data as LinhaDaMensagemDaTarefa[]).map(mensagemDaTarefa), (compromissos.data as LinhaDaMensagemDeCompromisso[]).map(mensagemDeCompromisso), (grupos.data as LinhaDaMensagemDeGrupo[]).map(mensagemDeGrupo), (inclusoes.data as LinhaDaMensagemDeInclusao[]).map(mensagemDeInclusao), (pedidos.data as LinhaDaMensagemDePedido[]).map(mensagemDePedido),
      (sempre.data as LinhaDaMensagem[]).map(mensagemLida)], MENSAGENS_DA_CAIXA);
  },
  async mensagensNaoLidas() {
    const contagens = await Promise.all(CAIXAS.map(t => rodar(sb.from(t).select('id', { count: 'exact', head: true }).is('lido_em', null))));
    return contagens.reduce((soma, { count }) => soma + (count ?? 0), 0);
  },
  async mensagemMarcarLida(id) {
    const agora = new Date().toISOString();
    await Promise.all(CAIXAS.map(t => rodar(sb.from(t).update({ lido_em: agora }).eq('id', id).is('lido_em', null))));
  },
  async mensagensMarcarTodasLidas() {
    const agora = new Date().toISOString();
    await Promise.all(CAIXAS.map(t => rodar(sb.from(t).update({ lido_em: agora }).is('lido_em', null))));
  },

  // ---------- pedir para participar (#363): as regras ficam no banco ----------
  itensParaPedir: termo => rpc('itens_para_pedir', { p_termo: termo }) as Promise<ItemParaPedir[]>,
  participacaoPedir: (modulo, itemId) => rpc('participacao_pedir', { p_modulo: modulo, p_item: itemId }) as Promise<string>,
  async participacaoCancelar(pedidoId) { await rpc('participacao_cancelar', { p_pedido: pedidoId }); },
  async participacaoResponder(pedidoId, aprovar) { await rpc('participacao_responder', { p_pedido: pedidoId, p_aprovar: aprovar }); },

  // ---------- ligação com a conta Google ----------
  async ligacaoGoogle() {
    const linhas = await rpc('ligacao_google') as LigacaoGoogle[];
    return linhas[0] ?? null;
  },
  // O banco cria o pedido (só administradores) e devolve o "estado"; o navegador vai à função do servidor, que leva ao Google.
  async ligacaoGoogleIniciar(voltarPara) {
    const estado = await rpc('ligacao_google_iniciar', { p_voltar_para: voltarPara }) as string;
    return `${URL_BASE}/functions/v1/google-conectar?estado=${encodeURIComponent(estado)}`;
  },
  // A função do servidor confere quem está logado (a sessão vai junto pelo comSessao) e troca o código no Google.
  async ligacaoGoogleConcluir(estado, codigo) {
    const r = await comSessao(`${URL_BASE}/functions/v1/google-concluir`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado, codigo })
    });
    const { resultado } = await r.json().catch(() => ({ resultado: 'erro' })) as { resultado?: ResultadoDaLigacao };
    return resultado ?? 'erro';
  },
  // Desligar passa pela função do servidor: o banco apaga a ligação e devolve o token, que ela revoga no Google.
  async ligacaoGoogleDesligar() {
    const r = await comSessao(`${URL_BASE}/functions/v1/google-desligar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const { resultado } = await r.json().catch(() => ({ resultado: 'erro' })) as { resultado?: string };
    if (resultado === 'desligada' || resultado === 'sem-ligacao') return;
    throw new Error(RECUSA_DO_DESLIGAR[resultado === 'sem-permissao' ? 'sem-permissao' : 'erro']);
  },
  // A situação da fila (sincronizacao_google) e a da primeira sincronização (primeira_sincronizacao_google), juntas.
  async sincronizacaoGoogle() {
    const [fila, primeira] = await Promise.all([rpc('sincronizacao_google'), rpc('primeira_sincronizacao_google')]) as
      [Omit<SincronizacaoGoogle, 'primeira_em' | 'para_conferir'>[], Pick<SincronizacaoGoogle, 'primeira_em' | 'para_conferir' | 'problema' | 'problema_em'>[]];
    if (!fila[0]) return null;
    const p = primeira[0];
    return { ...fila[0], primeira_em: p?.primeira_em ?? null, para_conferir: p?.para_conferir ?? 0,
      problema: fila[0].problema ?? p?.problema ?? null, problema_em: fila[0].problema ? fila[0].problema_em : p?.problema_em ?? null };
  },
  async sincronizacaoGoogleLigar(ligar) { await rpc('sincronizacao_google_ligar', { p_ligar: ligar }); },
  // A função do servidor confere se é administrador e leva a fila do escritório ao Google na hora.
  async sincronizarGoogleAgora() {
    const r = await comSessao(`${URL_BASE}/functions/v1/google-sincronizar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const corpo = await r.json().catch(() => ({})) as Partial<ResultadoDaSincronizacao>;
    const resultado = corpo.resultado === 'ok' || corpo.resultado === 'desligada' ? corpo.resultado : 'erro';
    return { resultado, sincronizados: corpo.sincronizados ?? 0, falhas: corpo.falhas ?? 0, ...(corpo.primeira ? { primeira: corpo.primeira } : {}),
      ...(corpo.primeira_por_fazer ? { primeira_por_fazer: true } : {}) };
  },
  async contatosParaConferir() { return (await rpc('contatos_google_para_conferir') as ContatoParaConferir[] | null) ?? []; },
  async contatoParaConferirDecidir(id, decisao) {
    await rpc('contatos_google_conferir_decidir', { p_id: id, p_acao: decisao.acao, p_pessoa: decisao.acao === 'ligar' ? decisao.pessoa_id : null });
  },

  // ---------- agendas do escritório no Google (#166) ----------
  // Como ligacaoGoogleIniciar: o banco cria o pedido da permissão da agenda e o navegador vai à função do servidor.
  async ligacaoGoogleAutorizarAgendas(voltarPara) {
    const estado = await rpc('ligacao_google_iniciar_agendas', { p_voltar_para: voltarPara }) as string;
    return `${URL_BASE}/functions/v1/google-conectar?estado=${encodeURIComponent(estado)}`;
  },
  async agendasGoogle() {
    const linhas = await rpc('agendas_google_situacao') as AgendasGoogle[];
    return linhas[0] ?? null;
  },
  async agendasGoogleLigar(ligar) { await rpc('agendas_google_ligar', { p_ligar: ligar }); },
  async agendasGoogleRecusas() { return (await rpc('agendas_google_recusas') as RecusaDasAgendas[] | null) ?? []; },
  // ---------- Google Meet no compromisso (#437) ----------
  // Como ligacaoGoogleAutorizarAgendas: o banco cria o pedido das permissões do Meet e o navegador vai à função do servidor.
  async ligacaoGoogleAutorizarMeet(voltarPara) {
    const estado = await rpc('ligacao_google_iniciar_meet', { p_voltar_para: voltarPara }) as string;
    return `${URL_BASE}/functions/v1/google-conectar?estado=${encodeURIComponent(estado)}`;
  },
  async reunioesGoogle() {
    const linhas = await rpc('reunioes_google_situacao') as SituacaoDasReunioes[];
    return linhas[0] ?? null;
  },
  // A função do servidor confere se é administrador e arruma as agendas do escritório na hora.
  async sincronizarAgendasAgora() {
    const r = await comSessao(`${URL_BASE}/functions/v1/google-agendas`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    return lerResultadoDasAgendas(await r.json().catch(() => ({})));
  },

  // ---------- equipe e administração ----------
  // A lista do banco é de antes da função (supabase/migrations/20261027000015_funcao_na_equipe.sql): a função de cada um vem dos perfis.
  async equipeListar() {
    // Quem foi excluído não aparece mais na lista (a função do banco é de antes da exclusão e ainda o devolve).
    type DoPerfil = { id: string; funcao: Funcao; reservada: boolean; excluido_em: string | null };
    const [usuarios, { data: funcoes }] = await Promise.all([rpc('equipe_listar'), rodar(sb.from('perfis').select('id, funcao, reservada, excluido_em'))]);
    const dosPerfis = new Map<string, DoPerfil>(funcoes.map((f: DoPerfil) => [f.id, f]));
    return (usuarios as Usuario[]).filter(u => !dosPerfis.get(u.id)?.excluido_em)
      .map(u => ({ ...u, funcao: dosPerfis.get(u.id)?.funcao ?? FUNCAO_INICIAL, reservada: !!dosPerfis.get(u.id)?.reservada }));
  },
  // O banco apaga o acesso e os dados da pessoa; os dois arquivos da foto só saem pelo Storage, logo depois (o administrador pode
  // apagá-los: "fotos da equipe: apagar"). Sem foto, a remoção não acha nada e não dá erro. O escritório vem do contexto, lido
  // de novo se o guardado foi descartado (ex.: depois de mexer nas duas etapas).
  async equipeExcluir(perfilId) {
    const escritorio = (await SD.contexto())?.perfil?.escritorio_id;
    await rpc('equipe_excluir', { p_perfil: perfilId });
    ctx = null;   // a equipe das outras telas passa a mostrar o nome marcado
    const pasta = `fotos-da-equipe/${escritorio ?? '<escritório>'}/${perfilId}`;
    try {
      if (!escritorio) throw new Error('sem escritório');
      await rodar(fotos.remove([FOTO_GRANDE, FOTO_PEQUENA].map(lado => caminhoDaFoto(escritorio, perfilId, lado))));
    } catch { throw new Error(`O usuário foi excluído, mas a foto não saiu do armazenamento. Peça a quem cuida do sistema para apagar a pasta ${pasta}.`); }
  },
  conviteCriar: (pessoaId, email, papel) => rpc('convite_criar', { p_pessoa: pessoaId, p_email: email, p_papel: papel }),
  conviteNovoLink: id => rpc('convite_novo_link', { p_id: id }),
  equipeDefinirPapel: (perfilId, papel) => rpc('equipe_definir_papel', { p_perfil: perfilId, p_papel: papel }),
  equipeDefinirAtivo: (perfilId, ativo) => rpc('equipe_definir_ativo', { p_perfil: perfilId, p_ativo: ativo }),
  equipeDefinirFuncao: (perfilId, funcao) => rpc('equipe_definir_funcao', { p_perfil: perfilId, p_funcao: funcao }),
  equipeDefinirNome: (perfilId, nome) => rpc('equipe_definir_nome', { p_perfil: perfilId, p_nome: nome }),
  async emailDoGoogle(perfilId) {
    const linhas = await rpc('email_do_google', { p_perfil: perfilId }) as EmailDoGoogle[];
    return linhas[0] ?? null;
  },
  async emailDoGoogleSalvar(perfilId, email) { await rpc('email_do_google_salvar', { p_perfil: perfilId, p_email: email }); },
  // A função do servidor confere quem está logado (a sessão vai junto pelo comSessao), e o banco decide se a troca pode acontecer.
  async equipeTrocarEmail(perfilId, email) {
    const r = await comSessao(`${URL_BASE}/functions/v1/equipe-trocar-email`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ perfil: perfilId, email: normalizarEmail(email) })
    });
    const { resultado } = await r.json().catch(() => ({ resultado: 'erro' })) as { resultado?: RecusaDaTrocaDeEmail | 'trocado' };
    if (resultado !== 'trocado') throw new Error(RECUSA_DA_TROCA[resultado ?? 'erro'] ?? RECUSA_DA_TROCA.erro);
  },
  async equipeReservarConta(pessoaId) {
    const r = await comSessao(`${URL_BASE}/functions/v1/equipe-reservar-conta`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pessoa: pessoaId })
    });
    const { resultado } = await r.json().catch(() => ({ resultado: 'erro' })) as { resultado?: RecusaDaReserva | 'reservada' };
    if (resultado !== 'reservada') throw new Error(RECUSA_DA_RESERVA[resultado ?? 'erro'] ?? RECUSA_DA_RESERVA.erro);
  },
  async convitesListar() {
    const { data } = await rodar(sb.from('convites').select('id, email, nome, papel, pessoa_id, criado_em')
      .is('usado_em', null).order('criado_em', { ascending: false }));
    return data;
  },
  async conviteCancelar(id) {
    const { data } = await rodar(sb.from('convites').delete().eq('id', id).select('id'));
    if (!data.length) throw new Error('Só o master cancela convites de administradores.');
  },
  async exportacaoRegistrar(tabela, descricao, quantidade) {
    await rpc('exportacao_registrar', { p_tabela: tabela, p_descricao: descricao, p_quantidade: quantidade });
  },

  async escritorioSalvar(dados) {
    await rpc('escritorio_salvar', { p: dados });
    ctx = null;   // a barra lateral e os convites passam a usar os dados novos
  },
  async trocasDeEmailListar(limite = TROCAS_DE_EMAIL_MOSTRADAS) {
    const { data } = await rodar(sb.from('auditoria').select('id, tabela, registro_id, acao, resumo, feito_por, em')
      .eq('acao', 'troca_email').order('em', { ascending: false }).limit(limite));
    return data;
  },
  async auditoriaListar(limite = REGISTRO_DE_ACOES) {
    const { data } = await rodar(sb.from('auditoria').select('id, tabela, registro_id, acao, resumo, feito_por, em')
      .order('em', { ascending: false }).limit(limite));
    return data;
  }
};
