// Cadastro de contrato por etapas, no modelo do cadastro de pessoa (também usado para atualizar: /contratos/novo/?id=...):
// cliente e responsável; o que foi contratado (objetos e categoria); honorários; divisão; documento e observações.
// Cada etapa só segue com os campos dela certos (regras/contrato.ts, ETAPAS_CONTRATO). O número do contrato é dado pelo
// banco ao salvar e, depois de dado, não muda.
// Vindo do cartão de uma demanda (?demanda=) ou de um processo (?processo=), o contrato herda os clientes da origem, nasce ligado
// a ela e, ao salvar, volta ao cartão de onde a pessoa partiu (#376). A origem arquivada não vale. Vindo do "+ Novo…" de uma
// anotação (?anotacao=), ele nasce ligado à anotação, com a pessoa única dela como cliente (por ?cliente=).
import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { SD, type ContaParaEscolher, type Contrato, type Demanda, type PessoaLista, type PessoaResumida } from '../dados';
import type { Membro } from '../dados/tipos';
import { CLIENTES_MAXIMOS, OBJETOS_MAXIMOS, TAMANHO_CONTRATO } from '../dados/limites';
import {
  calculadosDoContrato, camposDoContrato, CATEGORIAS, CONTRATO_VAZIO, dadosDoContrato, dadosSemValores, dinheiroNoCampo, errosDaEtapa, ETAPAS_CONTRATO,
  fmtDinheiro, fmtPercentual, lerDinheiro, nomesPorExtenso, PERCENTUAIS_ESCRITORIO, primeiraEtapaComErro, validarContrato,
  type CampoComErro, type CamposContrato, type EtapaContrato
} from '../regras/contrato';
import { opcoesDeResponsavel } from '../regras/equipe';
import { equipeDoContrato, recusaNoLapis } from '../regras/equipeDoContrato';
import { AvisoAoSair } from '../ui/AvisoAoSair';
import { avisar, falha, feito } from '../ui/avisos';
import { colunaInicial } from '../ui/quadro/colunaInicial';
import { Aviso, Campo, CampoData, CampoDeVarios, Carregando, Escolhas, estiloBotao, idsDoCampoDeVarios, Nota, propsDoCampo, SecaoDoFormulario, useFocoNoGrupo } from '../ui/base';
import { BuscaPessoa } from '../ui/BuscaPessoa';
import { CampoComSugestoes } from '../ui/CampoComSugestoes';
import { Icone } from '../ui/Icone';
import { ordemNoFim } from '../ui/quadro/posicao';
import { normal } from '../regras/texto';
import { useCtx } from '../ui/sessao';
import { subirAoCadastro, useTitulo } from '../ui/util';
import { RodapeDaEdicao, type EdicaoNoCartao } from '../ui/AcoesDoCartao';
import { EscolhaDeProcessos, type ProcessoEscolhido } from '../ui/EscolhaDeProcessos';
import { mudancasNosProcessos } from '../regras/processo';
import {
  aoSalvarPelaOrigem, avisoDaLigacaoQueFalhou, clientesDaOrigem, motivoDasTarefasParaOContratoNovo, OBJETOS_AINDA_VIRAM_DEMANDAS, origemDaDemanda, origemDoProcesso,
  processoDeOrigemLigado, textoDaOrigem, type OrigemDoItem
} from '../regras/nascerLigado';
import { cartaoDeOrigem, depoisDeCriar } from '../regras/origemDoCadastro';
import { gravarProcessos } from './ProcessosDoCartao';
import { oferecerRefazerParcelas } from './financeiro/refazerParcelas';
import { ligarNoItem } from './ligarNoCartao';
import { anotacaoNoEndereco, AvisoDaAnotacaoDeOrigem, depoisDeCriarNaAnotacao, useAnotacaoDeOrigem } from './nascerNaAnotacao';
import { ParticipantesDoContrato } from './ParticipantesDoContrato';
import './Contratos.css';

type Escolhida = Pick<PessoaLista, 'id' | 'nome'> | null;
/** A pessoa única do contrato escolhida pela busca e o campo dela no formulário (clientes e participantes são listas). */
const PAPEIS = {
  indicador: { campo: 'indicadorId', percentual: 'indicadorPercentual' }
} as const satisfies Record<string, { campo: keyof CamposContrato; percentual: keyof CamposContrato | null }>;
type Papel = keyof typeof PAPEIS;
type CampoTexto = Exclude<keyof CamposContrato, 'clientes' | 'objetos' | 'participantes'>;
/** Os campos da etapa que está na tela (o Enter passa de um para o outro). */
const CAMPOS_DA_ETAPA = '.etapa.ativa input:not([type="radio"]):not([type="checkbox"]), .etapa.ativa select';

/** As etapas que quem não é parte do contrato pode editar. */
const ETAPAS_SEM_VALORES: EtapaContrato[] = ['partes', 'objetos'];

