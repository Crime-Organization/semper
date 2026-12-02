// As parcelas do contrato e o que acontece ao receber: quando nascem, como aparecem, os formulários e quem entra na divisão. Tudo puro,
// sem tela nem banco. Os valores são em centavos; as datas, "aaaa-mm-dd". Decisões do escritório de 02/11/2026:
// - as parcelas nascem quando o contrato chega à coluna de assinado, todo mês no mesmo dia (ou no último, no mês mais curto);
// - quota litis, sucumbência, pro bono e contrato sem valor não geram: lançam-se à mão;
// - os descontos saem do valor do contrato antes de dividir (como em valorParcela);
// - ao receber, o valor pode ser ajustado, e a parcela conta como recebida, sem sobra automática;
// - quem é sócio sai de uma lista com datas, e vale quem era sócio na data do recebimento.
import type { CategoriaHonorario, Coluna, Contrato, MotivoSemParcelas, Parcela, ParaReceber, ParticipanteGravado, RecebimentoGravado, Socio, TerceiroDoRecebimento } from '../dados/tipos';
import { VALOR_MAXIMO_DO_LANCAMENTO } from '../dados/limites';
import { anoAceito, dataExiste } from './calendario';
import { centavosNoCampo, fmtCentavos, paraCentavos } from './caixa';
import { lerDinheiro } from './contrato';
import { dasDoMes, dividirRecebimento, erroDoRecebimento, type Divisao, type Recebimento } from './financeiro';
import { parteDoSocio } from './lucro';
import { fmtData } from './pessoa';

/** Cada categoria de honorário: gera parcelas sozinha ao ser assinado? Êxito e sucumbência dependem do resultado do caso. */
export const GERA_PARCELAS: Record<CategoriaHonorario, boolean> = { pro_labore: true, adiantamento_despesas: true, quota_litis: false, sucumbencia: false, pro_bono: false };

/** Só gera com a primeira data nesta faixa (o banco confere a mesma). */
const PRIMEIRA_DATA = { de: '2000-01-01', ate: '2100-12-31' };

