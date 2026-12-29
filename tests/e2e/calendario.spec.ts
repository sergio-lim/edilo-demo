import { expect, test } from '@playwright/test'

test('la vista mes del calendario de la empresa muestra solicitudes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Probar en Modo Demo' }).click()
  await page.getByLabel('Cambiar perfil de demo').selectOption('admin_empresa')
  await page.getByRole('button', { name: 'Calendario' }).click()
  await page.getByRole('button', { name: 'Mes' }).click()
  await expect(page.getByText('No hay solicitudes en este período.')).toHaveCount(0)
  await expect(page.locator('main').getByText('Limpieza de').first()).toBeVisible()
})
