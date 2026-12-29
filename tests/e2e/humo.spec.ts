import { expect, test } from '@playwright/test'

test('el modo demo abre el panel y muestra solicitudes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Probar en Modo Demo' }).click()
  await expect(page.getByText('DEMO')).toBeVisible()
  await page.getByLabel('Cambiar perfil de demo').selectOption('residente')
  await expect(page.getByRole('button', { name: 'Solicitar servicio' })).toBeVisible()
  await page.getByRole('button', { name: 'Solicitudes' }).click()
  await expect(page.getByText('Limpieza de barbacoa').first()).toBeVisible()
})