/** A data alguns meses depois, no mesmo dia. No mês mais curto, cai no último dia, e o dia volta no mês seguinte. */
export function somarMeses(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const alvo = new Date(Date.UTC(ano, mes - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(dia, ultimoDia));
  return alvo.toISOString().slice(0, 10);
}

export interface ParcelaNova { vencimento: string; valor: number }
type CamposDasParcelas = Pick<Contrato, 'categoria' | 'valor' | 'descontos' | 'entrada' | 'parcelas' | 'primeiro_pagamento' | 'assinado_em'>;

/** As parcelas de um contrato. A entrada é a primeira, o resto se divide nas seguintes, e o que sobra da divisão vai na última: a soma é
 *  sempre o valor do contrato menos os descontos. Sem primeiro pagamento, começa na assinatura; sem assinatura, hoje. */
export function parcelasDoContrato(k: CamposDasParcelas, hoje: string): ParcelaNova[] {
  const total = paraCentavos(k.valor ?? 0) - paraCentavos(k.descontos ?? 0);
  if (!GERA_PARCELAS[k.categoria] || total <= 0) return [];
  const primeiro = k.primeiro_pagamento ?? k.assinado_em ?? hoje;
  if (primeiro < PRIMEIRA_DATA.de || primeiro > PRIMEIRA_DATA.ate) return [];
  return dividirEmParcelas(total, paraCentavos(k.entrada ?? 0), Math.max(k.parcelas ?? 1, 1), primeiro);
}

/** Um total em n parcelas mensais (como privado.lancar_parcelas): a entrada é a primeira, o resto se divide nas seguintes, e o que sobra
 *  da divisão vai na última. */
function dividirEmParcelas(total: number, entradaPedida: number, n: number, primeiro: string): ParcelaNova[] {
  const entrada = Math.min(entradaPedida, total), resto = total - entrada;
  // Com entrada e uma parcela só, o resto ainda precisa de uma parcela para somar o valor do contrato.
  const partes = Math.min(entrada > 0 ? (resto > 0 ? Math.max(n - 1, 1) : 0) : n, resto);
  const base = partes > 0 ? Math.floor(resto / partes) : 0;
  const valores = [...(entrada > 0 ? [entrada] : []), ...Array.from({ length: partes }, (_, i) => i === partes - 1 ? resto - base * (partes - 1) : base)];
  return valores.map((valor, i) => ({ vencimento: somarMeses(primeiro, i), valor }));
}

/** Os campos do contrato que mudam a conta das parcelas (#447): mudou algum num contrato assinado, a tela pergunta se refaz. */
const CAMPOS_DA_CONTA = ['valor', 'entrada', 'parcelas', 'descontos', 'primeiro_pagamento'] as const;
export type CamposDaConta = Partial<Pick<Contrato, (typeof CAMPOS_DA_CONTA)[number]>>;
export const mudouAContaDasParcelas = (antes: CamposDaConta, depois: CamposDaConta) => CAMPOS_DA_CONTA.some(c => (antes[c] ?? null) !== (depois[c] ?? null));

type ParcelaParaRefazer = Pick<Parcela, 'vencimento' | 'valor' | 'recebimento_id' | 'recebida_em' | 'recebido'>;
/**
 * As parcelas novas ao refazer as em aberto (#447), como public.contrato_refazer_parcelas. As recebidas e as importadas como pagas ficam;
 * o que falta (valor menos descontos menos o já recebido) se divide pelas que faltam (as do contrato menos as recebidas). Sem nada
 * recebido, é como na assinatura: a entrada vale e começa no primeiro pagamento. Com algo recebido, sem entrada, a partir do vencimento
 * da primeira em aberto; sem nenhuma em aberto, do primeiro pagamento, um mês adiante por parcela recebida. Nada falta: nenhuma nova.
 * O valor menor que o já recebido é recusado (#451): é quase sempre erro de digitação, e refazer tiraria as em aberto à toa.
 * Quem chama confere antes a categoria (o banco recusa a que não gera sozinha). Com a primeira data fora da faixa, o erro já vem pronto.
 */
export function parcelasRefeitas(k: CamposDasParcelas, lista: ParcelaParaRefazer[], hoje: string): ParcelaNova[] {
  if (!GERA_PARCELAS[k.categoria]) return [];
  const recebidas = lista.filter(p => p.recebimento_id || p.recebida_em), abertas = lista.filter(p => !p.recebimento_id && !p.recebida_em);
  const recebido = recebidas.reduce((s, p) => s + (p.recebido ?? p.valor), 0);
  const falta = paraCentavos(k.valor ?? 0) - paraCentavos(k.descontos ?? 0) - recebido;
  const primeiraAberta = abertas.map(p => p.vencimento).toSorted()[0];
  const primeiro = recebidas.length && primeiraAberta ? primeiraAberta : somarMeses(k.primeiro_pagamento ?? k.assinado_em ?? hoje, recebidas.length);
  if (primeiro < PRIMEIRA_DATA.de || primeiro > PRIMEIRA_DATA.ate) throw new Error('Confira a data do primeiro pagamento.');
  if (falta < 0) throw new Error(erroDoValorMenor(recebido));
  if (falta === 0) return [];
  const faltam = Math.max(Math.max(k.parcelas ?? 1, 1) - recebidas.length, 1);
  return dividirEmParcelas(falta, recebidas.length ? 0 : paraCentavos(k.entrada ?? 0), faltam, primeiro);
}

/** A recusa do valor menor que o já recebido (#451), igual à de public.contrato_refazer_parcelas. */
export const erroDoValorMenor = (recebido: number) => `O valor do contrato ficou menor que o já recebido (${fmtCentavos(recebido)}). Confira o valor.`;

/** Por que o contrato assinado está sem parcelas (public.contrato_parcelas_motivo_do_vazio), e o que a seção diz. */
export const TEXTO_SEM_PARCELAS: Record<MotivoSemParcelas, string> = {
  antes_do_financeiro: 'Nenhuma parcela. Este contrato foi assinado antes de o financeiro existir: gere as parcelas ou lance à mão.',
  sem_valor: 'Nenhuma parcela: o contrato não tinha valor quando foi assinado. Gere as parcelas ou lance à mão.',
  excluidas: 'Nenhuma parcela: as que havia foram excluídas. Gere as parcelas de novo ou lance à mão.'
};

/** O contrato já foi assinado: tem a data da assinatura ou está na coluna de assinado. Não dá para olhar a ordem das colunas: com grupos
 *  no quadro, ela não segue a ordem da tela. O banco também aceita o que já esteve na coluna (privado.contrato_ja_assinado). */
export const chegouAoAssinado = (colunas: Pick<Coluna, 'id' | 'marco'>[], etapaId: string | null, assinadoEm: string | null) =>
  !!assinadoEm || colunas.find(c => c.id === etapaId)?.marco === 'assinado';

// ---------- como a parcela aparece ----------
export type SituacaoDaParcela = 'recebida' | 'atrasada' | 'a_receber';
export const SITUACOES_DA_PARCELA: Record<SituacaoDaParcela, { nome: string; selo: 'ok' | 'erro' | 'pend' }> = {
  recebida: { nome: 'Recebida', selo: 'ok' }, atrasada: { nome: 'Atrasada', selo: 'erro' }, a_receber: { nome: 'A receber', selo: 'pend' }
};
/** Vencer hoje ainda não é atraso. */
export const situacaoDaParcela = (p: Pick<Parcela, 'recebimento_id' | 'vencimento'> & Partial<Pick<Parcela, 'recebida_em'>>, hoje: string): SituacaoDaParcela =>
  p.recebimento_id || p.recebida_em ? 'recebida' : p.vencimento < hoje ? 'atrasada' : 'a_receber';

/** Paga antes do início do caixa: veio da importação, recebida e sem recebimento. Não há o que estornar; o responsável ou um administrador corrige, sem mexer no caixa. */
/**
 * O número da parcela como na planilha: "1/10" (a parcela / quantas o contrato tem). Se o contrato não diz quantas são,
 * ou diz menos do que já existe, vale a maior parcela que se conhece.
 */
export function numeroDaParcela(numero: number, total: number | null | undefined, maiorConhecida = numero): string {
  return `${numero}/${Math.max(total ?? 0, maiorConhecida, numero)}`;
}
/**
 * Os números das parcelas de um contrato (#446), como privado.numerar_parcelas: as que valem são 1, 2, 3… pela ordem do vencimento (no
 * mesmo dia, pela ordem de antes), e as excluídas ficam com os números seguintes, fora do caminho. A excluída não conta, e a que volta
 * retoma o lugar pelo vencimento.
 */
export function numerarParcelas(lista: (Pick<Parcela, 'id' | 'numero' | 'vencimento'> & { excluido_em: string | null })[]): Map<string, number> {
  const chave = (p: (typeof lista)[number]) => [p.excluido_em ? 1 : 0, p.excluido_em ? '' : p.vencimento, p.numero, p.id] as const;
  const ordem = lista.toSorted((a, b) => {
    const [x, y] = [chave(a), chave(b)];
    return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2] || x[3].localeCompare(y[3]);
  });
  return new Map(ordem.map((p, i) => [p.id, i + 1]));
}
/** A maior parcela de cada contrato na lista (para "1/N" quando o contrato não diz quantas são). */
export function maiorParcelaPorContrato(lista: Pick<Parcela, 'contrato_id' | 'numero'>[]): Map<string, number> {
  const maior = new Map<string, number>();
  for (const p of lista) maior.set(p.contrato_id, Math.max(maior.get(p.contrato_id) ?? 0, p.numero));
  return maior;
}
export const parcelaAntiga = (p: Pick<Parcela, 'recebimento_id' | 'recebida_em'>) => !p.recebimento_id && !!p.recebida_em;

