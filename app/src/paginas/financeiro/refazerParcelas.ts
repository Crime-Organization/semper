// Refazer as parcelas em aberto quando a conta do contrato muda (#447). Depois de salvar no lápis um contrato já assinado com outro valor,
// entrada, quantidade de parcelas, descontos ou primeiro pagamento, quem cuida do contrato responde se refaz. Sim: o banco refaz, e o
// aviso traz o Desfazer. Não: nada muda.
import { SD, type Contrato } from '../../dados';
import { chegouAoAssinado, GERA_PARCELAS, mudouAContaDasParcelas, type CamposDaConta } from '../../regras/parcelas';
import { falha, feito } from '../../ui/avisos';
import { confirmar } from '../../ui/janela';

export const PERGUNTA_DO_REFAZER = 'Refazer as parcelas em aberto com os valores novos?';

/** Quem salvou: se o financeiro está ligado, se é administrador e quem é (o responsável também cuida do contrato). */
interface QuemSalvou { financeiro: boolean; admin: boolean; id: string }

/** antes: a conta como estava antes de salvar. Erros de leitura não atrapalham o que já foi salvo: só avisam. */
export async function oferecerRefazerParcelas(contratoId: string, antes: CamposDaConta, quem: QuemSalvou) {
  try {
    if (!quem.financeiro) return;
    const [k, colunas] = await Promise.all([SD.contratoObter(contratoId), SD.colunasListar('contratos')]);
    if (!k || !podeRefazer(k, quem) || !chegouAoAssinado(colunas, k.etapa_id, k.assinado_em) || !mudouAContaDasParcelas(antes, k)) return;
    if (!await confirmar(PERGUNTA_DO_REFAZER, 'As parcelas a receber saem e nascem novas com os valores de agora. As recebidas e as importadas não mudam.', 'Refazer')) return;
    const r = await SD.parcelasRefazer(contratoId);
    const texto = r.novas.length ? `Parcelas refeitas: ${r.novas.length} em aberto.` : 'Nada falta receber: as parcelas em aberto saíram.';
    feito(texto, 'refazer das parcelas', () => SD.parcelasDesfazerRefazer(contratoId, r));
  } catch (e) { falha(e); }
}

const podeRefazer = (k: Contrato, quem: QuemSalvou) => GERA_PARCELAS[k.categoria] && (quem.admin || k.responsavel_id === quem.id);
