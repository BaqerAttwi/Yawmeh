export async function openCompanionMore(page) {
  const panel = page.locator('.companion-chat-panel');
  await panel.waitFor();
  const more = panel.locator('.companion-more-tools');
  if ((await more.isVisible()) && !(await panel.locator('.companion-bottom-tools').isVisible()))
    await more.click();
}
