// Capacidade civil da pessoa física (#444): Código Civil, com o Estatuto da Pessoa com Deficiência (Lei 13.146/2015).
// Cada situação diz o regime, quem acompanha a pessoa (o papel) e o que entra na qualificação. A menoridade sai da data
// de nascimento: quem tem menos de 16 anos é absolutamente incapaz, e de 16 a 18 anos, relativamente incapaz até ser
// emancipado. Aos 18 anos a pessoa passa sozinha à capacidade plena. Quem acompanha é uma pessoa cadastrada, ligada
// por vínculo, e a qualificação dela vai junto com a do incapaz (regras/pessoa.ts, qualificacao).
import { FUSO_DO_ESCRITORIO } from './fuso';

export type Capacidade = 'plena' | 'menor_16' | 'menor_16_18' | 'curatela' | 'ebrio' | 'impedido' | 'prodigo' | 'apoio';
/** Quem acompanha o incapaz. */
export type Papel = 'representante' | 'assistente' | 'curador' | 'apoiador';
type Genero = 'm' | 'f' | null | undefined;

/** Idade em que acaba a incapacidade absoluta (art. 3º do Código Civil). */
export const IDADE_DA_INCAPACIDADE_ABSOLUTA = 16;
/** Maioridade civil (art. 5º do Código Civil). */
export const MAIORIDADE = 18;

/** O vínculo entre pessoas (vinculo_tipos.nome) de quem representa: o mesmo da pessoa jurídica. */
export const TIPO_REPRESENTANTE = 'Representante legal de';
/** O nome de cada vínculo de quem acompanha (o lado "de" do vínculo é quem acompanha; o "para", o incapaz). */
export const VINCULO_DO_PAPEL: Record<Papel, string> = {
  representante: TIPO_REPRESENTANTE,
  assistente: 'Assistente de',
  curador: 'Curador(a) de',
  apoiador: 'Apoiador(a) de'
};
export const TIPOS_DE_ACOMPANHANTE = Object.values(VINCULO_DO_PAPEL);

interface Situacao {
  /** Como aparece na lista do cadastro. */
  rotulo: string;
  regime: string;
  /** Quem acompanha; null: ninguém. */
  papel: Papel | null;
  /** Os vínculos aceitos como quem acompanha. O menor aceita os dois dos pais ou tutor: quem o representava até os
   *  16 anos passa a assisti-lo sem precisar trocar o vínculo. */
  aceita: Papel[];
  /** Sem quem acompanha, o cartão avisa (os apoiadores são opcionais). */
  exigeAcompanhante: boolean;
  /** O que entra logo depois do nome na qualificação. */
  naQualificacao: string | null;
}

const RELATIVA = 'Incapacidade relativa';
const CURADOR: Pick<Situacao, 'regime' | 'papel' | 'aceita' | 'exigeAcompanhante' | 'naQualificacao'> =
  { regime: RELATIVA, papel: 'curador', aceita: ['curador'], exigeAcompanhante: true, naQualificacao: null };

export const CAPACIDADES: Record<Capacidade, Situacao> = {
  plena: { rotulo: 'Capacidade plena', regime: 'Capacidade plena', papel: null, aceita: [], exigeAcompanhante: false, naQualificacao: null },
  menor_16: { rotulo: 'Menor de 16 anos', regime: 'Incapacidade absoluta', papel: 'representante',
    aceita: ['representante', 'assistente'], exigeAcompanhante: true, naQualificacao: 'menor impúbere' },
  menor_16_18: { rotulo: 'Menor entre 16 e 18 anos, não emancipado', regime: RELATIVA, papel: 'assistente',
    aceita: ['assistente', 'representante'], exigeAcompanhante: true, naQualificacao: 'menor púbere' },
  curatela: { rotulo: 'Pessoa sob curatela', ...CURADOR },
  ebrio: { rotulo: 'Ébrio habitual ou viciado em tóxicos', ...CURADOR },
  impedido: { rotulo: 'Impedido de exprimir a vontade', ...CURADOR },
  prodigo: { rotulo: 'Pródigo', ...CURADOR },
  apoio: { rotulo: 'Pessoa com deficiência, com tomada de decisão apoiada', regime: 'Capacidade plena', papel: 'apoiador',
    aceita: ['apoiador'], exigeAcompanhante: false, naQualificacao: null }
};

export const ehCapacidade = (v: unknown): v is Capacidade => typeof v === 'string' && v in CAPACIDADES;

// O fim das palavras que concordam com o gênero ("representado", "representada", "representado(a)").
const FIM: Record<'m' | 'f' | 'x', string> = { m: 'o', f: 'a', x: 'o(a)' };
const fim = (g: Genero) => FIM[g ?? 'x'];

/** Quem acompanha, já com a qualificação dele em texto (sem contatos). */
export interface Acompanhado { genero: Genero; texto: string }