/** O total de cada situação. */
export function resumoDasParcelas(lista: (Pick<Parcela, 'recebimento_id' | 'vencimento' | 'valor' | 'recebido'> & Partial<Pick<Parcela, 'recebida_em'>>)[], hoje: string): Record<SituacaoDaParcela, number> {
  const soma: Record<SituacaoDaParcela, number> = { recebida: 0, atrasada: 0, a_receber: 0 };
  lista.forEach(p => { soma[situacaoDaParcela(p, hoje)] += p.recebimento_id || p.recebida_em ? p.recebido ?? p.valor : p.valor; });
  return soma;
}

/** A soma das parcelas é a do contrato? Ajustar à mão pode deixar diferente: é só um aviso. */
export function avisoDaSoma(lista: Pick<Parcela, 'valor'>[], valorDoContrato: number | null, descontos: number | null = null): string | null {
  if (!valorDoContrato || !lista.length) return null;
  const soma = lista.reduce((s, p) => s + p.valor, 0), contrato = paraCentavos(valorDoContrato) - paraCentavos(descontos ?? 0);
  if (soma === contrato) return null;
  return `As parcelas somam ${fmtCentavos(soma)}, e o contrato${descontos ? ', com os descontos,' : ''} é de ${fmtCentavos(contrato)}.`;
}

