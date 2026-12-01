// Padrão dos testes (Dado / Quando / Então): veja app/TESTES.md.
import { describe, expect, it } from 'vitest';
import { acompanhantesQueValem, CAPACIDADES, capacidadeEfetiva, faltaAcompanhante, idade, menoridadePelaData, papelDoVinculo, VINCULO_DO_PAPEL } from './capacidade';
import { qualificacao, type Acompanhante } from './pessoa';

const HOJE = '2026-12-01';
const pf = (extra: Record<string, unknown> = {}) => ({ tipo: 'pf' as const, nascimento: null, capacidade: null, emancipado: false, ...extra });

describe('Capacidade civil (#444)', () => {
  describe('Dado a data de nascimento', () => {
    it('quando a pessoa faz anos amanhã, então a idade ainda não conta o ano novo', () => {
      // Quando / Então
      expect(idade('2010-12-02', HOJE)).toBe(15);
      expect(idade('2010-12-01', HOJE)).toBe(16);
    });

    it('quando tem menos de 16 anos, então é menor de 16 anos sem ninguém escolher', () => {
      // Quando
      const c = capacidadeEfetiva(pf({ nascimento: '2016-05-10' }), HOJE);
      // Então
      expect(c).toBe('menor_16');
      expect(CAPACIDADES[c!].regime).toBe('Incapacidade absoluta');
    });

    it('quando tem entre 16 e 18 anos, então é relativamente incapaz', () => {
      // Quando / Então
      expect(capacidadeEfetiva(pf({ nascimento: '2009-05-10' }), HOJE)).toBe('menor_16_18');
    });

    it('quando tem entre 16 e 18 anos e foi emancipado, então tem capacidade plena', () => {
      // Quando / Então
      expect(capacidadeEfetiva(pf({ nascimento: '2009-05-10', emancipado: true }), HOJE)).toBe('plena');
    });

    it('quando fez 18 anos e estava marcado como menor, então passa sozinho à capacidade plena', () => {
      // Quando / Então
      expect(capacidadeEfetiva(pf({ nascimento: '2000-05-10', capacidade: 'menor_16_18' }), HOJE)).toBe('plena');
    });

    it('quando é maior e está sob curatela, então vale a curatela escolhida', () => {
      // Quando / Então
      expect(capacidadeEfetiva(pf({ nascimento: '1970-05-10', capacidade: 'prodigo' }), HOJE)).toBe('prodigo');
    });

    it('quando não há data, então vale a escolhida, e sem escolha fica sem informação', () => {
      // Quando / Então
      expect(capacidadeEfetiva(pf({ capacidade: 'menor_16' }), HOJE)).toBe('menor_16');
      expect(capacidadeEfetiva(pf(), HOJE)).toBeNull();
      expect(menoridadePelaData('data errada', HOJE)).toBeNull();
    });

    it('quando o cadastro não é de pessoa física, então não há capacidade civil', () => {
      // Quando / Então
      expect(capacidadeEfetiva({ tipo: 'pj', nascimento: '2016-05-10' }, HOJE)).toBeNull();
    });
  });

  describe('Dado os vínculos de quem acompanha', () => {
    const vinculos = Object.values(VINCULO_DO_PAPEL).map(tipo => ({ tipo }));

    it('quando a pessoa é menor, então valem o representante e o assistente (os pais ou o tutor), e não o curador', () => {
      // Quando
      const valem = acompanhantesQueValem('menor_16', vinculos).map(v => papelDoVinculo(v.tipo));
      // Então
      expect(valem).toEqual(['representante', 'assistente']);
    });

    it('quando falta quem acompanha, então o aviso diz quem vincular; os apoiadores são opcionais', () => {
      // Quando / Então
      expect(faltaAcompanhante('curatela', 0)).toContain('falta vincular o curador');
      expect(faltaAcompanhante('curatela', 1)).toBeNull();
      expect(faltaAcompanhante('apoio', 0)).toBeNull();
      expect(faltaAcompanhante('plena', 0)).toBeNull();
    });
  });

  describe('Dado a qualificação da pessoa incapaz', () => {
    const maria = { tipo: 'pf' as const, nome: 'Maria da Silva', genero: 'f' as const, nacionalidade: 'brasileira', documento: '52998224725',
      emails: ['maria@exemplo.com'] };
    const jose = { tipo: 'pf' as const, nome: 'José da Silva', genero: 'm' as const, nacionalidade: 'brasileira', documento: '11144477735' };
    const joao = { tipo: 'pf' as const, nome: 'João da Silva', genero: 'm' as const, nacionalidade: 'brasileira', nascimento: '2016-05-10' };
    const com = (tipo: string, ...pessoas: Acompanhante['pessoa'][]): Acompanhante[] => pessoas.map(pessoa => ({ pessoa, tipo }));

    it('quando o menor de 16 anos tem pai e mãe vinculados, então sai representado pelos dois, com a qualificação deles e sem os contatos', () => {
      // Quando
      const texto = qualificacao(joao, { dia: HOJE, acompanhantes: com(VINCULO_DO_PAPEL.representante, maria, jose) });
      // Então
      expect(texto).toBe('JOÃO DA SILVA, menor impúbere, brasileiro, nascido em 10/05/2016, neste ato representado por '
        + 'MARIA DA SILVA, brasileira, inscrita no CPF sob o nº 529.982.247-25, e por JOSÉ DA SILVA, brasileiro, inscrito no CPF sob o nº 111.444.777-35');
    });

    it('quando o menor tem entre 16 e 18 anos, então sai assistido', () => {
      // Quando
      const texto = qualificacao({ ...joao, nascimento: '2009-05-10' }, { dia: HOJE, acompanhantes: com(VINCULO_DO_PAPEL.representante, maria) });
      // Então
      expect(texto).toBe('JOÃO DA SILVA, menor púbere, brasileiro, nascido em 10/05/2009, neste ato assistido por MARIA DA SILVA, brasileira, '
        + 'inscrita no CPF sob o nº 529.982.247-25');
    });

    it('quando a pessoa está sob curatela, então sai "pela sua curadora" ou "por seu curador", conforme o gênero de quem cuida', () => {
      // Dado
      const curatelada = { ...maria, nome: 'Ana Souza', documento: null, emails: [], capacidade: 'curatela' };
      // Quando
      const texto = qualificacao(curatelada, { dia: HOJE, acompanhantes: com(VINCULO_DO_PAPEL.curador, maria, jose) });
      // Então
      expect(texto).toBe('ANA SOUZA, brasileira, neste ato representada pela sua curadora, MARIA DA SILVA, brasileira, inscrita no CPF sob o nº '
        + '529.982.247-25, e por seu curador, JOSÉ DA SILVA, brasileiro, inscrito no CPF sob o nº 111.444.777-35');
    });

    it('quando a pessoa com deficiência tem apoiadores, então sai "com apoio de" cada um', () => {
      // Quando
      const texto = qualificacao({ ...jose, nome: 'Pedro Lima', documento: null, capacidade: 'apoio' },
        { dia: HOJE, acompanhantes: com(VINCULO_DO_PAPEL.apoiador, maria, jose) });
      // Então
      expect(texto).toBe('PEDRO LIMA, brasileiro, com apoio de MARIA DA SILVA, brasileira, inscrita no CPF sob o nº 529.982.247-25, e de '
        + 'JOSÉ DA SILVA, brasileiro, inscrito no CPF sob o nº 111.444.777-35');
    });

    it('quando a pessoa é capaz, então o vínculo de representante não muda a qualificação', () => {
      // Quando
      const texto = qualificacao(jose, { dia: HOJE, acompanhantes: com(VINCULO_DO_PAPEL.representante, maria) });
      // Então
      expect(texto).toBe('JOSÉ DA SILVA, brasileiro, inscrito no CPF sob o nº 111.444.777-35');
    });
  });
});
