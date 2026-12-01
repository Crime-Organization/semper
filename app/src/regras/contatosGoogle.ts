// Pessoas no formato do Google Contatos: o mesmo CSV que o Google exporta e aceita em "Importar".
// Nome, telefones, e-mails, aniversário e, se pedido, a qualificação na descrição.
import type { Pessoa } from '../dados/tipos';
import { escreverCSV } from './csv';
import { celularCompleto, qualificacao, type Acompanhante, type Representante } from './pessoa';

// Colunas na ordem em que o Google exporta. Telefones e e-mails ganham colunas (Phone 4, 5…) quando alguém tem mais de 3.
const ANTES = ['First Name', 'Middle Name', 'Last Name', 'Phonetic First Name', 'Phonetic Middle Name', 'Phonetic Last Name',
  'Name Prefix', 'Name Suffix', 'Nickname', 'File As', 'Organization Name', 'Organization Title', 'Organization Department',
  'Birthday', 'Notes', 'Photo', 'Labels'];
const DEPOIS = ['Address 1 - Label', 'Address 1 - Formatted', 'Address 1 - Street', 'Address 1 - City', 'Address 1 - PO Box',
  'Address 1 - Region', 'Address 1 - Postal Code', 'Address 1 - Country', 'Address 1 - Extended Address', 'Website 1 - Label',
  'Website 1 - Value', 'Custom Field 1 - Label', 'Custom Field 1 - Value', 'Custom Field 2 - Label', 'Custom Field 2 - Value'];

export function cabecalhoGoogle(telefones = 3, emails = 3) {
  const grupo = (nome: string, n: number) => Array.from({ length: Math.max(3, n) }, (_, i) => [`${nome} ${i + 1} - Label`, `${nome} ${i + 1} - Value`]).flat();
  return [...ANTES, ...grupo('E-mail', emails), ...grupo('Phone', telefones), ...DEPOIS];
}

/** Número no formato que o Google reconhece (+55 38 99999-9999). Tira o 0 antes do DDD e põe o 9 nos
 *  celulares antigos de 8 dígitos; número estrangeiro, sem DDD ou incompleto vai como foi digitado. */
export function telefoneGoogle(v: string) {
  const original = String(v || '').trim();
  if (original.startsWith('+') && !/^\+\s*55/.test(original)) return original;
  const d = celularCompleto(original);
  if (d.length === 11 && d[2] === '9') return `+55 ${d.slice(0, 2)} ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10 && /[2-5]/.test(d[2])) return `+55 ${d.slice(0, 2)} ${d.slice(2, 6)}-${d.slice(6)}`;
  return original;
}

const celular = (t: string) => /^\+55 \d{2} 9\d{4}-\d{4}$/.test(t);
// Aniversário do contato: nascimento (pessoa física) ou data de criação (pessoa jurídica), como na planilha do escritório.
const aniversario = (p: Pessoa) => (p.tipo === 'pj' ? p.abertura : p.nascimento) || '';
// Telefones ("+55 38 …") começam com "+": nas colunas de telefone, só o número de verdade (+, algarismos, espaços,
// parênteses e traços) fica sem a proteção contra fórmula; qualquer outro texto ganha o apóstrofo como as demais colunas.
const COLUNA_DE_TELEFONE = /^Phone \d+ - Value$/;
const TELEFONE_COM_MAIS = /^\+\d[\d\s()-]*$/;
const telefoneIsento = (coluna: string, valor: string) => COLUNA_DE_TELEFONE.test(coluna) && TELEFONE_COM_MAIS.test(valor);

/** representantes: por id da pessoa jurídica, quem a representa; acompanhantes: por id da pessoa física, quem a acompanha
 *  (representante, assistente, curador, apoiadores). Os dois entram na qualificação. */
export function csvContatosGoogle(pessoas: Pessoa[], { comQualificacao, representantes = {}, acompanhantes = {} }:
  { comQualificacao: boolean; representantes?: Record<string, Representante[]>; acompanhantes?: Record<string, Acompanhante[]> }) {
  const contatos = pessoas.map(p => ({
    p,
    telefones: [...new Set((p.telefones || []).map(telefoneGoogle).filter(Boolean))],
    emails: [...new Set((p.emails || []).map(e => e.trim().toLowerCase()).filter(Boolean))]
  }));
  const cab = cabecalhoGoogle(Math.max(0, ...contatos.map(c => c.telefones.length)), Math.max(0, ...contatos.map(c => c.emails.length)));
  const linhas = contatos.map(({ p, telefones, emails }) => {
    const v: Record<string, string> = {
      'First Name': p.nome, Birthday: aniversario(p), Labels: '* myContacts',
      Notes: comQualificacao ? qualificacao(p, { representantes: representantes[p.id], acompanhantes: acompanhantes[p.id] }) : ''
    };
    telefones.forEach((t, i) => { v[`Phone ${i + 1} - Label`] = celular(t) ? 'Mobile' : ''; v[`Phone ${i + 1} - Value`] = t; });
    emails.forEach((e, i) => { v[`E-mail ${i + 1} - Value`] = e; });
    return cab.map(k => v[k] || '');
  });
  return escreverCSV([cab, ...linhas], { separador: ',', bom: false, protegerFormulas: { exceto: (c, v) => telefoneIsento(cab[c], v) } });
}