// ---------- formulários ----------
export const dataBoa = (iso: string) => dataExiste(iso) && anoAceito(iso);
/** O valor digitado, em centavos. Vazio vale `vazio` (null: é erro), e o texto de erro já vem pronto para o campo. */
export function lerCentavos(texto: string, vazio: number | null): { centavos: number } | { erro: string } {
  let reais: number | null;
  try { reais = lerDinheiro(texto); } catch (e) { return { erro: (e as Error).message }; }
  if (!reais) return vazio === null ? { erro: 'Informe o valor.' } : { centavos: vazio };
  const centavos = paraCentavos(reais);
  return centavos > VALOR_MAXIMO_DO_LANCAMENTO ? { erro: 'Esse valor é grande demais. Confira.' } : { centavos };
}

export interface FormDaParcela { vencimento: string; valor: string }
export const parcelaNova = (hoje: string): FormDaParcela => ({ vencimento: hoje, valor: '' });
export const formDaParcela = (p: Pick<Parcela, 'vencimento' | 'valor'>): FormDaParcela => ({ vencimento: p.vencimento, valor: centavosNoCampo(p.valor) });
export function errosDaParcela(f: FormDaParcela): Partial<Record<keyof FormDaParcela, string>> {
  const valor = lerCentavos(f.valor, null);
  return { ...(dataBoa(f.vencimento) ? {} : { vencimento: 'Informe uma data válida.' }), ...('erro' in valor ? { valor: valor.erro } : {}) };
}
export function dadosDaParcela(f: FormDaParcela): ParcelaNova {
  const valor = lerCentavos(f.valor, null);
  if ('erro' in valor) throw new Error(valor.erro);
  return { vencimento: f.vencimento, valor: valor.centavos };
}

/** A parcela importada como paga, com o que o responsável ou um administrador pode corrigir. */
export interface FormDaParcelaImportada extends FormDaParcela { recebidaEm: string; recebido: string }
export const formDaParcelaImportada = (p: Pick<Parcela, 'vencimento' | 'valor' | 'recebida_em' | 'recebido'>): FormDaParcelaImportada => ({ ...formDaParcela(p), recebidaEm: p.recebida_em ?? '', recebido: centavosNoCampo(p.recebido ?? p.valor) });
export function errosDaParcelaImportada(f: FormDaParcelaImportada, hoje: string): Partial<Record<keyof FormDaParcelaImportada, string>> {
  const recebido = lerCentavos(f.recebido, null);
  return {
    ...errosDaParcela(f),
    ...(!dataBoa(f.recebidaEm) ? { recebidaEm: 'Informe uma data válida.' } : f.recebidaEm > hoje ? { recebidaEm: 'A data do recebimento não pode estar no futuro.' } : {}),
    ...('erro' in recebido ? { recebido: recebido.erro } : {})
  };
}
export function dadosDaParcelaImportada(f: FormDaParcelaImportada) {
  const recebido = lerCentavos(f.recebido, null);
  if ('erro' in recebido) throw new Error(recebido.erro);
  return { ...dadosDaParcela(f), recebida_em: f.recebidaEm, recebido: recebido.centavos };
}

export interface FormDoRecebimento { data: string; valor: string; contaId: string; taxa: string }
/** Vem com o valor da parcela e a conta que recolhe DAS, que é onde o dinheiro costuma entrar. */
export const recebimentoNovo = (p: Pick<Parcela, 'valor'>, hoje: string, contas: ParaReceber['contas']): FormDoRecebimento =>
  ({ data: hoje, valor: centavosNoCampo(p.valor), contaId: (contas.find(c => c.tem_das) ?? contas[0])?.id ?? '', taxa: '' });

/** A taxa só conta em conta com DAS: nas outras, o campo nem aparece. */
export function errosDoFormDeRecebimento(f: FormDoRecebimento, contaComDas: boolean): Partial<Record<keyof FormDoRecebimento, string>> {
  const valor = lerCentavos(f.valor, null), taxa = contaComDas ? lerCentavos(f.taxa, 0) : { centavos: 0 };
  return {
    ...(dataBoa(f.data) ? {} : { data: 'Informe uma data válida.' }),
    ...('erro' in valor ? { valor: valor.erro } : {}),
    ...(f.contaId ? {} : { contaId: 'Escolha a conta.' }),
    ...('erro' in taxa ? { taxa: taxa.erro } : {})
  };
}