// Como a qualificação do incapaz se liga às de quem o acompanha. Vários (pai e mãe, curador compartilhado) entram
// um depois do outro: "representado por MARIA…, e por JOSÉ…".
const LIGACAO: Record<Papel, (genero: Genero, quem: Acompanhado[]) => string> = {
  representante: (g, quem) => `neste ato representad${fim(g)} por ${quem.map(q => q.texto).join(', e por ')}`,
  assistente: (g, quem) => `neste ato assistid${fim(g)} por ${quem.map(q => q.texto).join(', e por ')}`,
  curador: (g, quem) => `neste ato representad${fim(g)} ${quem.map(q => `${CURADOR_DO_GENERO[q.genero ?? 'x']}, ${q.texto}`).join(', e ')}`,
  apoiador: (_g, quem) => `com apoio de ${quem.map(q => q.texto).join(', e de ')}`
};
const CURADOR_DO_GENERO: Record<'m' | 'f' | 'x', string> = { m: 'por seu curador', f: 'pela sua curadora', x: 'por seu(sua) curador(a)' };

/** Anos completos entre o nascimento e o dia (aaaa-mm-dd). */
export function idade(nascimento: string, dia: string): number {
  const [an, mn, dn] = nascimento.slice(0, 10).split('-').map(Number);
  const [a, m, d] = dia.slice(0, 10).split('-').map(Number);
  return a - an - (m < mn || (m === mn && d < dn) ? 1 : 0);
}

/** O dia de hoje no fuso do escritório (aaaa-mm-dd). */
export const hojeNoBrasil = () => new Date().toLocaleDateString('en-CA', { timeZone: FUSO_DO_ESCRITORIO });

/** A menoridade pela idade: a primeira faixa em que a idade cabe. */
const FAIXAS: { ate: number; capacidade: Capacidade }[] = [
  { ate: IDADE_DA_INCAPACIDADE_ABSOLUTA, capacidade: 'menor_16' },
  { ate: MAIORIDADE, capacidade: 'menor_16_18' }
];
const MENORIDADES = new Set<Capacidade>(FAIXAS.map(f => f.capacidade));

export interface ComCapacidade {
  tipo?: string | null; nascimento?: string | null; capacidade?: string | null; emancipado?: boolean | null;
}

/** A menoridade que a data de nascimento dá (null: maior de idade, sem data ou data inválida). */
export function menoridadePelaData(nascimento: string | null | undefined, dia = hojeNoBrasil()): Capacidade | null {
  if (!nascimento || !/^\d{4}-\d{2}-\d{2}/.test(nascimento)) return null;
  const anos = idade(nascimento, dia);
  return FAIXAS.find(f => anos < f.ate)?.capacidade ?? null;
}

/**
 * A capacidade civil que vale hoje para a pessoa física (null: outro tipo de cadastro ou não informada). A data de
 * nascimento manda na menoridade: o menor é marcado sozinho, e quem fez 18 anos deixa de ser menor sem ninguém mexer.
 * O menor de 16 a 18 anos emancipado tem capacidade plena.
 */
export function capacidadeEfetiva(p: ComCapacidade, dia = hojeNoBrasil()): Capacidade | null {
  if (p.tipo !== 'pf') return null;
  const escolhida = ehCapacidade(p.capacidade) ? p.capacidade : null;
  const pelaData = menoridadePelaData(p.nascimento, dia);
  // Com data de nascimento, a menoridade escolhida à mão não vale mais que a data.
  const semMenoridadeAntiga = escolhida && MENORIDADES.has(escolhida) && p.nascimento ? 'plena' : escolhida;
  const efetiva = pelaData ?? semMenoridadeAntiga;
  return efetiva === 'menor_16_18' && p.emancipado ? 'plena' : efetiva;
}

/** O papel de quem acompanha, pelo nome do vínculo (null: não é vínculo de quem acompanha). */
export const papelDoVinculo = (nomeDoTipo: string): Papel | null =>
  (Object.keys(VINCULO_DO_PAPEL) as Papel[]).find(p => VINCULO_DO_PAPEL[p] === nomeDoTipo) ?? null;

/** Dos vínculos de quem acompanha a pessoa, os que valem para a capacidade dela. */
export function acompanhantesQueValem<T extends { tipo: string }>(capacidade: Capacidade | null, vinculados: T[]): T[] {
  if (!capacidade) return [];
  const aceitos = new Set(CAPACIDADES[capacidade].aceita.map(p => VINCULO_DO_PAPEL[p]));
  return vinculados.filter(v => aceitos.has(v.tipo));
}

/** O texto que liga a qualificação do incapaz à de quem o acompanha ('' se ninguém acompanha). */
export function ligacaoDoAcompanhamento(capacidade: Capacidade | null, generoDaPessoa: Genero, quem: Acompanhado[]): string {
  const papel = capacidade && CAPACIDADES[capacidade].papel;
  const comTexto = quem.filter(q => q.texto);
  return papel && comTexto.length ? LIGACAO[papel](generoDaPessoa, comTexto) : '';
}

/** O aviso do cartão quando falta vincular quem acompanha (null: não falta). */
export function faltaAcompanhante(capacidade: Capacidade | null, quantos: number): string | null {
  const situacao = capacidade && CAPACIDADES[capacidade];
  if (!situacao || !situacao.exigeAcompanhante || !situacao.papel || quantos) return null;
  return `${situacao.rotulo}: falta vincular ${ARTIGO_DO_PAPEL[situacao.papel]} (vínculo "${VINCULO_DO_PAPEL[situacao.papel]}"), para a qualificação sair completa.`;
}
const ARTIGO_DO_PAPEL: Record<Papel, string> = {
  representante: 'o representante', assistente: 'o assistente', curador: 'o curador', apoiador: 'os apoiadores'
};
