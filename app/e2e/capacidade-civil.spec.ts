// Padrão dos testes (Dado / Quando / Então): veja app/TESTES.md.
// Capacidade civil da pessoa física (#444): a menoridade pela data de nascimento e quem acompanha o incapaz na qualificação.
import { expect, test, type Page } from '@playwright/test';
import { abrirSecao } from './ajudantes';

const CPF_LIVRE = '31572498609';   // válido e fora da semente do banco fictício
const proxima = (page: Page) => page.getByRole('button', { name: 'Próxima' }).click();

/** A data de quem fez `anos` anos há um mês, como se digita no campo (ddmmaaaa). */
function nascidoHa(anos: number) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - anos);
  d.setMonth(d.getMonth() - 1);
  return [d.getDate(), d.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('') + d.getFullYear();
}

/** Pessoa física na etapa dos dados pessoais, com gênero, CPF e a data de nascimento. */
async function dadosPessoais(page: Page, nome: string, anos: number) {
  await page.goto('/pessoas/nova/');
  await page.getByText('Pessoa física', { exact: true }).click();
  await page.getByLabel('Nome').fill(nome);
  await proxima(page);
  await page.getByText('Masculino', { exact: true }).click();
  await page.getByLabel('CPF').fill(CPF_LIVRE);
  await page.getByLabel('Data de nascimento').fill(nascidoHa(anos));
}

test.describe('Capacidade civil', () => {
  test('dada a data de nascimento de um menor de 16 anos, quando ela é digitada, então o cadastro mostra a incapacidade absoluta sem ninguém escolher', async ({ page }) => {
    // Dado / Quando
    await dadosPessoais(page, 'menor e2e', 10);
    // Então
    await expect(page.getByText(/Pela data de nascimento: menor de 16 anos \(incapacidade absoluta\)/)).toBeVisible();
    await expect(page.getByText(/vincule no cartão da pessoa o representante/)).toBeVisible();
  });

  test('dado um menor de 16 a 18 anos, quando é marcado como emancipado, então o cadastro deixa de pedir o assistente', async ({ page }) => {
    // Dado
    await dadosPessoais(page, 'menor pubere e2e', 17);
    await expect(page.getByText(/vincule no cartão da pessoa o assistente/)).toBeVisible();
    // Quando
    await page.getByText('Emancipado(a)', { exact: true }).click();
    // Então
    await expect(page.getByRole('checkbox', { name: 'Emancipado(a)' })).toBeChecked();
    await expect(page.getByText(/vincule no cartão da pessoa/)).toBeHidden();
  });

  test('dado um menor de 16 anos cadastrado, quando o representante é vinculado, então a qualificação dele sai com a do representante', async ({ page }) => {
    // Dado
    await dadosPessoais(page, 'menor representado e2e', 10);
    await proxima(page);
    await proxima(page);
    await page.getByRole('textbox', { name: 'Telefone' }).fill('38999990000');
    await page.getByRole('button', { name: 'Salvar cadastro' }).click();
    await expect(page).toHaveURL(/\/pessoas\/\?id=/);
    await abrirSecao(page, 'Qualificação');
    await expect(page.getByText(/falta vincular o representante/)).toBeVisible();
    // Quando
    await abrirSecao(page, 'Vínculos');
    await page.getByRole('button', { name: 'Vincular pessoa' }).click();
    const formulario = page.getByRole('form', { name: 'Vincular pessoa' });
    await formulario.getByRole('combobox', { name: 'Vínculo' }).selectOption({ label: 'Representado(a) por' });
    await formulario.getByRole('textbox', { name: 'Pessoa' }).fill('josé da silva');
    await formulario.getByRole('button', { name: /JOSÉ DA SILVA TESTE/ }).click();
    await formulario.getByRole('button', { name: 'Vincular' }).click();
    // Então
    const qualificacao = page.getByText(/^MENOR REPRESENTADO E2E, menor impúbere,/);
    await expect(qualificacao).toContainText('neste ato representado por JOSÉ DA SILVA TESTE, brasileiro');
    await expect(page.getByText(/falta vincular o representante/)).toBeHidden();
  });
});