/** O que o banco recebe: em conta sem DAS, não há taxa de máquina. */
export function dadosDoRecebimento(f: FormDoRecebimento, contaComDas: boolean): { data: string; valor: number; contaId: string; taxa: number } {
  const valor = lerCentavos(f.valor, null), taxa = contaComDas ? lerCentavos(f.taxa, 0) : { centavos: 0 };
  if ('erro' in valor) throw new Error(valor.erro);
  if ('erro' in taxa) throw new Error(taxa.erro);
  return { data: f.data, valor: valor.centavos, contaId: f.contaId, taxa: taxa.centavos };
}

/** A divisão que o banco vai fazer, para mostrar antes de salvar. O banco refaz a mesma conta. Com campo por preencher, o erro vem vazio: o aviso fica no campo. */
export function previaDoRecebimento(f: FormDoRecebimento, prep: ParaReceber): { divisao: Divisao; aliquota: number; aviso: string | null } | { erro: string } {
  const conta = prep.contas.find(c => c.id === f.contaId);
  if (!conta || Object.keys(errosDoFormDeRecebimento(f, conta.tem_das)).length) return { erro: '' };
  const das = dasDoMes(prep.das, f.data.slice(0, 7));
  if (conta.tem_das && !das) return { erro: 'Nenhum DAS lançado até este mês. Peça a um administrador para lançar.' };
  const dados = dadosDoRecebimento(f, conta.tem_das);
  const r: Recebimento = {
    valor: dados.valor, parteNaConta: prep.parte_na_conta, contaComDas: conta.tem_das, aliquotaDas: conta.tem_das ? das!.aliquota : 0, taxaMaquina: dados.taxa,
    terceiros: prep.terceiros.map(t => ({ id: t.id, percentual: t.percentual })), socioIndicador: prep.socio_indicador?.id ?? null, responsavelSocio: prep.responsavel_socio
  };
  const erro = erroDoRecebimento(r);
  if (erro) return { erro };
  return { divisao: dividirRecebimento(r), aliquota: r.aliquotaDas, aviso: conta.tem_das ? das!.aviso : null };
}

// ---------- como a divisão aparece ----------
export interface LinhaDaDivisao { rotulo: string; valor: number }
type NomeDe = (id: string) => string;
/** As linhas da divisão: o que entrou, o que saiu e quanto fica com cada um. O que é zero não aparece. O lucro do sócio só aparece para administrador. */
export function linhasDaDivisao(d: Divisao, aliquota: number, nomeDe: NomeDe, responsavelSocio: boolean, verLucro = false): LinhaDaDivisao[] {
  const todas: LinhaDaDivisao[] = [
    { rotulo: 'Entra na conta', valor: d.naConta },
    { rotulo: 'Fica direto com o advogado', valor: d.ficouComOAdvogado },
    { rotulo: `DAS (${aliquota.toLocaleString('pt-BR')}%)`, valor: d.das },
    { rotulo: 'Taxa da máquina', valor: d.taxaMaquina },
    { rotulo: 'Escritório', valor: d.escritorio },
    { rotulo: responsavelSocio ? 'O escritório manda ao responsável, para repassar' : 'O escritório manda ao responsável', valor: d.responsavelRecebe },
    ...d.terceiros.map(t => ({ rotulo: `O responsável repassa a ${nomeDe(t.id)}`, valor: t.valor })),
    { rotulo: 'Fica com o responsável', valor: d.responsavelFica },
    ...(d.socioIndicador ? [{ rotulo: `O escritório paga a ${nomeDe(d.socioIndicador.id)}, sócio que indicou`, valor: d.socioIndicador.valor }] : []),
    ...(d.socioIndicador ? [{ rotulo: 'Sobra no escritório', valor: d.escritorioFinal }] : []),
    { rotulo: 'Conta para o lucro do sócio responsável', valor: verLucro && d.contribuicaoDoSocio ? parteDoSocio(d) : 0 }
  ];
  return todas.filter(l => l.valor !== 0);
}

/** O recebimento gravado no mesmo formato da prévia, para mostrar do mesmo jeito. */
export function divisaoGravada(r: RecebimentoGravado): Divisao {
  return {
    naConta: r.na_conta, ficouComOAdvogado: r.ficou_com_advogado, das: r.das, taxaMaquina: r.taxa_maquina, liquido: r.liquido, escritorio: r.escritorio, responsavelRecebe: r.responsavel_recebe,
    responsavelFica: r.responsavel_fica, terceiros: r.terceiros.map(t => ({ id: t.id, valor: t.valor })), socioIndicador: r.socio_indicador && { id: r.socio_indicador.id, valor: r.socio_indicador.valor }, escritorioFinal: r.escritorio_final, contribuicaoDoSocio: r.contribuicao_socio
  };
}