export default function NovoContrato({ edicao }: { edicao?: EdicaoNoCartao } = {}) {
  const ctx = useCtx();
  const navegar = useNavigate();
  /** Marcada logo antes de sair por conta própria: aí o aviso de sair sem salvar não pergunta. */
  const saidaLiberada = useRef(false);
  const [params] = useSearchParams();
  const idAtualizar = edicao?.id ?? params.get('id');
  const etapaInicial = params.get('etapa');
  // A origem do "+ Novo contrato" de um cartão (#376): a demanda fica ligada ao contrato novo; o processo já vem escolhido.
  const demandaInicial = idAtualizar ? null : params.get('demanda'), processoInicial = idAtualizar ? null : params.get('processo');
  const [origem, setOrigem] = useState<OrigemDoItem | null>(null);
  // A anotação de onde o contrato nasce (o "+ Novo…" da seção "Ligada a"): ela fica ligada ao contrato novo.
  const daAnotacao = useAnotacaoDeOrigem(anotacaoNoEndereco(params, !!idAtualizar), 'contrato');
  // A demanda de origem, só quando ela vale (ativa), e por que ela não ficaria no contrato novo ('' = fica).
  const [demanda, setDemanda] = useState<Demanda | null>(null);
  const [demandaFora, setDemandaFora] = useState('');

  // Quem é advogado já vem como responsável.
  const [c, setC] = useState<CamposContrato>(() => ({
    ...CONTRATO_VAZIO, responsavelId: opcoesDeResponsavel(ctx.equipe).some(m => m.id === ctx.perfil.id) ? ctx.perfil.id : ''
  }));
  const [pessoas, setPessoas] = useState<Record<Papel, Escolhida>>({ indicador: null });
  // A pessoa escolhida em cada linha de cliente (para mostrar o nome), a chave de cada linha e a linha nova, que recebe o foco.
  const [clientes, setClientes] = useState<Escolhida[]>([null]);
  const [chavesCli, setChavesCli] = useState<number[]>([0]);
  const [focarCliente, setFocarCliente] = useState<number | null>(null);
  const [alvo, setAlvo] = useState<Contrato | null>(null);   // contrato sendo atualizado
  // Vindo de um cartão, espera os dados da origem: o que chegar depois não pode trocar o que a pessoa já escolheu.
  const [pronto, setPronto] = useState(!idAtualizar && !demandaInicial && !processoInicial);
  const [passo, setPasso] = useState(0);
  // Os erros de uma etapa aparecem depois da primeira tentativa de seguir e, daí em diante, acompanham o que se digita.
  const [conferidas, setConferidas] = useState<ReadonlySet<EtapaContrato>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  // Cada linha de objeto e de participante tem a sua chave, para o React não trocar o que foi digitado ao tirar uma
  // linha do meio.
  const [chaves, setChaves] = useState<number[]>([1]);
  const [chavesPart, setChavesPart] = useState<number[]>([]);
  const proximaChave = useRef(2);
  const { grupo: grupoDosObjetos, focarNoGrupo: focarNosObjetos } = useFocoNoGrupo();
  const { grupo: grupoDosClientes, focarNoGrupo: focarNosClientes } = useFocoNoGrupo();
  // A pessoa de cada linha de participante, com o nome do cadastro (para mostrar quem já não está na equipe).
  const [participantes, setParticipantes] = useState<Escolhida[]>([]);
  const [sugeridos, setSugeridos] = useState<string[]>([]);
  // Na edição: os processos ligados (os que a pessoa pode abrir; os outros só contados) e os que já estavam, para gravar só o que mudou.
  // Ao criar, só vindo do cartão de um processo (#376): ele já vem escolhido, e a pessoa pode acrescentar outros.
  const comProcessos = !!ctx.escritorio?.modulos?.processos && (!!edicao || !!processoInicial);
  const [processos, setProcessos] = useState<ProcessoEscolhido[]>([]);
  const [processosOcultos, setProcessosOcultos] = useState(0);
  const processosAntes = useRef<string[]>([]);
  useTitulo(edicao ? null : alvo ? 'Atualizar contrato' : 'Novo contrato');

  useEffect(() => {
    if (!idAtualizar) return;
    Promise.all([edicao?.semValores ? SD.contratoVer(idAtualizar) : SD.contratoObter(idAtualizar),
      comProcessos ? SD.processosDoContrato(idAtualizar) : { visiveis: [], ocultos: 0 }])
      .then(([k, ligados]) => {
        if (!k) throw new Error('Contrato não encontrado.');
        setProcessos(ligados.visiveis);
        setProcessosOcultos(ligados.ocultos);
        processosAntes.current = ligados.visiveis.map(p => p.id);
        setAlvo(k);
        const campos = camposDoContrato(k);
        setC(campos);
        const objetos = campos.objetos.length;
        setChaves(campos.objetos.map((_, i) => i + 1));
        setChavesPart(k.participantes.map((_, i) => objetos + 1 + i));
        setChavesCli(k.clientes.map((_, i) => objetos + k.participantes.length + 1 + i));
        proximaChave.current = objetos + k.participantes.length + k.clientes.length + 1;
        setParticipantes(k.participantes.map(p => p.pessoa));
        setClientes(k.clientes.length ? k.clientes : [null]);
        setPessoas({ indicador: k.indicador });
      })
      .catch(falha)
      .finally(() => setPronto(true));
  // oxlint-disable-next-line react/exhaustive-deps -- carrega o contrato a atualizar uma vez só, ao abrir o formulário
  }, []);
  // Vindo do cartão de uma pessoa ("Novo contrato com esta pessoa como cliente"): ela já vem escolhida.
  const clienteInicial = params.get('cliente');
  useEffect(() => {
    if (idAtualizar || !clienteInicial) return;
    SD.pessoaObter(clienteInicial)
      .then(p => { if (p) { setClientes([p]); setC(atual => ({ ...atual, clientes: [p.id] })); } })
      .catch(falha);
  // oxlint-disable-next-line react/exhaustive-deps -- uma vez só, ao abrir o formulário
  }, []);
  // Vindo do cartão de uma demanda ou de um processo: os clientes dele e, se for advogado da equipe, o responsável; o processo
  // já escolhido. A demanda é ligada ao contrato ao salvar.
  // Quem podia ser responsável quando o cadastro abriu: reler a equipe depois não pode trocar o que a pessoa já escolheu.
  const responsaveisAoAbrir = useRef(opcoesDeResponsavel(ctx.equipe).map(m => m.id));
  const daOrigem = useCallback((pessoas: readonly PessoaResumida[], responsavelId: string) => {
    const lista = clientesDaOrigem(pessoas);
    if (lista.length) {
      const primeira = proximaChave.current;
      proximaChave.current += lista.length;
      setClientes(lista);
      setChavesCli(lista.map((_, i) => primeira + i));
    }
    setC(atual => ({
      ...atual, ...(lista.length ? { clientes: lista.map(p => p.id) } : {}),
      ...(responsaveisAoAbrir.current.includes(responsavelId) ? { responsavelId } : {})
    }));
  }, []);
  useEffect(() => {
    if (demandaInicial) SD.demandaObter(demandaInicial).then(async d => {
      if (!d) return;
      const o = origemDaDemanda(d);
      setOrigem(o);
      if (o.arquivada) return;
      setDemanda(d);
      daOrigem(d.clientes, d.responsavel_id);
      // Uma tarefa dela já num contrato impede a ligação: o cadastro avisa antes de salvar (sem a leitura, a ligação confere de novo).
      const tarefas = await SD.tarefasDaDemanda(d.id).catch(() => []);
      setDemandaFora(motivoDasTarefasParaOContratoNovo(tarefas.map(t => t.contrato_id)));
    }).catch(falha).finally(() => setPronto(true));
    if (processoInicial) (comProcessos ? SD.processoObter(processoInicial) : Promise.resolve(null)).then(p => {
      if (!p) return;
      const o = origemDoProcesso(p, 'contrato');
      setOrigem(o);
      if (o.arquivada) return;
      setProcessos([{ id: p.id, codigo: p.codigo, tipo: p.tipo, numero: p.numero, titulo: p.titulo, cliente_nome: p.cliente_nome }]);
      daOrigem(p.clientes, p.responsavel_id);
    }).catch(falha).finally(() => setPronto(true));
  }, [demandaInicial, processoInicial, comProcessos, daOrigem]);
  // Os objetos já usados no escritório aparecem como sugestão enquanto se digita (sem elas, o cadastro segue igual).
  useEffect(() => { SD.objetosSugeridos().then(setSugeridos).catch(() => {}); }, []);
  // As contas do escritório, para a conta de destino do dinheiro (só com o Financeiro ligado; sem elas, o cadastro segue igual).
  const comFinanceiro = !!ctx.escritorio?.modulos?.financeiro;
  const [contas, setContas] = useState<ContaParaEscolher[]>([]);
  useEffect(() => { if (comFinanceiro) SD.contasParaEscolher().then(setContas).catch(() => {}); }, [comFinanceiro]);
  // A cada etapa, o foco vai para o primeiro campo dela.
  useEffect(() => {
    const t = setTimeout(() => document.querySelector<HTMLElement>(CAMPOS_DA_ETAPA)?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(t);
  }, [passo, pronto]);

  const etapa = ETAPAS_CONTRATO[passo];
  const ultimo = passo === ETAPAS_CONTRATO.length - 1;
  const todos = validarContrato(c);
  const conferidos = new Set(ETAPAS_CONTRATO.filter(e => conferidas.has(e.id)).flatMap(e => e.campos));
  const erros: Partial<Record<CampoComErro, string>> = Object.fromEntries(Object.entries(todos).filter(([campo]) => conferidos.has(campo as CampoComErro)));
  const calculados = calculadosDoContrato(c);
  const mudar = (campos: Partial<CamposContrato>) => setC(atual => ({ ...atual, ...campos }));
  // Tirar o indicador tira também o percentual dele.
  const escolher = (papel: Papel) => (p: PessoaLista | null) => {
    const { campo, percentual } = PAPEIS[papel];
    setPessoas(x => ({ ...x, [papel]: p }));
    mudar({ [campo]: p?.id ?? '', ...(percentual && !p ? { [percentual]: '' } : {}) });
  };

  // ---------- etapas ----------
  function irPara(i: number) {
    setPasso(i);
    subirAoCadastro();
  }
  const focarErro = () => requestAnimationFrame(() =>
    document.querySelector('.etapa.ativa .pergunta.erro')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  function avancar() {
    if (edicao) { void salvar(); return; }
    setConferidas(x => new Set(x).add(etapa.id));
    if (Object.keys(errosDaEtapa(etapa.id, c)).length) { focarErro(); return; }
    if (ultimo) void salvar(); else irPara(passo + 1);
  }
  // Enter: vai para o próximo campo da etapa ou para a próxima etapa. A busca de pessoa e os objetos tratam o Enter deles.
  function teclar(e: KeyboardEvent<HTMLFormElement>) {
    const el = e.target as HTMLElement;
    if (e.key !== 'Enter' || e.defaultPrevented || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON') return;
    e.preventDefault();
    const campos = [...document.querySelectorAll<HTMLElement>(CAMPOS_DA_ETAPA)].filter(x => x.offsetParent !== null && !x.hasAttribute('disabled'));
    const i = campos.indexOf(el);
    if (i >= 0 && i < campos.length - 1) campos[i + 1].focus(); else avancar();
  }

  // ---------- objetos ----------
  const idObjeto = (i: number) => 'contrato-objeto-' + chaves[i];
  const mudarObjeto = (i: number, v: string) => setC(atual => ({ ...atual, objetos: atual.objetos.map((o, j) => j === i ? v : o) }));
  function acrescentarObjeto(depois = c.objetos.length - 1) {
    const chave = proximaChave.current++;
    setC(atual => ({ ...atual, objetos: atual.objetos.toSpliced(depois + 1, 0, '') }));
    setChaves(atual => atual.toSpliced(depois + 1, 0, chave));
    setTimeout(() => document.getElementById('contrato-objeto-' + chave)?.focus(), 0);
  }
  function tirarObjeto(i: number) {
    setC(atual => ({ ...atual, objetos: atual.objetos.toSpliced(i, 1) }));
    setChaves(atual => atual.toSpliced(i, 1));
    focarNosObjetos();
  }
  // As sugestões de cada linha: os objetos do escritório, menos os que já estão nas outras linhas.
  const sugestoesDoObjeto = (i: number) => {
    const escolhidos = new Set(c.objetos.filter((o, j) => j !== i && o.trim()).map(normal));
    return sugeridos.filter(o => !escolhidos.has(normal(o))).map(valor => ({ valor }));
  };
  // Enter num objeto vai para o próximo; no último preenchido, abre uma linha nova.
  function teclarObjeto(e: KeyboardEvent<HTMLInputElement>, i: number) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (i < c.objetos.length - 1) document.getElementById(idObjeto(i + 1))?.focus();
    else if (c.objetos[i].trim() && c.objetos.length < OBJETOS_MAXIMOS) acrescentarObjeto(i);
  }

  // ---------- clientes ----------
  const escolherCliente = (i: number) => (p: PessoaLista | null) => {
    setClientes(atual => atual.map((x, j) => j === i ? p : x));
    setC(atual => ({ ...atual, clientes: atual.clientes.map((x, j) => j === i ? p?.id ?? '' : x) }));
  };
  function acrescentarCliente() {
    const chave = proximaChave.current++;
    setC(atual => ({ ...atual, clientes: [...atual.clientes, ''] }));
    setClientes(atual => [...atual, null]);
    setChavesCli(atual => [...atual, chave]);
    setFocarCliente(chave);
  }
  function tirarCliente(i: number) {
    setC(atual => ({ ...atual, clientes: atual.clientes.toSpliced(i, 1) }));
    setClientes(atual => atual.toSpliced(i, 1));
    setChavesCli(atual => atual.toSpliced(i, 1));
    focarNosClientes();
  }
  const outroCliente = (i: number) => (p: PessoaLista) => c.clientes.some((x, j) => j !== i && x === p.id) ? 'já é cliente' : null;

  // ---------- participantes ----------
  const mudarParticipante = (i: number, campos: Partial<CamposContrato['participantes'][number]>) =>
    setC(atual => ({ ...atual, participantes: atual.participantes.map((p, j) => j === i ? { ...p, ...campos } : p) }));
  // Quem foi escolhido na busca da equipe entra no fim da lista, ainda sem %. O contrato guarda o participante pela pessoa.
  function acrescentarParticipante(m: Membro) {
    if (!m.pessoa_id) return;
    const chave = proximaChave.current++;
    setC(atual => ({ ...atual, participantes: [...atual.participantes, { pessoaId: m.pessoa_id!, percentual: '' }] }));
    setParticipantes(atual => [...atual, { id: m.pessoa_id!, nome: m.nome }]);
    setChavesPart(atual => [...atual, chave]);
  }
  function tirarParticipante(i: number) {
    setC(atual => ({ ...atual, participantes: atual.participantes.toSpliced(i, 1) }));
    setParticipantes(atual => atual.toSpliced(i, 1));
    setChavesPart(atual => atual.toSpliced(i, 1));
  }
  // Quem pode ser responsável: os advogados da equipe e quem já é o responsável (para não sair sem querer).
  const opcoesResp = opcoesDeResponsavel(ctx.equipe, c.responsavelId);

  // ---------- envio ----------
  // Os processos que entraram e saíram na edição, e o contrário, para desfazer.
  async function gravarProcessosDoContrato(id: string, desfazendo = false) {
    const m = mudancasNosProcessos(processosAntes.current, processos.map(p => p.id));
    await gravarProcessos(desfazendo ? { ligar: m.desligar, desligar: m.ligar } : m,
      processoId => SD.contratoProcessoLigar(id, processoId), processoId => SD.contratoProcessoDesligar(id, processoId));
  }
  // Quem não é parte do contrato salva só o que não é valor, pela função própria do banco.
  async function salvarSemValores() {
    const { categoria: _categoria, ...erradosDosObjetos } = errosDaEtapa('objetos', c);
    if (Object.keys({ ...errosDaEtapa('partes', c), ...erradosDosObjetos }).length) {
      setConferidas(new Set(['partes', 'objetos']));
      focarErro();
      return;
    }
    const antes = dadosSemValores(camposDoContrato(alvo!));
    setOcupado(true);
    try {
      await SD.contratoAlterarSemValores(alvo!.id, dadosSemValores(c));
      await gravarProcessosDoContrato(alvo!.id);
      feito('Contrato atualizado.', 'atualização do contrato', async () => {
        await SD.contratoAlterarSemValores(alvo!.id, antes);
        await gravarProcessosDoContrato(alvo!.id, true);
        return { tipo: 'contratoAtualizado', id: alvo!.id };
      });
      edicao!.aoTerminar(true);
    } catch (e) { falha(e); }
    setOcupado(false);
  }

  async function salvar() {
    if (edicao?.semValores) { await salvarSemValores(); return; }
    // Uma etapa anterior pode ter ficado com erro (a pessoa voltou e mudou): volta para ela.
    const comErro = primeiraEtapaComErro(c);
    if (comErro >= 0) {
      setConferidas(new Set(ETAPAS_CONTRATO.map(e => e.id)));
      if (!edicao) irPara(comErro);
      focarErro();
      return;
    }
    const dados = dadosDoContrato(c);
    setOcupado(true);
    try {
      if (alvo) {
        // Para desfazer: o contrato como estava, no mesmo formato que o cadastro grava.
        const antes = dadosDoContrato(camposDoContrato(alvo));
        // Quem se tirou do contrato (ou o passou adiante) e ficaria fora dele: o banco recusa, e o aviso diz o que fazer e a quem pedir,
        // pela situação do financeiro (#274).
        await SD.contratoAtualizar(alvo.id, dados).catch((e: unknown) => { throw recusaNoLapis(e, equipeDoContrato(alvo), dados, { ...ctx.perfil, financeiro: comFinanceiro }); });
        await gravarProcessosDoContrato(alvo.id);
        feito('Contrato atualizado.', 'atualização do contrato', async () => {
          await SD.contratoAtualizar(alvo.id, antes);
          await gravarProcessosDoContrato(alvo.id, true);
          return { tipo: 'contratoAtualizado', id: alvo.id };
        });
        // Mudou a conta das parcelas de um contrato assinado: quem cuida dele responde se refaz as em aberto (#447).
        await oferecerRefazerParcelas(alvo.id, alvo, { financeiro: comFinanceiro, admin: ctx.ehAdmin, id: ctx.perfil.id });
        saidaLiberada.current = true;
        if (edicao) edicao.aoTerminar(true); else navegar('/contratos/?id=' + alvo.id);
      } else {
        // Sem coluna escolhida, o contrato novo entra na primeira coluna do quadro.
        const coluna = etapaInicial || await colunaInicial('contratos');
        const r = await SD.contratoCriar({ ...dados, etapa_id: coluna, etapa_ordem: coluna ? ordemNoFim() : null });
        // O contrato já existe: a ligação que falhar não o desfaz (salvar de novo o duplicaria), e a pessoa fica sabendo.
        const ligacoes = await Promise.allSettled(processos.map(p => SD.contratoProcessoLigar(r.id, p.id)));
        feito(`Contrato ${r.codigo} cadastrado.`, 'cadastro do contrato', async () => {
          await SD.contratosArquivar([r.id], true);
          const x = await SD.contratosExcluir([r.id]);
          if (!x.excluidas) throw new Error(x.motivo || 'Não foi possível desfazer o cadastro.');
          return { tipo: 'contratoCriado', id: r.id };
        });
        ligacoes.forEach((x, i) => { if (x.status === 'rejected') avisar(avisoDaLigacaoQueFalhou('processo no contrato', processos[i].codigo, x.reason), 'erro'); });
        // Vindo de um cartão, volta a ele, com o contrato novo na seção. Sem origem, ou com a demanda que não pode ficar nele
        // (como o cadastro já avisou), abre o cartão do contrato. Aberto pelo "+ Novo contrato" do cartão da pessoa (a marca da
        // volta, cadastroComVolta), volta a ela, se a pessoa não tirou o cliente que veio pronto (senão o contrato não aparece lá).
        const doCriado = cartaoDeOrigem(params, { cliente: id => c.clientes.includes(id) }) ?? '/contratos/?id=' + r.id;
        const { liga, volta } = aoSalvarPelaOrigem(origem, demandaFora, doCriado);
        // A demanda de origem pela ligação dela; o processo de origem, se continuou entre os escolhidos e a ligação dele deu certo.
        let ficouLigado = !!origem && processoDeOrigemLigado(origem.id, processos, ligacoes);
        if (liga && demanda) {
          try { await ligarNoItem('contrato da demanda', demanda.id, r.id); ficouLigado = true; }
          catch (e) { avisar(avisoDaLigacaoQueFalhou('demanda no contrato', demanda.codigo, e), 'erro'); }
        }
        saidaLiberada.current = true;
        // Se não ficou ligado à origem, o contrato não apareceria lá: vai ao cartão dele.
        const aposLigar = liga ? depoisDeCriar(volta, ficouLigado, '/contratos/?id=' + r.id) : volta;
        navegar(await depoisDeCriarNaAnotacao(daAnotacao, 'contrato', r.id, aposLigar), { replace: !!origem || !!daAnotacao });
      }
    } catch (err) {
      falha(err);
      setOcupado(false);
    }
  }

  // ---------- pedaços do formulário ----------
  const texto = (nome: CampoTexto, props: InputHTMLAttributes<HTMLInputElement> = {}, dica = false) =>
    <input type="text" {...propsDoCampo(nome, { dica, erro: erros[nome] })} value={c[nome]} onChange={e => mudar({ [nome]: e.target.value })} {...props} />;
  // Valor em reais: ao sair do campo, fica no formato 1.500,00 (se der para ler).
  const dinheiro = (nome: 'valor' | 'entrada' | 'descontos', dica = false) => texto(nome, {
    inputMode: 'decimal', placeholder: '0,00',
    onBlur: e => { try { mudar({ [nome]: dinheiroNoCampo(lerDinheiro(e.target.value)) }); } catch { /* o erro aparece ao seguir */ } }
  }, dica);
  const data = (nome: 'negociacaoInicio' | 'assinadoEm' | 'primeiroPagamento') =>
    <CampoData {...propsDoCampo(nome, { erro: erros[nome] })} valor={c[nome]} aoMudar={v => mudar({ [nome]: v })} />;
  const radios = (nome: 'categoria' | 'percentualEscritorio', opcoes: [string, string][]) => opcoes.map(([v, t]) =>
    <label key={v || 'nenhum'}><input type="radio" name={nome} value={v} checked={c[nome] === v} onChange={() => mudar({ [nome]: v })} />{t}</label>);
  // Busca de pessoa com o visual dos outros campos da etapa (a busca é a mesma de Vínculos e de Equipe).
  const pessoa = (papel: Papel, rotulo: ReactNode, desativar?: (p: PessoaLista) => string | null) => {
    const erro = erros[PAPEIS[papel].campo];
    return <div className={'pergunta' + (erro ? ' erro' : '')}>
      <div className="campo-busca"><BuscaPessoa rotulo={rotulo} escolhida={pessoas[papel]} aoEscolher={escolher(papel)} desativar={desativar} /></div>
      {erro && <span className="msg-erro" role="alert">{erro}</span>}
    </div>;
  };
  const processosDoContrato = () => <EscolhaDeProcessos rotulo="Processos do contrato" dica="Os processos que este contrato cobre. Busque pelo número, pelo nome ou pelo cliente."
    escolhidos={processos} ocultos={processosOcultos} aoMudar={setProcessos} />;
  const calculado = (rotulo: string, valor: string, erro?: string) =>
    <div className={'pergunta' + (erro ? ' erro' : '')}>
      <span className="rot">{rotulo} <small className="calculado">calculado</small></span>
      <output className="contrato-calculado" aria-label={rotulo}>{valor || '—'}</output>
      {erro && <span className="msg-erro" role="alert">{erro}</span>}
    </div>;

  const CONTEUDO: Record<EtapaContrato, () => ReactNode> = {
    partes: () => <>
      <CampoDeVarios rotulo="Clientes" obrigatorio erro={erros.clientes} grupo={grupoDosClientes}>
        {c.clientes.map((_, i) => <div className="linha-cliente" key={chavesCli[i]}>
          <div className="campo-busca">
            <BuscaPessoa rotulo={<span className="sr">{c.clientes.length === 1 ? 'Cliente' : `Cliente ${i + 1}`}</span>} escolhida={clientes[i]}
              aoEscolher={escolherCliente(i)} desativar={outroCliente(i)} focar={chavesCli[i] === focarCliente} />
          </div>
          {c.clientes.length > 1 && <button type="button" className="icone-btn" aria-label={`Tirar o cliente ${i + 1}`} onClick={() => tirarCliente(i)}>
            <Icone nome="fechar" tam={15} />
          </button>}
        </div>)}
        <div><button type="button" className={estiloBotao({ forma: 'mini' })} disabled={c.clientes.length >= CLIENTES_MAXIMOS} onClick={acrescentarCliente}>
          <Icone nome="mais" tam={13} /> Adicionar cliente
        </button></div>
      </CampoDeVarios>
      {!edicao?.semValores && <>
      <Campo rotulo="Advogado responsável" para="responsavelId" obrigatorio erro={erros.responsavelId}
        dica={(alvo ? 'Trocar o responsável não muda o número do contrato.' : 'A sigla do número vem do nome e do CPF dele, do cadastro em Pessoas.') + ' Só advogados da equipe.'}>
        <select {...propsDoCampo('responsavelId', { dica: true, erro: erros.responsavelId })} value={c.responsavelId} onChange={e => mudar({ responsavelId: e.target.value })}>
          <option value="">Escolha…</option>
          {opcoesResp.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </select>
      </Campo>
      </>}
      <Campo rotulo="Código antigo" para="codigoAntigo" dica="Das planilhas, se houver (ex.: HE62-DE74-001/24)." erro={erros.codigoAntigo}>
        {texto('codigoAntigo', { maxLength: TAMANHO_CONTRATO.codigo_antigo, className: 'caixa-alta' }, true)}
      </Campo>
      {!alvo && <Nota>O número é dado ao salvar: a sigla do responsável, o número do contrato no ano (a contagem recomeça em janeiro) e o ano.
        Depois de dado, ele não muda.</Nota>}
    </>,
    objetos: () => <>
      <CampoDeVarios rotulo="Objetos do contrato" obrigatorio id="objetos" erro={erros.objetos} grupo={grupoDosObjetos}
        dica="Um por linha. Enter abre a linha seguinte; os já usados no escritório aparecem como sugestão.">
        <div className="lista-objetos">{c.objetos.map((o, i) => <div className="linha-campo" key={chaves[i]}>
          <CampoComSugestoes type="text" id={idObjeto(i)} aria-label={`Objeto ${i + 1}`} maxLength={TAMANHO_CONTRATO.objeto}
            placeholder={i === 0 ? 'Ex.: Registro da marca no INPI' : undefined} valor={o} aoMudar={v => mudarObjeto(i, v)} sugestoes={sugestoesDoObjeto(i)}
            aria-invalid={erros.objetos ? true : undefined} aria-describedby={erros.objetos ? idsDoCampoDeVarios('objetos').erro : undefined} onKeyDown={e => teclarObjeto(e, i)} />
          {c.objetos.length > 1 && <button type="button" className="icone-btn" aria-label={`Tirar o objeto ${i + 1}`} onClick={() => tirarObjeto(i)}><Icone nome="fechar" tam={15} /></button>}
        </div>)}</div>
        <div><button type="button" className={estiloBotao({ forma: 'mini' })} disabled={c.objetos.length >= OBJETOS_MAXIMOS} onClick={() => acrescentarObjeto()}>
          <Icone nome="mais" tam={13} /> Adicionar objeto
        </button></div>
      </CampoDeVarios>
      {!edicao?.semValores && <Escolhas rotulo="Categoria de honorário" obrigatorio erro={erros.categoria}>{radios('categoria', Object.entries(CATEGORIAS))}</Escolhas>}
      {/* Ao criar vindo de um processo (#376): os processos que o contrato cobre, com o de origem já escolhido. No lápis, eles têm seção própria. */}
      {!edicao && comProcessos && processosDoContrato()}
    </>,
    honorarios: () => <>
      <div className="grade-campos">
        <Campo rotulo="Valor do contrato" para="valor" erro={erros.valor}>{dinheiro('valor')}</Campo>
        <Campo rotulo="Entrada" para="entrada" erro={erros.entrada}>{dinheiro('entrada')}</Campo>
      </div>
      <div className="grade-campos">
        <Campo rotulo="Parcelas" para="parcelas" erro={erros.parcelas}>{texto('parcelas', { inputMode: 'numeric', placeholder: '1' })}</Campo>
        {calculado('Valor da parcela', fmtDinheiro(calculados.parcela))}
        <Campo rotulo="Descontos" para="descontos" erro={erros.descontos}>{dinheiro('descontos')}</Campo>
      </div>
      <div className="grade-campos">
        <Campo rotulo="Início das negociações" para="negociacaoInicio" erro={erros.negociacaoInicio}>{data('negociacaoInicio')}</Campo>
        <Campo rotulo="Assinado em" para="assinadoEm" erro={erros.assinadoEm}>{data('assinadoEm')}</Campo>
        <Campo rotulo="Primeiro pagamento" para="primeiroPagamento" erro={erros.primeiroPagamento}>{data('primeiroPagamento')}</Campo>
      </div>
      <Nota>Os descontos saem do valor. Com entrada, ela conta como a primeira parcela: as demais dividem o que sobra.</Nota>
    </>,
    divisao: () => <>
      <Escolhas rotulo="Enviado à conta da empresa" dica="Quanto do que o cliente pagar vai para a conta PJ." erro={erros.percentualEscritorio}>
        {radios('percentualEscritorio', [['', 'A definir'], ...PERCENTUAIS_ESCRITORIO.map(v => [String(v), `${v}% do que o cliente pagar`] as [string, string])])}
      </Escolhas>
      {comFinanceiro && <Campo rotulo="Conta de destino" para="contaDestinoId" dica="Para qual conta do escritório vai o dinheiro deste contrato. Ela já vem escolhida ao lançar cada entrada.">
        <select {...propsDoCampo('contaDestinoId', { dica: true })} value={c.contaDestinoId} onChange={e => mudar({ contaDestinoId: e.target.value })}>
          <option value="">Escolher a cada entrada</option>
          {contas.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
          {/* A conta que o contrato tem e que foi arquivada depois: aparece, para não parecer outra escolha. */}
          {c.contaDestinoId && !contas.some(x => x.id === c.contaDestinoId) && <option value={c.contaDestinoId}>Conta arquivada</option>}
        </select>
      </Campo>}
      {calculado('Fica com o responsável', fmtPercentual(calculados.responsavel), erros.divisao)}
      <ParticipantesDoContrato equipe={ctx.equipe} linhas={c.participantes} nomes={participantes.map(p => p?.nome ?? '')} chaves={chavesPart}
        indicadorId={c.indicadorId} erro={erros.participantes} aoAdicionar={acrescentarParticipante} aoTirar={tirarParticipante}
        aoMudarPercentual={(i, percentual) => mudarParticipante(i, { percentual })} />
      <div className="grade-indicador">
        {pessoa('indicador', 'Indicador', p => c.participantes.some(x => x.pessoaId === p.id) ? 'já é participante' : null)}
        <Campo rotulo="% do indicador" para="indicadorPercentual" erro={erros.indicadorPercentual}>
          {texto('indicadorPercentual', { inputMode: 'decimal', placeholder: '0', disabled: !c.indicadorId })}
        </Campo>
      </div>
      <Nota>Os participantes são sempre da equipe. O indicador é um só e pode ser qualquer pessoa, da equipe ou um parceiro de fora. Todos precisam estar cadastrados em Pessoas. O sócio que indicou recebe 10% do escritório, à parte: deixe o percentual dele em branco. O que fica com o responsável vale para quem não é sócio.</Nota>
    </>,
    documento: () => <>
      <Campo rotulo="Link do contrato no Drive" para="documentoUrl" erro={erros.documentoUrl}>
        {texto('documentoUrl', { inputMode: 'url', maxLength: TAMANHO_CONTRATO.documento_url, placeholder: 'https://drive.google.com/…' })}
      </Campo>
      <Campo rotulo="Observações" para="observacoes">
        <textarea {...propsDoCampo('observacoes')} maxLength={TAMANHO_CONTRATO.observacoes} value={c.observacoes} onChange={e => mudar({ observacoes: e.target.value })} />
      </Campo>
    </>
  };

  // No cartão (o lápis): todas as etapas de uma vez, com Cancelar e Salvar no pé.
  if (edicao) return !pronto ? <Carregando />
    : !alvo ? <Aviso tipo="erro">Não foi possível abrir para editar. Feche e tente de novo.</Aviso>
    : <form className="form-grade edicao-cartao" noValidate autoComplete="off" aria-label="Editar contrato" onKeyDown={teclar} onSubmit={e => e.preventDefault()}>
      {ETAPAS_CONTRATO.filter(e => !edicao.semValores || ETAPAS_SEM_VALORES.includes(e.id)).map(e => <SecaoDoFormulario key={e.id} titulo={e.titulo} nivel={3}>
        {CONTEUDO[e.id]()}
      </SecaoDoFormulario>)}
      {comProcessos && <SecaoDoFormulario titulo="Processos" nivel={3}>{processosDoContrato()}</SecaoDoFormulario>}
      <RodapeDaEdicao estado={{ c, pessoas, clientes, participantes }} ocupado={ocupado} aoCancelar={() => edicao.aoTerminar(false)} aoSalvar={() => void salvar()} />
    </form>;

  const voltar = idAtualizar ? '/contratos/?id=' + idAtualizar : '/contratos/';
  const total = ETAPAS_CONTRATO.length;
  return <div className="passos">
    <AvisoAoSair estado={{ c, pessoas, clientes, participantes }} liberada={saidaLiberada} ocupado={ocupado} />
    <header>
      <p className="olho"><Link to={voltar}>Contratos</Link></p>
      <h1 className="titulo">{alvo ? 'Atualizar contrato' : 'Novo contrato'}<span className="ponto">.</span></h1>
    </header>
    {alvo && <Aviso tipo="info">Você está atualizando o contrato <b>{alvo.codigo}</b> de <b>{nomesPorExtenso(alvo.clientes.map(x => x.nome))}</b>. O número não muda, e as informações anteriores ficam no histórico.</Aviso>}
    {origem && <Aviso tipo="info">{textoDaOrigem(origem)[0]} <b>{origem.codigo}</b> ({origem.nome}){textoDaOrigem(origem)[1]}</Aviso>}
    <AvisoDaAnotacaoDeOrigem origem={daAnotacao} />
    {/* Vindo de uma demanda: o que impede a ligação ou, ligada, que os objetos ainda viram demandas ao assinar (o banco ainda não pula a de origem). */}
    {demanda && <Aviso tipo="info">{demandaFora || OBJETOS_AINDA_VIRAM_DEMANDAS}</Aviso>}
    {!pronto ? <Carregando /> : <>
      <div className="passos-topo">
        <span>Passo {passo + 1} de {total}</span>
        <div className="progresso"><i style={{ width: Math.round(100 * passo / (total - 1)) + '%' }} /></div>
      </div>

      <form className="form-grade" noValidate autoComplete="off" onKeyDown={teclar} onSubmit={e => e.preventDefault()}>
        <SecaoDoFormulario key={etapa.id} titulo={etapa.titulo} texto={etapa.texto}>
          {CONTEUDO[etapa.id]()}
        </SecaoDoFormulario>

        <div className="navegar">
          <button type="button" className={estiloBotao()} style={{ visibility: passo === 0 ? 'hidden' : 'visible' }} onClick={() => irPara(passo - 1)}>Voltar</button>
          <button type="button" className={estiloBotao({ variante: 'principal' })} disabled={ocupado} onClick={avancar}>
            {ocupado ? 'Salvando…' : ultimo ? (alvo ? 'Salvar alterações' : 'Salvar contrato') : 'Próxima'}
          </button>
        </div>
      </form>
    </>}
  </div>;
}