export const nomesDoRecebimento = (r: Pick<RecebimentoGravado, 'terceiros' | 'socio_indicador'>) =>
  new Map([...r.terceiros, ...(r.socio_indicador ? [r.socio_indicador] : [])].map(x => [x.id, x.nome]));

// ---------- sócios ----------
export interface FormDoSocio { desde: string; ate: string }
export function errosDoSocio(f: FormDoSocio): Partial<Record<keyof FormDoSocio, string>> {
  if (!dataBoa(f.desde)) return { desde: 'Informe desde quando.' };
  if (f.ate && !dataBoa(f.ate)) return { ate: 'Informe uma data válida, ou deixe em branco.' };
  return f.ate && f.ate < f.desde ? { ate: 'A saída não pode ser antes da entrada.' } : {};
}
export const dadosDoSocio = (f: FormDoSocio) => ({ desde: f.desde, ate: f.ate || null });
export const periodoDoSocio = (s: Pick<Socio, 'desde' | 'ate'>) => `desde ${fmtData(s.desde)}${s.ate ? ` até ${fmtData(s.ate)}` : ''}`;

type Periodo = Pick<Socio, 'pessoa_id' | 'desde' | 'ate'>;
export const eraSocio = (lista: Periodo[], pessoaId: string | null | undefined, data: string) =>
  !!pessoaId && lista.some(s => s.pessoa_id === pessoaId && s.desde <= data && (!s.ate || s.ate >= data));
/** O período em que a pessoa é sócia hoje, se houver: é o que a marca "Sócio" de Equipe e acessos mostra e encerra. */
export const periodoAtualDoSocio = <S extends Periodo>(lista: S[], pessoaId: string | null | undefined, hoje: string) =>
  pessoaId ? lista.find(s => s.pessoa_id === pessoaId && s.desde <= hoje && (!s.ate || s.ate >= hoje)) : undefined;
/** Desmarcar o sócio: o período que começou hoje some (foi engano); o que vem de antes termina hoje, para o histórico do lucro não mudar. */
export const desmarcarSocio = (s: Pick<Socio, 'desde'>, hoje: string): 'excluir' | 'encerrar' => s.desde >= hoje ? 'excluir' : 'encerrar';
/** Dois períodos da mesma pessoa não podem se cruzar. */
export const cruzaOutroPeriodo = (lista: (Periodo & { id: string })[], novo: Periodo & { id?: string }) =>
  lista.some(s => s.id !== novo.id && s.pessoa_id === novo.pessoa_id && s.desde <= (novo.ate ?? '9999-12-31') && (s.ate ?? '9999-12-31') >= novo.desde);

/** Quem entra na divisão de um contrato numa data, como no banco (privado.partes_do_recebimento): os participantes e o indicador que
 *  têm percentual são terceiros; o indicador que era sócio recebe os 10% do escritório, à parte. */
export function partesDoRecebimento(k: { participantes: ParticipanteGravado[]; indicador_id: string | null; indicador_percentual: number | null }, socios: Periodo[],
  pessoaDoResponsavel: string | null | undefined, data: string, nomeDe: NomeDe): Pick<ParaReceber, 'terceiros' | 'socio_indicador' | 'responsavel_socio'> {
  const indicadorSocio = eraSocio(socios, k.indicador_id, data);
  const terceiros: TerceiroDoRecebimento[] = k.participantes.filter(p => (p.percentual ?? 0) > 0).map(p => ({ id: p.pessoa_id, nome: nomeDe(p.pessoa_id), percentual: p.percentual!, papel: 'participante' }));
  if (k.indicador_id && !indicadorSocio && (k.indicador_percentual ?? 0) > 0) terceiros.push({ id: k.indicador_id, nome: nomeDe(k.indicador_id), percentual: k.indicador_percentual!, papel: 'indicador' });
  return {
    terceiros, socio_indicador: indicadorSocio ? { id: k.indicador_id!, nome: nomeDe(k.indicador_id!) } : null, responsavel_socio: eraSocio(socios, pessoaDoResponsavel, data)
  };
}
